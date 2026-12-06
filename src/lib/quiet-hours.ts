export type QuietHours = {
  enabled: boolean;
  start: string;
  end: string;
  timezone: string;
};

export const DEFAULT_QUIET_HOURS: QuietHours = {
  enabled: false,
  start: "22:00",
  end: "08:00",
  timezone: "Asia/Shanghai",
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidQuietTime(value: string): boolean {
  return TIME_RE.test(value);
}

export function isValidTimezone(timezone: string): boolean {
  if (!timezone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function isQuietHoursPayload(value: unknown): value is QuietHours {
  if (!value || typeof value !== "object") return false;
  const quiet = value as Partial<QuietHours>;
  return (
    typeof quiet.enabled === "boolean" &&
    typeof quiet.start === "string" &&
    isValidQuietTime(quiet.start) &&
    typeof quiet.end === "string" &&
    isValidQuietTime(quiet.end) &&
    typeof quiet.timezone === "string" &&
    isValidTimezone(quiet.timezone)
  );
}

export function parseQuietHours(raw: string | null | undefined): QuietHours {  if (!raw) return { ...DEFAULT_QUIET_HOURS };
  try {
    const parsed = JSON.parse(raw) as Partial<QuietHours>;
    const start = String(parsed.start ?? "");
    const end = String(parsed.end ?? "");
    const timezone = String(parsed.timezone ?? "");
    return {
      enabled: Boolean(parsed.enabled),
      start: isValidQuietTime(start) ? start : DEFAULT_QUIET_HOURS.start,
      end: isValidQuietTime(end) ? end : DEFAULT_QUIET_HOURS.end,
      timezone: isValidTimezone(timezone)
        ? timezone
        : DEFAULT_QUIET_HOURS.timezone,
    };
  } catch {
    return { ...DEFAULT_QUIET_HOURS };
  }
}

function minutesOfDay(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function localMinutesOfDay(date: Date, timezone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const hour = Number(
      parts.find((part) => part.type === "hour")?.value ?? "0",
    );
    const minute = Number(
      parts.find((part) => part.type === "minute")?.value ?? "0",
    );
    return (hour % 24) * 60 + minute;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

/** Overnight ranges (start > end) wrap past midnight; start === end is off. */
export function isWithinQuietHours(
  quiet: QuietHours,
  date: Date = new Date(),
): boolean {
  if (!quiet.enabled) return false;
  if (!isValidQuietTime(quiet.start) || !isValidQuietTime(quiet.end)) {
    return false;
  }
  const start = minutesOfDay(quiet.start);
  const end = minutesOfDay(quiet.end);
  if (start === end) return false;
  const now = localMinutesOfDay(date, quiet.timezone);
  return start < end ? now >= start && now < end : now >= start || now < end;
}
