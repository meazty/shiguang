"use client";

import { useEffect, useRef, useState } from "react";
import {
  MERMAID_MAX_CODE,
  mermaidErrorMessage,
  renderMermaid,
  type MermaidTheme,
} from "@/lib/mermaid-render";

type Props = {
  code: string;
  eager?: boolean;
};

export function MermaidDiagram({ code, eager = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(eager);
  const [theme, setTheme] = useState<MermaidTheme>("light");
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const sync = () =>
      setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    window.addEventListener("lumen:settings", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("lumen:settings", sync);
    };
  }, []);

  useEffect(() => {
    if (visible) return;
    const node = hostRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const source = code.trim();
    if (!source) {
      setSvg("");
      setError("");
      setLoading(false);
      return;
    }
    if (source.length > MERMAID_MAX_CODE) {
      setSvg("");
      setError("图表源码过长，请拆分后再渲染。");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setError("");
    setLoading(true);
    renderMermaid(source, theme)
      .then((result) => {
        if (cancelled) return;
        setSvg(result);
        setError("");
      })
      .catch((reason) => {
        if (cancelled) return;
        setSvg("");
        setError(mermaidErrorMessage(reason));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, code, theme]);

  return (
    <div ref={hostRef} className="lm-mermaid">
      {svg ? (
        <div dangerouslySetInnerHTML={{ __html: svg }} />
      ) : error ? (
        <div className="rounded-md border border-line bg-surface px-3 py-2.5 text-[12px] leading-relaxed text-muted">
          <p className="font-medium text-ink">图表语法错误</p>
          <p className="mt-1 font-mono text-[11px] text-faint">{error}</p>
        </div>
      ) : loading || !code.trim() ? (
        <div className="flex h-[180px] items-center justify-center text-[12px] text-faint">
          {code.trim() ? "正在渲染流程图…" : "空流程图"}
        </div>
      ) : (
        <div className="flex h-[180px] items-center justify-center text-[12px] text-faint">
          滚动到此处后渲染
        </div>
      )}
    </div>
  );
}
