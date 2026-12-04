"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** Open dialog panels, bottom to top. Escape only affects the topmost one. */
const dialogStack: HTMLElement[] = [];

/**
 * Keeps keyboard focus inside an open dialog: focus moves in on open,
 * Tab cycles within the panel, Escape closes, and focus returns on close.
 */
export function useDialogFocus(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  onClose?: () => void,
  lockScroll = true,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Capture the trigger during the opening render: React's autoFocus and the
  // focus effect both run later, after the trigger has lost focus.
  const previousRef = useRef<HTMLElement | null>(null);
  if (
    open &&
    !previousRef.current &&
    typeof document !== "undefined" &&
    document.activeElement instanceof HTMLElement
  ) {
    previousRef.current = document.activeElement;
  }

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;

    const previous = previousRef.current;

    const focusables = () =>
      Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.getClientRects().length > 0,
      );

    const initial =
      panel.querySelector<HTMLElement>("[data-dialog-autofocus]") ??
      focusables()[0] ??
      panel;
    initial.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;

      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const active = document.activeElement;
      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          items[items.length - 1].focus();
        }
      } else if (index === -1 || index === items.length - 1) {
        event.preventDefault();
        items[0].focus();
      }
    };

    // The share/settings dialogs contain portalled dropdowns, so focus can sit
    // outside the panel when Escape is pressed; listen on window, but only the
    // topmost dialog closes and an open dropdown keeps the first Escape.
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (dialogStack[dialogStack.length - 1] !== panel) return;
      if (document.querySelector('[role="listbox"]')) return;
      onCloseRef.current?.();
    };

    panel.addEventListener("keydown", onKeyDown);
    window.addEventListener("keydown", onWindowKeyDown);
    dialogStack.push(panel);
    const previousOverflow = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = "hidden";

    return () => {
      panel.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keydown", onWindowKeyDown);
      const stackIndex = dialogStack.lastIndexOf(panel);
      if (stackIndex >= 0) dialogStack.splice(stackIndex, 1);
      if (lockScroll) document.body.style.overflow = previousOverflow;
      if (previous && document.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
      previousRef.current = null;
    };
  }, [open, panelRef, lockScroll]);
}
