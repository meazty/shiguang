import { NextResponse, type NextRequest } from "next/server";
const AUTH_COOKIE = "sg_session";

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|login|api/auth|api/share|s/|api/files|.*\\..*).*)",
  ],
};

/**
 * Session checks go through /api/auth so this guard works with either
 * SQLite or PostgreSQL: the edge proxy itself never opens a database.
 */
export default async function proxy(request: NextRequest) {
  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  let enabled = false;
  let authenticated = false;
  try {
    const response = await fetch(new URL("/api/auth", request.url), {
      headers: cookie ? { cookie: `${AUTH_COOKIE}=${cookie}` } : {},
      cache: "no-store",
    });
    if (response.ok) {
      const data = (await response.json()) as {
        enabled?: boolean;
        authenticated?: boolean;
      };
      enabled = data.enabled === true;
      authenticated = data.authenticated === true;
    } else {
      enabled = true;
    }
  } catch {
    enabled = true;
  }

  if (!enabled || authenticated) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}
