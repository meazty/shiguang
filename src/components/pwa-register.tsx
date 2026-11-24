"use client";

import { useEffect } from "react";

/** Registers the service worker so the app can be installed / opened offline. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const timer = setTimeout(() => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* registration is optional */
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  return null;
}
