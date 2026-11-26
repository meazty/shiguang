"use client";

import Link from "next/link";
import type { ReactNode } from "react";

type Source = { id: string; title: string; snippet?: string };

function inline(
  text: string,
  sources: Source[],
  keyPrefix: string,
): ReactNode[] {
  const byTitle = new Map(
    sources.map((source) => [source.title.trim(), source]),
  );
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\[\]\n]{1,80}\])/g;
  const parts: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) parts.push(text.slice(cursor, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith("`")) {
      parts.push(
        <code
          key={key}
          className="rounded bg-canvas px-1 py-0.5 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      parts.push(
        <strong key={key}>
          {inline(token.slice(2, -2), sources, key)}
        </strong>,
      );
    } else {
      const title = token.slice(1, -1).trim();
      const source = byTitle.get(title);
      if (source) {
        parts.push(
          <span key={key} className="group relative inline-block">
            <Link
              href={`/p/${source.id}`}
              title={`打开「${title}」`}
              className="rounded-[2px] font-medium text-accent underline decoration-accent/35 decoration-dotted underline-offset-2 transition-colors hover:bg-accent-soft hover:decoration-accent"
            >
              {title}
            </Link>
            <span className="lm-popover pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden w-[240px] -translate-x-1/2 p-2.5 text-left group-hover:block">
              <span className="block truncate text-[11.5px] font-medium text-ink">
                {source.title}
              </span>
              <span className="mt-1 line-clamp-3 block text-[10.5px] leading-relaxed text-faint">
                {source.snippet || "暂无预览"}
              </span>
            </span>
          </span>,
        );
      } else {
        parts.push(token);
      }
    }
    cursor = match.index + token.length;
    index += 1;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

export function MarkdownAnswer({
  text,
  sources,
}: {
  text: string;
  sources: Source[];
}) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (line.startsWith("```")) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(
        <pre
          key={`code-${index}`}
          className="overflow-x-auto rounded-md bg-canvas px-3 py-2 font-mono text-[12px] leading-relaxed"
        >
          {code.join("\n")}
        </pre>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const className =
        level === 1
          ? "text-[18px] font-bold"
          : level === 2
            ? "text-[15px] font-semibold"
            : "text-[13.5px] font-semibold";
      blocks.push(
        <p key={`h-${index}`} className={className}>
          {inline(heading[2], sources, `h-${index}`)}
        </p>,
      );
      index += 1;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      const start = index;
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*]\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="list-disc space-y-1 pl-5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>
              {inline(item, sources, `ul-${start}-${itemIndex}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      const start = index;
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ol key={`ol-${start}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>
              {inline(item, sources, `ol-${start}-${itemIndex}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (line.trim() === "") {
      index += 1;
      continue;
    }

    blocks.push(
      <p key={`p-${index}`} className="whitespace-pre-wrap">
        {inline(line, sources, `p-${index}`)}
      </p>,
    );
    index += 1;
  }

  return <div className="space-y-2">{blocks}</div>;
}
