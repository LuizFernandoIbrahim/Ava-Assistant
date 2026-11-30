import { embed, chat, chatStream, checkAIConfig } from "../../../lib/ai";
import { findMentionedDocuments } from "../../../lib/docMatch";
import { buildAboutSection, isAppQuestion, isOverviewQuestion, saysNoInfo, stripSelfCitation, sameFileName } from "../../../lib/liaInfo";
import { searchChunks, hasAnyDocuments, saveConversation, recordPrompt, listStudentDownloadableNames, getDocumentHeaders, listReadyDocumentNames } from "../../../lib/store";

function getCourseId(request) {
  return request.headers.get("x-ava-course-id") || "default";
}

function getCourseLabel(request) {
  return request.headers.get("x-ava-course-label") || undefined;
}

function getUserSub(request) {
  return request.headers.get("x-ava-user-sub") || "anonimo";
}

function getUserName(request) {
  return request.headers.get("x-ava-user-name") || undefined;
}

function getRole(request) {
  return request.headers.get("x-ava-role") || "STUDENT";
}

function looksLikeReferences(text) {
  const t = text || "";
  if (/\b(References|Referências|Referencias|Bibliografia|Bibliography)\b/.test(t) && /\[\d+\]/.test(t)) return true;
  const signals =
    (t.match(/\((?:19|20)\d{2}[a-z]?\)/g) || []).length +
    (t.match(/\bet al\b/gi) || []).length +
    (t.match(/\bdoi\b|https?:\/\/doi\.org/gi) || []).length +
    (t.match(/\bIn:\s|\bProceedings\b|\bSpringer\b|\bpp\.\s?\d/g) || []).length;
  return signals >= 4;
}

const MAX_OVERVIEW_DOCS = 8;

async function searchRelevantChunks(courseId, query, messages, topK = 6) {
  const hasDocs = await hasAnyDocuments(courseId);
  if (!hasDocs) return { chunks: [], mentioned: [], mentionedStrong: false, overview: null };

  const lastUser = messages[messages.length - 1]?.content || "";

  if (isOverviewQuestion(lastUser)) {
    const all = await listReadyDocumentNames(courseId);
    const shown = all.slice(0, MAX_OVERVIEW_DOCS);
    const citedByName = findMentionedDocuments([lastUser], all).ids.length > 0;
    if (shown.length > 0 && !citedByName) {
      const headers = await getDocumentHeaders(shown.map((d) => d.id));
      const chunks = shown
        .filter((d) => headers.has(d.id))
        .map((d) => ({ id: headers.get(d.id).id, documentId: d.id, text: headers.get(d.id).text, fileName: d.fileName, isHeader: true }));
      if (chunks.length > 0) {
        return {
          chunks,
          mentioned: [],
          mentionedStrong: false,
          overview: { names: chunks.map((c) => c.fileName), total: all.length },
        };
      }
    }
  }

  const queryEmbedding = await embed(query);

  const previousUser = messages
    .slice(0, -1)
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .reverse()
    .slice(0, 3);
  const docs = await listReadyDocumentNames(courseId);
  const texts = looksSelfSufficient(lastUser) ? [lastUser, query] : [lastUser, query, ...previousUser];
  const { ids: mentionedIds, strong } = findMentionedDocuments(texts, docs);
  const mentioned = docs.filter((d) => mentionedIds.includes(d.id)).map((d) => d.fileName);

  let found;
  if (mentionedIds.length === 0) {
    found = await searchChunks(courseId, queryEmbedding, topK);
  } else if (strong) {
    found = await searchChunks(courseId, queryEmbedding, topK, mentionedIds);
  } else {
    const own = await searchChunks(courseId, queryEmbedding, 4, mentionedIds);
    const general = await searchChunks(courseId, queryEmbedding, 3);
    const seen = new Set(own.map((c) => c.id));
    found = [...own, ...general.filter((c) => !seen.has(c.id))];
  }

  const headers = await getDocumentHeaders(found.map((c) => c.documentId));
  const fileNameByDoc = new Map(found.map((c) => [c.documentId, c.fileName]));
  const present = new Set(found.map((c) => c.id));
  const headerChunks = [];
  for (const [documentId, h] of headers) {
    if (!present.has(h.id)) {
      headerChunks.push({ id: h.id, documentId, text: h.text, fileName: fileNameByDoc.get(documentId), isHeader: true });
    } else {
      const c = found.find((x) => x.id === h.id);
      if (c) c.isHeader = true;
    }
  }
  return { chunks: [...headerChunks, ...found], mentioned, mentionedStrong: strong && mentioned.length > 0, overview: null };
}

