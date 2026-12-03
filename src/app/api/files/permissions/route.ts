import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { denyWriteAsync } from "@/lib/permissions";
import {
  fileKeyFromUrl,
  getFilePermissionAsync,
  listFilePermissionsAsync,
  setFilePermissionAsync,
  uploaderForFileUrl,
} from "@/lib/file-permissions";

export const dynamic = "force-dynamic";

/**
 * GET /api/files/permissions?url=a&url=b
 * 匿名分享页也需要渲染"禁止下载"标记，因此读取不要求登录。
 */
export async function GET(request: Request) {
  const urls = new URL(request.url).searchParams.getAll("url");
  const entries = urls
    .map((url) => ({ url, key: fileKeyFromUrl(url) }))
    .filter((entry): entry is { url: string; key: string } =>
      Boolean(entry.key),
    );
  const permissions = await listFilePermissionsAsync(
    entries.map((entry) => entry.key),
  );
  const files: Record<string, boolean> = {};
  for (const entry of entries) {
    const permission = permissions.get(entry.key);
    files[entry.url] = permission ? permission.allowDownload : true;
  }
  return NextResponse.json({ files });
}

/**
 * POST /api/files/permissions { url, pageId, allowDownload }
 * 只有文件上传者本人与管理员可以修改；需要页面的编辑权限。
 */
export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  let payload: { url?: string; pageId?: string; allowDownload?: boolean };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: "无法解析请求" }, { status: 400 });
  }
  const url = typeof payload.url === "string" ? payload.url : "";
  const pageId = typeof payload.pageId === "string" ? payload.pageId : "";
  const allowDownload = payload.allowDownload !== false;
  const name = fileKeyFromUrl(url);
  if (!name || !pageId) {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;

  const uploader = uploaderForFileUrl(url);
  if (account.role !== "owner" && (!uploader || uploader !== account.id)) {
    return NextResponse.json(
      { error: "只能修改自己上传的文件" },
      { status: 403 },
    );
  }

  await setFilePermissionAsync({
    name,
    accountId: uploader ?? account.id,
    pageId,
    allowDownload,
  });
  const permission = await getFilePermissionAsync(name);
  return NextResponse.json({
    ok: true,
    allowDownload: permission ? permission.allowDownload : allowDownload,
  });
}
