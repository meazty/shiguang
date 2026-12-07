# 飞牛 fnOS（.fpk）

fnOS 的应用包格式是 **`.fpk`**，官方使用 `fnpack` 打包。

- 官方文档：https://developer.fnnas.com/docs/guide/
- 打包工具：https://developer.fnnas.com/docs/cli/fnpack
- 运行时：https://developer.fnnas.com/docs/core-concepts/runtime/

## 本项目的包

```text
fnos/shiguang/                  fpk 工程
dist/fnos/shiguang_1.0.0.fpk    1.0.0 测试包
```

- 应用使用飞牛运行时依赖 `nodejs_v22`，不打包 Node，也不需要 Docker。
- 服务端口 `3210`，`checkport = true`、`ctl_stop = true`。
- `manifest` 中的 `checksum` 是 `app.tgz` 的 MD5；改动构建产物后必须同步更新。

## 结构

```text
fnos/shiguang/
├── manifest
├── ICON.PNG
├── ICON_256.PNG
├── app.tgz                  app/ 的 gzip 包（manifest 记录其 MD5）
├── app/
│   ├── server.js            Next standalone
│   ├── .next/               含 static，已复制
│   ├── db/postgres/         PostgreSQL schema（选择 PG 时由安装向导执行）
│   ├── node_modules/        不含 sharp / @img（Windows 二进制，fnOS 用不到）
│   ├── public/
│   └── ui/                  飞牛桌面入口（iframe，端口 3210）
├── cmd/                     生命周期脚本
├── config/
│   ├── privilege
│   └── resource
└── wizard/
```

`cmd/main` 以 `TRIM_PKGVAR` 为数据目录，把 `SHIGUANG_DB` 指向其中的 `shiguang.db`，端口取 `TRIM_SERVICE_PORT`（默认 3210）。

## 首次启动

新数据目录首次打开会进入 `/setup`：

1. 创建管理员；
2. 选择数据库：SQLite（默认，单文件）或 PostgreSQL（填写可访问的连接串）。

PostgreSQL 的建表由安装向导执行（`db/postgres/schema.sql`，可重复运行），配置写入数据目录下的 `install.json`；完成后提示重启。

如果旧版本已创建过 owner 账号但没有 `install.json`，升级后会重新进入安装向导，并允许用新密码接管原 owner 账号（数据保留）。
SQLite 与 PostgreSQL 之间不会自动迁移数据，切换等于切换实例。

## 数据

```text
TRIM_PKGVAR/shiguang.db        SQLite 数据库（可选 PostgreSQL 时此文件不用）
TRIM_PKGVAR/install.json       数据库选择与连接配置
TRIM_PKGVAR/uploads/           附件与图片
TRIM_PKGVAR/backups/           本地快照
```

卸载前会把 `shiguang.db` 和 `uploads/` 打包到：

```text
/var/apps/shiguang/share/backups/
```

使用 PostgreSQL 时不存在 `shiguang.db`，卸载脚本不会生成备份，卸载前请先在设置里做「JSON 导出」。

## 构建

前置：仓库根目录先产出 standalone 产物，再同步到 fpk 工程。

```powershell
pnpm build                        # Next 生产构建
node scripts/prepare-desktop.mjs  # .next/standalone → desktop/app，扁平化 node_modules
powershell -File scripts/build-fnos.ps1   # desktop/app → fnos/shiguang/app，并调用 fnpack
```

`build-fnos.ps1` 会：

- 用 `desktop/app` 覆盖 `server.js`、`package.json`、`.next`、`node_modules`、`public`、`db`，保留 `ui/`；
- 删除 `node_modules/sharp` 与 `node_modules/@img`（Windows 专用二进制）；
- 若仓库根目录存在 `fnpack.exe` 则执行 `fnpack build`，否则只同步目录并提示。

Linux/CI 等价流程：

```bash
pnpm build
node scripts/prepare-desktop.mjs
bash scripts/build-fnos.sh   # 产出 dist/fnos/shiguang_<version>.fpk 与 SHA256SUMS
```

打 `v*` tag 后，`.github/workflows/release.yml` 会执行同一流程并发布 GitHub Release。

### fnpack 不可用时的等价手工打包

某些环境（如受限的 Windows 会话）`fnpack` 会报 `Access is denied`。产物完全可以用 GNU tar 复现：

```bash
cd fnos/shiguang

# 1. app.tgz（.next 含 static，db、node_modules、public、server.js、ui 都要进包）
tar -I 'gzip -9' -cf app.tgz -C app .next db node_modules package.json public server.js ui

# 2. 用 app.tgz 的 MD5 更新 manifest 的 checksum 行
md5sum app.tgz

# 3. 重新打包 fpk（manifest 在包内，checksum 改完再打包）
tar -I 'gzip -9' -cf ../../dist/fnos/shiguang_1.0.0.fpk \
  manifest ICON.PNG ICON_256.PNG app.tgz cmd config ui
```

注意 `tar` 的压缩参数写在 `-cf` 之前（`tar -I 'gzip -9' -cf`），`-czf -I` 会报冲突。

### 自检

```bash
# manifest 与 app.tgz 一致
md5sum fnos/shiguang/app.tgz
grep '^checksum' fnos/shiguang/manifest

# fpk 条目齐全（22 项左右）
tar tzf dist/fnos/shiguang_1.0.0.fpk | head -30

# app.tgz 不应含符号链接（fnOS 解包器会拒绝，输出为空才合格）
tar tvzf fnos/shiguang/app.tgz | grep '^l' || true

# 解包后能直接启动（本地冒烟）
mkdir -p /tmp/fpk && tar xzf dist/fnos/shiguang_1.0.0.fpk -C /tmp/fpk
cd /tmp/fpk && tar xzf app.tgz -C app
SHIGUANG_DB=/tmp/fpk/data.db PORT=3299 node app/server.js
```

## 签名

当前 `dist/fnos/*.fpk` 是**未签名测试包**，不能直接上架。正式发布需要：

1. 在飞牛开放平台注册开发者；
2. 下载开发者证书；
3. 导入并重新打包：

```bash
fnpack cert import -key developer.key -crt developer.crt
cd fnos/shiguang && fnpack build
```

仓库提供了 `scripts/sign-fnos.ps1 -Key developer.key -Cert developer.crt`，作用同上（需根目录有 `fnpack.exe`）。

## 验证状态

- 2026-12-04 用户真机确认：安装、升级、卸载备份均正常。
- 2026-12-07 1.0.2 的 CI 包因 `app.tgz` 含绝对符号链接导致解压失败；1.0.3 起
  `prepare-desktop` 物化链接并在打包前校验。
- 上架前仍需完成开发者证书签名，并在应用中心检查桌面入口、启停、数据持久化与卸载备份。
