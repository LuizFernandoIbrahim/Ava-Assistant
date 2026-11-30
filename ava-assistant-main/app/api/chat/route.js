import { embed, chat, chatStream, checkAIConfig } from "../../../lib/ai";
import { findMentionedDocuments } from "../../../lib/docMatch";
import { isAppQuestion, isOverviewQuestion, saysNoInfo, stripSelfCitation, sameFileName } from "../../../lib/liaInfo";
import { cleanQuestion, detectIntent, trimHistory, selectChunks, buildSystemPrompt, buildDownloadSection } from "../../../lib/promptParts";
import { chatStarted, chatFinished } from "../../../lib/aiActivity";
import { tryGenerateFromChat } from "../../../lib/chatGenerateFlow";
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

const MAX_OVERVIEW_DOCS = 8;

async function searchRelevantChunks(courseId, query, messages, intent, topK = 6) {
  if (intent.identity) return { chunks: [], mentioned: [], mentionedStrong: false, overview: null, searched: false };

  const hasDocs = await hasAnyDocuments(courseId);
  if (!hasDocs) return { chunks: [], mentioned: [], mentionedStrong: false, overview: null, searched: true };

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
          searched: true,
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

  if (mentionedIds.length === 0 || !strong) found = selectChunks(found);

  let headerChunks = [];
  if (intent.authorship || (strong && mentionedIds.length > 0)) {
    const headerDocIds = strong && mentionedIds.length > 0 ? mentionedIds : found.map((c) => c.documentId);
    const headers = await getDocumentHeaders(headerDocIds);
    const fileNameByDoc = new Map([...found.map((c) => [c.documentId, c.fileName]), ...docs.map((d) => [d.id, d.fileName])]);
    const present = new Set(found.map((c) => c.id));
    for (const [documentId, h] of headers) {
      if (!present.has(h.id)) {
        headerChunks.push({ id: h.id, documentId, text: h.text, fileName: fileNameByDoc.get(documentId), isHeader: true });
      } else {
        const c = found.find((x) => x.id === h.id);
        if (c) c.isHeader = true;
      }
    }
  }
  return { chunks: [...headerChunks, ...found], mentioned, mentionedStrong: strong && mentioned.length > 0, overview: null, searched: true };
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
  const cleaned = cleanQuestion(lastMessage);

  const recentHistory = messages.slice(-7, -1);
  if (recentHistory.length === 0 || looksSelfSufficient(lastMessage)) {
    return cleaned;
  }

  const lastOf = (role) => [...recentHistory].reverse().find((m) => m.role === role)?.content || "";
  const prevUser = lastOf("user");
  const prevAnswer = stripSelfCitation(lastOf("assistant"));
  const fallback = prevUser ? `${cleanQuestion(prevUser)} ${cleaned}`.slice(0, 400) : cleaned;

  const rewritePrompt = [
    {
      role: "system",
      content:
        "Você transforma a pergunta de um chat numa única pergunta de busca, objetiva e autossuficiente. Use o assunto da conversa recente SÓ quando a pergunta atual depender dele para fazer sentido (pronomes como \"ele\"/\"isso\", pergunta curta de acompanhamento). Se a pergunta atual já é clara, repita-a quase sem alteração. Responda APENAS com a pergunta, sem aspas e sem explicação.",
    },
    {
      role: "user",
      content: `Pergunta anterior: "${prevUser.slice(0, 300)}"\nInício da resposta anterior: "${prevAnswer.slice(0, 250)}"\nPergunta atual: "${lastMessage.slice(0, 400)}"\n\nPergunta de busca:`,
    },
  ];

  try {
    const rewritten = (await chat(rewritePrompt, { think: false, num_predict: 48 }))?.trim().replace(/^["“]|["”]$/g, "");
    return rewritten && rewritten.length >= 3 && rewritten.length <= 300 ? rewritten : fallback;
  } catch {
    return fallback;
  }
}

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
        const a = m.artifact;
        if (a && typeof a.id === "string" && a.id.length <= 60 && (a.kind === "RESUMO" || a.kind === "MAPA")) {
          out.artifact = { id: a.id, kind: a.kind, title: String(a.title || "").slice(0, 200) };
        }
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

  let generated = null;
  try {
    generated = await tryGenerateFromChat({ courseId, userSub, userName, role, messages });
  } catch (e) {
    console.error("Erro ao tratar pedido de material:", e);
    generated = { reply: "Não consegui iniciar a criação do material agora. Tente de novo em alguns instantes." };
  }
  if (generated) {
    emit({ type: "status", phase: "thinking" });
    emit({ type: "delta", text: generated.reply });
    const replyTs = new Date().toISOString();
    const { expiresAt } = await saveConversation(
      courseId,
      userSub,
      [...messages, { role: "assistant", content: generated.reply, ts: replyTs, ...(generated.artifact ? { artifact: generated.artifact } : {}) }],
      courseLabel
    );
    return { reply: generated.reply, expiresAt, replyTs, sources: [], artifact: generated.artifact, userTs: messages[messages.length - 1]?.ts };
  }

  const lastQuestion = messages[messages.length - 1]?.content || "";
  const previousQuestion = [...messages].slice(0, -1).reverse().find((m) => m.role === "user")?.content || "";
  const intent = detectIntent(lastQuestion, previousQuestion);

  const searchQuery = intent.identity ? lastQuestion : await buildSearchQuery(messages);
  const { chunks: relevantChunks, mentioned, mentionedStrong, overview, searched } = await searchRelevantChunks(
    courseId,
    searchQuery,
    messages,
    intent
  );
  const hasMaterial = relevantChunks.length > 0;

  let downloadSection = null;
  if (intent.download) {
    try {
      downloadSection = buildDownloadSection(await listStudentDownloadableNames(courseId), role);
    } catch (e) {
      console.error("Erro ao listar materiais liberados:", e);
    }
  }

  const systemWithContext = buildSystemPrompt({
    intent,
    who: { userName, role, courseName: courseLabel },
    aboutQuestion: `${lastQuestion} ${searchQuery}`,
    mentioned,
    overview,
    downloadSection,
    chunks: relevantChunks,
    searched,
  });

  const ollamaMessages = [
    { role: "system", content: systemWithContext },
    ...trimHistory(messages).map((msg) => ({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: msg.role === "assistant" ? stripSelfCitation(msg.content) : msg.content,
    })),
  ];

  const promptChars = ollamaMessages.reduce((n, m) => n + m.content.length, 0);
  console.log(
    `[prompt] ${promptChars} car. (~${Math.round(promptChars / 3.6)} tokens) | trechos: ${relevantChunks.length} | ` +
      `busca: "${searchQuery.slice(0, 80)}" | ` +
      Object.entries(intent).filter(([, v]) => v).map(([k]) => k).join(",")
  );

  emit({ type: "status", phase: "thinking" });
  let reply = await chatStream(ollamaMessages, {}, (evt) => {
    if (evt.type === "delta") emit(evt);
  });
  reply = stripSelfCitation(reply);
  if (!reply) reply = EMPTY_REPLY_NOTICE;
  const replyTs = new Date().toISOString();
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
    chatStarted();
    try {
      return Response.json(await generateReply(request, ctx, () => {}));
    } catch (error) {
      return Response.json({ reply: await failureReply(error, ctx) });
    } finally {
      chatFinished();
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
      chatStarted();
      try {
        const result = await generateReply(request, ctx, send);
        send({ type: "done", ...result });
      } catch (error) {
        send({ type: "done", reply: await failureReply(error, ctx) });
      } finally {
        chatFinished();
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
