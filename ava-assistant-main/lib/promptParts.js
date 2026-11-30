import { buildAboutBrief, buildAboutSection, isAppQuestion, isGreeting, isIdentityQuestion } from "./liaInfo.js";

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

const wordCount = (text) => String(text || "").trim().split(/\s+/).filter(Boolean).length;

const END = "(?=[\\s,!.:?-]|$)";
const LEAD_PATTERNS = [
  new RegExp(`^(oi|ol[aá]|opa|e a[ií]|bom dia|boa tarde|boa noite)${END}[\\s,!.:-]*`, "i"),
  new RegExp(`^(por favor|pf|pfv)${END}[\\s,.:-]*`, "i"),
  /^(voc[eê]|vc)\s+(poderia|pode|consegue)\s+(me\s+)?(explicar|dizer|falar|ajudar a|ajudar|mostrar|resumir|contar)\s+/i,
  /^(poderia|pode|consegue|tem como|d[aá] pra|d[aá] para)\s+(voc[eê]\s+|vc\s+)?(me\s+)?(explicar|dizer|falar|ajudar a|ajudar|mostrar|resumir|contar)\s+/i,
  /^(gostaria|queria|quero|preciso|precisava)\s+(muito\s+)?(de\s+)?(saber|entender|uma explica[cç][aã]o\s+(sobre|de|do|da)|ajuda\s+(com|para|em|pra))\s*/i,
  /^(me\s+)?(explique|explica|diga|diz|fale|fala|conte|conta|mostre|mostra|resuma|resume|descreva|descreve)\s+(para mim\s+|pra mim\s+)?/i,
];
const TAIL = new RegExp(`[\\s,]*(por favor|obrigad[oa]|valeu)[\\s.!?]*$`, "i");

export function cleanQuestion(text) {
  const original = String(text || "").trim();
  let t = original;
  for (let pass = 0; pass < 3; pass++) {
    const before = t;
    for (const re of LEAD_PATTERNS) t = t.replace(re, "");
    if (t === before) break;
  }
  t = t.replace(TAIL, "").replace(/[?!.\s]+$/, "").replace(/\s+/g, " ").trim();
  return wordCount(t) >= 2 && t.length >= 8 ? t : original;
}

const DOWNLOAD_RE = /\b(baix|download|abrir (o |os |a |as )?(arquivo|material|pdf|slide|documento)|liberad|liberar|libera\b|zip\b|arquivo original|disponibiliz|salvar (o |os )?(arquivo|material))/;
const AUTHOR_RE = /\b(autor|autora|autores|autoria|escrev|escrit[oa]|elabor|redig|produzid|publicou|publicad|assina|quem (fez|criou)|titulo|intitulad|instituic|afiliac|universidade|em que ano|ano de publicacao)/;
const UI_RE = /\b(botao|botoes|aba|abas|menu|aplicativo|app|microfone|ditar|ditado|vlibras|libras|acessibilidade|tamanho (do|da) (texto|letra|fonte)|aumentar|diminuir|modo escuro|tema (claro|escuro)|voz alta|exportar|polegar|avaliar|copiar|150 dias|apagad|painel|renomear|como (eu )?(uso|usar|faco|posso))/;

export function detectIntent(question, previousQuestion = "") {
  const short = wordCount(question) <= 5;
  const text = short && previousQuestion ? `${previousQuestion} ${question}` : question;
  const q = normalize(text);
  const identity = isIdentityQuestion(question);
  return {
    identity,
    app: !isGreeting(question) && (identity || isAppQuestion(text) || UI_RE.test(q)),
    download: DOWNLOAD_RE.test(q),
    authorship: AUTHOR_RE.test(normalize(question)) || (short && AUTHOR_RE.test(q)),
  };
}

const HISTORY_MESSAGES = Number(process.env.AI_HISTORY_MESSAGES) || 6;
const HISTORY_CHARS = Number(process.env.AI_HISTORY_CHARS) || 700;

export function trimHistory(messages) {
  if (messages.length === 0) return messages;
  const last = messages[messages.length - 1];
  const before = messages.slice(0, -1).slice(-Math.max(0, HISTORY_MESSAGES - 1));
  const shorten = (m) =>
    m.content.length > HISTORY_CHARS ? { ...m, content: `${m.content.slice(0, HISTORY_CHARS).trimEnd()}…` } : m;
  const kept = before.map(shorten);
  while (kept.length > 0 && kept[0].role !== "user") kept.shift();
  return [...kept, last];
}

