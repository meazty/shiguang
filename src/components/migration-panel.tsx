"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload } from "@/components/ui/icons";

export function MigrationPanel() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function importArchive(file: File) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/export/import", {
        method: "POST",
        body: form,
      });
      const data = (await response.json()) as {
        imported?: number;
        attachments?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "导入失败");
      setMessage(
        `已导入 ${data.imported ?? 0} 个页面、${data.attachments ?? 0} 个附件`,
      );
      router.refresh();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-4 pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <p className="text-[13.5px] font-medium text-ink">导出工作空间</p>
        <p className="mt-1 text-[12px] leading-relaxed text-faint">
          打包全部页面树、Markdown、文档 JSON 与附件，生成可迁移的 ZIP。
        </p>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              window.location.href = "/api/export/full";
            }}
            className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-ink transition-colors hover:bg-hover"
          >
            <Download size={14} />
            导出 ZIP
          </button>
        </div>
      </div>

      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <p className="text-[13.5px] font-medium text-ink">导入工作空间</p>
        <p className="mt-1 text-[12px] leading-relaxed text-faint">
          支持拾光导出的整包 ZIP，以及 Notion / Obsidian 导出的 Markdown ZIP；会新建页面并保留层级，不会覆盖现有内容。
        </p>
        <div className="mt-3 flex justify-end">
          <input
            ref={input}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importArchive(file);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12.5px] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Upload size={14} />
            {busy ? "导入中…" : "选择 ZIP"}
          </button>
        </div>
      </div>

      <p className="text-[11.5px] leading-relaxed text-faint">
        Obsidian 导入会读取 frontmatter 的 title 与 tags，展开 `[[双链]]` 文本并替换 `![[附件]]`；
        Notion 导入解析标题、段落、标题层级、列表、引用、代码块与图片；附件会复制到本地并重写链接。
      </p>
      {message && <p className="text-[12px] text-muted">{message}</p>}
    </div>
  );
}
