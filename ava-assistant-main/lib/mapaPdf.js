import { PdfDoc, COLORS, formatDateTime } from "./pdf.js";
import { drawMapOnPdf, toOutline } from "./mindmap.js";

export function buildMapaPdf(result, { courseName = "", userName = "" } = {}) {
  const generated = result?.generatedAt ? formatDateTime(result.generatedAt) : formatDateTime(new Date());
  const doc = new PdfDoc({ title: result?.title || "Mapa mental", footerLeft: `Criado pela LIA em ${generated} · confira sempre o material original` });
  doc.titleBar(result?.title || "Mapa mental", courseName || result?.courseName || "");
  if (userName) doc.paragraph(`Solicitado por: ${userName}`, { color: COLORS.muted });
  doc.paragraph(`Materiais: ${(result?.materials || []).map((m) => m.fileName).join("; ")}`, { size: 9, color: COLORS.muted });
  doc.space(8);

  drawMapOnPdf(doc, result.tree);

  doc.newPage();
  doc.heading("O mapa em tópicos");
  for (const { level, text } of toOutline(result.tree)) {
    if (level === 0) doc.paragraph(text, { bold: true, size: 11 });
    else doc.paragraph(`${level === 1 ? "" : "• "}${text}`, { indent: (level - 1) * 14, bold: level === 1, size: level === 1 ? 10 : 9.5 });
  }
  doc.space(8);
  doc.paragraph(
    "Material criado por inteligência artificial a partir dos materiais da disciplina. Pode conter erros ou omissões: use como apoio de estudo e confirme no material original ou com o professor.",
    { size: 8, color: COLORS.muted }
  );
  return doc.finish();
}
