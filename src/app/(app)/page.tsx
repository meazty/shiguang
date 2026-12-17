import Link from "next/link";
import { CalendarDays, Sparkles } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { cookies } from "next/headers";
import { accountForTokenAsync } from "@/lib/accounts";
import { activeWorkspacePagesAsync } from "@/lib/isolation";
import { asyncGetDoc } from "@/lib/pages-async";
import { asyncReadAppIdentity } from "@/lib/app-identity";
import { NewPageButton } from "@/components/new-page-button";
import { HomeTabs } from "@/components/home-tabs";

export const dynamic = "force-dynamic";

function countWords(json: string | null): number {
  if (!json) return 0;
  try {
    const blocks = JSON.parse(json);
    let total = 0;
    const visit = (value: unknown) => {
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (!value || typeof value !== "object") return;
      const node = value as {
        text?: unknown;
        content?: unknown;
        children?: unknown;
      };
      if (typeof node.text === "string") {
        const cjk = node.text.match(/[\u3400-\u9fff]/g)?.length ?? 0;
        const latin = node.text
          .replace(/[\u3400-\u9fff]/g, " ")
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;
        total += cjk + latin;
      }
      if (Array.isArray(node.content)) visit(node.content);
      if (Array.isArray(node.children)) visit(node.children);
    };
    visit(blocks);
    return total;
  } catch {
    return 0;
  }
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string }>;
}) {
  const params = await searchParams;
  const app = await asyncReadAppIdentity();
  const token = (await cookies()).get("sg_session")?.value;
  const account = await accountForTokenAsync(token);
  const pages = account ? await activeWorkspacePagesAsync(account) : [];
  const docs = await Promise.all(pages.map((page) => asyncGetDoc(page.id)));
  const totalWords = docs.reduce(
    (total, doc) => total + countWords(doc),
    0,
  );
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekPages = pages.filter(
    (page) => new Date(page.updatedAt).getTime() >= weekAgo,
  ).length;
  const today = new Date().toLocaleDateString("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).replace("星期", " · 星期");

  return (
    <div className="page-shell mx-auto w-full px-6 py-12 md:px-12">
      <div className="home-brand mb-9 flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-card)] bg-ink text-[18px] font-semibold text-canvas">
          {app.logo ? (
            <PageIcon icon={app.logo} size={44} />
          ) : (
            app.name.slice(0, 1)
          )}
        </span>
        <div className="min-w-0">
          <p className="text-[22px] font-bold leading-tight tracking-[-0.02em]">
            {app.name}
          </p>
          <p className="mt-0.5 truncate text-[12.5px] text-faint">
            {app.description}
          </p>
        </div>
      </div>

      <p className="text-[12px] tracking-wide text-faint">{today}</p>
      <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
        {greeting()}，写点什么？
      </h1>
      <p className="mt-2 text-[14px] text-muted">
        安静地记录想法，一切都保存在你自己的电脑里。
      </p>
      <div className="mt-6 flex items-center gap-2">
        <NewPageButton />
        <Link
          href="/daily"
          className="lm-btn-secondary h-8 gap-1.5 px-3 text-[13px]"
        >
          <CalendarDays size={14} />
          今日笔记
        </Link>
        <Link
          href="/review"
          className="lm-btn-secondary h-8 gap-1.5 px-3 text-[13px]"
        >
          <Sparkles size={14} />
          每日回顾
        </Link>
      </div>

      <div className="mt-7 grid grid-cols-3 overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-surface/40">
        {[
          { value: pages.length, label: "页面" },
          { value: totalWords, label: "总字数" },
          { value: weekPages, label: "本周更新" },
        ].map((item, index) => (
          <div
            key={item.label}
            className={`px-4 py-3 ${index > 0 ? "border-l border-line" : ""}`}
          >
            <p className="text-[17px] font-semibold tabular-nums tracking-[-0.02em] text-ink">
              {item.value.toLocaleString("zh-CN")}
            </p>
            <p className="mt-0.5 text-[10.5px] tracking-wide text-faint">
              {item.label}
            </p>
          </div>
        ))}
      </div>

      <HomeTabs pages={pages} initialTag={params.tag ?? null} />    </div>
  );
}
