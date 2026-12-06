"use client";

import type { ReactNode } from "react";
import { latexToHTMLString } from "@blocknote/math-block";
import { WhiteboardPreview } from "@/components/editor/whiteboard-preview";
import { MermaidDiagram } from "@/components/editor/mermaid-diagram";

type Inline = {
  type?: string;
  text?: string;
  content?: Inline[];
  props?: { title?: string; href?: string };
};

type Block = {
  id?: string;
  type?: string;
  props?: Record<string, unknown>;
  content?: Inline[];
  children?: Block[];
};

function plainText(nodes: Inline[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((node) => node.text ?? plainText(node.content))
    .join("");
}

function inlineText(nodes: Inline[] | undefined): ReactNode {
  if (!nodes) return null;
  return nodes.map((node, index) => {
    if (node.type === "pageLink") return node.props?.title ?? "页面链接";
    if (node.type === "link") return inlineText(node.content);
    if (node.type === "math") {
      const html = latexToHTMLString(plainText(node.content), true).htmlString;
      return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />;
    }
    const styles = (node as { styles?: Record<string, boolean> }).styles ?? {};
    let value: ReactNode = node.text ?? inlineText(node.content);
    if (styles.bold) value = <strong>{value}</strong>;
    if (styles.italic) value = <em>{value}</em>;
    if (styles.underline) value = <u>{value}</u>;
    if (styles.strike) value = <s>{value}</s>;
    if (styles.code) {
      value = (
        <code className="rounded bg-surface px-1 py-0.5 font-mono text-[0.9em]">
          {value}
        </code>
      );
    }
    return <span key={index}>{value}</span>;
  });
}

function blockChildren(children: Block[] | undefined): ReactNode {
  if (!children?.length) return null;
  return <div className="mt-1 space-y-1">{children.map(renderBlock)}</div>;
}

function renderBlock(block: Block, index?: number): ReactNode {
  const key = block.id ?? index;
  const props = block.props ?? {};
  const content = inlineText(block.content);
  const level = Number(props.level ?? 1);

  if (block.type === "heading") {
    const sizes: Record<number, string> = {
      1: "text-[22px] font-bold mt-4 mb-2",
      2: "text-[18px] font-semibold mt-3 mb-1.5",
      3: "text-[16px] font-semibold mt-2.5 mb-1",
      4: "text-[14px] font-semibold mt-2 mb-1",
    };
    return (
      <div key={key} className={sizes[level] ?? sizes[3]}>
        {content}
        {blockChildren(block.children)}
      </div>
    );
  }
  if (block.type === "bulletListItem" || block.type === "numberedListItem") {
    return (
      <div key={key} className="flex gap-2">
        <span className="w-4 shrink-0 text-faint">
          {block.type === "numberedListItem" ? "·" : "•"}
        </span>
        <div className="min-w-0 flex-1">
          {content}
          {blockChildren(block.children)}
        </div>
      </div>
    );
  }
  if (block.type === "checkListItem") {
    const checked = Boolean(props.checked);
    return (
      <div key={key} className="flex items-start gap-2">
        <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-line-strong text-[9px]">
          {checked ? "✓" : ""}
        </span>
        <span className={checked ? "text-faint line-through" : ""}>
          {content}
        </span>
        {blockChildren(block.children)}
      </div>
    );
  }
  if (block.type === "quote") {
    return (
      <blockquote
        key={key}
        className="border-l-2 border-line-strong pl-3 text-muted"
      >
        {content}
        {blockChildren(block.children)}
      </blockquote>
    );
  }
  if (block.type === "codeBlock") {
    return (
      <pre
        key={key}
        className="overflow-x-auto rounded-md bg-surface px-3 py-2 font-mono text-[12px] leading-relaxed"
      >
        {content}
      </pre>
    );
  }
  if (block.type === "callout") {
    return (
      <div
        key={key}
        className="flex gap-2 rounded-md bg-accent-soft px-3 py-2 text-ink"
      >
        <span>💡</span>
        <div>
          {content}
          {blockChildren(block.children)}
        </div>
      </div>
    );
  }
  if (block.type === "toggleListItem") {
    return (
      <details key={key} className="group">
        <summary className="cursor-pointer">{content}</summary>
        <div className="mt-1 pl-4">{blockChildren(block.children)}</div>
      </details>
    );
  }
  if (block.type === "divider") {
    return <hr key={key} className="my-3 border-line" />;
  }
  if (block.type === "mathBlock") {
    const html = latexToHTMLString(plainText(block.content), false).htmlString;
    return (
      <div
        key={key}
        className="my-2 overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  if (block.type === "mermaid") {
    const code = typeof props.code === "string" ? props.code : "";
    return (
      <div key={key} className="space-y-1">
        <p className="text-[10.5px] uppercase tracking-[0.12em] text-faint">
          流程图
        </p>
        {code.trim() ? (
          <MermaidDiagram code={code} eager />
        ) : (
          <p className="text-[12px] text-faint">空流程图</p>
        )}
      </div>
    );
  }
  if (block.type === "whiteboard") {
    const scene = typeof props.scene === "string" ? props.scene : "";
    const height = Math.min(280, Math.max(160, Number(props.height ?? 240) || 240));
    return (
      <div key={key} className="space-y-1">
        <p className="text-[10.5px] uppercase tracking-[0.12em] text-faint">
          画板
        </p>
        <WhiteboardPreview scene={scene} height={height} />
      </div>
    );
  }
  if (block.type === "table") {
    const rows = (
      (props as { rows?: Array<{ cells?: Inline[][] }> }).rows ?? []
    ).map((row) => (row.cells ?? []).map((cell) => inlineText(cell)));
    return (
      <div key={key} className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12.5px]">
          <tbody>
            {rows.map((cells, rowIndex) => (
              <tr key={rowIndex} className="border-b border-line">
                {cells.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-2 py-1">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div key={key} className="min-h-[1.4em]">
      {content}
      {blockChildren(block.children)}
    </div>
  );
}

export function VersionPreview({ doc }: { doc: string }) {
  let blocks: Block[] = [];
  try {
    const parsed = JSON.parse(doc);
    blocks = Array.isArray(parsed) ? parsed : [];
  } catch {
    return (
      <p className="py-6 text-center text-[12.5px] text-faint">
        无法解析这个版本。
      </p>
    );
  }

  if (blocks.length === 0) {
    return (
      <p className="py-6 text-center text-[12.5px] text-faint">
        这个版本是空页面。
      </p>
    );
  }

  return <div className="space-y-2 text-[13px] leading-relaxed text-ink">{blocks.map(renderBlock)}</div>;
}
