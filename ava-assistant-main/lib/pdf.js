import { deflateSync } from "zlib";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_Y = 28;

const HELV_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const WINANSI_EXTRA = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96,
  0x2014: 0x97, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e,
  0x0178: 0x9f,
};
const EXTRA_WIDTH = { 0x2022: 350, 0x2013: 556, 0x2014: 1000, 0x2026: 1000, 0x2018: 222, 0x2019: 222, 0x201c: 333, 0x201d: 333 };

function normalize(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[→➔➡]/g, "->")
    .replace(/[←]/g, "<-")
    .replace(/[   ]/g, " ")
    .replace(/\t/g, "  ");
}

function toWinAnsi(text) {
  const bytes = [];
  for (const ch of normalize(text)) {
    const cp = ch.codePointAt(0);
    if (cp === 10) bytes.push(10);
    else if (cp >= 32 && cp <= 126) bytes.push(cp);
    else if (cp >= 160 && cp <= 255) bytes.push(cp);
    else if (WINANSI_EXTRA[cp] !== undefined) bytes.push(WINANSI_EXTRA[cp]);
  }
  return bytes;
}

function charWidth(byteCode, bold) {
  let w;
  if (byteCode >= 32 && byteCode <= 126) w = HELV_WIDTHS[byteCode - 32];
  else {
    const base = String.fromCharCode(byteCode).normalize("NFD")[0];
    const b = base.charCodeAt(0);
    if (b >= 32 && b <= 126) w = HELV_WIDTHS[b - 32];
    else {
      const uni = Object.keys(WINANSI_EXTRA).find((k) => WINANSI_EXTRA[k] === byteCode);
      w = (uni && EXTRA_WIDTH[uni]) || 556;
    }
  }
  return bold ? w * 1.06 : w;
}

function textWidth(bytes, size, bold) {
  let total = 0;
  for (const b of bytes) total += charWidth(b, bold);
  return (total * size) / 1000;
}

function hex(bytes) {
  return "<" + Buffer.from(bytes).toString("hex") + ">";
}

function fmt(n) {
  return Number(n.toFixed(2)).toString();
}

export function strWidth(text, size, bold = false) {
  return textWidth(toWinAnsi(text), size, bold);
}

export const PAGE_SIZE = { w: PAGE_W, h: PAGE_H, margin: MARGIN };

export const COLORS = {
  maroon: [0.424, 0.114, 0.125],
  text: [0.1, 0.1, 0.1],
  muted: [0.4, 0.4, 0.4],
  line: [0.85, 0.85, 0.85],
  band: [0.96, 0.94, 0.94],
  white: [1, 1, 1],
};

export class PdfDoc {
  constructor({ title = "Relatório", footerLeft = "" } = {}) {
    this.title = title;
    this.footerLeft = footerLeft;
    this.pages = [];
    this.y = 0;
    this.newPage();
  }

  newPage() {
    this.pages.push([]);
    this.y = PAGE_H - MARGIN;
  }

  get ops() {
    return this.pages[this.pages.length - 1];
  }

  ensure(height) {
    if (this.y - height < MARGIN + 10) this.newPage();
  }

  space(h) {
    this.y -= h;
  }

  wrap(text, maxWidth, size, bold = false) {
    const lines = [];
    for (const paragraph of normalize(text).split("\n")) {
      if (paragraph.trim() === "") {
        lines.push([]);
        continue;
      }
      let current = [];
      let currentW = 0;
      const spaceW = textWidth([32], size, bold);
      for (const word of paragraph.split(/ +/).filter(Boolean)) {
        let wordBytes = toWinAnsi(word);
        if (wordBytes.length === 0) continue;
        let wordW = textWidth(wordBytes, size, bold);
        while (wordW > maxWidth) {
          let cut = 1;
          while (cut < wordBytes.length && textWidth(wordBytes.slice(0, cut + 1), size, bold) <= maxWidth) cut++;
          if (current.length) {
            lines.push(current);
            current = [];
            currentW = 0;
          }
          lines.push(wordBytes.slice(0, cut));
          wordBytes = wordBytes.slice(cut);
          wordW = textWidth(wordBytes, size, bold);
        }
        const add = current.length ? spaceW + wordW : wordW;
        if (current.length && currentW + add > maxWidth) {
          lines.push(current);
          current = wordBytes;
          currentW = wordW;
        } else {
          if (current.length) current = current.concat([32], wordBytes);
          else current = wordBytes;
          currentW += add;
        }
      }
      lines.push(current);
    }
    return lines;
  }

