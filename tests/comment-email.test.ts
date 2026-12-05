import { afterEach, describe, expect, it } from "vitest";
import {
  asyncDeliverCommentEmails,
  buildCommentEmail,
  previewText,
} from "@/lib/comment-email";
import { isReasonableEmail } from "@/lib/mail";

describe("comment-email", () => {
  afterEach(() => {
    delete process.env.SHIGUANG_PUBLIC_URL;
  });

  it("accepts ordinary addresses and rejects header injection", () => {
    expect(isReasonableEmail("member@example.com")).toBe(true);
    expect(isReasonableEmail(" a@b.co ")).toBe(true);
    expect(isReasonableEmail("")).toBe(false);
    expect(isReasonableEmail("no-at-sign")).toBe(false);
    expect(isReasonableEmail("a@b")).toBe(false);
    expect(isReasonableEmail("a@b.co\r\nBcc: x@y.z")).toBe(false);
    expect(isReasonableEmail(`${"a".repeat(250)}@example.com`)).toBe(false);
  });

  it("builds a mention email with the page title and preview", () => {
    const mail = buildCommentEmail({
      kind: "mention",
      pageTitle: "周会记录",
      actorName: "小明",
      preview: "请看一下 @小红 的方案",
    });
    expect(mail.subject).toBe("[拾光] 提到你：周会记录");
    expect(mail.text).toContain("小明 在评论中提到了你");
    expect(mail.text).toContain("页面：周会记录");
    expect(mail.text).toContain("内容：请看一下 @小红 的方案");
    expect(mail.text).not.toContain("/p/");
  });

  it("builds a reply email and adds a public link when configured", () => {
    process.env.SHIGUANG_PUBLIC_URL = "https://notes.example.com/";
    const mail = buildCommentEmail({
      kind: "reply",
      pageTitle: "发布清单",
      actorName: "小红",
      preview: "已更新",
      pageId: "page 1",
    });
    expect(mail.subject).toBe("[拾光] 新回复：发布清单");
    expect(mail.text).toContain("小红 回复了页面评论");
    expect(mail.text).toContain("查看：https://notes.example.com/p/page 1");
  });

  it("strips newlines from subject and body fields", () => {
    const mail = buildCommentEmail({
      kind: "mention",
      pageTitle: "标题\r\nBcc: evil@example.com",
      actorName: "坏\r\n人",
      preview: "第一行\n第二行",
    });
    expect(mail.subject).not.toContain("\r");
    expect(mail.subject).not.toContain("\n");
    expect(mail.subject).toContain("Bcc: evil@example.com");
    expect(mail.text).toContain("标题 Bcc: evil@example.com");
    expect(mail.text).toContain("坏 人");
  });

  it("truncates long previews", () => {
    const preview = previewText("x".repeat(200));
    expect(preview.length).toBe(161);
    expect(preview.endsWith("…")).toBe(true);
    expect(previewText("  a\n  b  ")).toBe("a b");
  });

  it("skips delivery for empty or self-only recipients", async () => {
    expect(
      await asyncDeliverCommentEmails({
        pageId: "p",
        pageTitle: "t",
        preview: "x",
        actorId: "a1",
        actorName: "A",
        recipients: new Map(),
      }),
    ).toBe(0);
    expect(
      await asyncDeliverCommentEmails({
        pageId: "p",
        pageTitle: "t",
        preview: "x",
        actorId: "a1",
        actorName: "A",
        recipients: new Map([["a1", "mention"]]),
      }),
    ).toBe(0);
  });
});
