# 拾光桌面版

Windows 桌面版使用 **WebView2 外壳 + Node sidecar + Next standalone**，不打包 Chromium。

```text
Shiguang.exe
  └─ WebView2 窗口
       └─ runtime/node.exe
            └─ app/server.js
                 └─ http://127.0.0.1:随机端口
```

## 安装包

```text
dist/installer/Shiguang-Setup-0.1.0.exe
```

安装向导默认：

```text
安装目录：%LOCALAPPDATA%\Programs\Shiguang
```

安装目录可以修改，也可以选择“为所有用户安装”后装到：

```text
C:\Program Files\Shiguang
```

## 数据目录

数据不跟随安装目录，固定为：

```text
%LOCALAPPDATA%\Shiguang\
├─ shiguang.db
├─ uploads\
├─ backups\
├─ logs\
└─ WebView2\
```

因此：

- 安装到 D 盘，数据仍在当前 Windows 用户目录；
- 卸载程序不会删除数据；
- 每个 Windows 用户各自一份数据。

## 构建环境

- Node.js 24（当前构建使用）
- .NET 8 SDK
- Inno Setup 6
- WebView2 Runtime（Windows 10 21H2+ / Windows 11 通常自带）

安装构建工具：

```powershell
winget install Microsoft.DotNet.SDK.8
winget install JRSoftware.InnoSetup
```

## 构建

```powershell
npm run desktop:build
```

脚本会：

1. 执行 `next build`，生成 standalone；
2. 复制 `.next/static`、`public`；
3. 补齐 pnpm 隔离依赖；
4. 复制 `node.exe`；
5. 编译 C# 外壳；
6. 组装 `dist/Shiguang`；
7. 生成 Inno Setup 安装包。

## 输出

```text
dist/
├─ Shiguang/                   免安装目录
│  ├─ Shiguang.exe
│  ├─ app/
│  ├─ runtime/node.exe
│  └─ WebView2 DLL
└─ installer/
   └─ Shiguang-Setup-0.1.0.exe
```

免安装目录可以直接运行 `Shiguang.exe`，但数据仍写入 `%LOCALAPPDATA%`。

## 已验证

- 安装到 `%LOCALAPPDATA%\Programs\Shiguang` 成功；
- 桌面版登录成功并加载已有页面数据；
- 服务使用随机端口并绑定 `127.0.0.1`；
- WebView2 用户数据位于应用数据目录；
- 卸载后 `shiguang.db` 与用户文件保留。

'## 高 DPI

外壳声明 PerMonitorV2 DPI awareness，WebView2 用户数据独立；启动时默认最大化，避免 Windows 对窗口做位图缩放。

## 限制'

- 当前只面向 Windows x64；
- 分享链接只在本机可访问（绑定 127.0.0.1）；
- 未做代码签名，首次运行可能出现 SmartScreen 提示；
- 未做自动更新；
- 安装包内置 Node 24，体积约 160MB，安装后约 160MB。
