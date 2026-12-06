import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUIET_HOURS,
  isQuietHoursPayload,
  isWithinQuietHours,
  localMinutesOfDay,
  parseQuietHours,
  type QuietHours,
} from "@/lib/quiet-hours";

const overnight = (timezone = "Asia/Shanghai"): QuietHours => ({
  enabled: true,
  start: "22:00",
  end: "08:00",
  timezone,
});

describe("quiet-hours", () => {
  it("parses stored values and falls back on invalid data", () => {
    expect(parseQuietHours(null)).toEqual(DEFAULT_QUIET_HOURS);
    expect(parseQuietHours("not-json")).toEqual(DEFAULT_QUIET_HOURS);
    const parsed = parseQuietHours(
      JSON.stringify({ enabled: true, start: "23:30", end: "07:15", timezone: "UTC" }),
    );
    expect(parsed).toEqual({
      enabled: true,
      start: "23:30",
      end: "07:15",
      timezone: "UTC",
    });
    const broken = parseQuietHours(
      JSON.stringify({ enabled: true, start: "25:00", end: "x", timezone: "Mars/Base" }),
    );
    expect(broken.start).toBe(DEFAULT_QUIET_HOURS.start);
    expect(broken.end).toBe(DEFAULT_QUIET_HOURS.end);
    expect(broken.timezone).toBe(DEFAULT_QUIET_HOURS.timezone);
  });

  it("accepts only complete valid payloads", () => {
    expect(isQuietHoursPayload(overnight())).toBe(true);
    expect(
      isQuietHoursPayload({ enabled: true, start: "9:00", end: "08:00", timezone: "UTC" }),
    ).toBe(false);
    expect(
      isQuietHoursPayload({ enabled: true, start: "22:00", end: "08:00", timezone: "No/Such" }),
    ).toBe(false);
    expect(isQuietHoursPayload({ enabled: "yes", start: "22:00", end: "08:00", timezone: "UTC" })).toBe(
      false,
    );
  });

  it("computes local minutes with the configured timezone", () => {
    const date = new Date("2026-01-01T14:00:00Z");
    expect(localMinutesOfDay(date, "Asia/Shanghai")).toBe(22 * 60);
    expect(localMinutesOfDay(date, "UTC")).toBe(14 * 60);
  });

  it("matches same-day ranges with an exclusive end", () => {
    const quiet: QuietHours = {
      enabled: true,
      start: "09:00",
      end: "17:00",
      timezone: "UTC",
    };
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T08:59:00Z"))).toBe(false);
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T09:00:00Z"))).toBe(true);
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T16:59:00Z"))).toBe(true);
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T17:00:00Z"))).toBe(false);
  });

  it("wraps overnight ranges across midnight", () => {
    const quiet = overnight();
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T13:59:00Z"))).toBe(false);
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T14:00:00Z"))).toBe(true);
    expect(isWithinQuietHours(quiet, new Date("2026-01-01T23:59:00Z"))).toBe(true);
    expect(isWithinQuietHours(quiet, new Date("2026-01-02T00:00:00Z"))).toBe(false);
  });

  it("uses the recipient timezone rather than the server clock", () => {
    const date = new Date("2026-01-01T14:00:00Z");
    expect(isWithinQuietHours(overnight("UTC"), date)).toBe(false);
    expect(isWithinQuietHours(overnight("Asia/Shanghai"), date)).toBe(true);
  });

  it("treats disabled or equal start/end as inactive", () => {
    expect(
      isWithinQuietHours(
        { ...overnight(), enabled: false },
        new Date("2026-01-01T15:00:00Z"),
      ),
    ).toBe(false);
    expect(
      isWithinQuietHours(
        { ...overnight(), start: "10:00", end: "10:00" },
        new Date("2026-01-01T15:00:00Z"),
      ),
    ).toBe(false);
  });
});
