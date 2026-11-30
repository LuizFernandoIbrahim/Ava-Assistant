import JSZip from "jszip";
import { listDownloadableDocuments, getDocumentBytes, getCourseName } from "../../../../lib/store";
import { safeFileName } from "../../../../lib/pdf";

const MAX_TOTAL_BYTES = 150 * 1024 * 1024;

export async function GET(request) {
  const courseId = request.headers.get("x-ava-course-id") || "default";
  const docs = await listDownloadableDocuments(courseId);

  if (docs.length === 0) {
    return Response.json({ error: "Nenhum material liberado para download nesta disciplina." }, { status: 404 });
  }
  const total = docs.reduce((s, d) => s + d.size, 0);
  if (total > MAX_TOTAL_BYTES) {
    return Response.json(
      { error: "Os materiais liberados somam mais de 150 MB. Baixe-os um a um na aba Materiais." },
      { status: 413 }
    );
  }

  const zip = new JSZip();
  const used = new Set();
  for (const d of docs) {
    const bytes = await getDocumentBytes(courseId, d.id);
    if (!bytes) continue;
    let name = safeFileName(d.fileName, "material");
    if (used.has(name.toLowerCase())) {
      const dot = name.lastIndexOf(".");
      const base = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : "";
      let n = 2;
      while (used.has(`${base} (${n})${ext}`.toLowerCase())) n++;
      name = `${base} (${n})${ext}`;
    }
    used.add(name.toLowerCase());
    zip.file(name, bytes);
  }

  const courseName = request.headers.get("x-ava-course-label") || (await getCourseName(courseId));
  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const file = `materiais-${safeFileName(courseName)}.zip`;
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(buffer.length),
      "Content-Disposition": `attachment; filename="materiais.zip"; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Cache-Control": "private, no-store",
    },
  });
}