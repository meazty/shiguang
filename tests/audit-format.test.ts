import { describe, expect, it } from "vitest";
import {
  auditClock,
  auditGroupOf,
  auditLabel,
  auditObject,
  auditSuffix,
  groupAuditByDay,
} from "@/lib/audit-format";

const event = {
  id: "e1",
  actor: "alice",
  action: "page.save",
  target: "page-1",
  detail: "周报",
  pageTitle: "周报",
  createdAt: new Date(2026, 11, 3, 9, 5).toISOString(),
};

describe("audit format", () => {
  it("maps known actions and keeps unknown codes", () => {
    expect(auditLabel("page.archive")).toBe("移入回收站");
    expect(auditLabel("audit.clear")).toBe("清空审计");
    expect(auditLabel("custom.event")).toBe("custom.event");
  });

  it("groups actions into filters", () => {
    expect(auditGroupOf("page.share.link")).toBe("share");
    expect(auditGroupOf("page.share.member.remove")).toBe("share");
    expect(auditGroupOf("member.add")).toBe("member");
    expect(auditGroupOf("page.save")).toBe("page");
    expect(auditGroupOf("backup.restore")).toBe("backup");
    expect(auditGroupOf("mystery")).toBe("other");
  });

  it("prefers the live page title and hides duplicate detail", () => {
    expect(auditObject(event)).toBe("周报");
    expect(auditSuffix(event)).toBe("");
    expect(
      auditObject({ ...event, pageTitle: null, detail: "已删除的页面" }),
    ).toBe("已删除的页面");
    expect(
      auditSuffix({ ...event, detail: "旧标题 → 周报" }),
    ).toBe("旧标题 → 周报");
  });

  it("formats clock and tolerates bad timestamps", () => {
    expect(auditClock(event.createdAt)).toMatch(/^\d{2}:\d{2}$/);
    expect(auditClock("not-a-date")).toBe("");
  });

  it("groups events by day relative to now", () => {
    const now = new Date(2026, 11, 3, 20, 0);
    const days = groupAuditByDay(
      [
        { ...event, id: "a", createdAt: new Date(2026, 11, 3, 18, 0).toISOString() },
        { ...event, id: "b", createdAt: new Date(2026, 11, 3, 9, 0).toISOString() },
        { ...event, id: "c", createdAt: new Date(2026, 11, 2, 23, 0).toISOString() },
        { ...event, id: "d", createdAt: new Date(2026, 10, 29, 12, 0).toISOString() },
        { ...event, id: "e", createdAt: new Date(2025, 0, 2, 12, 0).toISOString() },
      ],
      now,
    );
    expect(days.map((day) => day.label)).toEqual([
      "今天",
      "昨天",
      "11月29日",
      "2025年1月2日",
    ]);
    expect(days[0].events.map((item) => item.id)).toEqual(["a", "b"]);
  });
});
