"use client";

import { FileText } from "@/components/ui/icons";
import { isCustomIcon, PageIconGlyph } from "@/components/page-icon-glyph";

/**
 * Renders both variants and lets CSS pick one from `html[data-page-icons]`.
 * The attribute is set by the pre-paint script in the root layout, so this
 * never flashes the wrong icon and never causes a hydration mismatch.
 *
 * Emoji are drawn at 0.85x: a color glyph fills its whole em square while a
 * 24px line icon only uses about 80% of it, so this keeps optical sizes equal.
 */
export function PageIcon({
  icon,
  size = 16,
  className,
}: {
  icon: string | null;
  size?: number;
  className?: string;
}) {
  if (icon && isCustomIcon(icon)) {
    return (
      <span
        className="page-icon"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <PageIconGlyph icon={icon} size={size} />
      </span>
    );
  }

  return (
    <span
      className={`page-icon${icon ? " has-emoji" : ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {icon && (
        <span
          className="page-icon-emoji items-center justify-center leading-none"
          style={{ fontSize: Math.round(size * 0.85) }}
        >
          {icon}
        </span>
      )}
      <span className="page-icon-mono items-center justify-center">
        <FileText size={size} className={className ?? "text-faint"} />
      </span>
    </span>
  );
}
