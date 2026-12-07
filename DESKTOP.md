# 拾光桌面版（Tauri）

Windows 桌面版使用：

```text
Tauri 2
  └─ 系统 WebView2
       └─ Node sidecar
            └─ Next standalone
```

不打包 Chromium。

## 产物

```text
dist/Shiguang-Tauri/Shiguang.exe
dist/installer/Shiguang-Tauri-Setup-0.1.0.exe
```

安装目录可选，数据固定：

```text
%LOCALAPPDATA%\Shiguang\
```

## 目录

```text
desktop-tauri/
├─ ui/                      占位前端入口
└─ src-tauri/
   ├─ src/main.rs           启动 Node / 创建窗口 / 退出回收
   ├─ tauri.conf.json
   ├─ Cargo.toml
   └─ installer.iss
```

运行时资源：

```text
desktop/app/       Next standalone
desktop/runtime/   node.exe
```

## 构建

环境：

```text
Rust GNU 工具链
MinGW-w64
Tauri CLI
```

示例：

```powershell
pnpm build
node scripts/prepare-desktop.mjs   # .next/standalone → desktop/app 与 desktop/runtime
$env:PATH = "<mingw64>\bin;C:\Users\<user>\.cargo\bin;" + $env:PATH
pnpm dlx @tauri-apps/cli@latest build --no-bundle --target x86_64-pc-windows-gnu
```

当前机器没有 MSVC Build Tools，所以使用 GNU target；正式分发建议安装 Visual Studio Build Tools 后用 MSVC target 重新编译。

tag 发布（`.github/workflows/release.yml`）会在 `windows-latest` 上用 MSVC 构建 NSIS
安装包并上传到 GitHub Release，当前未签名，安装时会出现 SmartScreen 提示；证书签名
随 G1 接入。

## 当前状态

- 旧 WinForms 外壳（`desktop/`）已移除，桌面版以本目录的 Tauri 实现为准；
- Tauri 源码已编译出 `Shiguang.exe`；
- 2026-12-04 用户真机确认：在普通 Windows 用户会话中启动、页面加载与数据读写正常；
- 早前 DSH 沙箱会话曾出现 WebView2 创建失败（`0x800700AA`），属沙箱限制，不代表真机问题；
- 安装包和资源目录已生成；正式分发前建议用 MSVC target 重编并代码签名。

## 数据

```text
%LOCALAPPDATA%\Shiguang\
├─ shiguang.db
├─ uploads/
└─ logs/
```

## 限制

- Windows x64；
- WebView2 Runtime；
- 未代码签名（正式分发建议 MSVC target + 签名）。
