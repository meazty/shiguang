import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  createCustomTemplate,
  listCustomTemplates,
} from "@/lib/page-templates";
import {
  canDeleteTemplate,
  canWriteTemplateWorkspace,
  resolveTemplateWorkspace,
} from "@/lib/template-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const requested = new URL(request.url).searchParams.get("workspaceId");
  const resolved = await resolveTemplateWorkspace(account, requested);
  if ("status" in resolved) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }
  const templates = await listCustomTemplates(resolved.workspaceId);
  return NextResponse.json({
    templates: await Promise.all(
      templates.map(async (template) => ({
        ...template,
        canDelete: await canDeleteTemplate(account, template),
      })),
    ),
    workspaceId: resolved.workspaceId,
  });
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    description?: string;
    icon?: string | null;
    title?: string;
    doc?: unknown;
    workspaceId?: string | null;
  };
  if (!body.name?.trim() || typeof body.doc !== "string") {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  const resolved = await resolveTemplateWorkspace(account, body.workspaceId);
  if ("status" in resolved) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }
  if (!(await canWriteTemplateWorkspace(account, resolved.workspaceId))) {
    return NextResponse.json({ error: "当前账号没有写入权限" }, { status: 403 });
  }
  try {
    const template = await createCustomTemplate({
      name: body.name,
      description: body.description,
      icon: body.icon,
      title: body.title,
      doc: body.doc,
      workspaceId: resolved.workspaceId,
      createdBy: account.id,
    });
    return NextResponse.json(
      { template: { ...template, canDelete: true } },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
