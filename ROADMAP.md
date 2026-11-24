# 路线图

> README 只放使用说明，计划全部记在这里。每完成一项，把 `[ ]` 改成 `[x]`，并在该条下面补一行「实现位置」，方便下次接手时直接看代码。

## 已具备

区块编辑（标题 / 列表 / 待办 / 引用 / 代码 / 表格 / 标注 / 折叠 / 分栏）、图片（粘贴 / 拖入 / 菜单）、块手柄（拖动排序、块菜单）、页面树、自动保存、双链反链、每日笔记、只读分享、评论、历史版本、⌘K 命令面板（带命中摘要）、暗色模式、封面 / 图标、收藏、回收站、Markdown 导入与导出、每日自动备份、字数统计、窄屏与 PWA。

设置项：主题、界面字体、圆角（无 / 小 / 中 / 大）、页面图标风格（emoji / 单色线框）、正文字号 / 字体 / 页宽、高对比度、紧凑模式、拼写检查、数据文件路径。

## 待做

按对日常使用的收益排序。

### [x] 1. 图片粘贴与拖入

- 现状：`image` 区块只能用 URL，粘贴/拖入没有处理。
- 目标：截图直接 Ctrl+V、文件拖进来自动保存到本地并插入，断网可看。
- 方向：BlockNote 的 `uploadFile` 回调 + 一个 `/api/upload` 路由；文件存数据目录下的 `uploads/`，文档里存相对路径。
- 落点：`src/components/page/page-view.tsx`、新增 `src/app/api/upload/route.ts`、`src/lib/db.ts` 旁的数据目录。
- 实现：`POST /api/upload`（15MB 上限、png/jpeg/webp/gif/avif）+ `GET /api/files/[name]` 回读；编辑器 `uploadFile` 接住粘贴与拖入，`/` 菜单「图片」走隐藏 file input；图片存 `数据目录/uploads/`，删除页面不会自动清理附件。

### [x] 2. 折叠块与两栏布局

- 现状：BlockNote 默认没有 toggle 和 column，写长文时结构手段不够。
- 目标：`/` 菜单可插入折叠块（标题 + 可折叠内容）与两栏容器。
- 方向：自定义 block spec，参考现有 `src/components/editor/callout.tsx` 的写法。
- 落点：`src/components/editor/`、`src/components/page/page-view.tsx` 的 schema、`src/components/editor/slash-menu.tsx`。
- 实现：`toggle` / `columns` / `column` 三个自定义 block spec（`editor/toggle.tsx`、`editor/columns.tsx`），`/` 菜单新增「折叠」「分栏」；折叠状态存在 block props 里，children 用 CSS `:has()` 隐藏；分栏固定两等宽列。
- 限制：分栏不能拖拽调宽、不能三栏；折叠的展开状态不进 Markdown 导出。新增 block 类型时要同步 `share-view` 的 schema，否则分享页会白屏。

### [x] 3. Markdown 导入

- 现状：只有导出，旧笔记搬不进来。
- 目标：选择 `.md` 文件导入为页面，标题取一级标题或文件名。
- 方向：复用 BlockNote 的 markdown 解析（`tryParseMarkdownToBlocks`），批量建页 + 建文档。
- 落点：`src/lib/markdown.ts`、新增导入弹窗、`src/lib/pages.ts`。
- 实现：设置 → 数据与回收站 → 「导入」，选 `.md` 后由 BlockNote 的 `tryParseMarkdownToBlocks` 在浏览器端解析，再用「创建页面 + 写入 doc」两个现有接口落库；首个 H1 会提升为页面标题。
- 注意：BlockNote 0.57 的表格行是 `{ cells: [...] }` 而不是数组，导入和旧数据修复都必须按这个结构写，否则整页白屏。

### [x] 4. 自动备份

