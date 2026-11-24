"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type Box = {
  top: number;
  left: number;
  width: number;
  paddingTop: number;
  lineHeight: number;
  lines: number;
};

const WRAP_KEY = "lumen-code-wrap";

/**
 * Overlay toolbar and line-number gutter for fenced code blocks.
 *
 * Everything that changes layout is driven by attributes on <html> or CSS,
 * never by mutating the ProseMirror DOM — BlockNote re-creates those nodes and
 * would drop any class we added.
 */
export function CodeBlockTools({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [box, setBox] = useState<Box | null>(null);
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const activeId = useRef<string | null>(null);

  function findBlock(): HTMLElement | null {
    const container = containerRef.current;
    const id = activeId.current;
    if (!container || !id) return null;
    return container.querySelector<HTMLElement>(
      `[data-id="${id}"] [data-content-type="codeBlock"]`,
    );
  }

  useEffect(() => {
    const stored = localStorage.getItem(WRAP_KEY) === "1";
    setWrap(stored);
    document.documentElement.toggleAttribute("data-code-wrap", stored);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const block = findBlock();
      if (!block) {
        setBox(null);
        return;
      }
      const base = container.getBoundingClientRect();
      const rect = block.getBoundingClientRect();
      const styles = getComputedStyle(block);
      const lineSource =
        block.querySelector<HTMLElement>("pre, code, .bn-inline-content") ??
        block;
      const text = block.textContent ?? "";
      setBox({
        top: rect.top - base.top,
        left: rect.left - base.left,
        width: rect.width,
        paddingTop: parseFloat(styles.paddingTop) || 0,
        lineHeight: parseFloat(getComputedStyle(lineSource).lineHeight) || 21,
        lines: Math.max(1, text.replace(/\n+$/, "").split("\n").length),
      });
    };

    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      // Hovering the toolbar/gutter must not count as "left the block",
      // otherwise the toolbar unmounts and immediately remounts (flicker loop).
      if (target?.closest(".lm-code-tools, .lm-code-gutter")) return;
      const block =
        target?.closest<HTMLElement>('[data-content-type="codeBlock"]') ?? null;
      const id = block?.closest<HTMLElement>(".bn-block")?.dataset.id ?? null;
      if (id === activeId.current) return;
      activeId.current = id;
      if (!frame) frame = requestAnimationFrame(measure);
    };

    const onLeave = () => {
      activeId.current = null;
      setBox(null);
    };

    container.addEventListener("pointermove", onMove, { passive: true });
    container.addEventListener("pointerleave", onLeave);
    return () => {
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef]);

  function toggleWrap() {
    const next = !wrap;
    setWrap(next);
    localStorage.setItem(WRAP_KEY, next ? "1" : "0");
    document.documentElement.toggleAttribute("data-code-wrap", next);
  }

  async function copy() {
    const text = findBlock()?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard may be blocked */
    }
  }

  if (!box) return null;

  return (
    <>
      <div
        className="lm-code-gutter"
        style={{
          top: box.top + box.paddingTop,
          left: box.left + 14,
          lineHeight: `${box.lineHeight}px`,
        }}
        aria-hidden="true"
      >
        {Array.from({ length: box.lines }, (_, index) => (
          <span key={index}>{index + 1}</span>
        ))}
      </div>

      <div
        className="lm-code-tools"
        style={{ top: box.top + 6, left: box.left + box.width - 124 }}
      >
        <button
          type="button"
          className={cn("lm-code-tool", wrap && "is-active")}
          onClick={toggleWrap}
          title="自动换行"
        >
          换行
        </button>
        <button type="button" className="lm-code-tool" onClick={() => void copy()}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
    </>
  );
}
