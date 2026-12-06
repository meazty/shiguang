import { NextResponse, type NextRequest } from "next/server";
const AUTH_COOKIE = "sg_session";

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|login|setup|api/setup|api/health|api/auth|api/share|s/|api/files|.*\\..*).*)",
  ],
};

/**
 * Session checks go through /api/auth so this guard works with either
 * SQLite or PostgreSQL: the edge proxy itself never opens a database.
 */
function crossSiteRequest(request: NextRequest): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = (
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    ""
  )
    .split(",")[0]
    .trim();
  if (!host) return false;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export default async function proxy(request: NextRequest) {
  if (crossSiteRequest(request)) {
    return NextResponse.json({ error: "跨站请求被拒绝" }, { status: 403 });
  }
  const cookie = request.cookies.get(AUTH_COOKIE)?.value;

  try {
    const setupResponse = await fetch(new URL("/api/setup/status", request.url), {
      cache: "no-store",
    });
    if (setupResponse.ok) {
      const setup = (await setupResponse.json()) as { needsSetup?: boolean };
      if (setup.needsSetup === true) {
        return NextResponse.redirect(new URL("/setup", request.url));
      }
    }
  } catch {
    /* keep the normal auth path if setup status is unavailable */
  }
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
  // A cookie that fails verification means the session did not stick; tell the
  // user instead of silently looping back to the form.
  if (cookie) login.searchParams.set("expired", "1");
  return NextResponse.redirect(login);
}
