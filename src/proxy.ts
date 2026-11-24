import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, readAuth, verifySession } from "@/lib/auth";

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|login|api/auth|s/|api/files|.*\\..*).*)",
  ],
};

export default function proxy(request: NextRequest) {
  let enabled = false;
  try {
    enabled = readAuth().enabled;
  } catch {
    enabled = false;
  }
  if (!enabled) return NextResponse.next();

  const session = request.cookies.get(AUTH_COOKIE)?.value;
  if (verifySession(session)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}
