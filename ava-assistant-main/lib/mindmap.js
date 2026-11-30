import { strWidth, PAGE_SIZE, COLORS } from "./pdf.js";

function stripExt(name) {
  return String(name || "").replace(/\.[A-Za-z0-9]{1,5}$/, "");
}

function clip(text, max) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}

export const MAP_SCHEMA = {
  type: "object",
  properties: {
    ramos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          titulo: { type: "string" },
          itens: { type: "array", items: { type: "string" } },
        },
        required: ["titulo", "itens"],
      },
    },
  },
  required: ["ramos"],
};

export function parseMapBranches(raw) {
  let text = String(raw ?? "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  let data = null;
  for (const candidate of [text, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)]) {
    try {
      data = JSON.parse(candidate);
      break;
    } catch {
    }
  }
  const list = Array.isArray(data) ? data : data?.ramos;
  if (!Array.isArray(list)) return null;
  const branches = list
    .map((r) => ({
      titulo: clip(r?.titulo ?? r?.title ?? "", 48),
      itens: (Array.isArray(r?.itens) ? r.itens : [])
        .map((i) => clip(typeof i === "string" ? i : i?.titulo ?? "", 80))
        .filter(Boolean)
        .slice(0, 4),
    }))
    .filter((r) => r.titulo)
    .slice(0, 6);
  return branches.length > 0 ? branches : null;
}

const branchNodes = (branches) => branches.map((b) => ({ t: b.titulo, c: b.itens.map((i) => ({ t: i })) }));

export function buildTree(title, docs) {
  if (docs.length === 1) return { t: clip(stripExt(docs[0].fileName), 60), c: branchNodes(docs[0].branches) };
  return {
    t: clip(title, 60),
    c: docs.map((d) => ({ t: clip(stripExt(d.fileName), 50), c: branchNodes(d.branches) })),
  };
}

export function countNodes(n) {
  return 1 + (n.c || []).reduce((s, x) => s + countNodes(x), 0);
}
export function countLeaves(n) {
  return n.c?.length ? n.c.reduce((s, x) => s + countLeaves(x), 0) : 1;
}
export function treeDepth(n) {
  return 1 + (n.c?.length ? Math.max(...n.c.map(treeDepth)) : 0);
}

const clone = (n) => ({ t: n.t, ...(n.c ? { c: n.c.map(clone) } : {}) });

function dropDeepest(n, depth, target) {
  if (!n.c?.length) return;
  if (depth + 1 === target) {
    n.c = undefined;
    return;
  }
  n.c.forEach((x) => dropDeepest(x, depth + 1, target));
}

export function pruneTree(root, maxLeaves = 36) {
  const tree = clone(root);
  while (countLeaves(tree) > maxLeaves && treeDepth(tree) > 2) dropDeepest(tree, 0, treeDepth(tree) - 1);
  return tree;
}

export function toOutline(root) {
  const out = [];
  const walk = (n, level) => {
    out.push({ level, text: n.t });
    (n.c || []).forEach((x) => walk(x, level + 1));
  };
  walk(root, 0);
  return out;
}

const LEVEL = [
  { size: 13, bold: true, maxW: 150 },
  { size: 11, bold: true, maxW: 150 },
  { size: 9.5, bold: false, maxW: 170 },
  { size: 9, bold: false, maxW: 170 },
];
const PAD = 7;
const COL_GAP = 38;
const ROW_GAP = 8;
const MAX_LINES = 4;
const PALETTE = ["#8B2426", "#1F6F8B", "#2E7D4F", "#B26A00", "#5B4B9A", "#7A3E65"];
const ROOT_COLOR = "#4A0F12";

const styleOf = (level) => LEVEL[Math.min(level, LEVEL.length - 1)];

export function wrapLines(text, maxW, size, bold) {
  const lines = [];
  let cur = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (strWidth(next, size, bold) <= maxW || !cur) cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > MAX_LINES) {
    const kept = lines.slice(0, MAX_LINES);
    kept[MAX_LINES - 1] = `${kept[MAX_LINES - 1].replace(/[\s,;:.-]+$/, "")}…`;
    return kept;
  }
  return lines;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(hex, amount) {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v + (255 - v) * amount));
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

