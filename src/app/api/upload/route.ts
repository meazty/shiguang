import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getUploadsDir } from "@/lib/db";

export const dynamic = "force-dynamic";

const MAX_BYTES = 15 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "无法解析上传内容" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少文件" }, { status: 400 });
  }

  const extension = EXTENSIONS[file.type];
  if (!extension) {
    return NextResponse.json(
      { error: `不支持的图片格式：${file.type || "未知"}` },
      { status: 415 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "图片超过 15MB，请压缩后再试" },
      { status: 413 },
    );
  }

  const name = `${crypto.randomUUID()}.${extension}`;
  const directory = getUploadsDir();

  try {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(
      path.join(/* turbopackIgnore: true */ directory, name),
      Buffer.from(await file.arrayBuffer()),
    );
  } catch {
    return NextResponse.json({ error: "写入图片失败" }, { status: 500 });
  }

  return NextResponse.json({ url: `/api/files/${name}` });
}
