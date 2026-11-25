import Link from "next/link";
import { CalendarDays, Plus, Star } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { listPages, listRecentPages } from "@/lib/pages";
import { readAppIdentity } from "@/lib/app-identity";
import { NewPageButton } from "@/components/new-page-button";
import { relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export default function HomePage() {
  const app = readAppIdentity();
  const recent = listRecentPages(12);
  const favorites = listPages().filter((page) => page.pinned).slice(0, 6);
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
      </div>

      {favorites.length > 0 && (
        <section className="mt-11">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
            收藏
          </h2>
          <div className="mt-2">
            {favorites.map((page) => (
              <Link
                key={page.id}
                href={`/p/${page.id}`}
                className="group flex h-[34px] items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-hover"
              >
                <Star size={13} className="shrink-0 fill-current text-[#DFAB01]" />
                <span className="min-w-0 flex-1 truncate text-[14px]">
                  {page.title.trim() || "未命名"}
                </span>
                <span className="shrink-0 text-[11.5px] text-faint">
                  {relativeTime(page.updatedAt)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
            最近编辑
          </h2>
          <span className="text-[11.5px] text-faint">{recent.length} 篇</span>
        </div>

        {recent.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-line-strong px-6 py-16 text-center">
            <p className="text-[14px] text-muted">还没有笔记</p>
            <p className="mt-1 text-[12.5px] text-faint">
              点击「新建页面」开始，或按 ⌘K 随时搜索
            </p>
          </div>
        ) : (
          <div className="mt-2">
            {recent.map((page) => (
              <Link
                key={page.id}
                href={`/p/${page.id}`}
                className="group flex h-[34px] items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-hover"
              >
                <span className="flex w-[20px] shrink-0 items-center justify-center">
                  <PageIcon icon={page.icon} size={18} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[14px]">
                  {page.title.trim() || "未命名"}
                </span>
                <span className="shrink-0 text-[11.5px] text-faint">
                  {relativeTime(page.updatedAt)}
                </span>
              </Link>
            ))}
          </div>
        )}

        <button
          disabled
          className="mt-1 flex h-[34px] cursor-default items-center gap-2.5 rounded-md px-2 text-[13px] text-faint/70"
        >
          <Plus size={14} />
          用 ⌘K 新建页面
        </button>
      </section>
    </div>
  );
}
