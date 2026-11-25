"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { Check, Copy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type BlockBox = {
  id: string;
  top: number;
  left: number;
  width: number;
  paddingTop: number;
  lineHeight: number;
  lines: number;
  language: string;
  languageRaw: string;
};

const WRAP_KEY = "lumen-code-wrap";

const LANGUAGE_OPTIONS: Array<[string, string]> = [
  ["text", "纯文本"],
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["jsx", "JSX"],
  ["tsx", "TSX"],
  ["java", "Java"],
  ["python", "Python"],
  ["go", "Go"],
  ["rust", "Rust"],
  ["css", "CSS"],
  ["html", "HTML"],
  ["json", "JSON"],
  ["bash", "Shell"],
  ["sql", "SQL"],
  ["yaml", "YAML"],
  ["markdown", "Markdown"],
];

/** Small, human labels for the languages BlockNote records on the block. */
const LANGUAGE_LABELS: Record<string, string> = {
  text: "纯文本",
  plaintext: "纯文本",
  ts: "TypeScript",
  typescript: "TypeScript",
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JSX",
  tsx: "TSX",
  java: "Java",
  python: "Python",
  py: "Python",
  go: "Go",
  rust: "Rust",
  rs: "Rust",
  css: "CSS",
  html: "HTML",
  json: "JSON",
  bash: "Shell",
  sh: "Shell",
  shell: "Shell",
  sql: "SQL",
  yaml: "YAML",
  yml: "YAML",
  md: "Markdown",
  markdown: "Markdown",
};

/**
 * Overlay layer for code blocks: a line-number gutter and a language label on
 * every block, plus a hover toolbar (copy / wrap).
 *
 * ProseMirror owns the block DOM, so nothing here mutates it — positions are
 * recomputed whenever the editor's DOM or size changes.
 */
export function CodeBlockTools({
  containerRef,
  readOnly = false,
  editor,
  onEdit,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  readOnly?: boolean;
  editor?: BlockNoteEditor<any, any, any>;
  onEdit?: () => void;
}) {
  const [boxes, setBoxes] = useState<BlockBox[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const hoveredIdRef = useRef<string | null>(null);

  function codeBlocks() {
    const container = containerRef.current;
    if (!container) return [] as HTMLElement[];
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-content-type="codeBlock"]',
      ),
    );
  }

  function measure() {
    const container = containerRef.current;
    if (!container) return;
    const base = container.getBoundingClientRect();
    const next = codeBlocks().map((block) => {
      const rect = block.getBoundingClientRect();
      const styles = getComputedStyle(block);
      const lineSource =
        block.querySelector<HTMLElement>("pre, code, .bn-inline-content") ??
        block;
      const text = block.textContent ?? "";
      const language = (block.dataset.language ?? "").trim();
      return {
        id: block.closest<HTMLElement>(".bn-block")?.dataset.id ?? "",
        top: rect.top - base.top,
        left: rect.left - base.left,
        width: rect.width,
        paddingTop: parseFloat(styles.paddingTop) || 0,
        lineHeight: parseFloat(getComputedStyle(lineSource).lineHeight) || 21,
        lines: Math.max(1, text.replace(/\n+$/, "").split("\n").length),
        language: (LANGUAGE_LABELS[language] ?? language) || "纯文本",
        languageRaw: language || "text",
      };
    });
    setBoxes(next.filter((box) => box.id));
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
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    const observer = new MutationObserver(schedule);
    observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["data-language", "class"],
    });
    const resize = new ResizeObserver(schedule);
    resize.observe(container);

    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".lm-code-tools, .lm-code-gutter, .lm-code-lang, .lm-code-head")) {
        return;
      }
      const block =
        target?.closest<HTMLElement>('[data-content-type="codeBlock"]') ?? null;
      const id = block?.closest<HTMLElement>(".bn-block")?.dataset.id ?? null;
      if (id === hoveredIdRef.current) return;
      hoveredIdRef.current = id;
      setHoveredId(id);
    };

    container.addEventListener("pointermove", onMove, { passive: true });
    schedule();

    return () => {
      observer.disconnect();
      resize.disconnect();
      container.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, readOnly]);

  function toggleWrap() {
    const next = !wrap;
    setWrap(next);
    localStorage.setItem(WRAP_KEY, next ? "1" : "0");
    document.documentElement.toggleAttribute("data-code-wrap", next);
  }

  async function copy() {
    const block = hoveredIdRef.current
      ? codeBlocks().find(
          (element) =>
            element.closest<HTMLElement>(".bn-block")?.dataset.id ===
            hoveredIdRef.current,
        )
      : null;
    try {
      await navigator.clipboard.writeText(block?.textContent ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard may be blocked */
    }
  }

  if (boxes.length === 0) return null;

  const hovered = boxes.find((box) => box.id === hoveredId) ?? null;

  return (
    <>
      {boxes.map((box) => (
        <div key={`head-${box.id}`}>
          <div
            className="lm-code-gutter"
            style={{
              top: box.top + box.paddingTop,
              left: box.left + 8,
              lineHeight: `${box.lineHeight}px`,
            }}
            aria-hidden="true"
          >
            {Array.from({ length: box.lines }, (_, index) => (
              <span key={index}>{index + 1}</span>
            ))}
          </div>
          <div
            className="lm-code-head"
            style={{
              top: box.top + 6,
              left: box.left + box.width - 12,
              transform: "translateX(-100%)",
            }}
          >
            {!readOnly && hoveredId === box.id && (
              <div className="lm-code-tools">
                <button
                  type="button"
                  className={cn("lm-code-tool", wrap && "is-active")}
                  onClick={toggleWrap}
                  title="自动换行"
                >
                  换行
                </button>
                <button
                  type="button"
                  className="lm-code-tool"
                  onClick={() => void copy()}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "已复制" : "复制"}
                </button>
              </div>
            )}
            {readOnly || !editor ? (
              <span className="lm-code-lang">{box.language || "纯文本"}</span>
            ) : (
              <select
                className="lm-code-lang"
                value={box.languageRaw}
                onChange={(event) => {
                  editor.updateBlock(box.id, {
                    props: { language: event.target.value },
                  });
                  onEdit?.();
                }}
                title="代码语言"
              >
                {LANGUAGE_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      ))}
    </>
  );
}