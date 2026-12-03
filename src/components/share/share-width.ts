"use client";

import { useEffect, useState } from "react";
import { loadSettings, type PageWidth } from "@/lib/settings";

export const SHARE_WIDTH_CLASS = {
  narrow: "max-w-[800px]",
  standard: "max-w-[920px]",
  wide: "max-w-[1080px]",
} as const;

export function useShareWidthClass(): string {
  const [width, setWidth] = useState<PageWidth>("standard");
  useEffect(() => {
    const sync = () => setWidth(loadSettings().pageWidth);
    sync();
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);
  return SHARE_WIDTH_CLASS[width];
}
