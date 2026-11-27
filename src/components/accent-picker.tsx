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

const FILLS: Array<{ value: Settings["accentFill"]; label: string }> = [
  { value: "solid", label: "单色" },
  { value: "gradient", label: "渐变" },
];

const MATERIALS: Array<{ value: Settings["accentMaterial"]; label: string }> = [
  { value: "flat", label: "平涂" },
  { value: "glass", label: "玻璃" },
  { value: "emboss", label: "浮雕" },
  { value: "pearl", label: "珠光" },
  { value: "ceramic", label: "陶瓷" },
];

function contrastFor(from: string, to: string): string {
  const brightness = (hex: string) => {
    const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) return 0.5;
    const value = match[1];
    const channel = (start: number) =>
      Number.parseInt(value.slice(start, start + 2), 16) / 255;
    return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  };
  return (brightness(from) + brightness(to)) / 2 > 0.62
    ? "#1f1f1f"
    : "#ffffff";
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="relative flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
      <span
        className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10"
        style={{ background: value }}
      />
      <span className="text-[11px] text-faint">{label}</span>
      <span className="ml-auto font-mono text-[10.5px] uppercase tracking-wide text-muted">
        {value}
      </span>
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        aria-label={label}
      />
    </label>
  );
}

export function AccentPicker({
  settings,
  update,
}: {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}) {
  const preview = `linear-gradient(${settings.accentAngle}deg, ${settings.accentFrom}, ${settings.accentTo})`;
  const contrast = contrastFor(settings.accentFrom, settings.accentTo);

  return (
    <div className="w-[420px] max-w-full space-y-3">
      <div className="flex items-center justify-end gap-2">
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
                  size={10}
                  className="absolute -right-1 -top-1 rounded-full bg-canvas p-[1px] text-ink"
                />
              ) : null}
            </button>
          );
        })}
        <span className="mx-1 h-4 w-px bg-line" aria-hidden />
        <button
          type="button"
          onClick={() => update({ accentCustom: true })}
          className={cn(
            "flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px]",
            settings.accentCustom ? "lm-chip-active" : "lm-chip",
          )}
        >
          <Palette size={12} />
          自定义
        </button>
      </div>

      {settings.accentCustom ? (
        <div className="space-y-2.5 rounded-xl border border-line bg-surface/70 p-3">
          <div className="relative h-9 overflow-hidden rounded-lg ring-1 ring-inset ring-black/5">
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  settings.accentFill === "solid" ? undefined : preview,
                backgroundColor:
                  settings.accentFill === "solid"
                    ? settings.accentFrom
                    : undefined,
              }}
              aria-hidden
            />
            <div
              className="absolute inset-0 bg-canvas"
              style={{ opacity: 1 - settings.accentOpacity / 100 }}
              aria-hidden
            />
            <span
              className="absolute inset-0 flex items-center justify-center text-[11px] font-medium tracking-wide"
              style={{ color: contrast }}
            >
              强调色 · Aa
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ColorField
              label="起始"
              value={settings.accentFrom}
              onChange={(value) => update({ accentFrom: value })}
            />
            {settings.accentFill === "gradient" ? (
              <ColorField
                label="结束"
                value={settings.accentTo}
                onChange={(value) => update({ accentTo: value })}
              />
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            {settings.accentFill === "gradient" ? (
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-faint">
                角度
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={settings.accentAngle}
                  onChange={(event) =>
                    update({ accentAngle: Number(event.target.value) })
                  }
                  className="lm-field h-7 w-14 px-2 text-[11px] outline-none"
                />
                <span className="text-[10px] text-faint">°</span>
              </label>
            ) : null}
            <label className="flex min-w-0 flex-1 items-center gap-2 text-[11px] text-faint">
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
              <span className="w-9 shrink-0 text-right tabular-nums text-muted">
                {settings.accentOpacity}%
              </span>
            </label>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-faint">填充</span>
          <div className="flex items-center gap-1.5">
            {FILLS.map((fill) => (
              <button
                key={fill.value}
                type="button"
                onClick={() => update({ accentFill: fill.value })}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px]",
                  settings.accentFill === fill.value
                    ? "lm-chip-active"
                    : "lm-chip",
                )}
              >
                {fill.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-faint">材质</span>
          <div className="flex items-center gap-1.5">
            {MATERIALS.map((material) => (
              <button
                key={material.value}
                type="button"
                onClick={() => update({ accentMaterial: material.value })}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px]",
                  settings.accentMaterial === material.value
                    ? "lm-chip-active"
                    : "lm-chip",
                )}
              >
                {material.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className="rounded-xl border border-line p-3"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 20%, color-mix(in srgb, var(--lm-accent) 30%, transparent), transparent 46%), radial-gradient(circle at 82% 78%, color-mix(in srgb, var(--lm-accent) 24%, transparent), transparent 52%), linear-gradient(120deg, var(--lm-bg-subtle), var(--lm-bg))",
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-faint">材质预览</span>
          <span
            className="lm-btn-accent inline-flex h-8 items-center rounded-lg px-3 text-[11.5px] font-medium"
            style={{ color: contrast }}
          >
            强调色按钮
          </span>
        </div>
      </div>
    </div>
  );
}
