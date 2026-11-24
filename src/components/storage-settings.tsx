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

const EMPTY: S3Form = {
  endpoint: "",
  region: "us-east-1",
  bucket: "images",
  accessKey: "",
  secretKey: "",
  prefix: "shiguang/",
};

export function StorageSettings() {
  const [mode, setMode] = useState<"local" | "s3">("local");
  const [form, setForm] = useState<S3Form>(EMPTY);
  const [hasSecret, setHasSecret] = useState(false);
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
          bucket: data.s3?.bucket ?? "images",
          accessKey: data.s3?.accessKey ?? "",
          secretKey: "",
          prefix: data.s3?.prefix ?? "shiguang/",
        });
      })
      .catch(() => setMessage("读取存储配置失败"));
  }, []);

  function field(key: keyof S3Form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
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
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "保存失败");
      setHasSecret(hasSecret || Boolean(form.secretKey));
      setMessage(mode === "s3" ? "已保存，S3 上传已启用" : "已保存，使用本地存储");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMessage("连接中…");
    try {
      const response = await fetch("/api/storage", { method: "POST" });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "连接失败");
      setMessage(`连接成功，可用桶：${(data.buckets ?? []).join("、") || "（无）"}`);
    } catch (error) {
      setMessage(`连接失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const input =
    "lm-field h-8 w-full px-2 text-[12.5px] outline-none placeholder:text-faint";

  return (
    <div className="space-y-3">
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
                placeholder="us-east-1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] text-faint">Bucket</span>
              <input
                className={input}
                value={form.bucket}
                onChange={(event) => field("bucket", event.target.value)}
                placeholder="images"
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
              <span className="text-[11.5px] text-faint">
                图库前缀（上传与图库列表都使用这个目录）
              </span>
              <input
                className={input}
                value={form.prefix}
                onChange={(event) => field("prefix", event.target.value)}
                placeholder="shiguang/"
              />
            </label>
          </div>
          <p className="text-[11px] leading-relaxed text-faint">
            配置后上传的图片/文件会写入该桶；封面与编辑器图库会列出该前缀下的图片。
          </p>
        </>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="h-8 rounded-md bg-ink px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          保存
        </button>
        <button
          type="button"
          disabled={busy || mode !== "s3"}
          onClick={test}
          className="h-8 rounded-md border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
        >
          测试连接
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
