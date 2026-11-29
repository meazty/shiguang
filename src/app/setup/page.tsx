import { SetupForm } from "./setup-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "初始化 · 拾光",
};

export default function SetupPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-xl">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-[18px] font-semibold text-white">
            拾
          </span>
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.01em]">拾光</p>
            <p className="text-[11px] text-muted">Gatherlight Setup</p>
          </div>
        </div>

        <section className="rounded-[var(--lm-radius-card)] border border-line bg-surface/70 p-6 shadow-sm">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">
            初始化拾光
          </h1>
          <p className="mt-2 text-[12.5px] leading-5 text-muted">
            首次使用需要选择数据存储方式，并创建管理员账号。
          </p>
          <SetupForm />
        </section>

        <p className="mt-4 px-1 text-[11px] leading-5 text-faint">
          选择 PostgreSQL 时会初始化目标数据库；完成后需要在应用中心重启拾光。
          SQLite 与 PostgreSQL 之间的数据不会自动迁移。
        </p>
      </div>
    </main>
  );
}
