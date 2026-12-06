"use client";

export type ThemeMode = "light" | "dark" | "system";
export type FontSize = "small" | "medium" | "large";
export type PageWidth = "narrow" | "standard" | "wide";
export type FontFamily = "sans" | "wenkai" | "serif";
export type Accent =
  | "blue"
  | "moss"
  | "amber"
  | "rose"
  | "violet"
  | "coral"
  | "teal"
  | "fuchsia"
  | "orange"
  | "signature"
  | "celadon"
  | "plum"
  | "bronze";
export type AccentFill = "solid" | "gradient";
export type AccentMaterial = "flat" | "glass" | "emboss" | "pearl" | "ceramic";
export type AccentFinish = "solid" | "gradient" | "glass";
export type BackgroundType = "none" | "image" | "video" | "gradient";
export type PaperTone =
  | "default"
  | "warm"
  | "cool"
  | "sage"
  | "blush"
  | "mist"
  | "lavender"
  | "sky"
  | "peach"
  | "olive"
  | "dawn"
  | "rice"
  | "cedar"
  | "dusk";
export type UiFont = "lumen" | "system";
export type Radius = "none" | "small" | "medium" | "large";
export type PageIcons = "emoji" | "mono";
export type PageSort = "manual" | "updated" | "created" | "title";
export type Language = "zh" | "en";
export type DateFormat = "full" | "relative" | "iso";
export type NumberFormat = "grouped" | "plain";

export type Settings = {
  theme: ThemeMode;
  accent: Accent;
  accentFill: AccentFill;
  accentMaterial: AccentMaterial;
  /** Legacy value kept for migrating older local settings. */
  accentFinish?: AccentFinish;
  accentCustom: boolean;
  accentFrom: string;
  accentTo: string;
  accentAngle: number;
  accentOpacity: number;
  backgroundType: BackgroundType;
  backgroundUrl: string;
  backgroundFrom: string;
  backgroundTo: string;
  backgroundAngle: number;
  backgroundOpacity: number;
  backgroundBlur: number;
  paper: PaperTone;
  contrast: boolean;
  fontSize: FontSize;
  pageWidth: PageWidth;
  font: FontFamily;
  uiFont: UiFont;
  radiusControl: Radius;
  radiusCard: Radius;
  radiusPopover: Radius;
  radiusModal: Radius;
  pageIcons: PageIcons;
  showStats: boolean;
  spellcheck: boolean;
  density: "comfortable" | "compact";
  codeHighlight: boolean;
  showBrand: boolean;
  showFavorites: boolean;
  showDaily: boolean;
  showTasks: boolean;
  showInbox: boolean;
  showGraph: boolean;
  showMarket: boolean;
  pageSort: PageSort;
  notificationsEnabled: boolean;
  desktopNotifications: boolean;
  reviewEnabled: boolean;
  reviewTime: string;
  reviewIncludeTodos: boolean;
  reviewIncludeRandom: boolean;
  language: Language;
  dateFormat: DateFormat;
  numberFormat: NumberFormat;
  weekStartsMonday: boolean;
  autoTimezone: boolean;
  timezone: string;
  enterNewline: boolean;
  accountName: string;
  accountAvatar: string | null;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  accent: "signature",
  accentFill: "gradient",
  accentMaterial: "flat",
  accentCustom: false,
  accentFrom: "#2f6f63",
  accentTo: "#78b3a4",
  accentAngle: 135,
  accentOpacity: 100,
  backgroundType: "none",
  backgroundUrl: "",
  backgroundFrom: "#dbeafe",
  backgroundTo: "#fbcfe8",
  backgroundAngle: 135,
  backgroundOpacity: 32,
  backgroundBlur: 0,
  paper: "rice",
  contrast: false,
  fontSize: "medium",
  pageWidth: "standard",
  font: "sans",
  uiFont: "system",
  radiusControl: "none",
  radiusCard: "none",
  radiusPopover: "none",
  radiusModal: "none",
  pageIcons: "emoji",
  showStats: true,
  spellcheck: true,
  density: "comfortable",
  codeHighlight: true,
  showBrand: true,
  showFavorites: true,
  showDaily: true,
  showTasks: true,
  showInbox: true,
  showGraph: true,
  showMarket: true,
  pageSort: "manual",
  notificationsEnabled: true,
  desktopNotifications: false,
  reviewEnabled: true,
  reviewTime: "21:00",
  reviewIncludeTodos: true,
  reviewIncludeRandom: true,
  language: "zh",
  dateFormat: "full",
  numberFormat: "grouped",
  weekStartsMonday: false,
  autoTimezone: true,
  timezone: "Asia/Shanghai",
  enterNewline: false,
  accountName: "本地账户",
  accountAvatar: null,
};

