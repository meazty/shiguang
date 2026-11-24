"use client";

import { ICON_CATALOG } from "@/components/ui/icon-catalog";

export function isCustomIcon(icon: string): boolean {
  return (
    icon.startsWith("/") ||
    icon.startsWith("http") ||
    icon.startsWith("tabler:")
  );
}

/** Renders an emoji, an uploaded image, or a Tabler catalog icon. */
export function PageIconGlyph({
  icon,
  size,
}: {
  icon: string;
  size: number;
}) {
  if (icon.startsWith("tabler:")) {
    const found = ICON_CATALOG.find((item) => item.id === icon.slice(7));
    if (found) {
      const Icon = found.Icon;
      return <Icon size={size} stroke={1.75} />;
    }
  }

  if (icon.startsWith("/") || icon.startsWith("http")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={icon}
        alt=""
        width={size}
        height={size}
        style={{ objectFit: "cover", borderRadius: Math.max(4, size * 0.14) }}
      />
    );
  }

  return (
    <span style={{ fontSize: Math.round(size * 0.85), lineHeight: 1 }}>
      {icon}
    </span>
  );
}
