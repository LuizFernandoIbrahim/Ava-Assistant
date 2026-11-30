import { extractText, supportedExtension } from "../../../lib/extractText";
import { chunkText } from "../../../lib/chunkText";
import { embed, checkAIConfig } from "../../../lib/ai";
import { listDocuments, createPendingDocument, completeDocument, failDocument, deleteDocument, setDocumentStudentAccess, renameDocument } from "../../../lib/store";

function getCourseId(request) {
  const headerCourse = request.headers.get("x-ava-course-id");
  const { searchParams } = new URL(request.url);
  return headerCourse || searchParams.get("courseId") || "default";
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

export async function GET(request) {
  const courseId = getCourseId(request);
  const documents = await listDocuments(courseId);
  return Response.json({ documents });
}

export async function POST(request) {
  try {
    checkAIConfig();
    const courseId = getCourseId(request);

    const formData = await request.formData();
    const files = formData.getAll("files");
    const uploadedBy = formData.get("uploadedBy")?.toString() || null;

    if (!files || files.length === 0) {
      return Response.json({ error: "Nenhum arquivo enviado." }, { status: 400 });
    }

    const results = [];

    const queue = [];
    for (const file of files) {
      const fileName = file.name;

      if (!supportedExtension(fileName)) {
        results.push({ fileName, ok: false, error: "Tipo de arquivo não suportado (use PDF, .docx, .pptx ou imagem .jpg/.png)." });
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        results.push({ fileName, ok: false, error: "Arquivo maior que 25MB." });
        continue;
      }

      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const fileType = supportedExtension(fileName);
        const documentId = await createPendingDocument(courseId, { fileName, fileType, uploadedBy, fileData: buffer });
        queue.push({ fileName, buffer, documentId });
      } catch (err) {
        console.error(`Erro ao receber ${fileName}:`, err);
        results.push({ fileName, ok: false, error: err.message || "Erro ao receber o arquivo." });
      }
    }

    for (const { fileName, buffer, documentId } of queue) {
      try {
        const text = await extractText(buffer, fileName);
        const textChunks = chunkText(text);
        if (textChunks.length === 0) {
          throw new Error("Não encontrei texto neste arquivo (se for um PDF escaneado, envie uma versão com texto selecionável).");
        }

        const chunksWithEmbeddings = [];
        for (const chunkContent of textChunks) {
          const embedding = await embed(chunkContent);
          chunksWithEmbeddings.push({ text: chunkContent, embedding });
        }

        await completeDocument(courseId, documentId, chunksWithEmbeddings);
        results.push({ fileName, ok: true, documentId, chunkCount: chunksWithEmbeddings.length });
      } catch (err) {
        console.error(`Erro ao processar ${fileName}:`, err);
        await failDocument(documentId);
        results.push({ fileName, ok: false, error: err.message || "Erro ao processar o arquivo." });
      }
    }

    return Response.json({ results });
  } catch (error) {
    console.error("Erro no upload:", error);
    return Response.json({ error: error.message || "Erro inesperado no upload." }, { status: 500 });
  }
}

export async function PATCH(request) {
  const courseId = getCourseId(request);
  const body = await request.json().catch(() => ({}));
  const { documentId, studentCanDownload, fileName } = body;
  const hasAccess = typeof studentCanDownload === "boolean";
  const hasName = typeof fileName === "string";
  if (!documentId || (!hasAccess && !hasName)) {
    return Response.json({ error: "Informe documentId e studentCanDownload ou fileName." }, { status: 400 });
  }

  let newName;
  if (hasName) {
    const renamed = await renameDocument(courseId, documentId, fileName);
    if (!renamed.ok) return Response.json({ error: renamed.error }, { status: renamed.status });
    newName = renamed.fileName;
  }
  if (hasAccess) {
    const ok = await setDocumentStudentAccess(courseId, documentId, studentCanDownload);
    if (!ok) return Response.json({ error: "Documento não encontrado." }, { status: 404 });
  }
  return Response.json({ ok: true, ...(newName ? { fileName: newName } : {}) });
}

export async function DELETE(request) {
  const courseId = getCourseId(request);
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("documentId");

  if (!documentId) {
    return Response.json({ error: "documentId é obrigatório." }, { status: 400 });
  }

  const removed = await deleteDocument(courseId, documentId);
  if (!removed) {
    return Response.json({ error: "Documento não encontrado." }, { status: 404 });
  }

  return Response.json({ ok: true });
}