- 现状：备份靠手动复制 `shiguang.db`。
- 目标：每天首次写入时做一份快照，保留最近 N 份，设置里能看到并一键恢复。
- 方向：`VACUUM INTO` 生成快照（WAL 安全），放在数据目录 `backups/`；恢复前先备份当前库。
- 落点：`src/lib/db.ts`、设置「数据与回收站」页。
- 实现：`VACUUM INTO` 生成 `数据目录/backups/shiguang-YYYY-MM-DD.db`，每天首次访问数据库时自动拍一份，保留最近 7 份；设置里可「立即备份」或从任意快照恢复（恢复前把当前状态存为 `shiguang.db.before-restore`）。
- 待改进：快照按本地日期命名但用 UTC 生成，跨时区可能差一天；恢复后没有自动重连校验。

### [x] 5. 搜索结果摘要

- 现状：`/api/search` 命中正文但只返回页面列表，不知道命中在哪。
- 目标：结果行显示上下文片段并高亮关键词。
- 方向：SQL 里取命中位置附近文本（或取出 doc 后在服务端截取），返回 `snippet` 字段。
- 落点：`src/lib/pages.ts` 的 `searchPages`、`src/components/command-palette.tsx`。
- 实现：`searchPages` 额外返回 `snippet`（取正文命中位置前后各 40 字，压掉换行、两端加省略号），命令面板在标题下渲染摘要并用 `<mark>` 高亮关键词；标题命中但正文没命中时不显示摘要。

### [x] 6. 窄屏与 PWA

- 现状：侧边栏固定 258px，手机上不可用。
- 目标：窄屏收起侧边栏（抽屉）、工具栏不遮挡正文；可添加到桌面。
- 方向：断点 + `manifest.webmanifest` + 简单 service worker 缓存静态资源。
- 落点：`src/components/app-shell.tsx`、`src/components/sidebar.tsx`、`src/app/`。
- 实现：`md` 断点以下隐藏侧边栏，顶栏加菜单按钮 + 抽屉（`app-shell` 已有骨架，本次修掉品牌写死 Lumen、换成图标）；页面标题 40→30px、封面 180→120px、正文左右留白收紧、评论面板在窄屏全宽覆盖且不再挤压正文。
- PWA：`src/app/manifest.ts` + `public/icons/*`（由 `scripts/make-icons.mjs` 从 icon.svg 生成）+ `public/sw.js`（静态资源 cache-first、导航 network-first 回落缓存、API 永不缓存），`PwaRegister` 仅在 production 注册。
- 限制：离线只能打开已缓存的壳与静态资源，正文接口仍需在线；iOS 需 Safari「分享 → 添加到主屏幕」；桌面端弹窗在小屏上仍是同一套尺寸。

### [x] 7. 表格合并单元格

- 现状：BlockNote 0.57 的表格数据支持 `colspan` / `rowspan`，但没有合并命令，UI 也没有入口。
- 目标：光标在单元格内时出现小工具条，支持「向右合并」「向下合并」「拆分」。
- 方向：DOM 里定位当前 `td` 的 row/col，读取 `editor.getBlock(tableId).content`，直接改写 `rows[].cells` 的 colspan/rowspan 与内容，再 `updateBlock`；有跨行跨列的复杂表格先禁用合并，提示先拆分。
- 落点：新增 `src/components/editor/table-tools.tsx`、`src/components/page/page-view.tsx`。
- 实现：`src/components/editor/table-tools.tsx`。拖选或 Shift+点选多个单元格后，在表格右侧浮出菜单：合并 / 拆分 / 插入行 / 插入列。直接改写 `rows[].cells` 的 `colspan`/`rowspan` 与内容，再 `updateBlock`。
- 整行被选区完全覆盖时，合并会把这些行并掉（BlockNote 要求每行至少一个单元格，留空行会抛 `Invalid content for node tableRow`）。
- 圆角设置（无/小/中/大）覆盖弹出菜单与代码块：菜单用 `--lm-radius-lg`，按钮与代码块用 `--lm-radius-sm`。
- 表格菜单按钮改为 inline-flex 垂直居中，顶部/底部间距一致。
- 表格选区菜单支持左/中/右对齐：按选区覆盖的单元格批量设置 `textAlignment`，当前对齐方式在按钮上高亮；对齐后保持选区，可连续切换。`r`n- 表格选区期间隐藏文字格式工具条（`html[data-table-selecting]`），选中文字时才显示；菜单优先贴在表格右侧，空间不足时贴着选区左缘。
- 合并/拆分/插入行/插入列全部按网格占位计算：表格里已有跨行/跨列单元格时依然可用。插入到跨行单元格内部会扩展其 rowspan，插入到跨列单元格内部会扩展其 colspan；其余行补空单元格。选区必须完整覆盖若干整单元格才能合并。测试脚本：`table-select-test.mjs`、`table-span-test.mjs`、`table-rowspan-test.mjs`、`table-fullrow-test.mjs`。

