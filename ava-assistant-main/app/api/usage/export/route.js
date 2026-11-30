import { getUsageStats, getCourseName, getFeedbackTotals } from "../../../../lib/store";
import { PdfDoc, formatDateTime, safeFileName } from "../../../../lib/pdf";

export async function GET(request) {
  const courseId = request.headers.get("x-ava-course-id") || "default";
  const stats = await getUsageStats(courseId);
  const feedback = await getFeedbackTotals(courseId);
  const courseName = request.headers.get("x-ava-course-label") || (await getCourseName(courseId));

  const students = stats.filter((s) => s.role === "STUDENT");
  const totalPrompts = students.reduce((sum, s) => sum + s.promptCount, 0);
  const totalAccess = students.reduce((sum, s) => sum + s.accessCount, 0);
  const active = students.filter((s) => s.promptCount > 0).length;
  const now = formatDateTime(new Date());

  const doc = new PdfDoc({ title: `Uso dos alunos - ${courseName}`, footerLeft: `Gerado em ${now} · LIA` });
  doc.titleBar("Relatório de uso dos alunos", courseName);

  doc.heading("Resumo");
  doc.paragraph(`Alunos que acessaram o chat: ${students.length}`);
  doc.paragraph(`Alunos que fizeram ao menos uma pergunta: ${active}`);
  doc.paragraph(`Total de perguntas: ${totalPrompts}`);
  doc.paragraph(`Total de acessos: ${totalAccess}`);
  if (students.length > 0) {
    doc.paragraph(`Média de perguntas por aluno: ${(totalPrompts / students.length).toFixed(1).replace(".", ",")}`);
  }

  const rated = feedback.up + feedback.down;
  if (rated > 0) {
    const pct = Math.round((feedback.up / rated) * 100);
    doc.paragraph(
      `Avaliação das respostas da LIA: ${feedback.up} úteis e ${feedback.down} não úteis (${pct}% úteis, de ${rated} avaliadas)`
    );
  }

  doc.heading("Detalhamento por aluno");
  if (students.length === 0) {
    doc.paragraph("Nenhum aluno acessou o chat desta disciplina ainda.", { color: [0.4, 0.4, 0.4] });
  } else {
    const ordered = [...students].sort((a, b) => b.promptCount - a.promptCount || a.userName.localeCompare(b.userName, "pt-BR"));
    doc.table(
      [
        { label: "Aluno", width: 5 },
        { label: "Perguntas", width: 1.4, align: "right" },
        { label: "Acessos", width: 1.4, align: "right" },
        { label: "Última atividade", width: 2.4 },
      ],
      ordered.map((s) => [s.userName, String(s.promptCount), String(s.accessCount), formatDateTime(s.lastActiveAt)])
    );
  }

  const file = `uso-dos-alunos-${safeFileName(courseName)}.pdf`;
  return new Response(doc.finish(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="uso-dos-alunos.pdf"; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Cache-Control": "private, no-store",
    },
  });
}