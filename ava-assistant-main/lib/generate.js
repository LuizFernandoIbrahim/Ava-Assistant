import { prisma } from "./db.js";
import { getOrCreateCourse } from "./store.js";
import { chat } from "./ai.js";
import { yieldToChat } from "./aiActivity.js";
import { generateResumo, generateMapa, reconstructText } from "./summarize.js";

export const KINDS = ["RESUMO", "MAPA"];
export const KIND_LABEL = { RESUMO: "Resumo", MAPA: "Mapa mental" };
const MAX_DOCS = Number(process.env.GEN_MAX_DOCS) || 10;
const MAX_QUEUE = Number(process.env.GEN_MAX_QUEUE) || 20;
const DAILY_LIMIT_STUDENT = Number(process.env.GEN_DAILY_LIMIT) || 5;
const DAILY_LIMIT_INSTRUCTOR = Number(process.env.GEN_DAILY_LIMIT_INSTRUCTOR) || 30;
const TTL_DAYS = Number(process.env.GEN_TTL_DAYS) || 60;
const STUDENT_ANY_MATERIAL = String(process.env.GEN_STUDENT_ANY_MATERIAL || "false").toLowerCase() === "true";
const STALE_MS = 5 * 60 * 1000;
export const REUSED_STAGE = "reaproveitado";

const DAY_MS = 24 * 60 * 60 * 1000;

function stripExt(name) {
  return String(name || "").replace(/\.[A-Za-z0-9]{1,5}$/, "");
}

export function selectionKey(kind, documentIds) {
  return `${kind}:${[...new Set(documentIds)].sort().join(",")}`;
}

export function buildTitle(kind, docs) {
  const label = KIND_LABEL[kind] || "Material";
  return docs.length === 1 ? `${label} — ${stripExt(docs[0].fileName)}` : `${label} — ${docs.length} materiais`;
}

export async function listGeneratableDocuments(courseId, role) {
  const course = await getOrCreateCourse(courseId);
  const rows = await prisma.document.findMany({
    where: {
      courseId: course.id,
      status: "READY",
      ...(role === "INSTRUCTOR" || STUDENT_ANY_MATERIAL ? {} : { studentCanDownload: true }),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, fileName: true, fileType: true, createdAt: true, summary: { select: { id: true } } },
  });
  return rows.map((d) => ({ id: d.id, fileName: d.fileName, fileType: d.fileType, uploadedAt: d.createdAt, hasSummary: Boolean(d.summary) }));
}

export async function listReadyDocumentsOrdered(courseId) {
  const course = await getOrCreateCourse(courseId);
  return prisma.document.findMany({
    where: { courseId: course.id, status: "READY" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, fileName: true },
  });
}

function publicRow(r, position = null) {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    status: r.status,
    progress: r.progress,
    stage: r.stage === REUSED_STAGE ? null : r.stage,
    reused: r.stage === REUSED_STAGE,
    error: r.error,
    createdAt: r.createdAt,
    finishedAt: r.finishedAt,
    expiresAt: r.expiresAt,
    documentCount: Array.isArray(r.documentIds) ? r.documentIds.length : 0,
    position,
  };
}

