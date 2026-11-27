"use client";

import { Palette, Star } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { Settings } from "@/lib/settings";

const PRESETS: Array<{ value: Settings["accent"]; label: string; color: string }> = [
  {
    value: "signature",
    label: "青瓷",
    color: "linear-gradient(135deg, #2f6f63 0%, #78b3a4 100%)",
  },
  {
    value: "celadon",
    label: "苔青",
    color: "linear-gradient(135deg, #4f7f72 0%, #8fb3a5 100%)",
  },
  {
    value: "plum",
    label: "烟紫",
    color: "linear-gradient(135deg, #7d4f6d 0%, #b583a0 100%)",
  },
  {
    value: "bronze",
    label: "茶金",
    color: "linear-gradient(135deg, #8a6a3f 0%, #c0a273 100%)",
  },
  {
    value: "blue",
    label: "雾蓝",
    color: "linear-gradient(135deg, #3d6f9e 0%, #8fb4d6 100%)",
  },
];

const FINISHES: Array<{ value: Settings["accentFinish"]; label: string }> = [
  { value: "solid", label: "纯色" },
  { value: "gradient", label: "渐变" },
  { value: "glass", label: "玻璃" },
];

export function AccentPicker({
  settings,
  update,
}: {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {PRESETS.map((preset) => {
          const active = !settings.accentCustom && settings.accent === preset.value;
          return (
            <button
              key={preset.value}
              type="button"
              title={preset.label}
              onClick={() => update({ accent: preset.value, accentCustom: false })}
              className={cn(
                "relative h-7 w-7 rounded-full border-2 transition-transform hover:scale-105",
                active ? "border-ink" : "border-transparent",
              )}
              style={{ background: preset.color }}
              aria-label={`强调色 ${preset.label}`}
            >
              {preset.value === "signature" ? (
                <Star
                  size={11}
                  className="absolute -right-1 -top-1 rounded-full bg-canvas p-[1px] text-ink"
                />
              ) : null}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => update({ accentCustom: true })}
          className={cn(
            "flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px]",
            settings.accentCustom
              ? "border-ink text-ink"
              : "border-line text-faint",
          )}
        >
          <Palette size={12} />
          自定义
        </button>
      </div>

      {settings.accentCustom ? (
        <div className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-2 whitespace-nowrap text-[11px] text-faint">
            起始颜色
            <input
              type="color"
              value={settings.accentFrom}
              onChange={(event) => update({ accentFrom: event.target.value })}
              className="h-7 w-10 rounded border border-line bg-transparent"
            />
          </label>
          <label className="flex items-center justify-between gap-2 whitespace-nowrap text-[11px] text-faint">
            结束颜色
            <input
              type="color"
              value={settings.accentTo}
              onChange={(event) => update({ accentTo: event.target.value })}
              className="h-7 w-10 rounded border border-line bg-transparent"
            />
          </label>
          <label className="flex items-center justify-between gap-2 whitespace-nowrap text-[11px] text-faint">
            渐变角度
            <input
              type="number"
              min={0}
              max={360}
              value={settings.accentAngle}
              onChange={(event) =>
                update({ accentAngle: Number(event.target.value) })
              }
              className="lm-field h-7 w-16 px-2 text-[11px] outline-none"
            />
          </label>
          <label className="flex items-center gap-2 whitespace-nowrap text-[11px] text-faint sm:col-span-2">
            透明度
            <input
              type="range"
              min={20}
              max={100}
              value={settings.accentOpacity}
              onChange={(event) =>
                update({ accentOpacity: Number(event.target.value) })
              }
              className="lm-range min-w-0 flex-1"
            />
            <span className="w-8 text-right tabular-nums">
              {settings.accentOpacity}%
            </span>
          </label>
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-1.5">
        {FINISHES.map((finish) => (
          <button
            key={finish.value}
            type="button"
            onClick={() => update({ accentFinish: finish.value })}
            className={cn(
              "rounded-full px-3 py-1 text-[11px]",
              settings.accentFinish === finish.value
                ? "border-ink lm-btn-accent"
                : "border-line text-faint",
            )}
          >
            {finish.label}
          </button>
        ))}
      </div>
    </div>
  );
}
