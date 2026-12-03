export type AuditEventLike = {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  pageTitle?: string | null;
  createdAt: string;
};

export type AuditGroup = "all" | "page" | "share" | "member" | "backup" | "other";

export const AUDIT_FILTERS: Array<{ id: AuditGroup; label: string }> = [
  { id: "all", label: "全部" },
  { id: "page", label: "页面" },
  { id: "share", label: "分享" },
  { id: "member", label: "成员" },
  { id: "backup", label: "备份与导入" },
];

const LABELS: Record<string, string> = {
  "page.create": "新建页面",
  "page.save": "保存页面",
  "page.merge": "合并远端修改",
  "page.rename": "重命名",
  "page.archive": "移入回收站",
  "page.restore": "恢复页面",
  "page.delete": "彻底删除",
  "page.trash.empty": "清空回收站",
  "page.version.restore": "恢复历史版本",
  "member.add": "添加成员",
  "member.update": "修改成员",
  "member.remove": "移除成员",
  "page.share.member": "分享给成员",
  "page.share.member.remove": "取消成员分享",
  "page.share.link": "创建分享链接",
  "page.share.link.update": "修改分享链接",
  "page.share.link.revoke": "撤销分享链接",
  "page.permission.set": "设置页面权限",
  "page.permission.remove": "移除页面权限",
  "backup.restore": "恢复备份",
  "backup.import": "导入数据",
  "audit.clear": "清空审计",
};

export function auditLabel(action: string): string {
  return LABELS[action] ?? action;
}

export function auditGroupOf(action: string): AuditGroup {
  if (action.startsWith("page.share.")) return "share";
  if (action.startsWith("member.")) return "member";
  if (action.startsWith("page.")) return "page";
  if (
    action.startsWith("backup.") ||
    action.startsWith("import.") ||
    action.startsWith("database.restore")
  ) {
    return "backup";
  }
  return "other";
}

/** The page or person the event is about, preferring the live page title. */
export function auditObject(event: AuditEventLike): string {
  const title = event.pageTitle?.trim();
  if (title) return title;
  return event.detail.trim();
}

/** Extra context worth showing next to the object (roles, link kind, renames). */
export function auditSuffix(event: AuditEventLike): string {
  const detail = event.detail.trim();
  if (!detail) return "";
  if (event.pageTitle?.trim() === detail) return "";
  return detail;
}

export function auditClock(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type AuditDay<T> = { key: string; label: string; events: T[] };

export function groupAuditByDay<T extends { createdAt: string }>(
  events: T[],
  now = new Date(),
): Array<AuditDay<T>> {
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const day = 24 * 60 * 60 * 1000;
  const groups = new Map<string, AuditDay<T>>();
  for (const event of events) {
    const date = new Date(event.createdAt);
    const key = Number.isNaN(date.getTime())
      ? "unknown"
      : `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    let group = groups.get(key);
    if (!group) {
      const offset = Number.isNaN(date.getTime())
        ? -1
        : Math.floor(
            (startOfToday -
              new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
              day,
          );
      const label =
        offset === 0
          ? "今天"
          : offset === 1
            ? "昨天"
            : Number.isNaN(date.getTime())
              ? "更早"
              : date.getFullYear() === now.getFullYear()
                ? `${date.getMonth() + 1}月${date.getDate()}日`
                : `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
      group = { key, label, events: [] };
      groups.set(key, group);
    }
    group.events.push(event);
  }
  return [...groups.values()];
}
