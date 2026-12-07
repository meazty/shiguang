import { NextResponse, type NextRequest } from "next/server";
import { readAuthAsync, verifySessionAsync } from "@/lib/auth";
import { needsSetupAsync } from "@/lib/install-status";
const AUTH_COOKIE = "sg_session";

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|login|setup|api/setup|api/health|api/auth|api/share|s/|api/files|.*\\..*).*)",
  ],
};

/**
 * The proxy runs on the Node.js runtime, so it reads setup/session state from
 * the database directly. Fetching our own public URL here breaks behind TLS
 * proxies and firewalls (DNS/TLS/hairpin), which silently skipped the setup
 * redirect and bounced every login back to the form.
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
    if (await needsSetupAsync()) {
      const setup = request.nextUrl.clone();
      setup.pathname = "/setup";
      setup.search = "";
      return NextResponse.redirect(setup);
    }
  } catch {
    /* keep the normal auth path if setup state is unavailable */
  }

  let enabled = true;
  let authenticated = false;
  try {
    const config = await readAuthAsync();
    enabled = config.enabled;
    authenticated = enabled ? await verifySessionAsync(cookie) : true;
  } catch {
    enabled = true;
    authenticated = false;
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
