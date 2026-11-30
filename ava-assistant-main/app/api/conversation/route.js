import { getConversation, recordAccess, deleteConversation } from "../../../lib/store";

function getCurrentCourseId(request) {
  return request.headers.get("x-ava-course-id") || "default";
}

function getUserSub(request) {
  return request.headers.get("x-ava-user-sub") || "anonimo";
}

function getUserName(request) {
  return request.headers.get("x-ava-user-name") || undefined;
}

function getRole(request) {
  return request.headers.get("x-ava-role") || "STUDENT";
}

export async function GET(request) {
  const currentCourseId = getCurrentCourseId(request);
  const userSub = getUserSub(request);

  const { searchParams } = new URL(request.url);
  const requestedCourseId = searchParams.get("courseId");
  const viewingOtherCourse = Boolean(requestedCourseId) && requestedCourseId !== currentCourseId;
  const courseId = requestedCourseId || currentCourseId;

  const courseLabel = viewingOtherCourse ? undefined : request.headers.get("x-ava-course-label") || undefined;

  const isPoll = searchParams.get("poll") === "1";
  if (!viewingOtherCourse && !isPoll) {
    await recordAccess(courseId, userSub, getUserName(request), getRole(request));
  }

  const { messages, expiresAt } = await getConversation(courseId, userSub, courseLabel);
  return Response.json({ messages, expiresAt, courseId, readOnly: viewingOtherCourse });
}

export async function DELETE(request) {
  const userSub = getUserSub(request);
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId");

  if (!courseId) {
    return Response.json({ error: "courseId é obrigatório." }, { status: 400 });
  }

  const removed = await deleteConversation(courseId, userSub);
  if (!removed) {
    return Response.json({ error: "Conversa não encontrada." }, { status: 404 });
  }

  return Response.json({ ok: true });
}