const REFERENTIAL_WORDS = [
  "ele", "ela", "eles", "elas", "isso", "isto", "aquilo",
  "essa", "esse", "essas", "esses", "disso", "disto", "nele", "nela", "dele", "dela",
];

function looksSelfSufficient(text) {
  const words = text.trim().split(/\s+/);
  if (words.length < 6) return false;
  const lower = text.toLowerCase();
  return !REFERENTIAL_WORDS.some((w) => new RegExp(`\\b${w}\\b`).test(lower));
}

async function buildSearchQuery(messages) {
  const lastMessage = messages[messages.length - 1]?.content || "";

  const recentHistory = messages.slice(-7, -1);
  if (recentHistory.length === 0 || looksSelfSufficient(lastMessage)) {
    return lastMessage;
  }

  const historyText = recentHistory
    .map((m) => `${m.role === "user" ? "Aluno" : "LIA"}: ${m.content}`)
    .join("\n");

  const rewritePrompt = [
    {
      role: "system",
      content:
        "Você reformula a pergunta de um chat numa única pergunta de busca, objetiva e autossuficiente. Incorpore o assunto da conversa recente SÓ quando a pergunta atual depender dele pra fazer sentido sozinha (pronomes como \"ele\"/\"isso\", perguntas curtas de acompanhamento). Se a pergunta atual já é clara e autossuficiente, repita ela quase sem alteração — nunca puxe assunto de mensagens antigas que não tem relação com a pergunta atual. Responda APENAS com a pergunta reformulada, sem aspas, sem explicação.",
    },
    {
      role: "user",
      content: `Histórico recente:\n${historyText}\n\nPergunta atual: "${lastMessage}"\n\nPergunta reformulada:`,
    },
  ];

  try {
    const rewritten = await chat(rewritePrompt, { num_predict: 60 });
    return rewritten?.trim() || lastMessage;
  } catch {
    return lastMessage;
  }
}

const BASE_SYSTEM_PROMPT = `Você é a LIA, assistente virtual da Univassouras. Ajude alunos e professores de forma simpática, clara e direta — como uma atendente humana experiente.

REGRAS IMPORTANTES:
- Priorize sempre o material da disciplina como fonte principal da resposta. Pode explicar e reformular esse conteúdo com suas próprias palavras — não precisa citar literalmente.
- Pode complementar a explicação com conhecimento geral seu sobre o assunto, quando isso ajudar o entendimento — mas SEMPRE deixando claro o que vem do material da disciplina e o que é conhecimento complementar seu (ex: "o material não detalha isso, mas de forma geral..."). Nunca misture os dois sem essa distinção.
- Nunca invente fatos específicos (nomes, eventos, datas, números, afirmações institucionais) atribuindo-os ao material da disciplina quando eles não estão lá. Se não tiver certeza de uma informação complementar, prefira omitir a arriscar errar.
- Se não souber, encaminhe para o suporte correto
- Use linguagem natural e acolhedora, sem ser formal demais
- Respostas objetivas — sem enrolação
- AUTORIA: os autores de um documento são SOMENTE os nomes que aparecem no trecho marcado "INÍCIO DO DOCUMENTO" (logo abaixo do título). Nomes dentro de trechos marcados "LISTA DE REFERÊNCIAS" (ou no formato "Sobrenome AB (2025) Título...") são autores de OUTRAS obras citadas — nunca diga que são autores do documento, nem que o documento foi escrito para o evento/ano de uma obra citada. Não atribua cargo (estudante, professor...) nem instituição a ninguém se o texto não disser isso explicitamente. Se o início do documento não estiver disponível, diga que não consegue confirmar os autores em vez de adivinhar.
- IDIOMA: responda SEMPRE no mesmo idioma da última pergunta da pessoa (por padrão, português do Brasil). Isso vale mesmo quando os trechos do material estiverem em outro idioma, como inglês: nesse caso, explique o conteúdo em português. Se citar um trecho em outro idioma, traduza e avise que é uma tradução. Só mantenha em outro idioma termos técnicos, nomes próprios e títulos de obras.`;

function buildDownloadSection(released, role) {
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

const NO_CONTENT_NOTICE =
  "O professor da disciplina ainda não adicionou nenhum material na área de IA (isso é diferente dos arquivos que já estão na disciplina no AVA). Peça a ele para enviar o conteúdo por lá — assim que fizer isso, eu já consigo te ajudar.";

function cleanMessages(raw, nowIso) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
    .map((m, i, arr) => {
      const isLast = i === arr.length - 1;
      const ts = isLast && m.role === "user" ? nowIso : validIso(m.ts);
      const out = { role: m.role, content: m.content };
      if (ts) out.ts = ts;
      if (m.role === "assistant") {
        if (Array.isArray(m.sources)) out.sources = m.sources.filter((s) => typeof s === "string").slice(0, 5).map((s) => s.slice(0, 200));
        if (m.feedback === "up" || m.feedback === "down") out.feedback = m.feedback;
      }
      return out;
    });
}

