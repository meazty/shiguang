"use client";

import { useEffect, useState } from "react";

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

  const input =
    "lm-field h-8 w-full px-2 text-[12.5px] outline-none placeholder:text-faint";

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
          文件存储
        </p>
        <div className="flex items-center gap-1 rounded-md bg-surface p-0.5">
          {(
            [
              ["local", "本地（默认）"],
              ["s3", "S3 兼容存储"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={
                mode === key
                  ? "h-7 rounded-[4px] bg-bg px-2.5 text-[12.5px] text-ink shadow-sm"
                  : "h-7 rounded-[4px] px-2.5 text-[12.5px] text-muted hover:text-ink"
              }
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "s3" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">Endpoint</span>
                <input
                  className={input}
                  value={form.endpoint}
                  onChange={(event) => field("endpoint", event.target.value)}
                  placeholder="https://s3.example.com:9000"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">Region</span>
                <input
                  className={input}
                  value={form.region}
                  onChange={(event) => field("region", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">Bucket（文件）</span>
                <input
                  className={input}
                  value={form.bucket}
                  onChange={(event) => field("bucket", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">Access Key</span>
                <input
                  className={input}
                  value={form.accessKey}
                  onChange={(event) => field("accessKey", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">
                  Secret Key{hasSecret ? "（已保存，留空则不修改）" : ""}
                </span>
                <input
                  type="password"
                  className={input}
                  value={form.secretKey}
                  onChange={(event) => field("secretKey", event.target.value)}
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">上传前缀</span>
                <input
                  className={input}
                  value={form.prefix}
                  onChange={(event) => field("prefix", event.target.value)}
                  placeholder="shiguang/"
                />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => test("files")}
                className="h-8 rounded-md border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                测试文件存储
              </button>
            </div>
          </>
        )}
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
          图库
        </p>
        <label className="flex items-center gap-2 text-[12.5px] text-muted">
          <input
            type="checkbox"
            checked={gallery.useStorageServer}
            onChange={(event) =>
              galleryField("useStorageServer", event.target.checked)
            }
          />
          复用文件存储的服务器与密钥（仅单独指定桶）
        </label>

        <div className="grid grid-cols-2 gap-2">
          {!gallery.useStorageServer && (
            <>
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">图库 Endpoint</span>
                <input
                  className={input}
                  value={gallery.endpoint}
                  onChange={(event) => galleryField("endpoint", event.target.value)}
                  placeholder="https://other-s3.example.com"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">Region</span>
                <input
                  className={input}
                  value={gallery.region}
                  onChange={(event) => galleryField("region", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">Access Key</span>
                <input
                  className={input}
                  value={gallery.accessKey}
                  onChange={(event) => galleryField("accessKey", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] text-faint">
                  Secret Key{hasGallerySecret ? "（已保存，留空则不修改）" : ""}
                </span>
                <input
                  type="password"
                  className={input}
                  value={gallery.secretKey}
                  onChange={(event) => galleryField("secretKey", event.target.value)}
                />
              </label>
            </>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">图库 Bucket</span>
            <input
              className={input}
              value={gallery.bucket}
              onChange={(event) => galleryField("bucket", event.target.value)}
              placeholder="images"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">图库前缀（可空）</span>
            <input
              className={input}
              value={gallery.prefix}
              onChange={(event) => galleryField("prefix", event.target.value)}
              placeholder="留空表示整个桶"
            />
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => test("gallery")}
            className="h-8 rounded-md border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            测试图库
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="h-8 rounded-md bg-ink px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          保存
        </button>
        {message && (
          <span className="min-w-0 truncate text-[11.5px] text-faint" title={message}>
            {message}
          </span>
        )}
      </div>
    </div>
  );
}
