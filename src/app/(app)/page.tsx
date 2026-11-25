import Link from "next/link";
import { CalendarDays, Sparkles } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { listPages } from "@/lib/pages";
import { readAppIdentity } from "@/lib/app-identity";
import { NewPageButton } from "@/components/new-page-button";
import { HomeTabs } from "@/components/home-tabs";

export const dynamic = "force-dynamic";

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
  const app = readAppIdentity();
  const pages = listPages();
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
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <CalendarDays size={14} />
          今日笔记
        </Link>
        <Link
          href="/review"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <Sparkles size={14} />
          每日回顾
        </Link>
      </div>

      <HomeTabs pages={pages} initialTag={params.tag ?? null} />    </div>
  );
}
