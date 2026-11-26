import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
} from "@/components/ui/icons";
import { listPages } from "@/lib/pages";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

export default async function DiaryPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const params = await searchParams;
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  if (params.month && /^\d{4}-\d{2}$/.test(params.month)) {
    const [y, m] = params.month.split("-").map(Number);
    if (m >= 1 && m <= 12) {
      year = y;
      month = m - 1;
    }
  }

  const pages = listPages();
  const diaryParent = pages.find((page) => page.title.trim() === "日记");
  const daily = new Map(
    pages
      .filter(
        (page) =>
          diaryParent &&
          page.parentId === diaryParent.id &&
          /^\d{4}-\d{2}-\d{2}$/.test(page.title.trim()),
      )
      .map((page) => [page.title.trim(), page]),
  );

  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const previous = new Date(year, month - 1, 1);
  const next = new Date(year, month + 1, 1);
  const today = todayKey();
  const count = cells.filter((day) => {
    if (!day) return false;
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return daily.has(key);
  }).length;

  return (
    <div className="page-shell mx-auto w-full px-6 py-10 md:px-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回首页
      </Link>

      <div className="mt-9 flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.16em] text-faint">
            日记月历
          </p>
          <h1 className="mt-2 text-[30px] font-bold leading-none tracking-[-0.03em]">
            {year} 年 {month + 1} 月
          </h1>
          <p className="mt-2.5 flex items-center gap-1.5 text-[12px] text-faint">
            <span className="h-1 w-1 rounded-full bg-accent/70" />
            本月写了 {count} 篇日记
          </p>
        </div>
        <div className="flex items-center rounded-[var(--lm-radius-control)] border border-line bg-surface/60 p-0.5 shadow-[0_1px_2px_rgba(15,15,15,0.025)]">
          <Link
            href={`/diary?month=${monthKey(previous.getFullYear(), previous.getMonth())}`}
            className="flex h-7 w-7 items-center justify-center rounded-[calc(var(--lm-radius-control)-1px)] text-muted transition-colors hover:bg-hover hover:text-ink"
            aria-label="上个月"
          >
            <ArrowLeft size={15} />
          </Link>
          <Link
            href="/daily"
            className="flex h-7 items-center gap-1.5 rounded-[calc(var(--lm-radius-control)-1px)] px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <CalendarDays size={14} />
            今天
          </Link>
          <Link
            href={`/diary?month=${monthKey(next.getFullYear(), next.getMonth())}`}
            className="flex h-7 w-7 items-center justify-center rounded-[calc(var(--lm-radius-control)-1px)] text-muted transition-colors hover:bg-hover hover:text-ink"
            aria-label="下个月"
          >
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-7 gap-1.5 border-b border-line pb-2">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-center text-[10.5px] font-medium tracking-[0.12em] text-faint"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5">
        {cells.map((day, index) => {
          if (!day) {
            return <div key={`empty-${index}`} className="h-[72px]" />;
          }
          const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const page = daily.get(key);
          const isToday = key === today;
          return (
            <Link
              key={key}
              href={page ? `/p/${page.id}` : `/daily?date=${key}`}
              aria-label={`${month + 1} 月 ${day} 日${page ? "，已写日记" : ""}`}
              className={`group relative flex h-[72px] flex-col items-center justify-center rounded-[calc(var(--lm-radius-control)+2px)] border transition-all duration-150 ${
                page
                  ? "border-accent/15 bg-accent/5 shadow-[0_1px_2px_rgba(15,15,15,0.03)] hover:border-accent/35 hover:bg-accent/10"
                  : "border-transparent bg-surface/25 hover:bg-surface/60"
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] tabular-nums transition-colors ${
                  isToday
                    ? "bg-accent font-medium text-white"
                    : page
                      ? "font-medium text-ink"
                      : "text-muted group-hover:text-ink"
                }`}
              >
                {day}
              </span>
              {page && (
                <span className="absolute bottom-2.5 h-1 w-1 rounded-full bg-accent" />
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
