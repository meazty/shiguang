import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, MagnifyingGlass } from "@/components/ui/icons";
import { listPages } from "@/lib/pages";
import { tagColorClass } from "@/lib/tag-color";
import { relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ tag: string }>;
  searchParams: Promise<{ sort?: string; q?: string }>;
};

function tagName(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  return { title: `#${tagName(tag)}` };
}

export default async function TagDetailPage({
  params,
  searchParams,
}: Params) {
  const { tag: raw } = await params;
  const { sort: sortParam, q: qParam } = await searchParams;
  const sort = sortParam === "title" ? "title" : "updated";
  const query = (qParam ?? "").trim();
  const tag = tagName(raw);
  const tagged = listPages().filter((page) =>
    (page.tags ?? []).includes(tag),
  );
  const pages = (query
    ? tagged.filter((page) =>
        (page.title.trim() || "未命名").toLowerCase().includes(query.toLowerCase()),
      )
    : tagged
  ).sort((a, b) =>
    sort === "title"
      ? (a.title.trim() || "未命名").localeCompare(
          b.title.trim() || "未命名",
          "zh-CN",
        )
      : b.updatedAt.localeCompare(a.updatedAt),
  );

  const sortHref = (next: "updated" | "title") => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (next === "title") params.set("sort", "title");
    const suffix = params.toString();
    return `/tags/${encodeURIComponent(tag)}${suffix ? `?${suffix}` : ""}`;
  };

  return (
    <div className="page-shell mx-auto w-full px-6 py-10 md:px-10">
      <Link
        href="/tags"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回标签
      </Link>

      <div className="mt-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-[12px] tracking-wide text-faint">标签</p>
          <h1 className="mt-2 flex items-center gap-2 text-[28px] font-bold leading-tight tracking-[-0.02em]">
            <span
              className={`tag-dot h-2.5 w-2.5 rounded-full ${tagColorClass(tag)}`}
            />
            #{tag}
          </h1>
          <p className="mt-1.5 text-[12.5px] text-faint">
            {query
              ? `找到 ${pages.length} 个页面`
              : tagged.length > 0
                ? `${tagged.length} 个页面`
                : "还没有页面使用这个标签"}
          </p>
        </div>
        <span
          className={`tag-chip flex h-10 w-10 items-center justify-center rounded-full border ${tagColorClass(tag)}`}
        >
          <FileText size={18} />
        </span>
      </div>

      <div className="mt-6 flex items-center gap-1.5">
        <Link
          href={sortHref("updated")}
          className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
            sort === "updated"
              ? "border-ink/25 bg-hover text-ink"
              : "border-line text-faint hover:bg-hover hover:text-muted"
          }`}
        >
          最近更新
        </Link>
        <Link
          href={sortHref("title")}
          className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
            sort === "title"
              ? "border-ink/25 bg-hover text-ink"
              : "border-line text-faint hover:bg-hover hover:text-muted"
          }`}
        >
          标题
        </Link>
      </div>

      <form
        action={`/tags/${encodeURIComponent(tag)}`}
        method="get"
        className="mt-3 flex max-w-[380px] items-center gap-2"
      >
        {sort === "title" && <input type="hidden" name="sort" value="title" />}
        <div className="relative flex-1">
          <MagnifyingGlass
            size={13}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            name="q"
            defaultValue={query}
            placeholder="搜索页面标题"
            className="lm-field h-8 w-full pl-8 pr-2 text-[12px] outline-none placeholder:text-faint"
          />
        </div>
        <button
          type="submit"
          className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          搜索
        </button>
        {query && (
          <Link
            href={sortHref(sort)}
            className="text-[11px] text-faint transition-colors hover:text-ink"
          >
            清空
          </Link>
        )}
      </form>

      {pages.length === 0 ? (
        <div className="mt-8 rounded-[var(--lm-radius-card)] border border-dashed border-line px-6 py-16 text-center">
          <p className="text-[13px] text-muted">
            {query ? "没有匹配的页面" : "这个标签下还没有页面"}
          </p>
          <p className="mt-1 text-[11.5px] text-faint">
            {query
              ? "换个关键词，或点「清空」查看全部页面。"
              : `在页面标题下添加 #${tag} 后会出现在这里。`}
          </p>
        </div>
      ) : (
        <div className="mt-8 overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
          {pages.map((page) => (
            <Link
              key={page.id}
              href={`/p/${page.id}`}
              className="flex items-center gap-3 border-b border-line px-4 py-3.5 transition-colors last:border-0 hover:bg-hover"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-faint">
                {page.icon ? (
                  <span className="text-[16px] leading-none">{page.icon}</span>
                ) : (
                  <FileText size={15} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium text-ink">
                  {page.title.trim() || "未命名"}
                </span>
                <span className="mt-0.5 block text-[11px] text-faint">
                  更新于 {relativeTime(page.updatedAt)}
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-faint">
                {page.pinned ? "已收藏" : ""}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