const KEY = "lumen-settings";

function storageKey(): string {
  if (typeof window === "undefined") return KEY;
  const accountId = window.localStorage.getItem("shiguang:account-id");
  return accountId ? `${KEY}:${accountId}` : KEY;
}

export function loadSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) {
      const legacy = window.localStorage.getItem("lumen-theme");
      if (legacy === "dark" || legacy === "light") {
        return { ...DEFAULT_SETTINGS, theme: legacy };
      }
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<Settings> & { radius?: Radius };
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    if (!parsed.accentFill || !parsed.accentMaterial) {
      const legacy = parsed.accentFinish ?? "gradient";
      merged.accentFill = legacy === "solid" ? "solid" : "gradient";
      merged.accentMaterial = legacy === "glass" ? "glass" : "flat";
    }
    if (["sand", "linen", "butter"].includes(merged.paper)) {
      merged.paper = "warm";
    }
    if (!parsed.radiusControl) {
      merged.radiusControl = parsed.radius ?? merged.radiusControl;
      merged.radiusCard = parsed.radius ?? merged.radiusCard;
      merged.radiusPopover = parsed.radius ?? merged.radiusPopover;
      merged.radiusModal = parsed.radius ?? merged.radiusModal;
    }
    const fontMigration = "shiguang:font-sans-v1";
    if (!window.localStorage.getItem(fontMigration)) {
      if (merged.font === "serif") merged.font = "sans";
      window.localStorage.setItem(fontMigration, "1");
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function isDark(theme: ThemeMode): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applySettings(settings: Settings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", isDark(settings.theme));
  root.dataset.accent = settings.accentCustom ? "custom" : settings.accent;
  root.dataset.accentFill = settings.accentFill;
  root.dataset.accentMaterial = settings.accentMaterial;
  root.style.setProperty("--lm-accent-angle", `${settings.accentAngle}deg`);
  if (settings.accentCustom) {
    const alpha = Math.max(0, Math.min(100, settings.accentOpacity)) / 100;
    const withAlpha = (hex: string) => {
      const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
      if (!match) return hex;
      const value = match[1];
      const r = Number.parseInt(value.slice(0, 2), 16);
      const g = Number.parseInt(value.slice(2, 4), 16);
      const b = Number.parseInt(value.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };
    root.style.setProperty("--lm-accent", settings.accentFrom);
    root.style.setProperty("--lm-accent-2", settings.accentTo);
    root.style.setProperty(
      "--lm-accent-soft",
      `color-mix(in srgb, ${settings.accentFrom} 14%, transparent)`,
    );
    root.style.setProperty("--lm-accent-fill", withAlpha(settings.accentFrom));
    root.style.setProperty("--lm-accent-fill-2", withAlpha(settings.accentTo));
  } else {
    root.style.removeProperty("--lm-accent");
    root.style.removeProperty("--lm-accent-2");
    root.style.removeProperty("--lm-accent-soft");
    root.style.removeProperty("--lm-accent-fill");
    root.style.removeProperty("--lm-accent-fill-2");
  }
  root.dataset.customBg =
    settings.backgroundType === "none" ? "0" : "1";
  root.dataset.paper = settings.paper;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.pageWidth = settings.pageWidth;
  root.dataset.font = settings.font;
  root.dataset.uiFont = settings.uiFont;
  root.dataset.radius = settings.radiusCard;
  root.dataset.radiusControl = settings.radiusControl;
  root.dataset.radiusCard = settings.radiusCard;
  root.dataset.radiusPopover = settings.radiusPopover;
  root.dataset.radiusModal = settings.radiusModal;
  root.dataset.pageIcons = settings.pageIcons;
  root.dataset.contrast = settings.contrast ? "high" : "normal";
  root.dataset.showStats = settings.showStats ? "1" : "0";
  root.dataset.density = settings.density;
  root.dataset.showBrand = settings.showBrand ? "1" : "0";
  root.dataset.codeHighlight = settings.codeHighlight ? "1" : "0";
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(settings));
    window.localStorage.setItem(
      "lumen-theme",
      isDark(settings.theme) ? "dark" : "light",
    );
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("lumen:settings", { detail: settings }));
}