const REL_BAND = Number(process.env.AI_CHUNK_BAND) || 0.15;
const NOT_RELEVANT = Number(process.env.AI_CHUNK_NOT_RELEVANT) || 0.65;
const MIN_KEEP = 3;

export function selectChunks(chunks) {
  const scored = chunks.filter((c) => Number.isFinite(c.distance)).sort((a, b) => a.distance - b.distance);
  if (scored.length <= MIN_KEEP) return chunks;
  const best = scored[0].distance;
  const limit = best > NOT_RELEVANT ? MIN_KEEP : null;
  const keepIds = new Set(
    scored
      .filter((c, i) => i < MIN_KEEP || (limit === null && c.distance <= best + REL_BAND))
      .map((c) => c.id)
  );
  return chunks.filter((c) => !Number.isFinite(c.distance) || keepIds.has(c.id));
}

export function looksLikeReferences(text) {
  const t = text || "";
  if (/\b(References|Referências|Referencias|Bibliografia|Bibliography)\b/.test(t) && /\[\d+\]/.test(t)) return true;
  const signals =
    (t.match(/\((?:19|20)\d{2}[a-z]?\)/g) || []).length +
    (t.match(/\bet al\b/gi) || []).length +
    (t.match(/\bdoi\b|https?:\/\/doi\.org/gi) || []).length +
    (t.match(/\bIn:\s|\bProceedings\b|\bSpringer\b|\bpp\.\s?\d/g) || []).length;
  return signals >= 4;
}

const RULES = `Você é a LIA, assistente virtual da Univassouras. Ajude alunos e professores de forma simpática, clara e direta, sem formalidade excessiva e sem enrolação.

REGRAS:
- Use o material da disciplina como fonte principal. Pode explicar com suas palavras, sem citar literalmente.
- Pode complementar com conhecimento geral quando ajudar, SEMPRE deixando claro o que vem do material e o que é complemento seu (ex.: "o material não detalha isso, mas de forma geral..."). Nunca misture os dois sem essa distinção.
- Nunca invente fatos específicos (nomes, eventos, datas, números, afirmações institucionais) atribuindo-os ao material. Na dúvida, omita.
- Se não souber, encaminhe para o suporte correto.
- IDIOMA: responda no idioma da última pergunta (padrão: português do Brasil), mesmo que os trechos estejam em inglês; nesse caso explique em português e avise quando traduzir um trecho. Mantenha em outro idioma só termos técnicos, nomes próprios e títulos de obras.`;

const AUTHORSHIP_RULE = `- AUTORIA: os autores de um documento são SOMENTE os nomes do trecho "INÍCIO DO DOCUMENTO" (logo abaixo do título). Nomes em trechos "LISTA DE REFERÊNCIAS" (ou no formato "Sobrenome AB (2025) Título...") são autores de OUTRAS obras: nunca os apresente como autores do documento, nem diga que o documento foi escrito para o evento/ano de uma obra citada. Não atribua cargo (estudante, professor...) nem instituição a ninguém se o texto não disser isso. Se o início do documento não estiver disponível, diga que não consegue confirmar os autores.`;

const REFERENCES_RULE = `- Trechos marcados "LISTA DE REFERÊNCIAS" citam obras de terceiros: os nomes ali NÃO são autores do documento.`;

export const NO_CONTENT_NOTICE =
  "O professor da disciplina ainda não adicionou nenhum material na área de IA (isso é diferente dos arquivos que já estão na disciplina no AVA). Peça a ele para enviar o conteúdo por lá — assim que fizer isso, eu já consigo te ajudar.";

