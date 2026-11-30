import { setResponseFeedback } from "../../../lib/store";

export async function POST(request) {
  const courseId = request.headers.get("x-ava-course-id") || "default";
  const userSub = request.headers.get("x-ava-user-sub") || "anonimo";

  const body = await request.json().catch(() => ({}));
  const { messageTs, rating } = body;
  if (typeof messageTs !== "string" || !["up", "down", null].includes(rating)) {
    return Response.json({ error: 'Informe messageTs e rating ("up", "down" ou null).' }, { status: 400 });
  }

  const ok = await setResponseFeedback(courseId, userSub, messageTs, rating);
  if (!ok) return Response.json({ error: "Resposta não encontrada na sua conversa." }, { status: 404 });
  return Response.json({ ok: true });
}
