import { getUsageStats, getFeedbackTotals } from "../../../lib/store";

function getCourseId(request) {
  return request.headers.get("x-ava-course-id") || "default";
}

export async function GET(request) {
  const courseId = getCourseId(request);
  const stats = await getUsageStats(courseId);
  const feedback = await getFeedbackTotals(courseId);
  return Response.json({ stats, feedback });
}