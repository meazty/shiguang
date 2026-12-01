# 拾光 · Gatherlight

一个安静、好看的个人笔记工具。仓库名 `shiguang`，英文名 **Gatherlight**（gather + light）。区块编辑器 + 双链反链 + 每日笔记 + 只读分享，数据存在自己的设备或数据库里。

## 简介

**拾光（Gatherlight）** 是一个本地优先的笔记与知识库，适合个人记录、整理与长期积累。

- 页面树、双链反链、每日笔记、待办与收集箱；
- 区块编辑器，支持数据表格、白板、代码块与附件；
- 只读分享、评论、历史版本与备份恢复；
- 默认 SQLite 单文件存储，也支持 PostgreSQL；
- 可部署在 Windows 桌面或飞牛 fnOS。

## 技术栈

- Next.js 16（App Router）+ React 19 + TypeScript
- BlockNote（ProseMirror）作为区块编辑器内核
- **斜杠菜单、浮动工具栏、块手柄均为自绘组件**；BlockNote 只提供编辑内核与 `style.css` 基础排版，不使用它的 React UI 组件
- 图标统一使用 Tabler Icons（1.75 描边），集中在 `src/components/ui/icons.tsx`，换套只需改这一个文件
- 代码高亮用 highlight.js 的 decoration 方案（不换编辑器内核），只注册常用语言，按需懒加载
- 字体：界面 Inter + 思源黑体，正文默认无衬线 Inter；另提供思源宋体、霞鹜文楷两种正文选项（Inter / Noto / Source Serif 由 Fontsource 自托管，霞鹜文楷为 `public/fonts/wenkai` 下的 woff2 子集）
- Tailwind CSS v4 + 自定义设计 token（`canvas / ink / surface / line`），类名合并用 `clsx` + `tailwind-merge`（`cn`）
- SQLite（Node 内置 `node:sqlite`）默认存储，也支持 PostgreSQL；图库缩略图使用 `sharp`

## 快速开始

要求 Node.js ≥ 22.5（内置 `node:sqlite`）。如果本机 `node -v` 还是 16，请先升级（推荐 Node 24 LTS）。

```bash
pnpm install       # 或 npm install
pnpm dev           # http://localhost:3210
```

生产模式：

```bash
pnpm build
pnpm start         # http://localhost:3210
```

## 数据在哪

默认路径：

- Windows：`%LOCALAPPDATA%\Shiguang\shiguang.db`（图片在同目录的 `uploads/`，快照在 `backups/`）
- macOS / Linux：`~/.local/share/shiguang/shiguang.db`

备份就是复制这个文件。想放到别处，设置环境变量：

```bash
SHIGUANG_DB=D:\notes\shiguang.db
```

> 数据库刻意放在项目目录之外：Next 开发模式会监听项目文件，写库会触发整页刷新。

## 功能

