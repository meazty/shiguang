"use client";

import { useEffect, useState } from "react";
import { PageIcon } from "@/components/page-icon";
import { IconPicker } from "@/components/page/pickers";

type Identity = {
  name: string;
  logo: string | null;
  description: string;
};

export function AppIdentitySettings() {
  const [identity, setIdentity] = useState<Identity>({
    name: "拾光",
    logo: null,
    description: "把散落的片刻收进一页纸",
  });
  const [logoOpen, setLogoOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/app-identity")
      .then((response) => response.json())
      .then((data: { identity?: Identity }) => {
        if (data.identity) setIdentity(data.identity);
      })
      .catch(() => setMessage("读取应用信息失败"));
  }, []);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/app-identity", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(identity),
      });
      const data = (await response.json()) as { identity?: Identity };
      if (!response.ok || !data.identity) throw new Error("保存失败");
      setIdentity(data.identity);
      setMessage("已保存");
      window.dispatchEvent(
        new CustomEvent("shiguang:app-identity", { detail: data.identity }),
      );
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={() => setLogoOpen(true)}
            className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-surface text-[24px]"
            title="更换 Logo"
          >
            {identity.logo ? (
              <PageIcon icon={identity.logo} size={56} />
            ) : (
              identity.name.slice(0, 1)
            )}
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-ink">应用 Logo</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-faint">
              用于侧边栏左上角、浏览器标题与登录页；支持 emoji、线性图标与上传图片。
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 border-t border-line pt-4">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">应用名称</span>
            <input
              value={identity.name}
              onChange={(event) =>
                setIdentity((prev) => ({ ...prev, name: event.target.value }))
              }
              className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">简介</span>
            <textarea
              value={identity.description}
              onChange={(event) =>
                setIdentity((prev) => ({
                  ...prev,
                  description: event.target.value,
                }))
              }
              rows={3}
              placeholder="一句话介绍这个笔记本"
              className="lm-field w-full resize-none px-2.5 py-2 text-[12.5px] leading-relaxed outline-none placeholder:text-faint"
            />
          </label>
        </div>

        <div className="mt-4 flex items-center justify-end gap-3">
          {message && <span className="text-[11.5px] text-faint">{message}</span>}
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="h-8 rounded-[var(--lm-radius-control)] bg-ink px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            保存
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-faint">
        这是「拾光」本身的品牌信息，所有工作空间共用；空间名称、图标与简介在
        「工作空间 → 通用」里单独设置。
      </p>

      <IconPicker
        open={logoOpen}
        onClose={() => setLogoOpen(false)}
        onChange={(logo) => setIdentity((prev) => ({ ...prev, logo }))}
      />
    </div>
  );
}
