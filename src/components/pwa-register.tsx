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
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // A production worker on the same origin serves chunks cache-first,
      // which masks dev edits behind stale bundles.
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          void registration.unregister();
        }
      });
      return;
    }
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
