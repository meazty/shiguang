import type { Account } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { defaultWorkspaceForAsync } from "@/lib/isolation";
import { asyncCreatePage } from "@/lib/pages-async";
import { asyncSaveDoc } from "@/lib/pages-async-save";
import { bullet, heading, numbered } from "@/lib/templates";

export const MANUAL_PAGE_TITLE = "操作手册";
const SEED_KEY = "onboarding_manual";

export function manualBlocks(): unknown[] {
  return [
    {
      type: "paragraph",
      props: {},
      content: [
        {
          type: "text",
          text: "拾光把笔记、日记、待办、数据表和知识图谱放在同一个工作空间里。下面是最常用的操作，随时可以回到这一页查看。",
          styles: {},
        },
      ],
      children: [],
    },

    heading("快速开始"),
    numbered("点击左侧栏的「新建页面」，或按 Ctrl/⌘ K 打开命令面板，输入标题直接新建。"),
    numbered("正文使用块编辑器：输入 / 选择标题、列表、待办、代码、数据表等区块。"),
    numbered("页面会自动保存；也可以按 Ctrl/⌘ S 立即保存。"),
    numbered("右上角「分享」可以生成只读链接，或邀请成员协作。"),

    heading("组织与检索"),
    bullet("拖拽侧栏页面可以调整顺序与层级；页面菜单支持重命名、移动和复制。"),
    bullet("标签、反向链接与知识图谱帮助把零散页面连起来。"),
    bullet("按 Ctrl/⌘ K 搜索页面，Ctrl/⌘ F 在当前页面内查找。"),
    bullet("删除的页面会进入「设置 → 数据 → 页面回收」，30 天内可以恢复。"),

    heading("数据表"),
    bullet("输入 / 数据表 插入表格，支持表格、画廊、列表、看板、日历视图。"),
    bullet("每个视图可以单独保存筛选、排序、分组与列显示，切换视图即可回显。"),

    heading("日记、待办与收集箱"),
    bullet("「日记」按日期归档每日记录；「待办」汇总所有勾选的任务。"),
    bullet("按 Ctrl/⌘ Shift K 快速收集灵感，先记下来再整理。"),

    heading("模板市场"),
    bullet("「模板市场」可以安装项目、阅读、复盘等模板包；安装后模板会出现在新建页面的模板选择器里。"),

    heading("备份与迁移"),
    bullet("设置 → 数据 → 备份与迁移 支持本地快照、加密备份，以及 S3 / WebDAV 远程备份。"),
    bullet("「数据文件」显示数据库位置；复制这个文件即可完整备份。"),
    bullet("整包迁移支持导出/导入 Markdown、HTML、ZIP 与 JSON。"),

    heading("协作与分享"),
    bullet("分享链接可以设置有效期、访问密钥和只读/可编辑权限。"),
    bullet("成员加入工作空间后可按页面授权；评论和提及会进入通知中心。"),

    heading("快捷键"),
    bullet("Ctrl/⌘ K 命令面板；Ctrl/⌘ Shift K 快速收集"),
    bullet("Ctrl/⌘ S 保存；Ctrl/⌘ F 页内查找；Ctrl/⌘ Shift F 专注模式"),
    bullet("Ctrl/⌘ \\ 显示或隐藏侧栏；/ 插入区块；Esc 关闭弹层"),

    heading("技术栈"),
    bullet("前端：Next.js 16（App Router）、React 19、TypeScript、Tailwind CSS 4"),
    bullet("编辑器：BlockNote / ProseMirror"),
    bullet("存储：SQLite 或 PostgreSQL"),
    bullet("桌面端：Tauri 2；服务端：Node.js 24"),
    bullet("AI：可选，兼容 OpenAI 接口的自定义模型"),

    heading("数据与安全"),
    bullet("数据默认保存在本机；管理员可以配置账号、TOTP 两步验证与成员权限。"),
    bullet("更多设置见左下角「设置」，版本与完整快捷键见「关于拾光」。"),
  ];
}

async function markDone(): Promise<void> {
  await getAsyncDbAdapter().run(
    "UPDATE meta SET value = 'done' WHERE key = ?",
    [SEED_KEY],
  );
}

export async function ensureManualPageAsync(account: Account): Promise<void> {
  if (account.role !== "owner") return;
  const db = getAsyncDbAdapter();

  const existing = await db.get<{ title?: string }>(
    "SELECT title FROM pages WHERE title = ? AND archived_at IS NULL LIMIT 1",
    [MANUAL_PAGE_TITLE],
  );
  if (existing) {
    await db.run(
      "INSERT INTO meta (key, value) VALUES (?, 'done') ON CONFLICT(key) DO NOTHING",
      [SEED_KEY],
    );
    return;
  }

  const claim = await db.run(
    "INSERT INTO meta (key, value) VALUES (?, 'seeding') ON CONFLICT(key) DO NOTHING",
    [SEED_KEY],
  );
  if (claim.changes !== 1) return;

  try {
    const workspace = await defaultWorkspaceForAsync(account);
    const page = await asyncCreatePage({
      title: MANUAL_PAGE_TITLE,
      icon: "📖",
      workspaceId: workspace.id,
    });
    await asyncSaveDoc(page.id, JSON.stringify(manualBlocks()), {
      actor: account.username,
    });
    await markDone();
  } catch (error) {
    await db
      .run("DELETE FROM meta WHERE key = ? AND value = 'seeding'", [SEED_KEY])
      .catch(() => undefined);
    console.error("操作手册初始化失败", error);
  }
}
