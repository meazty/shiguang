import { NextResponse } from "next/server";
import { createRegistrationAsync } from "@/lib/registrations";

export const dynamic = "force-dynamic";

const attempts = new Map<string, number[]>();
const WINDOW = 60 * 60 * 1000;
const LIMIT = 5;

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const now = Date.now();
  const recent = (attempts.get(ip) ?? []).filter((time) => now - time < WINDOW);
  if (recent.length >= LIMIT) {
    return NextResponse.json(
      { error: "注册过于频繁，请稍后再试" },
      { status: 429 },
    );
  }
  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
      displayName?: string;
    };
    if (!body.username || !body.password) {
      return NextResponse.json({ error: "请填写用户名和密码" }, { status: 400 });
    }
    const registration = await createRegistrationAsync({
      username: body.username,
      password: body.password,
      displayName: body.displayName,
    });
    recent.push(now);
    attempts.set(ip, recent);
    return NextResponse.json({ ok: true, registration });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "注册失败" },
      { status: 400 },
    );
  }
}
