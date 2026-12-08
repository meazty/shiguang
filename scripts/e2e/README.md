# E2E 冒烟

统一的可复跑端到端冒烟测试。取代 `scripts/` 顶层那批一次性 puppeteer 脚本用于回归主链路；那些脚本保留作单项深挖。

## 用法

```bash
pnpm build          # e2e 需要 .next 构建产物
pnpm e2e            # API + UI
pnpm e2e:api        # 仅 API
pnpm e2e:ui         # 仅 UI（需要本机 Chrome）
pnpm e2e:pg         # PostgreSQL 模式（PGlite 线协议，无需 Docker）
pnpm e2e:pg-real    # 外部真实 PostgreSQL（PG* 环境变量，自动建/删临时库）
pnpm e2e:pg-temp    # 临时真实 PostgreSQL 集群（initdb 自建，跑完删除；含旧库迁移补列）
pnpm e2e:pg-sync    # PostgreSQL 双实例 + S3 同步（推送/拉取/冲突/附件/墓碑）
pnpm e2e:backup-drill  # 加密备份空实例恢复演练（SQLite + PG）
pnpm e2e:legacy-storage # 旧附件/旧备份迁移（自动 + 手动 + 幂等 + 冲突）
pnpm e2e:email        # 邮件摘要（本地 SMTP sink、提及/回复、开关、免打扰与权限）
pnpm e2e:ai           # AI 服务商（本地 OpenAI 兼容 mock：免密钥、重试、错误提示、用量隔离）
pnpm e2e:update       # 检查更新（本地发布源 mock：版本比较、缓存、强制刷新、异常降级）
pnpm e2e:import       # Obsidian 仓库 ZIP 导入（frontmatter、标签、双链、附件嵌入、目录过滤）
node scripts/e2e/db-views-ui.mjs  # 数据表多视图 UI 深挖（画廊/列表/看板分组/日历日期）
node scripts/e2e/market-ui.mjs    # 模板市场 UI 深挖（安装/修复/详情页/导入导出与覆盖更新/合集导入确认/搜索/排序分页/启停/卸载）
node scripts/e2e/whiteboard-ui.mjs # 画板 UI 深挖（历史版本预览/多画板懒加载/触摸手势与双指捏合）
node scripts/e2e/graph-ui.mjs     # 知识图谱 UI 深挖（节点/连线/搜索/详情/孤立过滤）
node scripts/e2e/sidebar-settings-ui.mjs  # 侧边栏入口开关（待办/收集箱/图谱/市场/持久化）
node scripts/e2e/ui-visual-checks.mjs     # 登录双模式、账户/成员/回收站/备份/关于页视觉检查（截图到 shots/）
```

默认**自举一个隔离实例**：在系统临时目录建一个一次性 SQLite 库，用 `/api/setup/install` 创建 owner，跑完自动删除，不碰你的真实数据。

## PostgreSQL 模式

`pnpm e2e:pg` 不依赖 Docker：`pg-socket.mjs` 用 `@electric-sql/pglite` + `@electric-sql/pglite-socket` 在本机 PG 线协议端口上暴露一个临时 PGlite 实例，`pg-run.mjs` 再让生产构建以 `SHIGUANG_DB_PROVIDER=postgres` 启动并跑完整链路：安装向导写入 PostgreSQL → 重启 → 页面/搜索/反向链接/标签/版本/评论/分享 → 数据表格（jsonb）→ 外围（标签、任务、复习提醒、收集箱、通知、存储、同步状态）→ 成员与权限 → JSON 导出 → JSON 恢复 → 搜索索引重建。

| 变量 | 默认 | 用途 |
|---|---|---|
| `E2E_PG_PORT` | `3412` | 被测 Web 服务端口 |
| `E2E_PG_SOCKET_PORT` | `55432` | PGlite 线协议端口 |

注意：`pg-socket.mjs` 必须先动态导入并预热一次命名空间导出（该包 chunk 重导出在 Node 下首个读取可能为 `undefined`）；默认 shell 的 Node 16 无法运行，请使用项目要求的 Node ≥22.5。