### [x] 8. 代码高亮

- 现状：代码块只有行号、语言标签、复制/换行，没有语法着色。
- 基准（2026-11-24 实测，50 行 Java 代码块）：
  - 编辑器首屏 351 ms；连续输入 100 字符 216 ms（2.16 ms/键），期间无 long task
  - highlight.js 分词 50 行 0.22 ms；整块高亮 DOM 全量重建 0.50 ms
  - 最坏情况（每键全量重建）额外开销约 0.72 ms，占单键预算的 1/20 以下
  - 体积：`highlight.js/lib/common`（36 语言）未压缩 gzip 99 KB，压缩后约 50–60 KB；砍到 12 种常用语言约 20–25 KB，可懒加载
- 结论：性能不是瓶颈，值得做；风险在“每键全量重算”和“每块一个编辑器实例”，避免这两点即可。
- 方向：ProseMirror decoration + 按块缓存 + 语言懒加载；单块 >300 行或 >20KB 回退纯文本。
- 落点：`src/components/editor/code-highlight.ts`、`page-view.tsx` / `share-view.tsx` 注册扩展、设置 → 编辑器 → 代码高亮。
- 实现：highlight.js 只注册 13 种常用语言；decoration 层面着色，不改编辑逻辑；按 (语言+文本) 缓存分词结果、相邻同类 token 合并、doc 未变时复用 DecorationSet；单块 >300 行或 >20KB 跳过。设置里可关闭（`html[data-code-highlight="0"]` 即时生效，不需要刷新）。
- 实测（50 行 Java 代码块）：无高亮 1.65 ms/键，有高亮 3.86 ms/键，额外约 2.2 ms/键，输入期间无 long task。

## 不做

- 实时协同（多人同时编辑）
- 成员管理与块级权限

个人自用场景下收益低、复杂度高。评论区与只读分享已经覆盖「轻团队」需求。

### [x] 9. 编辑器斜杠菜单可滚动

- 问题：菜单只有 6 项可见，底部内容被 max-height: 336px 裁掉，键盘 ↓ 移动高亮时列表不跟随滚动，看起来像内容丢失。
- 修复：高度放宽到 400px；默认项 9 个分组收敛为 插入/标题/基础/高级/媒体；键盘高亮自动 scrollTop 跟随；滚动条改为 8px 细条并去掉底部渐隐遮罩。测试脚本 scripts/slash-nav-test.mjs。

### [x] 10. Markdown 粘贴完整性

- 问题：粘贴长 Markdown 时，部分列表与代码围栏被当成纯文本（段落开头残留 “- ”、“### ”、“```”）。BlockNote 自带的 Markdown 检测/HTML 粘贴路径会漏判。
- 修复：在编辑器捕获阶段接管 paste，优先用 text/plain 走 `tryParseMarkdownToBlocks`，再用 `repairMarkdownBlocks` 把残留的标题/列表/任务/引用/围栏转成真正的块；导入 Markdown 同样走这一步。

- 存量修复：已用 scripts/repair-page.ts 把页面「ddddffdfd」里 17 个残留段落与 2 个围栏段落原位转成 20 个列表项、1 个代码块，内容未改动。

### [x] 11. 封面增强

- 图片封面：拖动封面可上下调整取景，松手后写入 pages.cover_y（0–100），刷新后保持；预设渐变/纯色封面不受影响。
- 高度：桌面 190 → 240px，移动 140 → 180px。
- 数据：pages 新增 cover_y INTEGER NOT NULL DEFAULT 50，open() 里用 PRAGMA table_info 做一次 ALTER TABLE 兼容老库。

