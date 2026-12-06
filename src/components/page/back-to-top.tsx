"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "@/components/ui/icons";

const SHOW_AFTER = 520;

export function BackToTop() {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const scrollRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let node = anchorRef.current?.parentElement ?? null;
    while (node && node !== document.body) {
      const overflowY = getComputedStyle(node).overflowY;
      if (overflowY === "auto" || overflowY === "scroll") break;
      node = node.parentElement;
    }
    const target = node && node !== document.body ? node : null;
    if (!target) return;
    scrollRef.current = target;
    const onScroll = () => setVisible(target.scrollTop > SHOW_AFTER);
    onScroll();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
      scrollRef.current = null;
    };
  }, []);

  function toTop() {
    const target = scrollRef.current;
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {visible && (
        <button
          type="button"
          onClick={toTop}
          aria-label="返回顶部"
          title="返回顶部"
          className="lm-btn-accent animate-fade fixed bottom-[calc(74px+env(safe-area-inset-bottom))] right-4 z-30 h-9 w-9 rounded-full shadow-[0_6px_18px_rgba(15,15,15,0.18)] transition-opacity hover:opacity-90 md:bottom-6 md:right-6"
        >
          <ArrowUp size={16} />
        </button>
      )}
    </>
  );
}
