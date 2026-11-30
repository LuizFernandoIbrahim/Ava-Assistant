import { getDocumentFile } from "../../../../lib/store";

const MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
const INLINE_TYPES = new Set(["pdf", "jpg", "jpeg", "png"]);

export async function GET(request) {
  const courseId = request.headers.get("x-ava-course-id") || "default";
  const role = request.headers.get("x-ava-role") || "STUDENT";
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("documentId");
  const wantsDownload = searchParams.get("download") === "1";

  if (!documentId) return Response.json({ error: "documentId é obrigatório." }, { status: 400 });

  const doc = await getDocumentFile(courseId, documentId);
  if (!doc) {
    return Response.json({ error: "Arquivo não disponível. Peça ao professor para reenviar o material." }, { status: 404 });
  }
  if (role !== "INSTRUCTOR" && !doc.studentCanDownload) {
    return Response.json({ error: "O professor não liberou este material para download." }, { status: 403 });
  }

  const inline = !wantsDownload && INLINE_TYPES.has(doc.fileType);
  const encoded = encodeURIComponent(doc.fileName);
  return new Response(doc.fileData, {
    headers: {
      "Content-Type": MIME[doc.fileType] || "application/octet-stream",
      "Content-Length": String(doc.fileData.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encoded}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}