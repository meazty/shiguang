"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { tagColorClass } from "@/lib/tag-color";

export function PageTags({
  tags,
  allTags,
  onChange,
}: {
  tags: string[];
  allTags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  const suggestions = useMemo(
    () =>
      allTags
        .filter((tag) => !tags.includes(tag))
        .filter((tag) => tag.includes(value.trim()))
        .slice(0, 8),
    [allTags, tags, value],
  );

  function add(raw: string) {
    const tag = raw.replace(/^#/, "").trim().slice(0, 20);
    if (!tag || tags.includes(tag) || tags.length >= 12) return;
    onChange([...tags, tag]);
    setValue("");
    setOpen(false);
  }

  return (
    <div className="page-tags mt-3 flex min-h-6 flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className={cn(
            "tag-chip group/tag inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px]",
            tagColorClass(tag),
          )}
        >
          <span className="opacity-55">#</span>
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((item) => item !== tag))}
            aria-label={`移除标签 ${tag}`}
            className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-faint opacity-0 transition-opacity hover:bg-hover hover:text-ink group-hover/tag:opacity-100"
          >
            <X size={10} />
          </button>
        </span>
      ))}

      {tags.length < 12 && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className={cn(
              "inline-flex h-6 items-center gap-0.5 rounded-full px-1.5 text-[11.5px] text-faint transition-colors hover:bg-hover hover:text-muted",
              open && "bg-hover text-muted",
            )}
          >
            <Plus size={11} />
            标签
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
              <div className="lm-popover absolute left-0 top-full z-40 mt-1 w-[200px] p-1.5">
                <input
                  autoFocus
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      add(value);
                    }
                    if (event.key === "Escape") setOpen(false);
                  }}
                  placeholder="输入标签，回车添加"
                  className="lm-field h-7 w-full px-2 text-[12px] outline-none placeholder:text-faint"
                />
                {suggestions.length > 0 && (
                  <div className="mt-1">
                    {suggestions.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => add(tag)}
                        className="flex h-7 w-full items-center rounded-[var(--lm-radius-control)] px-2 text-left text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
                      >
                        <span className="mr-1 text-faint">#</span>
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
