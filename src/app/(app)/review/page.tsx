import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckSquare,
  Clock,
  FileText,
  Sparkles,
} from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { buildReview } from "@/lib/review";
import { relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ todos?: string; random?: string }>;
}) {
  const params = await searchParams;
  const review = buildReview();
  const showTodos = params.todos !== "0";
  const showRandom = params.random !== "0";

  return (
    <div className="page-shell mx-auto w-full max-w-[760px] px-6 py-10 md:px-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回首页
      </Link>

      <p className="mt-8 text-[12px] tracking-wide text-faint">
        {review.dateLabel}
      </p>
      <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
        每日回顾
      </h1>
      <p className="mt-2 text-[13.5px] text-muted">
        今天编辑了 {review.stats.todayCount} 篇，留下约 {review.stats.words} 字。
      </p>

      <div className="mt-6 grid grid-cols-3 gap-2">
        <Stat label="今天编辑" value={`${review.stats.todayCount} 篇`} />
        <Stat label="未完成待办" value={`${review.stats.unfinishedCount} 个`} />
        <Stat label="昨天编辑" value={`${review.stats.yesterdayCount} 篇`} />
      </div>

      <Section title="今天" icon={<CalendarDays size={14} />}>
        {review.daily.hasContent ? (
          <div className="flex items-center justify-between gap-3 border-b border-line py-3">
            <p className="text-[13px] text-muted">今天已经写过日记了</p>
            {review.daily.pageId && (
              <Link
                href={`/p/${review.daily.pageId}`}
                className="text-[12.5px] text-accent hover:underline"
              >
                打开今日笔记
              </Link>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 border-b border-line py-3">
            <p className="text-[13px] text-muted">今天还没有写日记</p>
            <Link
              href="/daily"
              className="inline-flex h-7 items-center rounded-[var(--lm-radius-control)] bg-ink px-2.5 text-[12px] text-white"
            >
              写今日笔记
            </Link>
          </div>
        )}
        {review.todayEdited.length === 0 && (
          <p className="py-4 text-[12.5px] text-faint">今天还没有编辑页面。</p>
        )}
        {review.todayEdited.map((page) => (
          <PageRow key={page.id} page={page} />
        ))}
      </Section>

      {showTodos && (
        <Section title="未完成待办" icon={<CheckSquare size={14} />}>
          {review.todos.length === 0 && (
            <p className="py-4 text-[12.5px] text-faint">
              没有未完成的待办，今天很干净。
            </p>
          )}
          {review.todos.map((todo) => (
            <Link
              key={`${todo.pageId}-${todo.blockId}`}
              href={`/p/${todo.pageId}`}
              className="flex items-start gap-2 border-b border-line py-2.5 last:border-0 hover:bg-hover"
            >
              <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 rounded-[3px] border border-line-strong" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{todo.text}</span>
                <span className="mt-0.5 block truncate text-[11px] text-faint">
                  {todo.pageTitle}
                </span>
              </span>
            </Link>
          ))}
        </Section>
      )}

      <Section title="昨天" icon={<Clock size={14} />}>
        {review.yesterdayEdited.length === 0 && (
          <p className="py-4 text-[12.5px] text-faint">昨天没有编辑页面。</p>
        )}
        {review.yesterdayEdited.map((page) => (
          <PageRow key={page.id} page={page} />
        ))}
      </Section>

      {showRandom && review.randomPage && (
        <Section title="回顾一页" icon={<Sparkles size={14} />}>
          <Link
            href={`/p/${review.randomPage.id}`}
            className="mt-2 flex items-center gap-3 rounded-[var(--lm-radius-card)] border border-line px-3 py-3 transition-colors hover:bg-hover"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-control)] bg-surface">
              <PageIcon icon={review.randomPage.icon} size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px]">
                {review.randomPage.title.trim() || "未命名"}
              </span>
              <span className="mt-0.5 block text-[11.5px] text-faint">
                最后编辑于 {relativeTime(review.randomPage.updatedAt)}
              </span>
            </span>
          </Link>
        </Section>
      )}

      <div className="mt-10 flex items-center gap-3 border-t border-line pt-4 text-[11.5px] text-faint">
        <FileText size={14} />
        回顾只在本机生成，不会上传任何内容。
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--lm-radius-card)] border border-line px-3 py-2.5">
      <p className="text-[10.5px] uppercase tracking-[0.08em] text-faint">
        {label}
      </p>
      <p className="mt-1 text-[16px] font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-1.5 border-b border-line pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
        {icon}
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}

function PageRow({
  page,
}: {
  page: { id: string; title: string; icon: string | null; updatedAt: string };
}) {
  return (
    <Link
      href={`/p/${page.id}`}
      className="flex h-[34px] items-center gap-2.5 border-b border-line px-1 text-[13px] last:border-0 hover:bg-hover"
    >
      <span className="flex w-[20px] shrink-0 items-center justify-center">
        <PageIcon icon={page.icon} size={18} />
      </span>
      <span className="min-w-0 flex-1 truncate">
        {page.title.trim() || "未命名"}
      </span>
      <span className="shrink-0 text-[11px] text-faint">
        {relativeTime(page.updatedAt)}
      </span>
    </Link>
  );
}
