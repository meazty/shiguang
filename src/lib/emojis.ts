import type { ComponentType } from "react";

export type EmojiItem = {
  char: string;
  name: string;
  group: string;
};

export const EMOJI_GROUP_LABELS: Record<string, string> = {
  "Smileys & Emotion": "表情",
  "People & Body": "人物",
  "Animals & Nature": "自然",
  "Food & Drink": "食物",
  "Travel & Places": "旅行",
  Activities: "活动",
  Objects: "物品",
  Symbols: "符号",
  Flags: "旗帜",
  Component: "组件",
};

export const EMOJI_GROUP_ORDER = Object.keys(EMOJI_GROUP_LABELS);

let cache: EmojiItem[] | null = null;

export async function loadEmojis(): Promise<EmojiItem[]> {
  if (cache) return cache;
  const module = await import("emoji.json");
  const rows = ((module as { default?: unknown }).default ?? module) as Array<{
    char: string;
    name: string;
    group: string;
    codes: string;
  }>;
  cache = rows
    .filter((row) => row.group !== "Component")
    .filter((row) => row.codes.split(" ").length === 1)
    .map((row) => ({
      char: row.char,
      name: row.name,
      group: row.group,
    }));
  return cache;
}

export type CatalogIcon = {
  id: string;
  label: string;
  Icon: ComponentType<{ size?: number; stroke?: number; className?: string }>;
};
