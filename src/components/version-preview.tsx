"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "@/components/ui/icons";
import { applySettings, loadSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    sync();
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);

  function toggle() {
    const settings = loadSettings();
    applySettings({ ...settings, theme: dark ? "light" : "dark" });
  }

  return (
    <button
      onClick={toggle}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink",
      )}
      aria-label="切换主题"
      title={mounted && dark ? "切换到浅色" : "切换到深色"}
    >
      {mounted && dark ? (
        <Sun size={17} />
      ) : (
        <Moon size={17} />
      )}
    </button>
  );
}
