"use client";

import { useEffect, useState } from "react";

type UpdateResult = {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  url: string | null;
  notes: string | null;
  error?: string;
};

export function UpdateCheck() {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<UpdateResult | null>(null);

  async function check(force: boolean) {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/app/update${force ? "?force=1" : ""}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("check failed");
      setResult((await response.json()) as UpdateResult);
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void check(false);
  }, []);

  const label = loading
    ? "检查中…"
    : !result || result.error
      ? "暂时无法检查"
      : result.hasUpdate
        ? `发现新版本 ${result.latestVersion}`
        : "已是最新版本";

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <span
          className={`text-[12.5px] ${result?.hasUpdate ? "text-accent" : "text-muted"}`}
        >
          {label}
        </span>
        <button
          type="button"
          className="lm-btn-secondary"
          onClick={() => void check(true)}
          disabled={loading}
        >
          {loading ? "请稍候" : "检查更新"}
        </button>
      </div>
      {result?.hasUpdate && result.url && (
        <a
          href={result.url}
          target="_blank"
          rel="noreferrer"
          className="text-[12px] text-accent hover:underline"
        >
          下载 {result.latestVersion}
        </a>
      )}
      {result?.hasUpdate && (
        <p className="max-w-[300px] text-right text-[11.5px] leading-relaxed text-faint">
          下载后手动安装新版本；升级会保留数据，不会自动替换。
        </p>
      )}
    </div>
  );
}
