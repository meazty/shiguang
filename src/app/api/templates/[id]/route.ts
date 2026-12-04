import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  deleteCustomTemplate,
  getCustomTemplate,
} from "@/lib/page-templates";
import { canDeleteTemplate } from "@/lib/template-access";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Params) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const { id } = await params;
  const template = await getCustomTemplate(id);
  if (!template) {
    return NextResponse.json({ error: "模板不存在" }, { status: 404 });
  }
  if (!(await canDeleteTemplate(account, template))) {
    return NextResponse.json({ error: "没有删除该模板的权限" }, { status: 403 });
  }
  await deleteCustomTemplate(id);
  return NextResponse.json({ ok: true });
}
