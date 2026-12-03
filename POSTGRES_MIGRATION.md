# PostgreSQL 支持说明

更新于 2026-12-01。PostgreSQL 已是完整运行时，不再是"目标结构"或"待落地方案"：安装向导可直接选用，业务读写走异步适配层，搜索、备份、同步接口与外围能力均已适配，并有独立的 PostgreSQL 端到端验证。

默认仍是 SQLite（单文件、零配置）；不满足 PostgreSQL 运行条件时自动回落 SQLite。

## 运行时选择

| 来源 | 配置 |
| --- | --- |
| 环境变量 | `DATABASE_URL=postgresql://...` + `SHIGUANG_DB_PROVIDER=postgres` + `SHIGUANG_PG_ENABLE=1` |
| 安装向导 `install.json` | `{ "provider": "postgres", "databaseUrl": "...", "pgEnabled": true }` |

判定逻辑在 [src/lib/database-config.ts](src/lib/database-config.ts)：三项条件缺一即不启用，由 [src/lib/db/client.ts](src/lib/db/client.ts) 的 `getAsyncDbAdapter()` 回落到异步 SQLite 包装。

安装流程：`/setup` 选择 PostgreSQL 并填写连接串 → `/api/setup/install` 校验连通性并应用 `db/postgres/schema.sql`（全部 `IF NOT EXISTS`，可重复执行）→ 写入 `install.json` 并提示重启。

## 架构

### 数据层

- [src/lib/db/adapter.ts](src/lib/db/adapter.ts)：`DbAdapter` / `AsyncDbAdapter` 接口定义。
- [src/lib/db/sqlite-adapter.ts](src/lib/db/sqlite-adapter.ts)：`node:sqlite` 同步实现；[src/lib/db/async-sqlite-adapter.ts](src/lib/db/async-sqlite-adapter.ts) 将其包装为异步接口，保证两条路径行为一致。
- [src/lib/db/postgres-adapter.ts](src/lib/db/postgres-adapter.ts) + [src/lib/db/postgres-pool.ts](src/lib/db/postgres-pool.ts)：`pg.Pool` 实现，连接级事务，时间统一返回 ISO 字符串。
- 业务代码（页面、文档版本、评论、分享、通知、收件箱、每日笔记、任务/回顾、数据表格、账号与管理员接口）统一通过 `getAsyncDbAdapter()` 访问，不再假定同步调用。

### Schema 与迁移

- 目标 DDL：[db/postgres/schema.sql](db/postgres/schema.sql)。共 30 张表，安装时全量幂等应用。
- 全文搜索表 `page_search`，`search_vector = to_tsvector('simple', title || body)`，GIN 索引 `idx_page_search`。
- 增量迁移：[src/lib/db/postgres-migrate.ts](src/lib/db/postgres-migrate.ts) 中的 `MIGRATIONS` 数组，执行记录写入 `schema_migrations`。当前版本：

  | 版本 | 内容 |
  | --- | --- |
  | `2026-11-28-account-security` | 账号注销/禁用时间、访问密钥字段 |
  | `2026-11-28-auth-events` | 登录事件表 |
  | `2026-11-28-recovery-codes` | 恢复码表 |
  | `2026-11-28-account-requests` | 账号申请/审批表 |
  | `2026-11-28-databases` | 数据表格（jsonb） |
  | `2026-12-01-account-requests-review` | 审批审核字段（reviewed_at 等） |
  | `2026-12-01-soft-delete-databases` | 数据表格软删除 |
  | `2026-12-01-inherit-page-workspace` | 页面继承所属空间 |
  | `2026-12-01-schema-parity` | 与 SQLite 结构对齐 |

- 运维入口：`GET /api/database/migrate` 查看状态，`POST /api/database/migrate` 补齐迁移（管理员，仅 PostgreSQL 模式）。

### 全文搜索

- PostgreSQL：[src/lib/search-async.ts](src/lib/search-async.ts) 使用 `websearch_to_tsquery('simple', ...)` 匹配 `page_search.search_vector`，`ts_rank` 排序。
- 回退：查询过短（< 2 字符）或无命中时改用 `ILIKE`，覆盖 `pages.title`、`page_docs.doc` 与 `pages.tags::text`。
- SQLite 侧保持 `page_fts` MATCH + `bm25` 不变。

### 备份与恢复

| 能力 | PostgreSQL 模式 | SQLite 模式 |
| --- | --- | --- |
| 逻辑导出 | `GET /api/backups/export`（JSON） | 同左 |
| 恢复 | `POST /api/backups/restore-pg`（multipart JSON） | 文件快照恢复 |
| 健康检查 | `GET /api/backups/health` 返回 `integrity: "postgres"` | 快照完整性检查 |
| 文件快照 / 加密快照 | 明确返回 400，提示使用文件备份 | 可用 |

S3 远程备份的上传与远程删除两条路径在两种模式下都可用；PG 模式下不允许用 SQLite 文件快照覆盖数据库。

### 同步

- `/api/sync/{status,run,progress,cancel}` 不再返回 501，[src/lib/sync.ts](src/lib/sync.ts) 全异步实现。
- `sync_state` / `sync_tombstones` 已纳入 PostgreSQL schema；实际同步仍需配置对象存储（S3 兼容），未配置时接口正常返回 `configured: false`。

### 部署形态

- Docker：可选 `postgres:17-alpine`（compose profile），运行镜像已包含 `db/` 目录。
- fnOS：安装包内 `app/db/postgres/schema.sql`，安装向导与 Docker 一致地支持选择 PostgreSQL。

## 验证

| 套件 | 覆盖范围 | 结果（2026-12-01） |
| --- | --- | --- |
| `pnpm test` | 单元测试（vitest） | 40/40 |
| `pnpm e2e` | SQLite 全链路，含 Chrome UI 与共享下拉交互（鼠标 + 键盘） | 52/52 |
| `pnpm e2e:pg` | PostgreSQL 全链路 | 58/58 |
| `tsc --noEmit` | 类型检查 | 通过 |

PostgreSQL e2e 流程：安装 → 重启 → 登录 → 页面/文档版本/搜索/反链/评论/分享/回收站/每日笔记/数据表格/任务/回顾/收件箱/提醒 → 存储与本地附件上传回读 → 离线索引 → 同步状态 → 成员权限与注册审批 → JSON 备份与恢复。

运行方式：基于 PGlite（`@electric-sql/pglite` + `pglite-socket`）走真实 PG 线协议，无需 Docker。要求 Node ≥ 22.5（CI 用 Node 22，本地以 Node 24 验证）；默认端口 `E2E_PG_PORT=3412`、`E2E_PG_SOCKET_PORT=55432`，可用环境变量覆盖。CI 中由 `.github/workflows/ci.yml` 执行 `pnpm e2e:pg`。

## 已知边界

- **不做 SQLite → PostgreSQL 自动迁移**：切换数据库类型等于切换实例，历史数据需通过 JSON 导出/恢复（或全新部署）搬运。
- PostgreSQL 模式下不提供 SQLite 文件快照备份，备份统一走 JSON 导出/恢复。
- 真实 S3 同步上传未纳入 e2e（接口与表结构就绪，需配置对象存储后单独验证）。
- 附件始终存放在本地磁盘或 S3（按 `accounts/<accountId>/` 前缀），与数据库类型无关。
- PGlite 是线协议级模拟，不是真实服务器；正式发版前建议在真实 PostgreSQL 上补一次安装/登录/搜索冒烟。
