import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = new TextEncoder().encode(process.env.SESSION_JWT_SECRET);

const DEV_BYPASS =
  process.env.NODE_ENV !== "production" && process.env.DEV_BYPASS_AUTH === "true";

const DEV_ROLE: "INSTRUCTOR" | "STUDENT" =
  process.env.DEV_BYPASS_ROLE === "STUDENT" ? "STUDENT" : "INSTRUCTOR";

type Role = "INSTRUCTOR" | "STUDENT";

function isInstructorOnlyRoute(pathname: string, method: string) {
  const isPage = pathname.startsWith("/conteudos");
  const isDocumentWrite = pathname.startsWith("/api/documents") && ["POST", "DELETE", "PATCH"].includes(method);
  const isUsageStats = pathname.startsWith("/api/usage");
  return isPage || isDocumentWrite || isUsageStats;
}

function blockIfNotInstructor(req: NextRequest, role: Role, isApi: boolean) {
  if (!isInstructorOnlyRoute(req.nextUrl.pathname, req.method) || role === "INSTRUCTOR") return null;

  if (isApi) return NextResponse.json({ error: "Apenas professores podem fazer isso." }, { status: 403 });

  const chatUrl = req.nextUrl.clone();
  chatUrl.pathname = "/chat";
  return NextResponse.redirect(chatUrl);
}

export async function proxy(req: NextRequest) {
  const url = req.nextUrl.clone();
  const isApi = url.pathname.startsWith("/api/");
  const token = req.cookies.get("ava_session")?.value;

  if (!token) {
    if (!DEV_BYPASS) {
      if (isApi) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
      return NextResponse.redirect(new URL("/acesso-negado", req.url));
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-ava-role", DEV_ROLE);
    requestHeaders.set("x-ava-course-id", "default");
    requestHeaders.set("x-ava-user-sub", DEV_ROLE === "INSTRUCTOR" ? "dev-instructor" : "dev-student");
    requestHeaders.set("x-ava-user-name", DEV_ROLE === "INSTRUCTOR" ? "Professor(a) Teste" : "Aluno(a) Teste");
    requestHeaders.set("x-ava-course-label", "Disciplina de Teste");

    if (url.pathname === "/") {
      url.pathname = DEV_ROLE === "INSTRUCTOR" ? "/conteudos" : "/chat";
      return NextResponse.redirect(url);
    }

    const blocked = blockIfNotInstructor(req, DEV_ROLE, isApi);
    if (blocked) return blocked;

    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  try {
    const { payload } = await jwtVerify(token, SECRET);
    const { role, contextId, contextLabel, sub, name, picture } = payload as {
      role: Role;
      contextId: string;
      contextLabel?: string;
      sub: string;
      name?: string;
      picture?: string;
    };

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-ava-role", role);
    requestHeaders.set("x-ava-course-id", contextId);
    if (contextLabel) requestHeaders.set("x-ava-course-label", contextLabel);
    requestHeaders.set("x-ava-user-sub", sub);
    if (name) requestHeaders.set("x-ava-user-name", name);
    if (picture) requestHeaders.set("x-ava-user-picture", picture);

    if (url.pathname === "/") {
      url.pathname = role === "INSTRUCTOR" ? "/conteudos" : "/chat";
      return NextResponse.redirect(url);
    }

    const blocked = blockIfNotInstructor(req, role, isApi);
    if (blocked) return blocked;

    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch {
    if (isApi) return NextResponse.json({ error: "Sessão inválida ou expirada." }, { status: 401 });
    return NextResponse.redirect(new URL("/acesso-negado", req.url));
  }
}

export const config = {
  matcher: [
    "/",
    "/chat/:path*",
    "/conteudos/:path*",
    "/api/chat/:path*",
    "/api/documents/:path*",
    "/api/conversation/:path*",
    "/api/conversations/:path*",
    "/api/session/:path*",
    "/api/usage/:path*",
    "/api/feedback/:path*",
    "/api/preferences/:path*",
    "/api/transcribe/:path*",
  ],
};