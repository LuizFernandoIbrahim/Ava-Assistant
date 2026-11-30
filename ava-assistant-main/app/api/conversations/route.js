import { listConversationsForUser } from "../../../lib/store";

function getUserSub(request) {
  return request.headers.get("x-ava-user-sub") || "anonimo";
}

export async function GET(request) {
  const userSub = getUserSub(request);
  const conversations = await listConversationsForUser(userSub);
  return Response.json({ conversations });
}
