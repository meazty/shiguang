"use client";

import { useEffect, useState } from "react";
import { ArrowCounterClockwise, Download } from "@/components/ui/icons";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __pwaInstallPrompt?: InstallPrompt;
  }
}

export function PwaSettings() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(() =>
    typeof window !== "undefined" ? window.__pwaInstallPrompt ?? null : null,
  );
  const [installed, setInstalled] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(display-mode: standalone)").matches,
  );
  const [updateReady, setUpdateReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onReady = () => setPrompt(window.__pwaInstallPrompt ?? null);
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      window.__pwaInstallPrompt = undefined;
    };
    const onUpdate = () => setUpdateReady(true);
    window.addEventListener("shiguang:install-ready", onReady);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("shiguang:sw-update", onUpdate);
    return () => {
      window.removeEventListener("shiguang:install-ready", onReady);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("shiguang:sw-update", onUpdate);
    };
  }, []);

  async function install() {
    if (!prompt || busy) return;
    setBusy(true);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      window.__pwaInstallPrompt = undefined;
      setPrompt(null);
    } finally {
      setBusy(false);
    }
  }

  async function update() {
    if (busy) return;
    setBusy(true);
    const registration = await navigator.serviceWorker?.getRegistration();
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
    setTimeout(() => window.location.reload(), 350);
  }

  return (
    <>
      <div className="flex flex-col gap-2.5 border-b border-line py-3.5 last:border-0 md:flex-row md:items-start md:justify-between md:gap-10">
        <div>
          <p className="text-[14px] font-medium text-ink">安装拾光</p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-faint">
            安装到桌面后可独立打开，离线仍能进入首页与本机草稿。
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {installed ? (
            <span className="rounded-full bg-accent-soft px-2 py-1 text-[11px] text-accent">
              已安装
            </span>
          ) : prompt ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void install()}
              className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              <Download size={14} />
              {busy ? "安装中…" : "安装到桌面"}
            </button>
          ) : (
            <span className="text-[11px] text-faint">
              可从浏览器菜单安装
            </span>
          )}
        </div>
      </div>
      {updateReady && (
        <div className="flex items-center justify-between gap-3 border-b border-line py-3.5">
          <div>
            <p className="text-[13px] text-ink">新版本已准备好</p>
            <p className="mt-0.5 text-[11.5px] text-faint">
              刷新后使用最新版本
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void update()}
            className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] bg-ink px-2.5 text-[12px] text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <ArrowCounterClockwise size={13} />
            刷新更新
          </button>
        </div>
      )}
    </>
  );
}
