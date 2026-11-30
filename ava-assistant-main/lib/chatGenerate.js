import { findMentionedDocuments } from "./docMatch.js";

function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

const wordCount = (t) => String(t ?? "").trim().split(/\s+/).filter(Boolean).length;

export const KIND_NAME = { RESUMO: "resumo", MAPA: "mapa mental" };

export const ASK_MARKER = "Responda com o número ou o nome";

const STRONG_VERB = /\b(faca|fazer|faz|gere|gera|gerar|crie|cria|criar|monte|montar|elabore|elaborar|produza|produzir|prepare|preparar)\b/;
const WEAK_VERB = /\b(quero|queria|preciso|precisava|gostaria)\b/;
const POLITE = /\b(pode(ria)?|consegue|tem como|da pra|d[aá] para)\s+(voce\s+|vc\s+)?(me\s+)?(fazer|gerar|criar|montar|elaborar|preparar|produzir)\b/;
const MAP_RE = /\bmapas?\s+(mental|mentais|conceitua(?:l|is))\b|\bmind\s?map\b/;
const SUMMARY_RE = /\bresumos?\b/;
const FILE_RE = /\b(pdf|documento|arquivo)\b/;
const QUESTION_START = /^(como|o que|oque|qual|quais|por que|porque|quem|quando|onde|para que|pra que)\b/;

export function detectGenerateRequest(question, previousAssistant = "") {
  if (previousAssistant.includes(ASK_MARKER)) {
    const first = previousAssistant.split("\n")[0] || "";
    return { kind: normalize(first).includes("mapa mental") ? "MAPA" : "RESUMO", followUp: true };
  }
  const q = normalize(question);
  if (QUESTION_START.test(q) && !/\b(voce|vc)\s+(pode|consegue)\b/.test(q)) return null;
  const strong = STRONG_VERB.test(q) || POLITE.test(q);
  const weak = WEAK_VERB.test(q);
  if (MAP_RE.test(q) && (strong || weak)) return { kind: "MAPA", followUp: false };
  if (SUMMARY_RE.test(q) && (strong || (weak && FILE_RE.test(q)))) return { kind: "RESUMO", followUp: false };
  if (SUMMARY_RE.test(q) && FILE_RE.test(q)) return { kind: "RESUMO", followUp: false };
  return null;
}

const ALL_RE = /\b(todos|todas|tudo|toda a disciplina|todo o conteudo|material inteiro|todo o material)\b/;
const KEYWORDS = "aulas?|unidades?|modulos?|capitulos?|materiais|material|uas?|slides?|partes?|topicos?|semanas?";
const ORDINALS = { primeir: 1, segund: 2, terceir: 3, quart: 4, quint: 5, sext: 6, setim: 7, oitav: 8, non: 9, decim: 10 };

export function parseNumberList(text) {
  const out = [];
  const re = /(\d{1,3})|(,|\be\b|\/)|(\ba\b|\bao\b|\bate\b|-|–)/g;
  let range = false;
  for (const m of text.matchAll(re)) {
    if (m[1]) {
      const n = Number(m[1]);
      if (range && out.length) {
        const from = out[out.length - 1];
        for (let k = from + 1; k <= n && k - from <= 30; k++) out.push(k);
      } else out.push(n);
      range = false;
    } else if (m[3]) range = true;
    else range = false;
  }
  return [...new Set(out)];
}

const REQUEST_WORDS = /\b(mapas?|mental|mentais|conceitua(?:l|is)|resumos?|pdf|documento|arquivo|material|materiais|gere|gera|gerar|crie|cria|criar|faca|fazer|faz|monte|montar|elabore|produza|prepare|quero|preciso|gostaria|aulas?|unidades?|modulos?|capitulos?|pode|voce|me|um|uma|de|do|da|dos|das|o|a|os|as|para|pra)\b/g;

const baseName = (n) => normalize(n).replace(/\.[a-z0-9]{1,5}$/, "");
const hasNumberToken = (name, n) => new RegExp(`(^|[^0-9])0*${n}([^0-9]|$)`).test(baseName(name));

