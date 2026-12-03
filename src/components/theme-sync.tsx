"use client";

import { useEffect } from "react";
import { THEME_SCRIPT } from "@/lib/theme-script";

let applied = false;

/**
 * Re-runs the theme bootstrap after hydration. Pages rendered through Next's
 * error shell (404s, error boundaries) ship the inline theme script only in the
 * RSC payload, so it never executes on a direct load and user settings are lost.
 */
export function ThemeSync() {
  useEffect(() => {
    if (applied) return;
    applied = true;
    const script = document.createElement("script");
    script.textContent = THEME_SCRIPT;
    document.head.appendChild(script);
    script.remove();
  }, []);
  return null;
}
