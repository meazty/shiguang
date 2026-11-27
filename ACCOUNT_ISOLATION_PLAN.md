# 多账户数据隔离计划

## 目标

每个登录账号只看到、只修改自己的数据：

- 页面、工作空间、标签、收藏；
- 存储配置（S3 / 本地）、图库；
- 备份与恢复；
- 附件与上传文件；
- AI 配置与缓存；
- 应用身份、偏好、通知；
- 会话、审计、分享。

管理员账号可以看到全部，普通账号只看自己参与的数据。

## 关键决策：不为每个账号建独立 SQLite

不做「一账号一个数据库文件」。原因：

- 后续如果迁移到 PostgreSQL，多库方案会变成多 schema / 多连接，迁移成本高；
- 备份、搜索、统计、跨账号管理会变复杂；
- 当前代码所有查询都走同一个 `getDb()`。

采用 **共享数据库 + `account_id` 租户列**：

- 所有用户级表增加 `account_id`；
- 查询统一带 `account_id` 条件；
- 文件目录按 `accounts/<accountId>/` 分目录；
- SQL 保持标准 SQL，SQLite / PostgreSQL 都能用。

SQLite 专有部分（FTS5、WAL、`VACUUM INTO`）封装在存储层，迁移 PostgreSQL 时替换实现，不扩散到业务查询。

## 阶段

### A1 数据模型与迁移（已完成）

- 新增 `account_settings(account_id, key, value, updated_at)`；
- `workspaces` 增加 `owner_account_id`；
- `page_shares`、`audit_events`、`auth_sessions` 保留/补齐 `account_id`；
- 迁移现有全局 `meta` 设置到管理员账号；
- 验收：老数据不丢，管理员登录仍能看到全部。

### A2 设置与账号级配置（进行中）

- 存储配置、AI 配置、应用身份、备份保留策略、同步设置读写 `account_settings`；
- 设置 API 从当前会话解析 `account_id`；
- 管理员可读全局，普通账号只读写自己的键；
- 已完成存储配置、AI 配置、应用身份的账号级读写 API；实际上传、附件、AI 调用、备份策略仍待接线。\n- 验收：A 账号改主题/存储/AI，B 账号不受影响。

### A3 文件与备份隔离（进行中）

- `uploads/accounts/<accountId>/`；
- `backups/accounts/<accountId>/`；
- `gallery/accounts/<accountId>/`；
- 附件、图库、备份列表只列当前账号目录；
- 旧文件迁移到管理员账号目录；
- 已完成上传、本地文件读取、S3 文件读取、附件列表的账号目录与访问校验；备份目录与旧文件迁移仍待做。\n- 验收：B 账号附件列表为空，无法读取 A 的文件路径。

### A4 查询与 API 全面加租户条件

- 页面、搜索、标签、评论、版本、附件、分享、通知、审计；
- 页面路由与所有页面 ID API 校验账号可见性；
- 验收：普通账号直接访问他人页面/附件/版本 API 均返回 404/403。

### A5 账号、会话与管理员能力

- 会话列表按账号过滤；
- 账号删除清理其工作空间、设置、文件；
- 管理员可跨账号查看，普通账号不可；
- 验收：账号设置只显示自己的会话，管理员可管理全部。

### A6 PostgreSQL 兼容收口

- 抽象 `StorageAdapter`：设置、备份、FTS、文件；
- 业务 SQL 不出现 SQLite 专有语法；
- 文档记录 PostgreSQL 迁移点；
- 验收：SQLite 全量测试通过，PostgreSQL 适配层有接口与迁移说明。

## 执行顺序

A1 → A2 → A3 → A4 → A5 → A6。

每阶段完成后：

- `tsc --noEmit`；
- `next build`；
- 至少一个双账号隔离实测；
- 更新 `PLAN.md` / `ROADMAP.md`；
- 提交推送。

## 风险

- 现有单库数据需要一次性归属管理员账号；
- 附件/备份目录迁移必须保留旧文件回退；
- 页面 ACL 与工作空间成员关系必须与 `account_id` 一起判断，不能只看页面 ID。