export function resolveSelection({ question, all, permitted, followUp = false }) {
  const q = normalize(question);
  const permittedIds = new Set(permitted.map((d) => d.id));
  const picked = new Set();
  const ambiguous = [];
  let understood = false;

  if (ALL_RE.test(q)) {
    permitted.forEach((d) => picked.add(d.id));
    return { ids: permitted.map((d) => d.id), blocked: [], ambiguous: [], understood: true };
  }

  if (followUp) {
    for (const n of parseNumberList(q)) {
      if (permitted[n - 1]) picked.add(permitted[n - 1].id);
      understood = true;
    }
    for (const [stem, n] of Object.entries(ORDINALS)) {
      if (new RegExp(`\\b${stem}[oa]s?\\b`).test(q) && permitted[n - 1]) {
        picked.add(permitted[n - 1].id);
        understood = true;
      }
    }
    if (/\bultim[oa]\b/.test(q) && permitted.length) {
      picked.add(permitted[permitted.length - 1].id);
      understood = true;
    }
  } else {
    const re = new RegExp(`\\b(${KEYWORDS})\\s*(?:n[o°º.]?\\s*)?(\\d{1,3}(?:\\s*(?:,|e|a|ao|ate|-|–|/)\\s*\\d{1,3})*)`, "g");
    for (const m of q.matchAll(re)) {
      const keyword = m[1].replace(/s$/, "");
      for (const n of parseNumberList(m[2])) {
        understood = true;
        let hits = all.filter((d) => hasNumberToken(d.fileName, n));
        if (hits.length > 1) {
          const withKeyword = hits.filter((d) => baseName(d.fileName).includes(keyword));
          if (withKeyword.length >= 1) hits = withKeyword;
        }
        if (hits.length === 1) picked.add(hits[0].id);
        else if (hits.length > 1) ambiguous.push(`${m[1]} ${n}`);
      }
    }
  }

  const named = findMentionedDocuments([q.replace(REQUEST_WORDS, " ")], all);
  if (named.ids.length > 0 && named.ids.length <= 4) {
    named.ids.forEach((id) => picked.add(id));
    understood = true;
  }

  const ordered = all.filter((d) => picked.has(d.id));
  return {
    ids: ordered.filter((d) => permittedIds.has(d.id)).map((d) => d.id),
    blocked: ordered.filter((d) => !permittedIds.has(d.id)).map((d) => d.fileName),
    ambiguous,
    understood,
  };
}

const MAX_LISTED = 25;

function numberedList(docs) {
  const shown = docs.slice(0, MAX_LISTED).map((d, i) => `${i + 1}. ${d.fileName}`).join("\n");
  return docs.length > MAX_LISTED ? `${shown}\n(mostrando os ${MAX_LISTED} primeiros)` : shown;
}

export function askWhichText(kind, permitted, note = "") {
  return (
    `Posso criar o ${KIND_NAME[kind]}! De quais materiais?\n\n` +
    (note ? `${note}\n\n` : "") +
    `${numberedList(permitted)}\n\n` +
    `${ASK_MARKER} (por exemplo: "1 e 3", "1 a 3") ou diga "todos".`
  );
}

export function noMaterialsText(kind, isInstructor) {
  return isInstructor
    ? `Ainda não há materiais prontos nesta disciplina para eu criar o ${KIND_NAME[kind]}. Envie os materiais na aba Conteúdos e peça de novo.`
    : `Ainda não há materiais liberados para eu criar o ${KIND_NAME[kind]}. O professor precisa ligar a opção "Aluno pode abrir e baixar o material" no material; depois é só pedir de novo.`;
}

export function blockedText(kind, blocked, permitted) {
  const names = blocked.map((n) => `"${n}"`).join(", ");
  return (
    `${names} ${blocked.length > 1 ? "não estão liberados" : "não está liberado"} para eu criar material (só o professor pode liberar). ` +
    `Posso criar o ${KIND_NAME[kind]} com estes:\n\n${numberedList(permitted)}\n\n` +
    `${ASK_MARKER} (por exemplo: "1 e 3") ou diga "todos".`
  );
}

function namesText(docs) {
  const names = docs.map((d) => `"${d.fileName}"`);
  return names.length <= 3 ? names.join(", ").replace(/, ([^,]*)$/, " e $1") : `${names.slice(0, 3).join(", ")} e mais ${names.length - 3}`;
}

export function startedText(kind, docs, { hasSummary = false } = {}) {
  return (
    `Certo! Estou criando o ${KIND_NAME[kind]} de ${namesText(docs)}. Pode levar alguns minutos` +
    `${hasSummary ? " (alguns materiais a LIA já leu antes, então deve ser mais rápido)" : ""}. ` +
    `O cartão abaixo mostra o andamento e, quando terminar, aparecem os botões para abrir e baixar em PDF. Você pode continuar conversando enquanto isso.` +
    (kind === "RESUMO" ? `\n\nPrefere só um resumo rápido aqui no chat? É só pedir "resuma o material ...".` : "")
  );
}

export function reusedText(kind) {
  return `Esse ${KIND_NAME[kind]} já estava pronto! É só abrir ou baixar o PDF no cartão abaixo.`;
}

export { wordCount };
