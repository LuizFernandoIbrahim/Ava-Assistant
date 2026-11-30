import { getUserPreferences, setUserPreferences } from "../../../lib/store";

function getUserSub(request) {
  return request.headers.get("x-ava-user-sub") || "anonimo";
}

export async function GET(request) {
  const prefs = await getUserPreferences(getUserSub(request));
  return Response.json(prefs);
}

export async function PUT(request) {
  const body = await request.json().catch(() => ({}));
  const saved = await setUserPreferences(getUserSub(request), body);
  if (!saved) {
    return Response.json(
      { error: "Informe fontScale (1, 1.2 ou 1.4), narration e vlibras (verdadeiro/falso)." },
      { status: 400 }
    );
  }
  return Response.json(saved);
}
