import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";

const DEFAULT_INSTITUTION_NAME = "Instituição padrão (pré-LTI)";
const CONVERSATION_TTL_DAYS = 150;

export async function getOrCreateCourse(courseId, courseLabel) {
  const ltiContextId = courseId || "default";

  let institution = await prisma.institution.findFirst({
    where: { name: DEFAULT_INSTITUTION_NAME },
  });
  if (!institution) {
    institution = await prisma.institution.create({
      data: { name: DEFAULT_INSTITUTION_NAME },
    });
  }

  let course = await prisma.course.findUnique({
    where: { institutionId_ltiContextId: { institutionId: institution.id, ltiContextId } },
  });
  if (!course) {
    course = await prisma.course.create({
      data: { institutionId: institution.id, ltiContextId, name: courseLabel || ltiContextId },
    });
  } else if (courseLabel && course.name !== courseLabel) {
    course = await prisma.course.update({ where: { id: course.id }, data: { name: courseLabel } });
  }

  return course;
}

const PROCESSING_TIMEOUT_MS = 20 * 60 * 1000;

export async function listDocuments(courseId) {
  const course = await getOrCreateCourse(courseId);

  const documents = await prisma.document.findMany({
    where: { courseId: course.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, fileName: true, fileType: true, uploadedBy: true, createdAt: true,
      status: true, studentCanDownload: true,
      _count: { select: { chunks: true } },
    },
  });
  const withFile = await prisma.$queryRaw`
    SELECT "id" FROM "Document" WHERE "courseId" = ${course.id} AND "fileData" IS NOT NULL
  `;
  const hasFile = new Set(withFile.map((r) => r.id));

  return documents.map((d) => ({
    id: d.id,
    fileName: d.fileName,
    fileType: d.fileType,
    uploadedBy: d.uploadedBy,
    uploadedAt: d.createdAt,
    chunkCount: d._count.chunks,
    status: d.status === "PROCESSING" && Date.now() - new Date(d.createdAt).getTime() > PROCESSING_TIMEOUT_MS ? "FAILED" : d.status,
    studentCanDownload: d.studentCanDownload,
    hasFile: hasFile.has(d.id),
  }));
}

export async function listStudentDownloadableNames(courseId) {
  const course = await getOrCreateCourse(courseId);
  const rows = await prisma.$queryRaw`
    SELECT "fileName" FROM "Document"
    WHERE "courseId" = ${course.id} AND "studentCanDownload" = true
      AND "fileData" IS NOT NULL AND "status" = 'READY'
    ORDER BY "createdAt" DESC
  `;
  return rows.map((r) => r.fileName);
}

export const MAX_FILE_BASENAME = 150;