### [x] 12. 分享页完善

- 封面（含图片取景 coverY）、页面图标、标题层级与正文一起渲染；宽度跟随阅读设置（窄 800 / 标准 920 / 宽 1080，正文约 720/840/1000）。
- 代码块补上只读版本的行号与语言标签（不显示复制/换行工具条）：CodeBlockTools 新增 eadOnly。
- 修复分享页文字与图标重叠、正文宽度偏窄的问题。

### [x] 13. 侧边栏页面操作

- 页面行悬停显示 `+`（新建子页面）与 `…`（页面菜单）。
- 菜单：添加到最爱 / 取消最爱、拷贝链接、创建副本、重命名（行内输入）、移动到（页面选择器 + 顶层，防循环）、移至垃圾箱、在新标签页中打开、上次编辑时间。
- 新增 `POST /api/pages/[pageId]/duplicate`（复制页面与正文，不含子页面）；`PATCH` 增加“不能移动到子页面”校验。
### [x] 14. 页面菜单对齐 Notion

- 菜单规格：宽 268、行高 40、14px Inter/Noto Sans、图标 20px（1.6 描边）、图标与文字间距 12、分隔线 6px 上下留白。
- 结构：页面标签 → 添加到最爱 → 分隔 → 拷贝链接 / 创建副本 / 重命名 / 移动到 / 移至垃圾箱 → 分隔 → 在新标签页中打开 → 分隔 → 上次编辑日期（头像 + 名称 + 绝对时间）。
- 快捷键：`Ctrl+D` 创建副本、`Ctrl+Shift+R` 重命名、`Ctrl+Shift+P` 移动、`Ctrl+Shift+Enter` 新标签页打开。
- 全局 `.lm-popover` 同步间距与字体，页头 ⋯ 菜单、块菜单、下拉框一并生效。
- 二次校准（用户对比截图）：菜单行高 40 → 48，图标描边 1.6 → 1.5，UI 字体改为 Inter + 系统中文（拦截 Noto Sans SC 偏粗的观感），菜单宽 268。
- 第三次校准（同宽截图对比）：菜单宽 268 → 340，行高 48 → 37，图标 20 → 18，图标与文字间距 12 → 8，页脚内边距收紧。对比后每行节距约 57px，与 Notion 参考图一致（同为 520px 宽）。
- 宽度对齐：菜单 340 → 360px。之前对比图中 Notion 截图约 1.55x、项目截图 2x，直接看宽度会失真；换算到 CSS 像素后 Notion 约 353-358、项目 360，行节距均约 37。
- 宽度按用户指定改为 265px（与 Notion 一致），菜单项左右内边距 8 → 6，标签与快捷键在 265 内均完整显示。
- 依据 Notion DevTools 实测：菜单项 `height: 28px`、`padding: 0 8px`，据此把行高 37 → 28，菜单宽 265。
- 快捷键整体左移 8px（`.lm-popover-shortcut` 增加 `padding-right: 8px`），不再贴菜单右边缘。
### [x] 15. 标题上方悬浮操作

- 页面标题区域悬停时显示「添加图标 / 添加封面（已有则为更换封面）/ 添加评论」，离开隐藏（`group-hover/head`）。
- 未添加图标时不再保留 48px 空图标框；有图标时图标仍压在封面下沿，操作行位于图标与标题之间。
- 修正：页面图标尺寸 78×78（emoji 60px），操作行单独一行，悬停标题或该行本身都保持显示；已有封面时不再出现「添加/更换封面」，只保留「添加评论」（无图标时再加「添加图标」）。
### [x] 16. 图标与封面选择器升级