### 真实 PostgreSQL

`pnpm e2e:pg-real` 通过标准 `PGHOST` / `PGPORT` / `PGUSER` / `PGPASSWORD`（可选 `PGDATABASE`、`PGSSLMODE=require`）连接管理库，创建一个一次性数据库，委托 `pg-run.mjs` 跑完整链路，结束后强制断开连接并删除该库。凭据只存在于进程环境变量中，不写入脚本或日志；请勿把连接串提交到仓库。管理账号需要 `CREATEDB` 权限。

```bash
PGHOST=… PGPORT=5433 PGUSER=… PGPASSWORD=… pnpm e2e:pg-real
```

也可设置 `E2E_PG_URL` 直接让 `pg-run.mjs` 复用既有数据库（该库会被安装/恢复流程改写，务必使用专用空库）。

### 临时 PostgreSQL 集群

`pnpm e2e:pg-temp` 不依赖已有数据库：用本机 PostgreSQL 的 `initdb` 在系统临时目录初始化一次性集群，
`pg_ctl` 起在随机回环端口，然后：

1. 以 `E2E_PG_URL` 委托 `pg-run.mjs` 跑完整链路（安装向导、重启、页面/搜索/备份恢复、双账号隔离）；
2. 模拟旧库：删除 `accounts.totp_last_step` 与 `schema_migrations` 中的 `2026-12-03-totp-replay`；
3. 以 `DATABASE_URL` + `SHIGUANG_DB_PROVIDER=postgres` 重启生产构建，
   断言启动迁移自动补回列、写回迁移记录，且日志出现 `[migrate] postgres applied=1`。

结束后 `pg_ctl stop -m immediate` 并删除临时目录；凭据只用 trust 认证的本机随机端口，不涉及密码。

```bash
pnpm e2e:pg-temp
# PostgreSQL 未在 PATH 时指定 bin 目录：
PG_BIN=D:\\App\\Exploit\\PostgreSQL\\bin pnpm e2e:pg-temp
```

Windows 上 `pg_ctl` 必须丢弃 stdio（脚本已处理）：否则新 postgres 会继承管道句柄，
同步等待 EOF 会永久阻塞。


## 两种模式

| 模式 | 触发 | 说明 |
|---|---|---|
| 自举 | 默认 | 临时库 + 端口 3310/3320/…，自动安装 owner（`e2e` / `E2e-pass-123`） |
| 外部 | 设置 `E2E_BASE_URL` | 直接打已运行的实例，不再自举 |

外部模式下登录凭据通过环境变量提供；缺失时已登录流程会 `SKIP`，未登录检查照常跑。

## 环境变量

| 变量 | 默认 | 用途 |
|---|---|---|
| `E2E_BASE_URL` | — | 指定外部实例，例如 `http://localhost:3210` |
| `E2E_USERNAME` | `e2e` | 登录用户名 |
| `E2E_PASSWORD` | `E2e-pass-123` | 登录密码 |
| `CHROME_PATH` | 自动探测 | Chrome/Edge 可执行文件路径 |

## 覆盖范围

- 未登录：`/api/pages` 401、`/api/health` 200、`/login` 200、`/` 跳登录
- 已登录：会话有效、建页、保存/读取文档、搜索命中、创建分享并只读访问、历史版本、评论、未知页 404
- UI：登录页表单、应用外壳、编辑器挂载、404 文案、无严重前端报错

## 扩展

- 新增 API 断言：在 `run.mjs` 的 `apiSuite` 里用 `req(base, path, { headers:{cookie} })` + `checker.check(...)`。
- 新增 UI 断言：在 `uiSuite` 里复用同一个 `page`，断言尽量宽松（选择器/文案），避免像素级脆弱判断。
- 需要登录态：`cookie` 参数已注入到浏览器，直接访问受保护路由即可。

## CI

`.github/workflows/ci.yml` 在 `Build` 之后安装 Chrome（`browser-actions/setup-chrome`）并执行 `pnpm e2e`；自举临时实例，无需外部凭据或数据库。
