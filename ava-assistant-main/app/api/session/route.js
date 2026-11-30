export async function GET(request) {
  const name = request.headers.get("x-ava-user-name") || "Visitante";
  const picture = request.headers.get("x-ava-user-picture") || null;
  const role = request.headers.get("x-ava-role") || "STUDENT";
  const courseName = request.headers.get("x-ava-course-label") || null;

  const voiceEnabled = Boolean(process.env.STT_BASE_URL);

  return Response.json({ name, picture, role, courseName, voiceEnabled });
}