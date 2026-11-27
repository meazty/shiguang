# 安装时数据库选择

## 目标

自托管安装时，由安装者选择：

- SQLite：零配置，单文件本地数据库；
- PostgreSQL：外部数据库，适合多人/公网部署。

应用启动前确定数据库类型，运行中不切换；切换数据库需要迁移工具和新配置。

## 配置

```env
SHIGUANG_DB_PROVIDER=sqlite
SHIGUANG_DB=/data/shiguang.db

# 或
SHIGUANG_DB_PROVIDER=postgres
DATABASE_URL=postgres://user:pass@host:5432/shiguang
```

`DATABASE_URL` 不写入仓库、不写入前端。

## 安装流程

1. 首次启动检测配置：
   - 有有效配置 → 直接启动；
   - 无配置 → 打开 `/setup`。
2. `/setup` 选择 SQLite 或 PostgreSQL。
3. SQLite：确认数据目录，生成配置。
4. PostgreSQL：输入 host/port/database/user/password；
   - 测试连接；
   - 检查 schema 版本；
   - 空库可选择自动建表；
   - 非空库必须匹配 schema 版本。
5. 写入配置文件（仅服务端可读）。
6. 提示重启；重启后进入登录页。

## 安全

- 数据库密码只写服务端配置；
- 测试连接接口只返回成功/错误，不返回连接串；
- `/setup` 在配置完成后不可用；
- 安装接口需要一次性 token，避免公网被抢注。

## 代码前置条件

- A6 异步数据层完成：页面、搜索、通知、设置全部 async；
- PostgreSQL 适配器接入运行时；
- schema 版本表与迁移脚本；
- 备份按数据库类型分支。

## 验收

- SQLite 安装后正常登录、建页、搜索、备份；
- PostgreSQL 安装后同样流程通过；
- 账号 A/B 隔离在两种数据库下一致；
- 密码不出现在日志、前端、Git。