  drawText(bytes, x, y, { size = 10, bold = false, color = COLORS.text } = {}) {
    if (!bytes.length) return;
    const [r, g, b] = color;
    this.ops.push(
      `BT /${bold ? "F2" : "F1"} ${fmt(size)} Tf ${fmt(r)} ${fmt(g)} ${fmt(b)} rg ${fmt(x)} ${fmt(y)} Td ${hex(bytes)} Tj ET`
    );
  }

  rect(x, y, w, h, color) {
    const [r, g, b] = color;
    this.ops.push(`${fmt(r)} ${fmt(g)} ${fmt(b)} rg ${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re f`);
  }

  hline(y, color = COLORS.line) {
    const [r, g, b] = color;
    this.ops.push(`${fmt(r)} ${fmt(g)} ${fmt(b)} RG 0.5 w ${fmt(MARGIN)} ${fmt(y)} m ${fmt(PAGE_W - MARGIN)} ${fmt(y)} l S`);
  }

  textAt(text, x, y, opts = {}) {
    this.drawText(toWinAnsi(text), x, y, opts);
  }

  curve(x1, y1, x2, y2, color = COLORS.muted, width = 1) {
    const [r, g, b] = color;
    const mx = (x1 + x2) / 2;
    this.ops.push(
      `${fmt(r)} ${fmt(g)} ${fmt(b)} RG ${fmt(width)} w ${fmt(x1)} ${fmt(y1)} m ${fmt(mx)} ${fmt(y1)} ${fmt(mx)} ${fmt(y2)} ${fmt(x2)} ${fmt(y2)} c S`
    );
  }

  titleBar(title, subtitle) {
    const h = subtitle ? 62 : 46;
    this.rect(0, PAGE_H - h - 20, PAGE_W, h + 20, COLORS.maroon);
    this.drawText(toWinAnsi("LIA - Assistente Virtual · Univassouras"), MARGIN, PAGE_H - 34, { size: 9, color: [0.9, 0.8, 0.8] });
    this.drawText(toWinAnsi(title), MARGIN, PAGE_H - 56, { size: 18, bold: true, color: COLORS.white });
    if (subtitle) this.drawText(toWinAnsi(subtitle), MARGIN, PAGE_H - 74, { size: 10, color: [0.95, 0.9, 0.9] });
    this.y = PAGE_H - h - 20 - 22;
  }

  heading(text) {
    this.y -= 8;
    this.ensure(30);
    this.drawText(toWinAnsi(text), MARGIN, this.y - 12, { size: 12, bold: true, color: COLORS.maroon });
    this.y -= 24;
  }

  paragraph(text, { size = 10, bold = false, color = COLORS.text, indent = 0, lineGap = 4 } = {}) {
    const lh = size + lineGap;
    for (const line of this.wrap(text, CONTENT_W - indent, size, bold)) {
      this.ensure(lh);
      this.drawText(line, MARGIN + indent, this.y - size, { size, bold, color });
      this.y -= lh;
    }
  }

  table(columns, rows) {
    const total = columns.reduce((s, c) => s + c.width, 0);
    const widths = columns.map((c) => (c.width / total) * CONTENT_W);
    const pad = 5;
    const size = 9;
    const lh = size + 3;

    const drawHeader = () => {
      this.ensure(24);
      this.rect(MARGIN, this.y - 20, CONTENT_W, 20, COLORS.maroon);
      let x = MARGIN;
      columns.forEach((c, i) => {
        const bytes = toWinAnsi(c.label);
        const w = textWidth(bytes, size, true);
        const tx = c.align === "right" ? x + widths[i] - pad - w : x + pad;
        this.drawText(bytes, tx, this.y - 14, { size, bold: true, color: COLORS.white });
        x += widths[i];
      });
      this.y -= 20;
    };

    drawHeader();
    rows.forEach((row, idx) => {
      const cells = row.map((cell, i) => this.wrap(String(cell ?? ""), widths[i] - pad * 2, size));
      const lines = Math.max(...cells.map((c) => c.length), 1);
      const rowH = lines * lh + 8;
      if (this.y - rowH < MARGIN + 10) {
        this.newPage();
        drawHeader();
      }
      if (idx % 2 === 1) this.rect(MARGIN, this.y - rowH, CONTENT_W, rowH, COLORS.band);
      let x = MARGIN;
      cells.forEach((cellLines, i) => {
        cellLines.forEach((line, li) => {
          const w = textWidth(line, size, false);
          const tx = columns[i].align === "right" ? x + widths[i] - pad - w : x + pad;
          this.drawText(line, tx, this.y - 4 - size - li * lh + 1, { size });
        });
        x += widths[i];
      });
      this.y -= rowH;
      this.hline(this.y);
    });
  }

