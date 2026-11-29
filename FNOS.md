# 飞牛 fnOS（.fpk）

已确认飞牛 fnOS 的应用包格式是 **`.fpk`**，官方使用 `fnpack` 打包。

- 官方文档：https://developer.fnnas.com/docs/guide/
- 打包工具：https://developer.fnnas.com/docs/cli/fnpack
- 运行时：https://developer.fnnas.com/docs/core-concepts/runtime/

## 本项目的包

```text
fnos/shiguang/           fpk 工程
dist/fnos/shiguang.fpk   未签名测试包（1.0.3）
```

应用使用飞牛运行时依赖：

```text
install_dep_apps = nodejs_v22
```

不打包 Node，也不需要 Docker。

## 结构

```text
fnos/shiguang/
├── manifest
├── ICON.PNG
├── ICON_256.PNG
├── app/
│   ├── server.js          Next standalone
│   ├── .next/
│   ├── node_modules/
│   ├── public/
│   └── ui/                飞牛桌面入口
├── cmd/                   生命周期脚本
├── config/
│   ├── privilege
│   └── resource
└── wizard/
```

'## 首次启动

新数据目录首次打开会进入 `/setup`：

```text
创建管理员
选择 SQLite（当前安装向导）
```

完成后启用账号登录。

如果旧版本已经创建过 owner 账号但没有 install.json，升级后会重新进入安装向导，并允许用新密码接管原 owner 账号（数据保留）。

## 数据'

```text
TRIM_PKGVAR/shiguang.db
TRIM_PKGVAR/uploads/
```

卸载前会把数据库和上传目录备份到：

```text
/var/apps/shiguang/share/backups/
```

## 入口

```text
app/ui/config
```

使用 `iframe`，端口 `3210`。

## 签名

当前 `dist/fnos/shiguang.fpk` 是 **未签名测试包**，由 `fnpack build --nosign` 等价方式生成，不能直接上架。

正式发布需要：

1. 在飞牛开放平台注册开发者；
2. 下载开发者证书；
3. 导入：

```bash
fnpack cert import -key developer.key -crt developer.crt
```

4. 重新打包：

```bash
cd fnos/shiguang
fnpack build
```

## 构建

```bash
node scripts/prepare-desktop.mjs
# 将 desktop/app 同步到 fnos/shiguang/app，保留 ui
# 打包 fpk
```

正式构建脚本和签名需要开发者证书后再接入。

## 未验证

当前没有飞牛设备，`.fpk` 尚未在真机安装验证；上架前需在 fnOS 测试设备安装并检查桌面入口、启停、数据持久化和卸载备份。
