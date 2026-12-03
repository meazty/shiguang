import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[var(--lm-radius-card)] border border-line bg-surface p-7 text-center">
        <p className="font-mono text-[12px] font-medium tracking-[0.18em] text-faint">
          404
        </p>
        <h1 className="mt-3 text-[19px] font-semibold tracking-tight text-ink">
          没有找到这个页面
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-faint">
          它可能已被删除、移动，或者链接地址不正确。
        </p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <Link
            href="/"
            className="lm-btn-accent h-8 min-w-[104px] rounded-[var(--lm-radius-control)] px-3 text-[12.5px] font-medium"
          >
            返回首页
          </Link>
          <Link
            href="/search"
            className="lm-btn-secondary h-8 min-w-[104px] rounded-[var(--lm-radius-control)] px-3 text-[12.5px]"
          >
            去搜索
          </Link>
        </div>
      </div>
    </div>
  );
}