export async function renameDocument(courseId, documentId, newName) {
  const course = await getOrCreateCourse(courseId);
  const doc = await prisma.document.findFirst({
    where: { id: documentId, courseId: course.id },
    select: { id: true, fileName: true },
  });
  if (!doc) return { ok: false, status: 404, error: "Documento não encontrado." };

  const extMatch = doc.fileName.match(/\.[A-Za-z0-9]{1,5}$/);
  const ext = extMatch ? extMatch[0] : "";

  let base = String(newName ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .trim();
  if (ext && base.toLowerCase().endsWith(ext.toLowerCase())) base = base.slice(0, -ext.length).trim();

  if (!base) return { ok: false, status: 400, error: "Digite um nome para o material." };
  if (base.length > MAX_FILE_BASENAME) {
    return { ok: false, status: 400, error: `O nome pode ter no máximo ${MAX_FILE_BASENAME} caracteres.` };
  }

  const fileName = base + ext;
  if (fileName === doc.fileName) return { ok: true, fileName };

  const clash = await prisma.document.findFirst({
    where: {
      courseId: course.id,
      id: { not: doc.id },
      fileName: { equals: fileName, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (clash) return { ok: false, status: 409, error: "Já existe um material com esse nome nesta disciplina." };

  await prisma.document.update({ where: { id: doc.id }, data: { fileName } });
  return { ok: true, fileName };
}

export async function setDocumentStudentAccess(courseId, documentId, allowed) {
  const course = await getOrCreateCourse(courseId);
  const result = await prisma.document.updateMany({
    where: { id: documentId, courseId: course.id },
    data: { studentCanDownload: Boolean(allowed) },
  });
  return result.count > 0;
}

export async function getDocumentFile(courseId, documentId) {
  const course = await getOrCreateCourse(courseId);
  const doc = await prisma.document.findFirst({
    where: { id: documentId, courseId: course.id },
    select: { fileName: true, fileType: true, fileData: true, studentCanDownload: true },
  });
  if (!doc || !doc.fileData) return null;
  return doc;
}

export async function createPendingDocument(courseId, { fileName, fileType, uploadedBy, fileData }) {
  const course = await getOrCreateCourse(courseId);
  const document = await prisma.document.create({
    data: {
      courseId: course.id,
      fileName,
      fileType,
      uploadedBy: uploadedBy || "desconhecido",
      storageUrl: "",
      fileData: fileData || null,
      status: "PROCESSING",
    },
  });
  return document.id;
}

export async function completeDocument(courseId, documentId, chunks) {
  const course = await getOrCreateCourse(courseId);
  try {
    for (const [position, chunk] of chunks.entries()) {
      const vectorLiteral = `[${chunk.embedding.join(",")}]`;
      await prisma.$executeRaw`
        INSERT INTO "Chunk" ("id", "documentId", "courseId", "text", "position", "embedding")
        VALUES (${randomUUID()}, ${documentId}, ${course.id}, ${chunk.text}, ${position}, ${vectorLiteral}::vector)
      `;
    }
    await prisma.document.update({ where: { id: documentId }, data: { status: "READY" } });
  } catch (err) {
    await failDocument(documentId);
    throw err;
  }
}

export async function failDocument(documentId) {
  try {
    await prisma.chunk.deleteMany({ where: { documentId } });
    await prisma.document.update({ where: { id: documentId }, data: { status: "FAILED" } });
  } catch (err) {
    console.error("Erro ao marcar material como falho:", err);
  }
}

export async function addDocument(courseId, { fileName, fileType, uploadedBy, chunks, fileData }) {
  const documentId = await createPendingDocument(courseId, { fileName, fileType, uploadedBy, fileData });
  await completeDocument(courseId, documentId, chunks);
  return documentId;
}

export async function deleteDocument(courseId, documentId) {
  const course = await getOrCreateCourse(courseId);
  const result = await prisma.document.deleteMany({
    where: { id: documentId, courseId: course.id },
  });
  return result.count > 0;
}

export async function hasAnyDocuments(courseId) {
  const course = await getOrCreateCourse(courseId);
  const count = await prisma.document.count({ where: { courseId: course.id, status: "READY" } });
  return count > 0;
}

export async function listReadyDocumentNames(courseId) {
  const course = await getOrCreateCourse(courseId);
  return prisma.document.findMany({
    where: { courseId: course.id, status: "READY" },
    select: { id: true, fileName: true },
  });
}

export async function searchChunks(courseId, queryEmbedding, topK = 5, documentIds = null) {
  const course = await getOrCreateCourse(courseId);
  const vectorLiteral = `[${queryEmbedding.join(",")}]`;
  const onlyDocs =
    documentIds && documentIds.length > 0
      ? Prisma.sql`AND "Chunk"."documentId" IN (${Prisma.join(documentIds)})`
      : Prisma.empty;

  const rows = await prisma.$queryRaw`
    SELECT "Chunk"."id", "Chunk"."documentId", "Chunk"."text", "Document"."fileName",
           ("Chunk".embedding <=> ${vectorLiteral}::vector) AS distance
    FROM "Chunk"
    JOIN "Document" ON "Document"."id" = "Chunk"."documentId"
    WHERE "Chunk"."courseId" = ${course.id}
    ${onlyDocs}
    ORDER BY "Chunk".embedding <=> ${vectorLiteral}::vector
    LIMIT ${topK}
  `;

  return rows.map((r) => ({ id: r.id, documentId: r.documentId, text: r.text, fileName: r.fileName, distance: Number(r.distance) }));
}

export async function getDocumentHeaders(documentIds) {
  const ids = [...new Set(documentIds)];
  if (ids.length === 0) return new Map();
  const rows = await prisma.$queryRaw`
    SELECT DISTINCT ON ("documentId") "id", "documentId", "text"
    FROM "Chunk"
    WHERE "documentId" IN (${Prisma.join(ids)})
    ORDER BY "documentId", "position" ASC NULLS LAST, ctid ASC
  `;
  return new Map(rows.map((r) => [r.documentId, { id: r.id, text: r.text }]));
}

export async function getConversation(courseId, userSub, courseLabel) {
  const course = await getOrCreateCourse(courseId, courseLabel);
  const convo = await prisma.conversation.findUnique({
    where: { courseId_userSub: { courseId: course.id, userSub } },
  });

  if (!convo) return { messages: [], expiresAt: null };

  if (convo.expiresAt < new Date()) {
    await prisma.conversation.delete({ where: { id: convo.id } });
    return { messages: [], expiresAt: null };
  }

  return { messages: convo.messages, expiresAt: convo.expiresAt };
}

export async function deleteConversation(courseId, userSub) {
  const course = await getOrCreateCourse(courseId);
  const result = await prisma.conversation.deleteMany({
    where: { courseId: course.id, userSub },
  });
  return result.count > 0;
}

export async function saveConversation(courseId, userSub, messages, courseLabel) {
  const course = await getOrCreateCourse(courseId, courseLabel);

  const existing = await prisma.conversation.findUnique({
    where: { courseId_userSub: { courseId: course.id, userSub } },
  });

  const expiresAt =
    existing && existing.expiresAt > new Date()
      ? existing.expiresAt
      : new Date(Date.now() + CONVERSATION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.conversation.upsert({
    where: { courseId_userSub: { courseId: course.id, userSub } },
    create: { courseId: course.id, userSub, messages, expiresAt },
    update: { messages, expiresAt },
  });

  return { expiresAt };
}

export async function listConversationsForUser(userSub) {
  const conversations = await prisma.conversation.findMany({
    where: { userSub, expiresAt: { gt: new Date() } },
    include: { course: { select: { ltiContextId: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return conversations.map((c) => {
    const messages = c.messages;
    const lastMessage = Array.isArray(messages) && messages.length > 0 ? messages[messages.length - 1] : null;
    return {
      courseId: c.course.ltiContextId,
      courseName: c.course.name,
      expiresAt: c.expiresAt,
      messageCount: Array.isArray(messages) ? messages.length : 0,
      lastMessagePreview: lastMessage ? String(lastMessage.content).slice(0, 120) : null,
    };
  });
}

export async function deleteExpiredConversations() {
  const result = await prisma.conversation.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  return result.count;
}

export async function recordPrompt(courseId, userSub, userName, role) {
  const course = await getOrCreateCourse(courseId);
  await prisma.usageStat.upsert({
    where: { courseId_userSub: { courseId: course.id, userSub } },
    create: { courseId: course.id, userSub, userName, role, promptCount: 1, accessCount: 0 },
    update: {
      promptCount: { increment: 1 },
      lastActiveAt: new Date(),
      ...(userName ? { userName } : {}),
    },
  });
}

export async function recordAccess(courseId, userSub, userName, role) {
  const course = await getOrCreateCourse(courseId);
  await prisma.usageStat.upsert({
    where: { courseId_userSub: { courseId: course.id, userSub } },
    create: { courseId: course.id, userSub, userName, role, promptCount: 0, accessCount: 1 },
    update: {
      accessCount: { increment: 1 },
      lastActiveAt: new Date(),
      ...(userName ? { userName } : {}),
    },
  });
}

export async function getUsageStats(courseId) {
  const course = await getOrCreateCourse(courseId);
  const rows = await prisma.usageStat.findMany({
    where: { courseId: course.id },
    orderBy: { lastActiveAt: "desc" },
  });

  return rows.map((r) => ({
    userSub: r.userSub,
    userName: r.userName || "Usuário sem nome",
    role: r.role,
    promptCount: r.promptCount,
    accessCount: r.accessCount,
    lastActiveAt: r.lastActiveAt,
  }));
}

export async function setResponseFeedback(courseId, userSub, messageTs, rating) {
  const course = await getOrCreateCourse(courseId);
  const convo = await prisma.conversation.findUnique({
    where: { courseId_userSub: { courseId: course.id, userSub } },
  });
  const messages = Array.isArray(convo?.messages) ? convo.messages : [];
  const index = messages.findIndex((m) => m && m.role === "assistant" && m.ts === messageTs);
  if (index === -1) return false;

  const value = rating === "up" ? 1 : rating === "down" ? -1 : 0;
  const key = { courseId_userSub_messageTs: { courseId: course.id, userSub, messageTs } };
  if (value === 0) {
    await prisma.responseFeedback.deleteMany({ where: { courseId: course.id, userSub, messageTs } });
  } else {
    await prisma.responseFeedback.upsert({
      where: key,
      create: { courseId: course.id, userSub, messageTs, rating: value },
      update: { rating: value },
    });
  }

  const updated = messages.map((m, i) => {
    if (i !== index) return m;
    const next = { ...m };
    delete next.feedback;
    return value === 0 ? next : { ...next, feedback: rating };
  });
  await prisma.conversation.update({ where: { id: convo.id }, data: { messages: updated } });
  return true;
}

export async function getFeedbackTotals(courseId) {
  const course = await getOrCreateCourse(courseId);
  const rows = await prisma.$queryRaw`
    SELECT f."rating" AS rating, COUNT(*)::int AS total
    FROM "ResponseFeedback" f
    JOIN "UsageStat" u ON u."courseId" = f."courseId" AND u."userSub" = f."userSub"
    WHERE f."courseId" = ${course.id} AND u."role" = 'STUDENT'
    GROUP BY f."rating"
  `;
  const up = rows.find((r) => r.rating === 1)?.total ?? 0;
  const down = rows.find((r) => r.rating === -1)?.total ?? 0;
  return { up, down };
}

export async function getCourseName(courseId) {
  const course = await getOrCreateCourse(courseId);
  return course.name;
}

export async function listDownloadableDocuments(courseId) {
  const course = await getOrCreateCourse(courseId);
  const rows = await prisma.$queryRaw`
    SELECT "id", "fileName", octet_length("fileData") AS size
    FROM "Document"
    WHERE "courseId" = ${course.id} AND "studentCanDownload" = true AND "fileData" IS NOT NULL
    ORDER BY "createdAt" ASC
  `;
  return rows.map((r) => ({ id: r.id, fileName: r.fileName, size: Number(r.size) }));
}

export async function getDocumentBytes(courseId, documentId) {
  const doc = await getDocumentFile(courseId, documentId);
  return doc ? doc.fileData : null;
}

export const DEFAULT_PREFERENCES = { fontScale: 1, narration: false, vlibras: false };
const FONT_SCALES = [1, 1.2, 1.4];

export async function getUserPreferences(userSub) {
  const row = await prisma.userPreference.findUnique({ where: { userSub } });
  if (!row) return { ...DEFAULT_PREFERENCES, saved: false };
  return {
    fontScale: FONT_SCALES.includes(row.fontScale) ? row.fontScale : 1,
    narration: row.narration,
    vlibras: row.vlibras,
    saved: true,
  };
}

export async function setUserPreferences(userSub, input) {
  if (
    !input ||
    !FONT_SCALES.includes(input.fontScale) ||
    typeof input.narration !== "boolean" ||
    typeof input.vlibras !== "boolean"
  ) {
    return null;
  }
  const data = { fontScale: input.fontScale, narration: input.narration, vlibras: input.vlibras };
  await prisma.userPreference.upsert({
    where: { userSub },
    create: { userSub, ...data },
    update: data,
  });
  return { ...data, saved: true };
}
