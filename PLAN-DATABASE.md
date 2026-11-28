# 数据表格（Database）计划

目标：在页面中嵌入类似 Notion 的数据表格，而不是复用现有静态 `table` 块。

## 范围

Phase 1：

- 自定义 `database` 块；
- SQLite / PostgreSQL 数据表；
- 表格视图；
- 属性：标题、文本、数字、单选、多选、日期、复选框、URL；
- 行 / 列增删改；
- 单元格编辑；
- 账号隔离与页面权限；
- 页面加载占位替换。

Phase 2：

- 筛选、排序、隐藏列；
- 行详情抽屉；
- 复制页面时复制 database。

Phase 3：

- 行对应页面；
- 关联、汇总、看板、日历。

## 数据模型

```sql
databases(id, page_id, title, created_at, updated_at)
database_properties(id, database_id, name, type, options, position)
database_rows(id, database_id, values, position, created_at, updated_at)
database_views(id, database_id, name, type, config, position)
```

`values` 为 `{ propertyId: value }` JSON。

## 接口

```text
POST   /api/databases
GET    /api/databases/:id
PATCH  /api/databases/:id
DELETE /api/databases/:id

POST   /api/databases/:id/properties
PATCH  /api/databases/:id/properties/:propertyId
DELETE /api/databases/:id/properties/:propertyId

POST   /api/databases/:id/rows
PATCH  /api/databases/:id/rows/:rowId
DELETE /api/databases/:id/rows/:rowId
POST   /api/databases/:id/rows/reorder
```

所有接口通过 `page_id` 复用页面读写权限。

## UI

- 斜杠菜单「数据表格」；
- 块内表格：标题列、属性列、行操作；
- 列头菜单：重命名、改类型、左右插入、删除；
- 底部新增行；
- 空状态模板；
- 只读分享先显示只读表格。

## 不做

- 公式、关联、汇总；
- 多人协作；
- 数据库级历史版本；
- 离线编辑；
- 看板 / 日历。
