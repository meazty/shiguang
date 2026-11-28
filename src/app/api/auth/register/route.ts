import { NextResponse } from "next/server";
import { createRegistrationAsync } from "@/lib/registrations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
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
    return NextResponse.json({ ok: true, registration });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "注册失败" },
      { status: 400 },
    );
  }
}
