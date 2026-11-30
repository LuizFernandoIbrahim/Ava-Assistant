const STOPWORDS = new Set([
  "of", "the", "and", "in", "for", "a", "an", "to", "on", "with", "from", "by", "at", "or", "is", "are",
  "de", "da", "do", "das", "dos", "e", "o", "os", "as", "um", "uma", "para", "em", "no", "na", "nos", "nas", "com",
  "pdf", "docx", "pptx", "jpg", "jpeg", "png",
]);

function normalize(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function distinctiveTokens(text) {
  return normalize(text)
    .split(" ")
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t) && !/^\d+$/.test(t) && !/^ilrn\d*$/.test(t));
}

function stripExtension(fileName) {
  return String(fileName || "").replace(/\\.(pdf|docx|pptx|jpe?g|png)$/i, "");
}

function longestRun(needle, haystack) {
  const hay = ` ${haystack.join(" ")} `;
  let best = 0;
  for (let i = 0; i < needle.length; i++) {
    for (let j = needle.length; j > i + best; j--) {
      if (hay.includes(` ${needle.slice(i, j).join(" ")} `)) {
        best = j - i;
        break;
      }
    }
  }
  return best;
}

export function findMentionedDocuments(texts, documents) {
  if (!documents || documents.length === 0) return { ids: [], strong: false };
  const docTokens = documents.map((d) => distinctiveTokens(stripExtension(d.fileName)));

  const freq = new Map();
  for (const toks of docTokens) for (const t of new Set(toks)) freq.set(t, (freq.get(t) || 0) + 1);

  for (const text of texts) {
    if (!text) continue;
    const q = distinctiveTokens(text);
    if (q.length === 0) continue;

    const hits = [];
    documents.forEach((d, i) => {
      const toks = docTokens[i];
      if (toks.length === 0) return;
      const run = longestRun(toks, q);
      const coverage = run / toks.length;
      let score = 0;
      let strong = false;
      if (run >= 3 || (run >= 2 && coverage >= 0.5)) {
        score = 100 * coverage + run;
        strong = true;
      }
      else if (run >= 1) {
        const rare = toks.find((t) => t.length >= 5 && freq.get(t) === 1 && q.includes(t));
        if (rare) score = 50 + rare.length / 100;
      }
      if (score > 0) hits.push({ id: d.id, score, strong });
    });

    if (hits.length > 0) {
      const top = Math.max(...hits.map((h) => h.score));
      const best = hits.filter((h) => h.score >= top - 1e-9);
      return { ids: best.map((h) => h.id), strong: best.every((h) => h.strong) };
    }
  }
  return { ids: [], strong: false };
}