export async function createGeneration({ courseId, userSub, userName, role, kind, documentIds }) {
  if (!KINDS.includes(kind)) return { ok: false, status: 400, error: "Tipo de material não disponível." };
  const ids = Array.isArray(documentIds) ? [...new Set(documentIds.filter((x) => typeof x === "string"))] : [];
  if (ids.length === 0) return { ok: false, status: 400, error: "Escolha pelo menos um material." };
  if (ids.length > MAX_DOCS) return { ok: false, status: 400, error: `Escolha no máximo ${MAX_DOCS} materiais por vez.` };

  const course = await getOrCreateCourse(courseId);
  const allowed = await listGeneratableDocuments(courseId, role);
  const byId = new Map(allowed.map((d) => [d.id, d]));
  const docs = ids.map((id) => byId.get(id));
  if (docs.some((d) => !d)) {
    return { ok: false, status: 403, error: "Um dos materiais escolhidos não está disponível para criar material." };
  }
  docs.sort((a, b) => new Date(a.uploadedAt) - new Date(b.uploadedAt) || a.fileName.localeCompare(b.fileName));

  const key = selectionKey(kind, ids);
  const title = buildTitle(kind, docs);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TTL_DAYS * DAY_MS);
  const base = { courseId: course.id, userSub, userName: userName || null, kind, title, documentIds: docs.map((d) => d.id), selectionKey: key, expiresAt };

  const ready = await prisma.generatedMaterial.findFirst({
    where: { courseId: course.id, selectionKey: key, status: "DONE", expiresAt: { gt: now } },
    orderBy: { finishedAt: "desc" },
    select: { result: true },
  });
  if (ready?.result) {
    const row = await prisma.generatedMaterial.create({
      data: { ...base, status: "DONE", progress: 100, stage: REUSED_STAGE, result: ready.result, finishedAt: now },
    });
    return { ok: true, item: publicRow(row) };
  }

  const mine = await prisma.generatedMaterial.count({
    where: { courseId: course.id, userSub, status: { in: ["QUEUED", "RUNNING"] } },
  });
  if (mine > 0) {
    return { ok: false, status: 429, error: "Você já tem um material sendo criado. Espere terminar para pedir outro." };
  }
  const last24h = await prisma.generatedMaterial.count({
    where: {
      userSub,
      createdAt: { gt: new Date(now.getTime() - DAY_MS) },
      status: { not: "FAILED" },
      OR: [{ stage: null }, { stage: { not: REUSED_STAGE } }],
    },
  });
  const limit = role === "INSTRUCTOR" ? DAILY_LIMIT_INSTRUCTOR : DAILY_LIMIT_STUDENT;
  if (last24h >= limit) {
    return { ok: false, status: 429, error: `Limite de ${limit} materiais por dia atingido. Tente de novo amanhã.` };
  }
  const waiting = await prisma.generatedMaterial.count({ where: { status: "QUEUED" } });
  if (waiting >= MAX_QUEUE) {
    return { ok: false, status: 503, error: "A fila de criação está cheia no momento. Tente novamente em alguns minutos." };
  }

  const row = await prisma.generatedMaterial.create({ data: { ...base, status: "QUEUED", stage: "Na fila" } });
  ensureWorker();
  return { ok: true, item: publicRow(row, waiting + 1) };
}

