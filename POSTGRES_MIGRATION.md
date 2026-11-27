# PostgreSQL 迁移说明

当前运行版本仍是 SQLite。A6 的目标是让业务代码不依赖 SQLite 专有能力，迁移时只替换存储适配层。

## 目标结构

- 共享数据库；
- 所有用户级表带 `account_id` 或通过 `workspace_id` 归属账号；
- 文件按 `accounts/<accountId>/` 前缀；
- 全文搜索使用 `tsvector + GIN`；
- 时间统一 `timestamptz`，返回 ISO 字符串。

目标 DDL：[db/postgres/schema.sql](db/postgres/schema.sql)

## 必须替换的 SQLite 专有实现

### 1. 连接与事务

- `node:sqlite` / `DatabaseSync` → `pg.Pool`；
- `BEGIN` / `COMMIT` / `ROLLBACK` 改为连接级事务；
- `PRAGMA journal_mode`、`foreign_keys` 删除；
- `INSERT ... ON CONFLICT` 语法 PostgreSQL 兼容，可保留。

### 2. 全文搜索

SQLite：

- `page_fts` 虚拟表；
- `tokenize='trigram'`；
- `MATCH` 查询。

PostgreSQL：

- `page_search` 表；
- `to_tsvector('simple', title || body)`；
- `GIN` 索引；
- 查询使用 `plainto_tsquery` 或 `ILIKE` 回退。

`searchPages()` 需要新增 `searchAdapter`，SQLite 与 PostgreSQL 各自实现。

### 3. upsert 与 JSON

- `tags TEXT` → `jsonb`；
- 读取时统一 `JSON.parse` / `jsonb` 转换；
- 布尔值 `pinned` / `locked` 从 0/1 改为 boolean。

### 4. 备份

SQLite：

- `VACUUM INTO` 生成快照；
- 备份是整库文件。

PostgreSQL：

- 使用 `pg_dump` 或逻辑导出；
- 管理员备份仍为整库；
- 普通账号只提供“我的数据 ZIP”。

### 5. 时间与分页

- `nowIso()` 返回 ISO 字符串，PostgreSQL 写入 `timestamptz`；
- 读取时 `Date` → ISO 字符串，避免前端格式变化；
- `ORDER BY position` 保持 text 排序，不依赖 SQLite collation。

### 6. 递增 ID / 主键

- 当前全部使用应用生成 UUID/text 主键，迁移不需要 sequence；
- 保持 text 主键可减少数据改写。

## 代码改造顺序

1. 新增 `lib/db/adapter.ts` 定义 `query/all/get/run/transaction`；
2. SQLite 适配器包装现有 `getDb()`；
3. 业务模块逐步改为通过适配器；
4. 增加 PostgreSQL 适配器；
5. `page_fts` 查询切换 `searchAdapter`；
6. 备份模块区分 SQLite / PostgreSQL；
7. 用 `DATABASE_URL` 决定适配器。

## 验收

- SQLite 下现有测试全部通过；
- 同一套账号 A/B 隔离测试在 PostgreSQL 通过；
- 1000 页面、5 万字页面基线不退化；
- 迁移文档中的每个专有点都有适配器实现，不在业务代码里直接判断数据库类型。
