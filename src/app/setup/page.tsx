import Link from "next/link";
import { checkDatabase, databaseStatus } from "@/lib/database-config";
import { SetupForm } from "./setup-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "数据库设置 · 拾光",
};

export default async function SetupPage() {
  const status = databaseStatus();
  const health = await checkDatabase();
  const isPostgres = status.provider === "postgres";

  return (
    <main className="min-h-dvh bg-[var(--bg)] px-6 py-16 text-[var(--text)]">
      <div className="mx-auto w-full max-w-2xl">
        <p className="text-xs tracking-[0.18em] text-[var(--muted)]">
          GATHERLIGHT SETUP
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          选择数据存储方式
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          自托管安装时可以选择 SQLite 或 PostgreSQL。配置写入数据目录的 install.json，修改后需要重启服务。
        </p>

        <section className="mt-8 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-medium">当前配置</h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                provider：{status.provider} · 运行时：{status.runtime}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs ${
                health.ok
                  ? "bg-emerald-500/10 text-emerald-600"
                  : "bg-rose-500/10 text-rose-600"
              }`}
            >
              {health.ok ? "连接正常" : "连接失败"}
            </span>
          </div>
          <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
            {health.detail}
          </p>
        </section>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-medium">SQLite</h2>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              零配置、单文件，适合个人和小团队。当前完整可用。
            </p>
            <pre className="mt-4 overflow-x-auto rounded-xl bg-[var(--bg)] p-3 text-[11px] leading-5 text-[var(--muted)]">
{`SHIGUANG_DB_PROVIDER=sqlite
SHIGUANG_DB=/data/shiguang.db`}
            </pre>
          </section>

          <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">PostgreSQL</h2>
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-600">
                已支持
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              适合公网多人部署。运行时切换、账号隔离、JSON 备份恢复均已支持。
            </p>
            <pre className="mt-4 overflow-x-auto rounded-xl bg-[var(--bg)] p-3 text-[11px] leading-5 text-[var(--muted)]">
{`SHIGUANG_DB_PROVIDER=postgres
DATABASE_URL=postgres://...`}
            </pre>
          </section>
        </div>

        <SetupForm />

        <p className="mt-6 text-xs leading-5 text-[var(--muted)]">
          PostgreSQL 与 SQLite 均受支持；保存后需要重启服务，当前数据库不会自动迁移。
        </p>

        <Link
          href="/login"
          className="lm-btn-accent mt-8 inline-flex h-10 items-center rounded-xl px-4 text-sm font-medium"
        >
          前往登录
        </Link>
      </div>
    </main>
  );
}