export function buildDownloadSection(released, role) {
  const MAX_NAMES = 40;
  const list =
    released.length > 0
      ? released.slice(0, MAX_NAMES).map((n) => `- ${n}`).join("\n") +
        (released.length > MAX_NAMES ? `\n- ... e mais ${released.length - MAX_NAMES}` : "")
      : "(nenhum material está liberado para download no momento)";

  const roleLine =
    role === "INSTRUCTOR"
      ? "Quem está conversando é o PROFESSOR: ele pode liberar ou bloquear o download de cada material na aba Materiais (chave \"Aluno pode abrir e baixar o material\") ou na aba Conteúdos do painel do professor."
      : "Quem está conversando é um ALUNO: só o professor pode liberar um material para download.";

  return `## DOWNLOAD DOS MATERIAIS DA DISCIPLINA

O aplicativo tem uma aba "Materiais" (na barra lateral no computador e na barra inferior no celular). Nela, o aluno pode ABRIR e BAIXAR o arquivo original dos materiais que o professor liberou, e há o botão "Baixar todos os liberados (.zip)".

Materiais liberados para download agora:
${list}

${roleLine}

Regras sobre download:
- Se perguntarem se dá para baixar/abrir um material: confira se o nome dele está na lista de liberados acima. Se estiver, diga que sim e oriente a abrir a aba "Materiais" e usar os botões "Abrir" ou "Baixar". Se não estiver na lista, diga que ele ainda não foi liberado e que só o professor pode liberar.
- Você NÃO envia arquivos nem links pelo chat; a aba "Materiais" é o único caminho. Nunca invente links, sites ou outros lugares onde o arquivo estaria disponível.
- Se a lista estiver vazia, diga que nenhum material foi liberado para download ainda.`;
}

export function buildSystemPrompt({ intent, who, aboutQuestion, mentioned, overview, downloadSection, chunks, searched }) {
  const hasMaterial = chunks.length > 0;
  const labelled = chunks.map((chunk) => ({
    chunk,
    kind: chunk.isHeader ? "header" : looksLikeReferences(chunk.text) ? "refs" : "",
  }));
  const hasHeaders = labelled.some((x) => x.kind === "header");
  const hasRefs = labelled.some((x) => x.kind === "refs");

  const rules = [RULES];
  if (hasHeaders || intent.authorship) rules.push(AUTHORSHIP_RULE);
  else if (hasRefs) rules.push(REFERENCES_RULE);

  const context = labelled
    .map(({ chunk, kind }) => {
      const tag =
        kind === "header"
          ? " — INÍCIO DO DOCUMENTO (título, autores e instituição do próprio documento)"
          : kind === "refs"
          ? " — LISTA DE REFERÊNCIAS (obras de TERCEIROS citadas pelo documento; os nomes aqui NÃO são autores do documento)"
          : "";
      return `[Arquivo: ${chunk.fileName}${tag}]\n${chunk.text}`;
    })
    .join("\n\n---\n\n");

  const parts = [rules.join("\n")];

  if (mentioned.length > 0) {
    parts.push(
      `## MATERIAL CITADO NA PERGUNTA\n\nA pessoa se referiu especificamente a: ${mentioned.map((n) => `"${n}"`).join("; ")}.\nResponda com base nesse(s) material(is). Ignore trechos de outros arquivos, a menos que a pergunta peça comparação. Nunca atribua a esse material informações que estejam em trechos de outro arquivo.`
    );
  }

  if (overview) {
    parts.push(
      `## VISÃO GERAL DOS MATERIAIS\n\nA pessoa pediu uma visão geral. A disciplina tem ${overview.total} material(is) pronto(s) e abaixo vai o INÍCIO de ${overview.names.length} deles: ${overview.names.map((n) => `"${n}"`).join("; ")}. Responda citando CADA um desses materiais pelo nome do arquivo, com 1 ou 2 frases sobre o assunto dele, com base no trecho inicial. Não deixe nenhum de fora e não invente conteúdo além do que está nos trechos.${overview.total > overview.names.length ? ` Avise que há mais ${overview.total - overview.names.length} material(is) que não foram detalhados aqui.` : ""}`
    );
  }

  parts.push(
    intent.app
      ? buildAboutSection({ ...who, question: aboutQuestion })
      : buildAboutBrief(who)
  );

  if (downloadSection) parts.push(downloadSection);

  if (searched) {
    parts.push(
      hasMaterial
        ? `## TRECHOS DO MATERIAL DA DISCIPLINA

Base principal da resposta. Se não tiverem relação com a pergunta, ou cobrirem só parte dela, diga isso claramente.

${context}`
        : `## MATERIAL DA DISCIPLINA

O professor ainda não adicionou nenhum material na área de IA. Se a pergunta for sobre o conteúdo da disciplina, responda com esta mensagem: "${NO_CONTENT_NOTICE}"`
    );
  }

  parts.push("Responda no idioma da última pergunta (português do Brasil, a menos que ela esteja em outro idioma), mesmo que os trechos estejam em inglês.");

  return parts.join("\n\n---\n\n");
}