  message(label, text, { color = COLORS.maroon, meta = "" } = {}) {
    const size = 10;
    const lh = size + 4;
    const indent = 12;
    this.ensure(lh * 2 + 8);
    const head = toWinAnsi(label);
    this.drawText(head, MARGIN + indent, this.y - 9, { size: 9, bold: true, color });
    if (meta) {
      const w = textWidth(head, 9, true);
      this.drawText(toWinAnsi("  " + meta), MARGIN + indent + w, this.y - 9, { size: 8, color: COLORS.muted });
    }
    this.rect(MARGIN, this.y - 12, 3, 12, color);
    this.y -= 15;
    for (const line of this.wrap(text, CONTENT_W - indent, size)) {
      this.ensure(lh);
      this.rect(MARGIN, this.y - lh + 2, 3, lh, color);
      this.drawText(line, MARGIN + indent, this.y - size, { size });
      this.y -= lh;
    }
    this.y -= 10;
  }

  finish() {
    const total = this.pages.length;
    this.pages.forEach((ops, i) => {
      this.hline_at(ops, FOOTER_Y + 12);
      const left = toWinAnsi(this.footerLeft);
      const right = toWinAnsi(`Página ${i + 1} de ${total}`);
      const mk = (bytes, x) =>
        `BT /F1 8 Tf 0.4 0.4 0.4 rg ${fmt(x)} ${fmt(FOOTER_Y)} Td ${hex(bytes)} Tj ET`;
      if (left.length) ops.push(mk(left, MARGIN));
      ops.push(mk(right, PAGE_W - MARGIN - textWidth(right, 8, false)));
    });

    const chunks = [];
    const offsets = [];
    let pos = 0;
    const push = (buf) => {
      const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, "latin1");
      chunks.push(b);
      pos += b.length;
    };
    const obj = (n, body) => {
      offsets[n] = pos;
      push(`${n} 0 obj\n`);
      push(body);
      push("\nendobj\n");
    };

    const firstPageObj = 6;
    const pageObjNums = this.pages.map((_, i) => firstPageObj + i * 2 + 1);

    push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${total} >>`);
    obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const titleUtf16 = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(this.title, "utf16le").swap16()]).toString("hex");
    obj(5, `<< /Title <${titleUtf16}> /Producer (LIA) /Creator (LIA) >>`);

    this.pages.forEach((ops, i) => {
      const content = deflateSync(Buffer.from(ops.join("\n"), "latin1"));
      const contentNum = firstPageObj + i * 2;
      offsets[contentNum] = pos;
      push(`${contentNum} 0 obj\n<< /Length ${content.length} /Filter /FlateDecode >>\nstream\n`);
      push(content);
      push("\nendstream\nendobj\n");
      obj(
        contentNum + 1,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(PAGE_W)} ${fmt(PAGE_H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>`
      );
    });

    const count = firstPageObj + total * 2;
    const xrefPos = pos;
    push(`xref\n0 ${count}\n0000000000 65535 f \n`);
    for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);
    return Buffer.concat(chunks);
  }

  hline_at(ops, y) {
    const [r, g, b] = COLORS.line;
    ops.push(`${fmt(r)} ${fmt(g)} ${fmt(b)} RG 0.5 w ${fmt(MARGIN)} ${fmt(y)} m ${fmt(PAGE_W - MARGIN)} ${fmt(y)} l S`);
  }
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export function stripMarkdown(text) {
  return String(text ?? "")
    .replace(/\*\*(.+?)\*\*/gs, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/`([^`]+)`/g, "$1");
}

export function safeFileName(name, fallback = "arquivo") {
  const cleaned = String(name ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}