- 图标弹窗：表情符号 / 图标 / 上传 三个 tab；表情来自 emoji.json（5000+，按 8 组分类 + 搜索），图标为 150 个 Tabler 线性图标（带搜索），上传图片作为图标（`/api/files/...`）。
- 页面图标渲染支持 emoji、`tabler:name`、图片 URL 三种类型（侧边栏 18px、页头 68px）。
- 封面弹窗：画廊（24 组渐变）/ 上传 / 链接 三个 tab，支持自定义双色渐变与移除。
- 封面高度 190/240 → 250（桌面）；页面图标 78×78（emoji 60px），图标与操作行间距 8px。
- `Modal` 新增 `hideHeader`：隐藏标题行与分隔线，关闭按钮浮在右上角；图标、封面选择器改用该模式，tab 行直接作为顶部。
- `hideHeader` 时不再渲染右上角关闭按钮（仅保留 tab 行「移除」；可通过点击遮罩或 Esc 关闭）。
- `.lm-popover-search`：高度 36 → 28px，外边距统一为 8px，内边距 0 8px，与菜单 28px 行高一致。
### [x] 17. 页头 ⋯ 菜单对齐 Notion

- 结构：搜索 → 收藏页面 → 复制链接 / 创建副本 / 移动到 / 版本历史 → 导出 Markdown → 封面 / 图标 / 链接到页面 → 移到回收站 → 上次编辑日期页脚。
- 快捷键：`Ctrl+Alt+L` 复制链接、`Ctrl+D` 创建副本、`Ctrl+Shift+P` 移动到；菜单宽 265，搜索框 28px。
- 暂不实现 Notion 的 AI、编辑建议、通知、锁定、集成、翻译等条目。
- 图标弹窗 emoji 修复：只保留单码点、当前系统字体能渲染、且为彩色样式的 emoji（canvas 逐字检测），剔除豆腐块与文本样式符号；空分组（如旗帜）自动隐藏；格子固定 32×32、字号 20、行高 1。
- 页头更多菜单移除「封面」「图标」两项（已由标题上方悬浮图标入口承担），保留 8 项 + 页脚。
- 修复页头「移动到」：补上移动用的页面选择器（此前只有状态没有弹窗）；选择器支持自定义标题，链接选择器不再出现「顶层」。
- 页面选择器图标改用 `PageIcon`（emoji / tabler / 图片），统一 18px，缺失图标用 16px FileText，顶层 Home 16px；修复 `tabler:bolt` 这类字符串溢出覆盖标题的问题。
- 代码块语言标签在悬浮/非悬浮下位置不一致：`.lm-code-head` 固定高度 30px 并垂直居中，标签与工具条同一基线；实测悬浮前后 label 相对代码块 top 11 / right 12 完全一致。
- 标题与上方操作行间距 8px；操作行图标 14 → 16px。
- 侧边栏重命名输入框去掉圆角（0），改用 `.lm-field is-open`，获得与全站一致 #2383E2 边框 + 3px 柔光焦点效果，高度 24px。
### [x] 18. 存储后端与自定义图库

- 存储可在 设置 → 数据与回收站 → 存储 中切换「本地（默认）」/「S3 兼容存储（RustFS、MinIO 等）」，配置 endpoint、region、bucket、AK/SK、前缀，支持“测试连接”列出桶。
- 上传接口统一：S3 模式写入 `<prefix>uploads/<uuid>.<ext>` 并返回 `/api/files/s3/<key>` 代理地址；本地模式仍写入 uploads 目录。文件类型放宽到 25MB，支持 PDF/ZIP/TXT 等（文件块可用）。
- 图库：`/api/gallery` 列出桶内图片，封面选择器在「画廊」后自动增加「图库」tab；编辑器图片插入新增「上传 / 图库」弹窗。
- 代理读取 `/api/files/s3/[...key]` 由服务端签名取对象，无需公开桶。
- 图库 tab 在配置好 S3 后即出现（阈值改成 ready，而非等图片加载完）；封面从图库选择已实测写入 S3 代理地址。
- 编辑器图片菜单改为「上传 / 图库」弹窗（不再直接弹文件选择器）。
### [x] 19. 文件存储与图库分离

- 配置拆成 `s3`（文件上传：endpoint/region/bucket/AK/SK/前缀）与 `gallery`（图库：bucket/前缀 + useStorageServer）。
- 图库两种模式：
  - 复用文件存储服务器：只填图库 bucket/前缀（默认 images）；
  - 独立配置：单独填 endpoint/region/AK/SK/bucket/前缀。
