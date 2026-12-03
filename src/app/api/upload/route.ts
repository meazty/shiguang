import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getUploadsDir } from "@/lib/db";
import { invalidateGalleryCache } from "@/lib/gallery-cache";
import {
  makeObjectKey,
  putObject,
  readStorageConfigAsync,
  s3Ready,
} from "@/lib/s3";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

const MAX_BYTES = 200 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/markdown": "md",
  "application/zip": "zip",
  "application/json": "json",
};

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "无法解析上传内容，文件可能过大（上限 200MB）" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少文件" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "文件超过 200MB，请压缩后再试" },
      { status: 413 },
    );
  }

  const storage = await readStorageConfigAsync(
    account && account.role !== "owner" ? account.id : undefined,
  );
  const buffer = Buffer.from(await file.arrayBuffer());

  if (s3Ready(storage)) {
    try {
      const key = await makeObjectKey(file.name || "upload", storage);
      const uploaded = await putObject(
        account ? `accounts/${account.id}/${key}` : key,
        buffer,
        file.type || "application/octet-stream",
        undefined,
        storage.s3,
      );
      return NextResponse.json({
        url: `${uploaded.url}${account ? `?account=${account.id}` : ""}`,
        key: uploaded.key,
      });
    } catch (error) {
      return NextResponse.json(
        { error: (error as Error).message || "上传到 S3 失败" },
        { status: 500 },
      );
    }
  }

  const extension =
    EXTENSIONS[file.type] ??
    (file.name.includes(".")
      ? file.name.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "")
      : "bin");
  if (!extension) {
    return NextResponse.json(
      { error: `不支持的文件类型：${file.type || "未知"}` },
      { status: 415 },
    );
  }

  const name = `${crypto.randomUUID()}.${extension}`;
  const directory = getUploadsDir(account?.id);

  try {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(
      path.join(/* turbopackIgnore: true */ directory, name),
      buffer,
    );
  } catch {
    return NextResponse.json({ error: "写入文件失败" }, { status: 500 });
  }

  return NextResponse.json({
    url: `/api/files/${name}${account ? `?account=${account.id}` : ""}`,
  });
}
