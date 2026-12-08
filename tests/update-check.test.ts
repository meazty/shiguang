import { describe, expect, it } from "vitest";
import { extractReleaseInfo, isNewerVersion } from "@/lib/update-check";

describe("update-check", () => {
  it("compares numeric versions including fnOS revisions", () => {
    expect(isNewerVersion("1.0.1", "1.0.0")).toBe(true);
    expect(isNewerVersion("1.0.0", "1.0.0")).toBe(false);
    expect(isNewerVersion("v1.2.0", "1.1.9")).toBe(true);
    expect(isNewerVersion("1.0.10", "1.0.9")).toBe(true);
    expect(isNewerVersion("1.0.0.1", "1.0.0")).toBe(true);
    expect(isNewerVersion("1.0.0-r2", "1.0.0")).toBe(true);
    expect(isNewerVersion("1.0.0-r2", "1.0.0-r3")).toBe(false);
    expect(isNewerVersion("0.9.9", "1.0.0")).toBe(false);
    expect(isNewerVersion("latest", "1.0.0")).toBe(false);
  });

  it("reads a Gitee release payload and prefers the fpk asset", () => {
    const info = extractReleaseInfo({
      tag_name: "v1.2.3",
      body: "修复若干问题",
      html_url: "https://gitee.com/meazty/shiguang/releases/v1.2.3",
      created_at: "2026-12-07T10:00:00Z",
      assets: [
        { name: "checksums.txt", browser_download_url: "https://example.com/c.txt" },
        {
          name: "shiguang_1.2.3.fpk",
          browser_download_url: "https://example.com/shiguang_1.2.3.fpk",
        },
      ],
    });
    expect(info).toEqual({
      version: "1.2.3",
      url: "https://example.com/shiguang_1.2.3.fpk",
      notes: "修复若干问题",
      publishedAt: "2026-12-07T10:00:00Z",
    });
  });

  it("reads a GitHub release payload and prefers the fpk asset", () => {
    const info = extractReleaseInfo({
      tag_name: "v1.0.3",
      body: "修复 fnOS 解压失败",
      html_url: "https://github.com/meazty/shiguang/releases/tag/v1.0.3",
      published_at: "2026-12-07T14:30:00Z",
      assets: [
        {
          name: "Shiguang_1.0.3_x64-setup.exe",
          browser_download_url: "https://example.com/setup.exe",
        },
        {
          name: "shiguang_1.0.3.fpk",
          browser_download_url: "https://example.com/shiguang_1.0.3.fpk",
        },
      ],
    });
    expect(info).toEqual({
      version: "1.0.3",
      url: "https://example.com/shiguang_1.0.3.fpk",
      notes: "修复 fnOS 解压失败",
      publishedAt: "2026-12-07T14:30:00Z",
    });
  });

  it("prefers the release page over the API url when no fpk asset exists", () => {
    const info = extractReleaseInfo({
      tag_name: "v1.0.3",
      url: "https://api.github.com/repos/meazty/shiguang/releases/123",
      html_url: "https://github.com/meazty/shiguang/releases/tag/v1.0.3",
      assets: [],
    });
    expect(info?.url).toBe(
      "https://github.com/meazty/shiguang/releases/tag/v1.0.3",
    );
  });

  it("reads a simple JSON document", () => {
    expect(
      extractReleaseInfo({
        version: "1.1.0-r2",
        url: "https://example.com/download",
        notes: "第二个修订版",
        publishedAt: "2026-12-06",
      }),
    ).toEqual({
      version: "1.1.0-r2",
      url: "https://example.com/download",
      notes: "第二个修订版",
      publishedAt: "2026-12-06",
    });
  });

  it("drops unsafe urls and caps notes", () => {
    const info = extractReleaseInfo({
      version: "1.0.1",
      url: "javascript:alert(1)",
      notes: "x".repeat(900),
    });
    expect(info?.url).toBeNull();
    expect(info?.notes).toHaveLength(400);
  });

  it("rejects payloads without a usable version", () => {
    expect(extractReleaseInfo(null)).toBeNull();
    expect(extractReleaseInfo("1.0.0")).toBeNull();
    expect(extractReleaseInfo({ name: "release" })).toBeNull();
    expect(extractReleaseInfo({ tag_name: "nightly" })).toBeNull();
  });
});
