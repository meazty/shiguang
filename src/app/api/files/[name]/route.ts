import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getUploadsDir } from "@/lib/db";
import { accountForRequestAsync } from "@/lib/accounts";
import { attachmentHeaders } from "@/lib/file-content";
import { fileDownloadDeniedAsync } from "@/lib/file-permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ name: string }> };

const NAME = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9]{1,10})?$/i;

export async function GET(request: Request, { params }: Params) {
  const { name } = await params;
  if (!NAME.test(name) || name.includes("..")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const url = new URL(request.url);
  const account = await accountForRequestAsync(request);
  const requested = url.searchParams.get("account");
  const requestedId =
    requested && /^[a-z0-9-]+$/i.test(requested) ? requested : null;

  // 附件 URL 是能力链接（文件名为随机 UUID）：分享页的访客可能未登录或属于其他账号，
  // 也必须能读取页面内嵌的图片、视频与文件，因此这里按目录依次查找而不校验归属。
  // 被作者标记为"禁止下载"的文件除外：只对上传者、页面成员与管理员放行。
  if (await fileDownloadDeniedAsync(request, name)) {
    return NextResponse.json({ error: "该文件不允许下载" }, { status: 403 });
  }
  const directories = [
    requestedId ? getUploadsDir(requestedId) : null,
    account && account.id !== requestedId ? getUploadsDir(account.id) : null,
    getUploadsDir(),
  ].filter((directory): directory is string => Boolean(directory));

  for (const directory of directories) {
    try {
      const file = await fs.readFile(
        path.join(/* turbopackIgnore: true */ directory, name),
      );
      return new NextResponse(new Uint8Array(file), {
        headers: {
          ...attachmentHeaders(name),
          "content-length": String(file.byteLength),
        },
      });
    } catch {
      /* try next directory */
    }
  }
  return NextResponse.json({ error: "not found" }, { status: 404 });
}