- 文件上传走 `/api/files/s3/...`（files 桶），图库对象走 `/api/files/gallery/...`（images 桶），互不影响；两个存储各有独立「测试」按钮。
- 实测：上传落到 `files` 桶，图库列出 `images` 桶 6 张图，封面可从图库应用；独立图库配置同样可用。
- 设置侧栏拆分为「数据」与「回收站」两个 tab：数据负责文件位置/备份/存储/导入，回收站单独展示已删除页面。
- 设置「存储与图库」重做卡片式布局：文件存储 / 图库各为独立卡片，标题 13.5、说明 12px，模式切换置右，字段区独立分隔并统一 8px 高输入框、12px 行距；清除「存储」与「文件存储」贴在一起的层级问题。
### [x] 20. 账号安全、分享管理与多工作空间

- 偏好新增「输入选项」「语言与时间」：Enter 发送/换行、语言（影响日期与数字）、千位分隔、每周起始日、日期格式（完整/相对/ISO）、自动时区与手动时区；日期菜单、页脚、回收站与字数统计已接入。
- 设置 → 数据 → 分享页面：列出已分享页面、复制链接、撤销；公开分享链接不受访问限制。
- 设置 → 账号与安全：设置/更新访问密钥、关闭保护、退出登录；密钥 scrypt 哈希，签名 Cookie 30 天，proxy 守卫页面与 API，分享页与静态资源放行。
- 设置 → 工作空间：新建空间、名称/图标/简介编辑；侧栏左上角切换空间，页面创建绑定当前空间，侧栏页面树按空间过滤；文档标题随空间名变化。
- 可见文案中的 Lumen 改为「时光」。
### [x] 21. 分享权限、有效期与工作空间界面

- 设置新增独立「分享」菜单：列出分享页面、权限（只读/可评论）、有效期、是否设密钥，支持复制与撤销。
- 分享弹窗支持权限、有效期（永久/1/7/30 天）、访问密钥；分享页过期显示提示，设密钥时需先解锁。
- 分享页新增访客评论区（仅「可评论」权限可见，评论写入页面评论）。
- 工作空间二级菜单改名「空间管理」；管理界面支持切换按钮、简介文本域，重绘列表与编辑区。
### [x] 22. 分类圆角控制

- 设置 → 偏好 → 外观 的单一「圆角」拆成四类：控件（按钮/输入框/下拉）、卡片（提示块/代码块/图片/面板）、菜单（下拉/浮层/斜杠菜单）、弹窗（对话框/设置窗口）。
- 每类独立 无/小/中/大，默认映射：控件 6、卡片 8、菜单 8、弹窗 10；旧 `radius` 设置会自动迁移到四类。
- 通过 `data-radius-*` 与 `--lm-radius-control/card/popover/modal` 令牌落地，Tailwind `rounded-md/lg` 与自定义 CSS 一并生效。
### [x] 23. 左上角 Logo 与名称显示开关

- 偏好 → 侧边栏新增「显示 Logo 与名称」开关；关闭后左上角只保留空间切换箭头，Logo、名称隐藏，切换菜单仍可用。
- Logo 与名称取自「空间管理」中当前空间的图标与名称，可上传图片/emoji/线性图标。
### [x] 24. 文件块上传

- 根因：`filePanel={false}` 关闭了 BlockNote 的 FilePanel 扩展，文件块「添加文件」点击后调用不到上传面板。
- 改为自接管：document 捕获阶段拦截 `.bn-add-file-button`，打开隐藏文件选择器，上传到当前存储（本地/S3），成功后用 `updateBlock` 写入 `name` 与 `url`。
- 上传后的文件块点击会在新标签页打开文件（走 `/api/files/...`）。
- 实测：选择 txt → 块显示文件名 → 点击打开 `api/files/s3/...` 新标签页。
### [x] 25. 编辑器复选框美化

- 自绘 16×16 复选框：1.5px 边框、透明底、hover/选中用主题蓝、选中显示白色对勾、focus-visible 3px 柔光。
- 圆角取「控件圆角」的 50%（0/2/3/4），随分类圆角设置联动。
- 覆盖 BlockNote 原生 12×24 规则，保证尺寸与对齐。