export function layoutTree(root) {
  const items = [];
  const build = (n, level, branch) => {
    const st = styleOf(level);
    const lines = wrapLines(n.t, st.maxW - 2 * PAD, st.size, st.bold);
    const textW = Math.max(...lines.map((l) => strWidth(l, st.size, st.bold)), 10);
    const item = {
      level,
      branch,
      lines,
      size: st.size,
      bold: st.bold,
      w: Math.min(st.maxW, textW + 2 * PAD),
      h: lines.length * st.size * 1.25 + 2 * PAD - 2,
      kids: [],
    };
    items.push(item);
    (n.c || []).forEach((k, i) => item.kids.push(build(k, level + 1, level === 0 ? i : branch)));
    return item;
  };
  const top = build(root, 0, 0);

  const colW = [];
  for (const it of items) colW[it.level] = Math.max(colW[it.level] || 0, it.w);
  const colX = [];
  let x = 0;
  colW.forEach((w, i) => {
    colX[i] = x;
    x += w + COL_GAP;
  });
  const width = x - COL_GAP;

  const span = (it) => {
    it.span = it.kids.length ? Math.max(it.h, it.kids.reduce((s, k) => s + span(k), 0) + ROW_GAP * (it.kids.length - 1)) : it.h;
    return it.span;
  };
  const height = span(top);
  const place = (it, y0) => {
    it.x = colX[it.level];
    it.w = colW[it.level];
    if (!it.kids.length) {
      it.y = y0 + (it.span - it.h) / 2;
      return;
    }
    let y = y0;
    for (const k of it.kids) {
      place(k, y);
      y += k.span + ROW_GAP;
    }
    const first = it.kids[0];
    const last = it.kids[it.kids.length - 1];
    const center = (first.y + first.h / 2 + last.y + last.h / 2) / 2;
    it.y = center - it.h / 2;
  };
  place(top, 0);

  const nodes = [];
  const links = [];
  const paint = (it) => {
    const base = PALETTE[it.branch % PALETTE.length];
    let fill, stroke, textColor;
    if (it.level === 0) [fill, stroke, textColor] = [ROOT_COLOR, ROOT_COLOR, "#ffffff"];
    else if (it.level === 1) [fill, stroke, textColor] = [base, base, "#ffffff"];
    else [fill, stroke, textColor] = [mix(base, 0.88), base, "#1a1a1a"];
    nodes.push({ x: it.x, y: it.y, w: it.w, h: it.h, lines: it.lines, size: it.size, bold: it.bold, fill, stroke, textColor, level: it.level });
    for (const k of it.kids) {
      links.push({ x1: it.x + it.w, y1: it.y + it.h / 2, x2: k.x, y2: k.y + k.h / 2, color: PALETTE[k.branch % PALETTE.length] });
      paint(k);
    }
  };
  paint(top);
  return { nodes, links, width, height };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r1 = (n) => Math.round(n * 10) / 10;

export function toSvg(layout, { title = "Mapa mental" } = {}) {
  const M = 18;
  const W = Math.ceil(layout.width + 2 * M);
  const H = Math.ceil(layout.height + 2 * M);
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}" font-family="Helvetica, Arial, sans-serif">`,
    `<title>${esc(title)}</title>`,
    `<rect width="${W}" height="${H}" rx="12" fill="#ffffff"/>`,
    `<g transform="translate(${M} ${M})">`,
  ];
  for (const l of layout.links) {
    const mx = (l.x1 + l.x2) / 2;
    parts.push(`<path d="M${r1(l.x1)} ${r1(l.y1)} C${r1(mx)} ${r1(l.y1)} ${r1(mx)} ${r1(l.y2)} ${r1(l.x2)} ${r1(l.y2)}" fill="none" stroke="${l.color}" stroke-width="1.6" opacity="0.8"/>`);
  }
  for (const n of layout.nodes) {
    parts.push(`<rect x="${r1(n.x)}" y="${r1(n.y)}" width="${r1(n.w)}" height="${r1(n.h)}" rx="8" fill="${n.fill}" stroke="${n.stroke}" stroke-width="1.2"/>`);
    const lineH = n.size * 1.25;
    const textTop = n.y + (n.h - n.lines.length * lineH) / 2;
    n.lines.forEach((line, i) => {
      parts.push(
        `<text x="${r1(n.x + n.w / 2)}" y="${r1(textTop + (i + 0.8) * lineH)}" text-anchor="middle" font-size="${n.size}"${n.bold ? ' font-weight="700"' : ""} fill="${n.textColor}">${esc(line)}</text>`
      );
    });
  }
  parts.push("</g></svg>");
  return parts.join("");
}

const rgb01 = (hex) => hexToRgb(hex).map((v) => v / 255);

export function fitTreeToPage(root, availW, availH, minScale = 0.6) {
  let best = null;
  for (const cap of [36, 26, 18, 12]) {
    const tree = pruneTree(root, cap);
    const layout = layoutTree(tree);
    const scale = Math.min(availW / layout.width, availH / layout.height, 1.25);
    best = { tree, layout, scale };
    if (scale >= minScale) break;
  }
  return best;
}

export function drawMapOnPdf(doc, root) {
  const { w: PW, margin } = PAGE_SIZE;
  const availW = PW - 2 * margin;
  const top = doc.y;
  const availH = top - margin - 24;
  const { layout, scale } = fitTreeToPage(root, availW, availH);
  const offX = margin + (availW - layout.width * scale) / 2;
  const toX = (x) => offX + x * scale;
  const toY = (y) => top - y * scale;

  for (const l of layout.links) doc.curve(toX(l.x1), toY(l.y1), toX(l.x2), toY(l.y2), rgb01(l.color), 1.1);
  for (const n of layout.nodes) {
    const x = toX(n.x);
    const w = n.w * scale;
    const h = n.h * scale;
    const y = toY(n.y) - h;
    doc.rect(x, y, w, h, rgb01(n.stroke));
    doc.rect(x + 0.8, y + 0.8, w - 1.6, h - 1.6, rgb01(n.fill));
    const size = n.size * scale;
    const lineH = size * 1.25;
    const textTop = toY(n.y) - (h - n.lines.length * lineH) / 2;
    n.lines.forEach((line, i) => {
      const lw = strWidth(line, size, n.bold);
      doc.textAt(line, x + (w - lw) / 2, textTop - (i + 0.8) * lineH, { size, bold: n.bold, color: rgb01(n.textColor) });
    });
  }
  doc.y = top - layout.height * scale - 14;
  return { scale };
}

export { COLORS };
