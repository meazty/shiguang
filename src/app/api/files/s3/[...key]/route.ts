import { NextResponse } from "next/server";
import { getObject } from "@/lib/s3";
import { attachmentHeaders } from "@/lib/file-content";
import { fileDownloadDeniedAsync } from "@/lib/file-permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

export async function GET(request: Request, { params }: Params) {
  const { key } = await params;
  const objectKey = key.map((segment) => decodeURIComponent(segment)).join("/");
  if (objectKey.includes("..")) {
    return new NextResponse("bad key", { status: 400 });
  }
  // 对象 key 同样来自随机 UUID，分享页访客（未登录或其他账号）需要能读取；
  // 读取用 key 归属账号的存储配置，而不是请求者自己的。
  // 被作者标记为"禁止下载"的对象只对上传者、页面成员与管理员放行。
  if (await fileDownloadDeniedAsync(request, objectKey)) {
    return NextResponse.json({ error: "该文件不允许下载" }, { status: 403 });
  }
  const object = await getObject(objectKey);
  if (!object) return new NextResponse("not found", { status: 404 });
  return new NextResponse(new Uint8Array(object.body), {
    headers: attachmentHeaders(
      objectKey.split("/").pop() ?? objectKey,
      object.contentType,
    ),
  });
}
