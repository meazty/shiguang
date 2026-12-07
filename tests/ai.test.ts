import { describe, expect, it } from "vitest";
import {
  aiNetworkHint,
  aiStatusHint,
  aiTimeoutHint,
  parseUsageRecord,
  summarizeAIUsage,
} from "@/lib/ai";

describe("ai error hints", () => {
  it("explains provider status codes", () => {
    expect(aiStatusHint(401)).toContain("API Key");
    expect(aiStatusHint(401, "Incorrect API key provided")).toContain(
      "Incorrect API key provided",
    );
    expect(aiStatusHint(403)).toContain("API Key");
    expect(aiStatusHint(404)).toContain("/v1");
    expect(aiStatusHint(429)).toContain("429");
    expect(aiStatusHint(503)).toContain("HTTP 503");
    expect(aiStatusHint(400, "bad request")).toBe("bad request");
  });

  it("turns network failures into actionable hints", () => {
    expect(aiNetworkHint({ cause: { code: "ECONNREFUSED" } })).toContain(
      "本地服务",
    );
    expect(aiNetworkHint({ cause: { code: "ENOTFOUND" } })).toContain("解析");
    expect(aiNetworkHint({ cause: { code: "CERT_HAS_EXPIRED" } })).toContain(
      "证书",
    );
    expect(aiNetworkHint(new Error("fetch failed"))).toContain("无法连接");
    expect(aiNetworkHint(new Error("boom"))).toBeNull();
  });

  it("mentions timeout and retry state", () => {
    expect(aiTimeoutHint(45_000, false)).toContain("45 秒");
    expect(aiTimeoutHint(45_000, false)).not.toContain("重试");
    expect(aiTimeoutHint(45_000, true)).toContain("重试 1 次");
  });
});

describe("ai usage", () => {
  const record = parseUsageRecord(
    JSON.stringify({
      days: {
        "2026-12-07": { calls: 2, promptTokens: 100, completionTokens: 50 },
        "2026-12-06": { calls: 1, promptTokens: 10, completionTokens: 5 },
        "2026-11-01": { calls: 9, promptTokens: 999, completionTokens: 9 },
      },
      updatedAt: "2026-12-07T00:00:00.000Z",
    }),
  );

  it("summarizes today and the last seven days", () => {
    const summary = summarizeAIUsage(record, "2026-12-07");
    expect(summary.today).toEqual({
      date: "2026-12-07",
      calls: 2,
      promptTokens: 100,
      completionTokens: 50,
    });
    expect(summary.week.calls).toBe(3);
    expect(summary.week.promptTokens).toBe(110);
    expect(summary.week.completionTokens).toBe(55);
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0].date).toBe("2026-12-01");
    expect(summary.days[6].date).toBe("2026-12-07");
  });

  it("zero-fills missing days and ignores garbage", () => {
    expect(parseUsageRecord(null).days).toEqual({});
    expect(parseUsageRecord("not-json").days).toEqual({});
    const summary = summarizeAIUsage(parseUsageRecord(null), "2026-12-07");
    expect(summary.today).toEqual({
      date: "2026-12-07",
      calls: 0,
      promptTokens: 0,
      completionTokens: 0,
    });
    expect(summary.days.every((day) => day.calls === 0)).toBe(true);
  });
});