| 功能 | 说明 |
| --- | --- |
| 区块编辑 | 标题、列表、待办、引用、代码块、表格，支持拖拽与嵌套；表格可拖选单元格后合并、拆分、插入行列、设置左/中/右对齐 |
| 代码块 | 行号与语言标签常显，语法高亮（13 种语言，可关），一键复制、自动换行开关 |
| 块手柄 | 悬停段落左侧出现 ＋ / ⠿：插入块、拖动排序、块菜单（上移下移、复制、转为、删除） |
| 标注块 | `callout`，带 emoji 的提示块，可用 `/` 菜单或块菜单插入 |
| 页面树 | 侧边栏多级页面，可折叠、可新建子页面 |
| 自动保存 | 停止输入 800ms 后写入，右上角显示保存状态 |
| 双链 / 反链 | `/` 菜单插入「页面链接」，被引用页面底部显示反向链接 |
| 每日笔记 | 侧边栏「今日笔记」自动创建并打开当天页面 |
| 只读分享 | 生成 `/s/<token>` 链接，任何人可看，不可编辑 |
| 评论 | 按段落引用评论，可标记已解决 |
| 历史版本 | 编辑时每 15 分钟自动存档，最多保留 50 版，可回滚 |
| 命令面板 | `⌘K` / `Ctrl+K` 搜索标题与正文，结果带命中摘要与高亮；可直接输入标题新建 |
| 暗色模式 | 浅色 / 深色 / 跟随系统，随设置即时切换 |
| 封面 / 图标 | 24 组渐变封面 + 自定义双色渐变 + 上传/链接封面（可拖动调整取景），占满页面宽度；图标支持表情/150 个线性图标/上传图片，hover 标题显示添加图标·封面·评论 |
| 图片 | 粘贴、拖入或从 `/` 菜单选择，自动存到数据目录的 `uploads/`，文档里存相对路径 |
| 折叠块 | `/` 菜单插入，点箭头收起/展开，状态随页面保存 |\n| 数据表格 | 嵌入 database 块，支持标题、文本、数字、单选、多选、日期、复选框、URL；可增删行列、编辑单元格、筛选排序、隐藏列、行详情、多选下拉，支持表格 / 看板 / 日历多视图、CSV 导入导出、列宽拖拽与列排序，分享页只读展示；随全库 ZIP / 页面 JSON 备份恢复 |
| 分栏 | `/` 菜单插入两等宽栏，每栏独立编辑 |
| 收藏 | 星标页面会出现在侧边栏「收藏」和首页 |
| 回收站 | 删除先进回收站，可在设置里恢复 |
| 导出 | 单页导出为 Markdown、独立 HTML 或 JSON 页面备份；HTML 可在浏览器打开或直接打印为 PDF |
| 导入 | 设置 → 数据与回收站 → 导入，支持 `.md`、`.html`、拾光 `.json` 页面备份，转为页面 |
| 备份 | 每天首次打开自动快照，保留最近 7 份；可立即备份或从快照恢复 |
| 手机 / PWA | 窄屏用抽屉导航、字号与封面自适应；可「添加到主屏幕」当应用打开 |
| 字数统计 | 顶栏显示保存状态与字数 |
| 设置 | 主题、界面字体、圆角、页面图标风格、正文字号/字体/页宽、数据文件路径 |

## 装到桌面

### Windows 安装包

```text
dist/installer/Shiguang-Setup-0.1.0.exe
```

安装目录可选，默认 `%LOCALAPPDATA%\Programs\Shiguang`；数据固定保存在 `%LOCALAPPDATA%\Shiguang`，卸载不会删除。

构建与架构说明见 [DESKTOP.md](DESKTOP.md)。

### PWA

用 Chrome / Edge 打开后，地址栏右侧会出现「安装」按钮；手机 Safari 用「分享 → 添加到主屏幕」。安装后以独立窗口打开，静态资源离线可用。

## 快捷键

- `⌘K` / `Ctrl+K`：命令面板
- `/`：插入区块菜单
- `⌘↵` / `Ctrl+↵`：发送评论

## 目录结构

```
src/
  app/
    (app)/           # 带侧边栏的主应用（首页、页面、每日笔记）
    s/[token]/       # 只读分享页，独立布局
    api/             # 页面、文档、评论、分享、版本、搜索
  components/
    editor/          # 页面链接内联节点
    page/            # 编辑器页、评论、版本、分享、选择器
    share/           # 只读渲染
  lib/
    db.ts            # SQLite 连接与表结构
    pages.ts         # 数据访问（页面、文档、链接、评论、版本）
    types.ts
```

## 脚本

```bash
pnpm test                # 单元测试（vitest）
pnpm e2e                 # 端到端冒烟（自举临时实例，API + UI）
pnpm e2e:api             # 仅 API 冒烟
pnpm e2e:ui              # 仅 UI 冒烟（需 Chrome）
node scripts/smoke.mjs   # 旧版接口冒烟（需先启动 dev 或 start）
node scripts/shots.mjs   # 截图（需 Chrome；可用 CHROME_PATH / BASE_URL 覆盖）
```

端到端用例见 `scripts/e2e/`，用法与扩展方式见 [scripts/e2e/README.md](./scripts/e2e/README.md)。

## 边界

- 默认面向个人或小团队自托管；首次安装创建管理员并启用账号登录。公网部署请使用 HTTPS、限制来源并做好备份。
- 不做实时协同编辑：多人同时编辑同一页时是「后写覆盖」。
- 评论与分享是"轻团队"能力，没有成员管理、没有块级权限。
- 块左侧的拖拽手柄已支持（悬停出现，按住 ⠿ 拖动排序），但只支持同级移动。
- 分栏固定两等宽列，暂不支持拖拽调宽或三栏；不支持实时协同。

后续计划（窄屏与 PWA）见 [ROADMAP.md](./ROADMAP.md)。
