import { getConversation, getCourseName } from "../../../../lib/store";
import { PdfDoc, COLORS, formatDateTime, stripMarkdown, safeFileName } from "../../../../lib/pdf";

export async function GET(request) {
  const currentCourseId = request.headers.get("x-ava-course-id") || "default";
  const userSub = request.headers.get("x-ava-user-sub") || "anonimo";
  const userName = request.headers.get("x-ava-user-name") || "Você";
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId") || currentCourseId;

  const { messages, expiresAt } = await getConversation(courseId, userSub);
  if (!messages || messages.length === 0) {
    return Response.json({ error: "Não há conversa para exportar." }, { status: 404 });
  }

  const courseName =
    courseId === currentCourseId
      ? request.headers.get("x-ava-course-label") || (await getCourseName(courseId))
      : await getCourseName(courseId);
  const now = formatDateTime(new Date());

  const doc = new PdfDoc({ title: `Conversa - ${courseName}`, footerLeft: `Exportado em ${now} · LIA` });
  doc.titleBar("Conversa com a LIA", courseName);
  doc.paragraph(`Participante: ${userName}`, { color: COLORS.muted });
  doc.paragraph(`Mensagens: ${messages.length}${expiresAt ? ` · a conversa é apagada automaticamente em ${formatDateTime(expiresAt).split(",")[0].split(" ")[0]}` : ""}`, { color: COLORS.muted });
  doc.space(10);

  for (const msg of messages) {
    const isAssistant = msg.role === "assistant";
    doc.message(isAssistant ? "LIA" : userName, isAssistant ? stripMarkdown(msg.content) : String(msg.content ?? ""), {
      color: isAssistant ? [0.35, 0.35, 0.35] : COLORS.maroon,
      meta: msg.ts ? formatDateTime(msg.ts) : "",
    });
  }
  doc.paragraph("A LIA é uma inteligência artificial e pode cometer erros. Em situações críticas, confirme a informação com o professor ou com a CGED.", {
    size: 8,
    color: COLORS.muted,
  });

  const file = `conversa-lia-${safeFileName(courseName)}.pdf`;
  return new Response(doc.finish(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="conversa-lia.pdf"; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Cache-Control": "private, no-store",
    },
  });
}