"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, type Settings } from "@/lib/settings";

export function AppBackground() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    setSettings(loadSettings());
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<Settings>).detail;
      if (detail) setSettings(detail);
      else setSettings(loadSettings());
    };
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const active = settings.backgroundType !== "none";
    const blur = 14 + settings.backgroundBlur * 0.6;
    const headerBlur = 10 + settings.backgroundBlur * 0.6;
    const headerVeil = active
      ? Math.round(88 - settings.backgroundOpacity * 0.5)
      : 100;
    root.style.setProperty("--lm-sidebar-blur", `${blur}px`);
    root.style.setProperty("--lm-header-blur", `${headerBlur}px`);
    root.style.setProperty("--lm-header-veil", `${headerVeil}%`);
  }, [
    settings.backgroundType,
    settings.backgroundOpacity,
    settings.backgroundBlur,
  ]);

  const { backgroundType, backgroundUrl } = settings;
  if (backgroundType === "none") return null;
  if (backgroundType !== "gradient" && !backgroundUrl) return null;

  const image = backgroundType === "image";
  const video = backgroundType === "video";

  return (
    <div
      className="app-custom-background"
      style={{ opacity: settings.backgroundOpacity / 100 }}
      aria-hidden="true"
    >
      <div
        className="h-full w-full"
        style={{
          filter: settings.backgroundBlur
            ? `blur(${settings.backgroundBlur}px)`
            : undefined,
        }}
      >
        {image ? (
          <img
            src={backgroundUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : video ? (
          <video
            key={backgroundUrl}
            src={backgroundUrl}
            autoPlay
            muted
            loop
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: `linear-gradient(${settings.backgroundAngle}deg, ${settings.backgroundFrom}, ${settings.backgroundTo})`,
            }}
          />
        )}
      </div>
    </div>
  );
}
