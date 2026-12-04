"use client";

import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";

type S3Form = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
};

type GalleryForm = S3Form & { useStorageServer: boolean };

const EMPTY: S3Form = {
  endpoint: "",
  region: "us-east-1",
  bucket: "files",
  accessKey: "",
  secretKey: "",
  prefix: "shiguang/",
};

const EMPTY_GALLERY: GalleryForm = {
  useStorageServer: true,
  endpoint: "",
  region: "us-east-1",
  bucket: "images",
  accessKey: "",
  secretKey: "",
  prefix: "",
};

const input =
  "lm-field h-8 w-full px-2.5 text-[12.5px] outline-none placeholder:text-faint";

function Field({
  label,
  hint,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={wide ? "col-span-2 flex flex-col gap-1" : "flex flex-col gap-1"}>
      <span className="text-[11.5px] text-faint">{label}</span>
      {children}
      {hint && <span className="text-[10.5px] text-faint/80">{hint}</span>}
    </label>
  );
}

function Card({
  title,
  desc,
  action,
  children,
}: {
  title: string;
  desc: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium text-ink">{title}</p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-faint">{desc}</p>
        </div>
        <div className="shrink-0">{action}</div>
      </div>
      {children}
    </div>
  );
}

export function StorageSettings() {
  const [mode, setMode] = useState<"local" | "s3">("local");
  const [form, setForm] = useState<S3Form>(EMPTY);
  const [gallery, setGallery] = useState<GalleryForm>(EMPTY_GALLERY);
  const [hasSecret, setHasSecret] = useState(false);
  const [hasGallerySecret, setHasGallerySecret] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/storage")
      .then((response) => response.json())
      .then((data) => {
        setMode(data.mode === "s3" ? "s3" : "local");
        setHasSecret(Boolean(data.s3?.hasSecret));
        setForm({
          endpoint: data.s3?.endpoint ?? "",
          region: data.s3?.region ?? "us-east-1",
          bucket: data.s3?.bucket ?? "files",
          accessKey: data.s3?.accessKey ?? "",
          secretKey: "",
          prefix: data.s3?.prefix ?? "shiguang/",
        });
        setHasGallerySecret(Boolean(data.gallery?.hasSecret));
        setGallery({
          useStorageServer: data.gallery?.useStorageServer !== false,
          endpoint: data.gallery?.endpoint ?? "",
          region: data.gallery?.region ?? "us-east-1",
          bucket: data.gallery?.bucket ?? "images",
          accessKey: data.gallery?.accessKey ?? "",
          secretKey: "",
          prefix: data.gallery?.prefix ?? "",
        });
      })
      .catch(() => setMessage("读取存储配置失败"));
  }, []);

  function field(key: keyof S3Form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function galleryField<K extends keyof GalleryForm>(key: K, value: GalleryForm[K]) {
    setGallery((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/storage", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode,
          s3: { ...form, secretKey: form.secretKey || "__keep__" },
          gallery: {
            ...gallery,
            secretKey: gallery.secretKey || "__keep__",
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "保存失败");
      setHasSecret(hasSecret || Boolean(form.secretKey));
      setHasGallerySecret(
        hasGallerySecret || Boolean(gallery.secretKey) || gallery.useStorageServer,
      );
      setMessage(mode === "s3" ? "已保存，文件与图库使用 S3" : "已保存，文件使用本地存储");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function test(target: "files" | "gallery") {
    setBusy(true);
    setMessage(target === "gallery" ? "测试图库…" : "连接中…");
    try {
      const response = await fetch("/api/storage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "连接失败");
      setMessage(
        `${target === "gallery" ? "图库" : "文件存储"}连接成功，可用桶：${(data.buckets ?? []).join("、")}`,
      );
    } catch (error) {
      setMessage(`连接失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pt-4">
      <Card
        title="文件存储"
        desc="笔记中的图片、附件与导出文件"
        action={
          <div className="flex items-center gap-1 rounded-md bg-surface p-0.5">
            {(
              [
                ["local", "本地"],
                ["s3", "S3"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={
                  mode === key
                    ? "h-6 rounded-[var(--lm-radius-control)] bg-bg px-2.5 text-[12px] text-ink shadow-sm"
                    : "h-6 rounded-[var(--lm-radius-control)] px-2.5 text-[12px] text-muted hover:text-ink"
                }
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        {mode === "s3" ? (
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-line pt-4">
            <Field label="Endpoint" wide>
              <input
                className={input}
                value={form.endpoint}
                onChange={(event) => field("endpoint", event.target.value)}
                placeholder="https://s3.example.com:9000"
              />
            </Field>
            <Field label="Region">
              <input
                className={input}
                value={form.region}
                onChange={(event) => field("region", event.target.value)}
              />
            </Field>
            <Field label="Bucket">
              <input
                className={input}
                value={form.bucket}
                onChange={(event) => field("bucket", event.target.value)}
                placeholder="files"
              />
            </Field>
            <Field label="Access Key">
              <input
                className={input}
                value={form.accessKey}
                onChange={(event) => field("accessKey", event.target.value)}
              />
            </Field>
            <Field
              label="Secret Key"
              hint={hasSecret ? "已保存，留空表示不修改" : undefined}
            >
              <input
                type="password"
                className={input}
                value={form.secretKey}
                onChange={(event) => field("secretKey", event.target.value)}
              />
            </Field>
            <Field label="上传前缀" hint="文件会写入这个目录" wide>
              <input
                className={input}
                value={form.prefix}
                onChange={(event) => field("prefix", event.target.value)}
                placeholder="shiguang/"
              />
            </Field>
          </div>
        ) : (
          <p className="mt-3 border-t border-line pt-3 text-[12px] leading-relaxed text-faint">
            文件保存在本机应用数据目录，随数据库一起备份。
          </p>
        )}
        {mode === "s3" && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => test("files")}
              className="h-7 rounded-md border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              测试连接
            </button>
          </div>
        )}
      </Card>

      <Card
        title="图库"
        desc="封面与编辑器图片选择器里的图片来源"
        action={
          <div className="flex items-center gap-2 text-[12px] text-muted">
            <Checkbox
              checked={gallery.useStorageServer}
              onChange={() =>
                galleryField("useStorageServer", !gallery.useStorageServer)
              }
              label="复用文件存储"
            />
            <button
              type="button"
              onClick={() =>
                galleryField("useStorageServer", !gallery.useStorageServer)
              }
              className="cursor-pointer text-left"
            >
              复用文件存储
            </button>
          </div>
        }
      >
        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-line pt-4">
          {!gallery.useStorageServer && (
            <>
              <Field label="Endpoint" wide>
                <input
                  className={input}
                  value={gallery.endpoint}
                  onChange={(event) => galleryField("endpoint", event.target.value)}
                  placeholder="https://other-s3.example.com"
                />
              </Field>
              <Field label="Region">
                <input
                  className={input}
                  value={gallery.region}
                  onChange={(event) => galleryField("region", event.target.value)}
                />
              </Field>
              <Field label="Access Key">
                <input
                  className={input}
                  value={gallery.accessKey}
                  onChange={(event) => galleryField("accessKey", event.target.value)}
                />
              </Field>
              <Field
                label="Secret Key"
                hint={hasGallerySecret ? "已保存，留空表示不修改" : undefined}
              >
                <input
                  type="password"
                  className={input}
                  value={gallery.secretKey}
                  onChange={(event) => galleryField("secretKey", event.target.value)}
                />
              </Field>
            </>
          )}
          <Field label="Bucket">
            <input
              className={input}
              value={gallery.bucket}
              onChange={(event) => galleryField("bucket", event.target.value)}
              placeholder="images"
            />
          </Field>
          <Field label="前缀" hint="留空表示整个桶">
            <input
              className={input}
              value={gallery.prefix}
              onChange={(event) => galleryField("prefix", event.target.value)}
              placeholder="（整个桶）"
            />
          </Field>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => test("gallery")}
            className="h-7 rounded-md border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            测试连接
          </button>
        </div>
      </Card>

      <div className="flex items-center justify-end gap-3 pt-1">
        {message && (
          <span className="min-w-0 max-w-[280px] truncate text-[11.5px] text-faint" title={message}>
            {message}
          </span>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="h-8 rounded-md lm-btn-accent px-3.5 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          保存
        </button>
      </div>
    </div>
  );
}
