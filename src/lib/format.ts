import type { Settings } from "@/lib/settings";

export function localeOf(settings: Settings): string {
  return settings.language === "en" ? "en-US" : "zh-CN";
}

export function timeZoneOf(settings: Settings): string | undefined {
  return settings.autoTimezone ? undefined : settings.timezone || undefined;
}

function relativeLabel(iso: string, settings: Settings): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  const en = settings.language === "en";
  if (minutes < 1) return en ? "just now" : "刚刚";
  if (minutes < 60) return en ? `${minutes} min ago` : `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return en ? `${hours} hr ago` : `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return en ? `${days} d ago` : `${days} 天前`;
  return new Intl.DateTimeFormat(localeOf(settings), {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: timeZoneOf(settings),
  }).format(new Date(iso));
}

export function formatDateTime(
  value: string,
  settings: Settings,
): string {
  if (settings.dateFormat === "relative") return relativeLabel(value, settings);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  if (settings.dateFormat === "iso") {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
  return new Intl.DateTimeFormat(localeOf(settings), {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: timeZoneOf(settings),
  }).format(date);
}

export function formatDate(value: string, settings: Settings): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  if (settings.dateFormat === "relative") return relativeLabel(value, settings);
  if (settings.dateFormat === "iso") return date.toISOString().slice(0, 10);
  return new Intl.DateTimeFormat(localeOf(settings), {
    dateStyle: "long",
    timeZone: timeZoneOf(settings),
  }).format(date);
}

export function formatNumber(value: number, settings: Settings): string {
  return value.toLocaleString(localeOf(settings), {
    useGrouping: settings.numberFormat !== "plain",
  });
}