async function queuePositions() {
  const rows = await prisma.generatedMaterial.findMany({
    where: { status: { in: ["QUEUED", "RUNNING"] } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return new Map(rows.map((r, i) => [r.id, i + 1]));
}

export async function listGenerations(courseId, userSub) {
  const course = await getOrCreateCourse(courseId);
  const rows = await prisma.generatedMaterial.findMany({
    where: { courseId: course.id, userSub, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true, kind: true, title: true, status: true, progress: true, stage: true, error: true,
      createdAt: true, finishedAt: true, expiresAt: true, documentIds: true,
    },
  });
  if (rows.some((r) => r.status === "QUEUED" || r.status === "RUNNING")) ensureWorker();
  const positions = rows.some((r) => r.status === "QUEUED") ? await queuePositions() : new Map();
  return rows.map((r) => publicRow(r, r.status === "QUEUED" ? positions.get(r.id) ?? null : null));
}

export async function getGeneration(courseId, userSub, id) {
  const course = await getOrCreateCourse(courseId);
  const row = await prisma.generatedMaterial.findFirst({ where: { id, courseId: course.id, userSub } });
  if (!row) return null;
  return { ...publicRow(row), result: row.status === "DONE" ? row.result : null };
}

export async function deleteGeneration(courseId, userSub, id) {
  const course = await getOrCreateCourse(courseId);
  const { count } = await prisma.generatedMaterial.deleteMany({ where: { id, courseId: course.id, userSub } });
  return count > 0;
}

export async function deleteExpiredGenerations() {
  const { count } = await prisma.generatedMaterial.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return count;
}

const worker = (globalThis.__liaGenWorker ??= { running: false });

export function ensureWorker() {
  if (worker.running) return;
  worker.running = true;
  loop()
    .catch((e) => console.error("[gerar] erro no worker:", e))
    .finally(async () => {
      worker.running = false;
      try {
        if ((await prisma.generatedMaterial.count({ where: { status: "QUEUED" } })) > 0) ensureWorker();
      } catch {
      }
    });
}

async function loop() {
  for (;;) {
    await requeueStale();
    const job = await claimNext();
    if (!job) return;
    await runJob(job);
  }
}

async function requeueStale() {
  await prisma.generatedMaterial.updateMany({
    where: { status: "RUNNING", updatedAt: { lt: new Date(Date.now() - STALE_MS) } },
    data: { status: "QUEUED", stage: "Na fila", progress: 0 },
  });
}

async function claimNext() {
  const rows = await prisma.$queryRaw`
    UPDATE "GeneratedMaterial"
    SET "status" = 'RUNNING'::"GeneratedStatus", "stage" = 'Começando', "progress" = 0, "updatedAt" = NOW()
    WHERE "id" = (
      SELECT "id" FROM "GeneratedMaterial"
      WHERE "status" = 'QUEUED'::"GeneratedStatus"
      ORDER BY "createdAt" ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id"
  `;
  if (!rows.length) return null;
  return prisma.generatedMaterial.findUnique({ where: { id: rows[0].id }, include: { course: { select: { name: true } } } });
}

async function getDocumentText(documentId) {
  const rows = await prisma.$queryRaw`
    SELECT "text" FROM "Chunk"
    WHERE "documentId" = ${documentId}
    ORDER BY "position" ASC NULLS LAST, ctid ASC
  `;
  return reconstructText(rows.map((r) => r.text));
}

async function llm(messages, options) {
  await yieldToChat();
  return chat(messages, { think: false, ...options });
}

const SAFE_ERROR = /^(O material|Não consegui)/;

function friendlyError(error) {
  const msg = String(error?.message || "");
  if (SAFE_ERROR.test(msg)) return msg;
  if (msg.includes("ECONNREFUSED") || msg.includes("fetch failed")) return "Não foi possível conectar ao servidor de IA. Tente de novo mais tarde.";
  return "Ocorreu um erro ao criar o material. Tente novamente.";
}

async function runJob(job) {
  const t0 = Date.now();
  try {
    const wanted = Array.isArray(job.documentIds) ? job.documentIds : [];
    const found = await prisma.document.findMany({
      where: { id: { in: wanted }, courseId: job.courseId, status: "READY" },
      orderBy: { createdAt: "asc" },
      select: { id: true, fileName: true },
    });
    if (found.length === 0) throw new Error("O material escolhido não existe mais.");

    const onProgress = (stage, progress) =>
      prisma.generatedMaterial.update({ where: { id: job.id }, data: { stage, progress } });

    const cache = {
      getText: getDocumentText,
      getCached: (id) => prisma.documentSummary.findUnique({ where: { documentId: id }, select: { contentHash: true, summary: true } }),
      saveCached: (id, contentHash, summary) =>
        prisma.documentSummary.upsert({
          where: { documentId: id },
          create: { documentId: id, contentHash, summary },
          update: { contentHash, summary, mindmap: null },
        }),
      getMap: async (id, contentHash) => {
        const row = await prisma.documentSummary.findUnique({ where: { documentId: id }, select: { contentHash: true, mindmap: true } });
        return row && row.contentHash === contentHash ? row.mindmap : null;
      },
      saveMap: (id, contentHash, mindmap) =>
        prisma.documentSummary.updateMany({ where: { documentId: id, contentHash }, data: { mindmap } }),
      llm,
      onProgress,
    };
    const out =
      job.kind === "MAPA"
        ? await generateMapa({ title: job.title, docs: found, ...cache })
        : await generateResumo({ docs: found, ...cache });

    const result = {
      version: 1,
      kind: job.kind,
      title: job.title,
      courseName: job.course?.name || "",
      generatedAt: new Date().toISOString(),
      model: process.env.AI_CHAT_MODEL || "",
      missing: wanted.length - found.length,
      ...out,
    };
    await prisma.generatedMaterial.update({
      where: { id: job.id },
      data: { status: "DONE", progress: 100, stage: null, result, finishedAt: new Date() },
    });
    console.log(`[gerar] ${job.kind} pronto em ${Math.round((Date.now() - t0) / 1000)} s | materiais: ${found.length} | ${job.title}`);
  } catch (error) {
    console.error("[gerar] falhou:", error);
    try {
      await prisma.generatedMaterial.update({
        where: { id: job.id },
        data: { status: "FAILED", stage: null, error: friendlyError(error), finishedAt: new Date() },
      });
    } catch {
    }
  }
}
