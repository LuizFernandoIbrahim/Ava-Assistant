import { PdfDoc, COLORS, formatDateTime } from "./pdf.js";

export function buildResumoPdf(result, { courseName = "", userName = "" } = {}) {
  const materials = Array.isArray(result?.materials) ? result.materials : [];
  const generated = result?.generatedAt ? formatDateTime(result.generatedAt) : formatDateTime(new Date());
  const doc = new PdfDoc({ title: result?.title || "Resumo", footerLeft: `Criado pela LIA em ${generated} · confira sempre o material original` });

  doc.titleBar(result?.title || "Resumo dos materiais", courseName || result?.courseName || "");
  if (userName) doc.paragraph(`Solicitado por: ${userName}`, { color: COLORS.muted });
  doc.paragraph(`Materiais: ${materials.map((m) => m.fileName).join("; ")}`, { size: 9, color: COLORS.muted });
  doc.space(6);

  const overview = result?.overview;
  if (overview?.texto) {
    doc.heading("Visão geral");
    doc.paragraph(overview.texto);
    if (overview.conexoes?.length) {
      doc.space(4);
      doc.paragraph("Como os assuntos se conectam", { bold: true });
      for (const c of overview.conexoes) doc.paragraph(`• ${c}`, { indent: 10 });
    }
    doc.space(6);
  }

  for (const m of materials) {
    doc.heading(m.fileName);
    if (m.resumo) doc.paragraph(m.resumo);
    if (m.pontos?.length) {
      doc.space(4);
      doc.paragraph("Pontos principais", { bold: true });
      for (const p of m.pontos) doc.paragraph(`• ${p}`, { indent: 10 });
    }
    if (m.termos?.length) {
      doc.space(4);
      doc.paragraph(`Termos-chave: ${m.termos.join("; ")}`, { size: 9, color: COLORS.muted });
    }
    if (m.truncated) {
      doc.paragraph("Este material é muito longo: o resumo cobre apenas a parte inicial dele.", { size: 9, color: COLORS.muted });
    }
    doc.space(6);
  }

  doc.paragraph(
    "Material criado por inteligência artificial a partir dos materiais da disciplina. Pode conter erros ou omissões: use como apoio de estudo e confirme no material original ou com o professor.",
    { size: 8, color: COLORS.muted }
  );
  return doc.finish();
}