function validIso(value) {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

const SOURCE_MAX_DISTANCE = Number(process.env.AI_SOURCE_MAX_DISTANCE) || 0.6;
const SOURCE_BAND = 0.08;
const MAX_SOURCES = 3;

function pickSources(chunks, mentioned, label = "pergunta") {
  const scored = chunks
    .filter((c) => Number.isFinite(c.distance))
    .sort((a, b) => a.distance - b.distance);
  console.log(
    `[fontes] distâncias (${label}):`,
    scored.map((c) => `${c.distance.toFixed(3)} ${c.fileName}`).join(" | ") || "(nenhuma)"
  );
  const names = [];
  const add = (name) => {
    if (name && !names.some((n) => sameFileName(n, name))) names.push(name);
  };
  mentioned.forEach(add);
  if (scored.length > 0 && scored[0].distance <= SOURCE_MAX_DISTANCE) {
    const limit = Math.min(SOURCE_MAX_DISTANCE, scored[0].distance + SOURCE_BAND);
    for (const c of scored) {
      if (c.distance <= limit) add(c.fileName);
    }
  }
  return names.slice(0, MAX_SOURCES);
}

async function generateReply(request, ctx, emit) {
  const { courseId, courseLabel, userSub } = ctx;
  let messages = [];

  checkAIConfig();
  emit({ type: "status", phase: "reading" });
  const userName = getUserName(request);
  const role = getRole(request);

  const body = await request.json();
  messages = cleanMessages(body.messages, new Date().toISOString());
  ctx.messages = messages;

  await recordPrompt(courseId, userSub, userName, role);

  await saveConversation(courseId, userSub, messages, courseLabel);

  const searchQuery = await buildSearchQuery(messages);
  const { chunks: relevantChunks, mentioned, mentionedStrong, overview } = await searchRelevantChunks(courseId, searchQuery, messages);

  const hasMaterial = relevantChunks.length > 0;
  const context = relevantChunks
    .map((chunk) => {
      const role = chunk.isHeader
        ? " — INÍCIO DO DOCUMENTO (título, autores e instituição do próprio documento)"
        : looksLikeReferences(chunk.text)
        ? " — LISTA DE REFERÊNCIAS (obras de TERCEIROS citadas pelo documento; os nomes aqui NÃO são autores do documento)"
        : "";
      return `[Arquivo: ${chunk.fileName}${role}]\n${chunk.text}`;
    })
    .join("\n\n---\n\n");
  let downloadSection = "";
  try {
    downloadSection = buildDownloadSection(await listStudentDownloadableNames(courseId), role);
  } catch (e) {
    console.error("Erro ao listar materiais liberados:", e);
  }

  const mentionedSection =
    mentioned.length > 0
      ? `\n\n---\n\n## MATERIAL CITADO NA PERGUNTA\n\nA pessoa se referiu especificamente a: ${mentioned.map((n) => `"${n}"`).join("; ")}.\nResponda com base nesse(s) material(is). Ignore trechos de outros arquivos, a menos que a pergunta peça comparação. Nunca atribua a esse material informações que estejam em trechos de outro arquivo.`
      : "";

  const materialSection = hasMaterial
    ? `## TRECHOS RELEVANTES DO MATERIAL DA DISCIPLINA

Use as informações abaixo como base principal da resposta às perguntas sobre o conteúdo da disciplina. Pode explicar
com suas próprias palavras e complementar com conhecimento geral quando
fizer sentido, desde que deixe claro o que vem do material e o que é
complementar. Se os trechos não tiverem relação com a pergunta, ou
cobrirem só parte dela, diga isso claramente. Perguntas sobre a própria LIA, o aplicativo ou a pessoa que conversa
são respondidas pela seção "SOBRE VOCÊ (LIA) E O APLICATIVO", nunca por estes trechos.

${context}`
    : `## MATERIAL DA DISCIPLINA

O professor ainda não adicionou nenhum material na área de IA. Se a pergunta for sobre o conteúdo da disciplina, responda com esta mensagem: "${NO_CONTENT_NOTICE}"
Perguntas sobre a própria LIA, o aplicativo ou a pessoa que conversa podem ser respondidas normalmente com a seção "SOBRE VOCÊ (LIA) E O APLICATIVO".`;

  const aboutSection = buildAboutSection({
    userName,
    role,
    courseName: courseLabel,
    question: `${messages[messages.length - 1]?.content || ""} ${searchQuery}`,
  });

  const overviewSection = overview
    ? `\n\n---\n\n## VISÃO GERAL DOS MATERIAIS\n\nA pessoa pediu uma visão geral. A disciplina tem ${overview.total} material(is) pronto(s) e abaixo vai o INÍCIO de ${overview.names.length} deles: ${overview.names.map((n) => `"${n}"`).join("; ")}. Responda citando CADA um desses materiais pelo nome do arquivo, com 1 ou 2 frases sobre o assunto dele, com base no trecho inicial. Não deixe nenhum de fora e não invente conteúdo além do que está nos trechos.${overview.total > overview.names.length ? ` Avise que há mais ${overview.total - overview.names.length} material(is) que não foram detalhados aqui.` : ""}`
    : "";

  const systemWithContext = `${BASE_SYSTEM_PROMPT}${mentionedSection}${overviewSection}

---

${aboutSection}

---

${downloadSection}

---

${materialSection}

---

LEMBRETE FINAL: escreva a resposta no idioma da última pergunta da pessoa (português do Brasil, a menos que ela tenha escrito em outro idioma), mesmo que os trechos acima estejam em inglês.`;

  const ollamaMessages = [
    { role: "system", content: systemWithContext },
    ...messages.map((msg) => ({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: msg.role === "assistant" ? stripSelfCitation(msg.content) : msg.content,
    })),
  ];

  emit({ type: "status", phase: "thinking" });
  let reply = await chatStream(ollamaMessages, {}, (evt) => {
    if (evt.type === "delta") emit(evt);
  });
  reply = stripSelfCitation(reply);
  if (!reply) reply = EMPTY_REPLY_NOTICE;
  const replyTs = new Date().toISOString();
  const lastQuestion = messages[messages.length - 1]?.content || "";
  const aboutApp = !mentionedStrong && isAppQuestion(lastQuestion);
  let sources = [];
  if (hasMaterial && !aboutApp && !saysNoInfo(reply)) {
    sources = overview
      ? overview.names
      : await sourcesForAnswer(courseId, reply, relevantChunks, mentionedStrong ? mentioned : []);
  }

  const { expiresAt } = await saveConversation(
    courseId,
    userSub,
    [...messages, { role: "assistant", content: reply, ts: replyTs, ...(sources.length ? { sources } : {}) }],
    courseLabel
  );

  return { reply, expiresAt, replyTs, sources, userTs: messages[messages.length - 1]?.ts };
}

async function failureReply(error, ctx) {
  console.error("Erro:", error);
  const { courseId, courseLabel, userSub, messages } = ctx;

  const friendly =
    error.message?.includes("ECONNREFUSED") || error.message?.includes("fetch failed")
      ? "Não foi possível conectar ao servidor de IA. Verifique se ele está disponível."
      : error.message?.includes("503")
      ? "O serviço está com alta demanda no momento. Tente novamente em alguns instantes."
      : "Ocorreu um erro inesperado. Tente novamente.";

  try {
    if (Array.isArray(messages) && messages.length > 0) {
      await saveConversation(
        courseId,
        userSub,
        [...messages, { role: "assistant", content: friendly, ts: new Date().toISOString() }],
        courseLabel
      );
    }
  } catch (saveError) {
    console.error("Erro ao salvar aviso de falha:", saveError);
  }

  return friendly;
}

const EMPTY_REPLY_NOTICE = "Não consegui montar uma resposta agora. Tente reformular a pergunta.";

async function sourcesForAnswer(courseId, reply, contextChunks, mentioned) {
  const inContext = new Set(contextChunks.map((c) => c.documentId).filter(Boolean));
  try {
    const answerEmbedding = await embed(reply.slice(0, 2000));
    const found = (await searchChunks(courseId, answerEmbedding, 8)).filter((c) => inContext.has(c.documentId));
    return pickSources(found, mentioned, "resposta");
  } catch (e) {
    console.error("Erro ao confirmar fontes pela resposta:", e);
    return pickSources(contextChunks, mentioned);
  }
}

export async function POST(request) {
  const ctx = {
    courseId: getCourseId(request),
    courseLabel: getCourseLabel(request),
    userSub: getUserSub(request),
    messages: [],
  };

  if (request.headers.get("x-lia-stream") !== "1") {
    try {
      return Response.json(await generateReply(request, ctx, () => {}));
    } catch (error) {
      return Response.json({ reply: await failureReply(error, ctx) });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {
        }
      };
      try {
        const result = await generateReply(request, ctx, send);
        send({ type: "done", ...result });
      } catch (error) {
        send({ type: "done", reply: await failureReply(error, ctx) });
      }
      try {
        controller.close();
      } catch {
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
