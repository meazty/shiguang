"use client";

import { useEffect } from "react";

/** Registers the service worker and notifies the app when an update is ready. */
export function PwaRegister() {
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      (
        window as unknown as { __pwaInstallPrompt?: Event }
      ).__pwaInstallPrompt = event;
      window.dispatchEvent(new Event("shiguang:install-ready"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const timer = setTimeout(() => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          if (registration.waiting && navigator.serviceWorker.controller) {
            window.dispatchEvent(new Event("shiguang:sw-update"));
          }
          registration.addEventListener("updatefound", () => {
            const worker = registration.installing;
            worker?.addEventListener("statechange", () => {
              if (
                worker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                window.dispatchEvent(new Event("shiguang:sw-update"));
              }
            });
          });
        })
        .catch(() => {
          /* registration is optional */
        });
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  return null;
}
