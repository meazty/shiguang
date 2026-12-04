"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useConfirm } from "@/components/ui/confirm";
import { createReactBlockSpec } from "@blocknote/react";
import { csvValuesForRow, downloadCsv, parseCsv } from "@/lib/database-csv";
import { Plus, Trash } from "@/components/ui/icons";
import { Checkbox } from "@/components/ui/checkbox";

type PropertyType =
  | "title"
  | "text"
  | "number"
  | "select"
  | "multi_select"
  | "date"
  | "checkbox"
  | "url";

type Property = {
  id: string;
  databaseId: string;
  name: string;
  type: PropertyType;
  options: Record<string, unknown>;
  position: number;
};

type Row = {
  id: string;
  databaseId: string;
  values: Record<string, unknown>;
  position: number;
  createdAt: string;
  updatedAt: string;
};

type ViewType = "table" | "board" | "calendar" | "gallery" | "list";

type View = {
  id: string;
  name: string;
  type: ViewType;
  config: Record<string, unknown>;
};

type Filter = { propertyId: string; value: string };

type DatabaseData = {
  id: string;
  pageId: string;
  title: string;
  properties: Property[];
  rows: Row[];
  views: View[];
};

const TYPE_LABELS: Record<string, string> = {
  title: "标题",
  text: "文本",
  number: "数字",
  select: "单选",
  multi_select: "多选",
  date: "日期",
  checkbox: "复选框",
  url: "URL",
};

function choicesOf(options: Record<string, unknown>): string[] {
  const raw = options.choices;
  return Array.isArray(raw)
    ? raw
        .map((item) =>
          typeof item === "string"
            ? item
            : String((item as { label?: unknown })?.label ?? ""),
        )
        .filter(Boolean)
    : [];
}

function alignmentOf(property: Property): "left" | "center" | "right" {
  const value = property.options.alignment;
  return value === "center" || value === "right" ? value : "left";
}

function MultiSelectInput({
  choices,
  value,
  onCommit,
}: {
  choices: string[];
  value: unknown;
  onCommit: (value: unknown) => void;
}) {
  const selected = Array.isArray(value)
    ? value.map(String)
    : String(value ?? "")
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (
        !rootRef.current?.contains(event.target as Node) &&
        !panelRef.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  function toggle() {
    if (!open) {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        setPosition({
          top: rect.bottom + 4,
          left: Math.min(rect.left, window.innerWidth - 220),
        });
      }
    }
    setOpen((current) => !current);
  }
  return (
    <div
      ref={rootRef}
      className="relative"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        onClick={toggle}
        className="lm-field flex h-9 w-full min-w-0 items-center truncate rounded-[var(--lm-radius-control)] px-1.5 text-left text-[12px]"
      >
        {selected.length > 0 ? (
          <span className="truncate">{selected.join(", ")}</span>
        ) : (
          <span className="text-faint">选择…</span>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={{ position: "fixed", top: position.top, left: position.left }}
            className="z-[1200] w-52 rounded-[var(--lm-radius-control)] border border-line bg-canvas/95 p-1.5 shadow-2xl backdrop-blur-md"
          >
            {choices.map((choice) => {
              const checked = selected.includes(choice);
              const toggle = () => {
                const next = checked
                  ? selected.filter((item) => item !== choice)
                  : [...selected, choice];
                onCommit(next);
              };
              return (
                <div
                  key={choice}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12.5px] text-ink hover:bg-hover"
                >
                  <Checkbox
                    checked={checked}
                    onChange={toggle}
                    label={choice}
                  />
                  <button
                    type="button"
                    onClick={toggle}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {choice}
                  </button>
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

function DateInput({
  value,
  align,
  onCommit,
}: {
  value: unknown;
  align: "left" | "center" | "right";
  onCommit: (value: unknown) => void;
}) {
  const raw = String(value ?? "");
  const parsed = /^\d{4}-\d{2}-\d{2}/.test(raw)
    ? new Date(`${raw.slice(0, 10)}T00:00:00`)
    : null;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const base = parsed ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (
        !rootRef.current?.contains(event.target as Node) &&
        !panelRef.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: days }, (_, index) => index + 1),
  ];
  const today = new Date();
  const keyOf = (day: number) =>
    `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return (
    <div
      ref={rootRef}
      className="relative"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => {
          if (!open) {
            if (parsed) {
              setMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
            }
            const rect = rootRef.current?.getBoundingClientRect();
            if (rect) {
              setPosition({
                top: rect.bottom + 4,
                left: Math.min(rect.left, window.innerWidth - 276),
              });
            }
          }
          setOpen((current) => !current);
        }}
        style={{ textAlign: align }}
        className="lm-field flex h-9 w-full min-w-0 items-center rounded-[var(--lm-radius-control)] px-1.5 text-[12px]"
      >
        {raw ? (
          raw.slice(0, 10).replace(/-/g, "/")
        ) : (
          <span className="text-faint">选择日期</span>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={{ position: "fixed", top: position.top, left: position.left }}
            className="z-[1200] w-64 rounded-[var(--lm-radius-card)] border border-line bg-canvas/95 p-2.5 shadow-2xl backdrop-blur-md"
          >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}
              className="lm-btn-ghost h-7 w-7 px-0 text-[13px]"
            >
              ‹
            </button>
            <span className="text-[12px] font-medium text-ink">
              {year} 年 {monthIndex + 1} 月
            </span>
            <button
              type="button"
              onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}
              className="lm-btn-ghost h-7 w-7 px-0 text-[13px]"
            >
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-faint">
            {["日", "一", "二", "三", "四", "五", "六"].map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
            {cells.map((day, index) =>
              day ? (
                <button
                  key={`${day}-${index}`}
                  type="button"
                  onClick={() => {
                    onCommit(keyOf(day));
                    setOpen(false);
                  }}
                  className={
                    keyOf(day) === raw.slice(0, 10)
                      ? "h-8 rounded-[var(--lm-radius-control)] bg-accent text-[12px] font-medium text-white"
                      : keyOf(day) === todayKey
                        ? "h-8 rounded-[var(--lm-radius-control)] text-[12px] text-accent ring-1 ring-inset ring-accent/40 hover:bg-hover"
                        : "h-8 rounded-[var(--lm-radius-control)] text-[12px] text-ink hover:bg-hover"
                  }
                >
                  {day}
                </button>
              ) : (
                <span key={`blank-${index}`} />
              ),
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-line pt-2">
            <button
              type="button"
              onClick={() => {
                onCommit("");
                setOpen(false);
              }}
              className="lm-btn-ghost h-7 px-2 text-[11.5px]"
            >
              清除
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                onCommit(todayKey);
                setOpen(false);
              }}
              className="lm-btn-ghost h-7 px-2 text-[11.5px] text-accent"
            >
              今天
            </button>
          </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function CellInput({
  type,
  value,
  options,
  align = "left",
  readOnly,
  onCommit,
}: {
  type: PropertyType;
  value: unknown;
  options: Record<string, unknown>;
  align?: "left" | "center" | "right";
  readOnly: boolean;
  onCommit: (value: unknown) => void;
}) {
  const [draft, setDraft] = useState(String(value ?? ""));

  useEffect(() => {
    setDraft(String(value ?? ""));
  }, [value]);

  const choices = choicesOf(options);
  const selected = Array.isArray(value)
    ? value.map(String)
    : String(value ?? "")
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean);

  if (readOnly) {
    if (type === "checkbox") {
      return <span className="text-[12px]">{value ? "✓" : ""}</span>;
    }
    if (type === "multi_select") {
      return (
        <span className="block truncate text-[12px]">
          {selected.join(", ")}
        </span>
      );
    }
    return (
      <span
        style={{ textAlign: align }}
        className="block truncate text-[12px]"
      >
        {draft}
      </span>
    );
  }

  if (type === "select" && choices.length > 0) {
    return (
      <select
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          onCommit(event.target.value);
        }}
        className="lm-field h-9 w-full rounded-[var(--lm-radius-control)] px-1.5 text-[12px] outline-none"
      >
        <option value="">—</option>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
    );
  }

  if (type === "multi_select" && choices.length > 0) {
    return (
      <MultiSelectInput
        choices={choices}
        value={value}
        onCommit={onCommit}
      />
    );
  }

  if (type === "date") {
    return <DateInput value={value} align={align} onCommit={onCommit} />;
  }

  if (type === "checkbox") {
    return (
      <Checkbox
        checked={Boolean(value)}
        onChange={() => onCommit(!Boolean(value))}
        label="切换复选框"
      />
    );
  }

  return (
    <input
      type={type === "number" ? "number" : "text"}
      value={draft}
      style={{ textAlign: align }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== String(value ?? "")) onCommit(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
      className="lm-field h-9 w-full min-w-0 rounded-[var(--lm-radius-control)] px-1.5 text-[12px] outline-none"
      placeholder={type === "multi_select" ? "用逗号分隔" : ""}
    />
  );
}

function displayValue(property: Property, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (property.type === "checkbox") return value ? "是" : "否";
  if (Array.isArray(value)) {
    return value.map(String).filter(Boolean).join(", ");
  }
  return String(value).trim();
}

function BoardView({
  data,
  rows,
  groupPropertyId,
  onOpen,
}: {
  data: DatabaseData;
  rows: Row[];
  groupPropertyId?: string;
  onOpen: (id: string) => void;
}) {
  const group =
    (!groupPropertyId
      ? null
      : data.properties.find(
          (property) =>
            property.id === groupPropertyId &&
            (property.type === "select" || property.type === "multi_select"),
        ) ?? null) ??
    data.properties.find(
      (property) =>
        property.type === "select" || property.type === "multi_select",
    ) ??
    null;
  const title =
    data.properties.find((property) => property.type === "title") ??
    data.properties[0];
  if (!group) {
    return (
      <div className="px-4 py-10 text-center text-[12px] text-faint">
        看板需要一个单选或多选属性。
      </div>
    );
  }
  const choices = choicesOf(group.options);
  const columns = [...choices];
  for (const row of rows) {
    const value = row.values[group.id];
    const values = Array.isArray(value) ? value : value ? [String(value)] : [];
    for (const item of values) {
      if (!columns.includes(String(item))) columns.push(String(item));
    }
  }
  if (columns.length === 0) columns.push("未分组");
  return (
    <div className="flex gap-3 overflow-x-auto px-3 py-3">
      {columns.map((choice) => {
        const columnRows = rows.filter((row) => {
          const value = row.values[group.id];
          const values = Array.isArray(value)
            ? value.map(String)
            : [String(value ?? "")];
          return choice === "未分组"
            ? values.every((item) => !item)
            : values.includes(choice);
        });
        return (
          <div key={choice} className="w-56 shrink-0">
            <div className="mb-2 flex items-center justify-between px-1 text-[12px] text-faint">
              <span>{choice}</span>
              <span className="tabular-nums">{columnRows.length}</span>
            </div>
            <div className="space-y-2">
              {columnRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => onOpen(row.id)}
                  className="block w-full rounded-[var(--lm-radius-control)] border border-line bg-bg px-2.5 py-2 text-left text-[13px] text-ink shadow-sm transition-colors hover:bg-hover"
                >
                  <span className="block truncate">
                    {String(row.values[title.id] ?? "").trim() || "未命名"}
                  </span>
                  <span className="mt-1 block truncate text-[10.5px] text-faint">
                    {group.name}:{" "}
                    {Array.isArray(row.values[group.id])
                      ? (row.values[group.id] as string[]).join(", ")
                      : String(row.values[group.id] ?? "—")}
                  </span>
                </button>
              ))}
              {columnRows.length === 0 && (
                <div className="rounded-[var(--lm-radius-control)] border border-dashed border-line px-2 py-4 text-center text-[11px] text-faint">
                  空
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CalendarView({
  data,
  rows,
  datePropertyId,
  onOpen,
}: {
  data: DatabaseData;
  rows: Row[];
  datePropertyId?: string;
  onOpen: (id: string) => void;
}) {
  const dateProperty =
    (!datePropertyId
      ? null
      : data.properties.find(
          (property) =>
            property.id === datePropertyId && property.type === "date",
        ) ?? null) ??
    data.properties.find((property) => property.type === "date") ??
    null;
  const title =
    data.properties.find((property) => property.type === "title") ??
    data.properties[0];
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  if (!dateProperty) {
    return (
      <div className="px-4 py-10 text-center text-[12px] text-faint">
        日历需要一个日期属性。
      </div>
    );
  }
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: days }, (_, index) => index + 1),
  ];
  const keyOf = (day: number) =>
    `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return (
    <div className="px-3 py-3">
      <div className="w-full">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}
          className="lm-btn-ghost h-7 px-2 text-[12px]"
        >
          上个月
        </button>
        <span className="text-[12px] font-medium text-ink">
          {year} 年 {monthIndex + 1} 月
        </span>
        <button
          type="button"
          onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}
          className="lm-btn-ghost h-7 px-2 text-[12px]"
        >
          下个月
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] text-faint">
        {["日", "一", "二", "三", "四", "五", "六"].map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
        {cells.map((day, index) => (
          <div
            key={`${day ?? "blank"}-${index}`}
            className="min-h-16 rounded-[var(--lm-radius-control)] border border-line/60 p-1 text-left"
          >
            {day && (
              <>
                <span className="text-[10.5px] text-faint">{day}</span>
                <div className="mt-0.5 space-y-0.5">
                  {rows
                    .filter((row) =>
                      String(row.values[dateProperty.id] ?? "").startsWith(
                        keyOf(day),
                      ),
                    )
                    .slice(0, 3)
                    .map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => onOpen(row.id)}
                        className="block w-full truncate rounded bg-accent-soft px-1 py-0.5 text-left text-[10px] text-accent"
                      >
                        {String(row.values[title.id] ?? "").trim() || "未命名"}
                      </button>
                    ))}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}

function GalleryView({
  data,
  rows,
  properties,
  onOpen,
}: {
  data: DatabaseData;
  rows: Row[];
  properties: Property[];
  onOpen: (id: string) => void;
}) {
  const title =
    data.properties.find((property) => property.type === "title") ??
    data.properties[0];
  const cardProperties = properties
    .filter((property) => property.id !== title?.id)
    .slice(0, 4);
  if (rows.length === 0) {
    return (
      <div className="px-4 py-10 text-center text-[12px] text-faint">
        还没有记录，点「新行」开始。
      </div>
    );
  }
  return (
    <div className="px-3 py-3">
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}
      >
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onOpen(row.id)}
            className="block min-w-0 rounded-[var(--lm-radius-control)] border border-line bg-bg px-3 py-2.5 text-left shadow-sm transition-colors hover:bg-hover"
          >
            <span className="block truncate text-[13px] font-medium text-ink">
              {title ? displayValue(title, row.values[title.id]) || "未命名" : "未命名"}
            </span>
            <span className="mt-1.5 block space-y-1">
              {cardProperties.map((property) => {
                const value = displayValue(property, row.values[property.id]);
                return (
                  <span
                    key={property.id}
                    className="block truncate text-[11px] text-faint"
                  >
                    {property.name}：
                    <span className="text-muted">{value || "—"}</span>
                  </span>
                );
              })}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2 text-[11px] text-faint">{rows.length} 条记录</div>
    </div>
  );
}

function ListView({
  data,
  rows,
  properties,
  onOpen,
}: {
  data: DatabaseData;
  rows: Row[];
  properties: Property[];
  onOpen: (id: string) => void;
}) {
  const title =
    data.properties.find((property) => property.type === "title") ??
    data.properties[0];
  const summaryProperties = properties
    .filter((property) => property.id !== title?.id)
    .slice(0, 3);
  if (rows.length === 0) {
    return (
      <div className="px-4 py-10 text-center text-[12px] text-faint">
        还没有记录，点「新行」开始。
      </div>
    );
  }
  return (
    <div>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onOpen(row.id)}
          className="flex w-full items-center gap-3 border-b border-line/70 px-3 py-2 text-left transition-colors last:border-0 hover:bg-hover/40"
        >
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
            {title ? displayValue(title, row.values[title.id]) || "未命名" : "未命名"}
          </span>
          <span className="flex min-w-0 shrink-0 items-center gap-3 text-[11px] text-faint">
            {summaryProperties.map((property) => {
              const value = displayValue(property, row.values[property.id]);
              if (!value) return null;
              return (
                <span
                  key={property.id}
                  className="hidden max-w-[160px] truncate sm:inline"
                >
                  {value}
                </span>
              );
            })}
          </span>
        </button>
      ))}
      <div className="px-3 py-1.5 text-[11px] text-faint">
        {rows.length} 条记录
      </div>
    </div>
  );
}

export function DatabaseView({
  databaseId,
  editable,
  onReplace,
}: {
  databaseId: string;
  editable: boolean;
  onReplace?: (databaseId: string) => void;
}) {
  const confirm = useConfirm();
  const [data, setData] = useState<DatabaseData | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [recreating, setRecreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<PropertyType>("text");
  const [newOptions, setNewOptions] = useState("");
  const [editingProp, setEditingProp] = useState<Property | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingType, setEditingType] = useState<PropertyType>("text");
  const [editingOptions, setEditingOptions] = useState("");
  const [editingAlign, setEditingAlign] = useState<"left" | "center" | "right">("left");
  const [search, setSearch] = useState("");
  const [sortProp, setSortProp] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [hidden, setHidden] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [detailRowId, setDetailRowId] = useState<string | null>(null);
  const [viewId, setViewId] = useState("");
  const [viewType, setViewType] = useState<ViewType>("table");
  const [groupProp, setGroupProp] = useState("");
  const [dateProp, setDateProp] = useState("");
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const [columnOrder, setColumnOrder] = useState<string[]>([]);
  const [draggingColumn, setDraggingColumn] = useState<string | null>(null);
  const saveViewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingViewId = useRef<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const inside = (target: EventTarget | null) =>
      Boolean(rootRef.current?.contains(target as Node));
    const sync = (target: EventTarget | null) => {
      if (inside(target)) {
        document.documentElement.setAttribute("data-database-editing", "1");
      } else {
        document.documentElement.removeAttribute("data-database-editing");
      }
    };
    const onPointerDown = (event: PointerEvent) => sync(event.target);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.documentElement.removeAttribute("data-database-editing");
    };
  }, []);

  const load = useCallback(async () => {
    const shareToken =
      typeof window !== "undefined"
        ? window.location.pathname.match(/^\/s\/([^/]+)/)?.[1]
        : undefined;
    const url = shareToken
      ? `/api/share/${encodeURIComponent(shareToken)}/databases/${databaseId}`
      : `/api/databases/${databaseId}`;
    const response = await fetch(url);
    if (!response.ok) {
      setMissing(response.status === 404);
      setError("数据表格加载失败");
      setLoading(false);
      return;
    }
    setMissing(false);
    setError(null);
    const payload = (await response.json()) as { database?: DatabaseData };
    const database = payload.database ?? null;
    setData(database);
    const view =
      database?.views?.find((item) => item.id === pendingViewId.current) ??
      database?.views?.[0];
    if (view) {
      pendingViewId.current = null;
      const config = view.config ?? {};
      setViewId(view.id);
      setViewType(view.type);
      setSearch(String(config.search ?? ""));
      setSortProp(String(config.sortProp ?? ""));
      setSortDir(config.sortDir === "desc" ? "desc" : "asc");
      setHidden(
        Array.isArray(config.hidden)
          ? config.hidden.filter((item): item is string => typeof item === "string")
          : [],
      );
      setFilters(
        Array.isArray(config.filters)
          ? (config.filters as Filter[]).filter(
              (item) =>
                item &&
                typeof item.propertyId === "string" &&
                typeof item.value === "string",
            )
          : [],
      );
      setColumnWidths(
        config.columnWidths && typeof config.columnWidths === "object"
          ? (config.columnWidths as Record<string, number>)
          : {},
      );
      setColumnOrder(
        Array.isArray(config.columnOrder)
          ? config.columnOrder.filter(
              (item): item is string => typeof item === "string",
            )
          : [],
      );
      setGroupProp(String(config.groupProp ?? ""));
      setDateProp(String(config.dateProp ?? ""));
    }
    setLoading(false);
  }, [databaseId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function recreate() {
    if (recreating) return;
    const pageId =
      typeof window !== "undefined"
        ? window.location.pathname.match(/^\/p\/([^/]+)/)?.[1]
        : undefined;
    if (!pageId || !onReplace) return;
    setRecreating(true);
    setError(null);
    try {
      const response = await fetch("/api/databases", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pageId }),
      });
      if (!response.ok) {
        setError("重建失败，请重试");
        return;
      }
      const payload = (await response.json()) as {
        database?: { id?: string };
      };
      const id = payload.database?.id;
      if (id) onReplace(id);
    } catch {
      setError("重建失败，请重试");
    } finally {
      setRecreating(false);
    }
  }

  function applyView(view: View) {
    const config = view.config ?? {};
    setViewId(view.id);
    setViewType(view.type);
    setSearch(String(config.search ?? ""));
    setSortProp(String(config.sortProp ?? ""));
    setSortDir(config.sortDir === "desc" ? "desc" : "asc");
    setHidden(
      Array.isArray(config.hidden)
        ? config.hidden.filter((item): item is string => typeof item === "string")
        : [],
    );
    setFilters(
      Array.isArray(config.filters)
        ? (config.filters as Filter[]).filter(
            (item) =>
              item &&
              typeof item.propertyId === "string" &&
              typeof item.value === "string",
          )
        : [],
    );
    setGroupProp(String(config.groupProp ?? ""));
    setDateProp(String(config.dateProp ?? ""));
  }

  async function addView(type: ViewType) {
    const response = await fetch(`/api/databases/${databaseId}/views`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type }),
    });
    if (!response.ok) return;
    const payload = (await response.json()) as { view?: View };
    if (payload.view) {
      pendingViewId.current = payload.view.id;
      await load();
    }
  }

  async function removeView(view: View) {
    if (!data || data.views.length <= 1) return;
    const ok = await confirm({
      title: `删除视图「${view.name}」`,
      description: "该视图的筛选、排序和列设置会一并删除，记录不会删除。",
      confirmLabel: "删除",
    });
    if (!ok) return;
    const response = await fetch(
      `/api/databases/${databaseId}/views/${view.id}`,
      { method: "DELETE" },
    );
    if (!response.ok) return;
    const fallback = data.views.find((item) => item.id !== view.id);
    if (fallback) pendingViewId.current = fallback.id;
    await load();
  }

  useEffect(() => {
    if (!viewId || !editable) return;
    if (saveViewTimer.current) clearTimeout(saveViewTimer.current);
    saveViewTimer.current = setTimeout(() => {
      void fetch(`/api/databases/${databaseId}/views/${viewId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          config: {
            search,
            sortProp,
            sortDir,
            hidden,
            filters,
            columnWidths,
            columnOrder,
            groupProp,
            dateProp,
          },
        }),
      });
    }, 350);
    return () => {
      if (saveViewTimer.current) clearTimeout(saveViewTimer.current);
    };
  }, [
    search,
    sortProp,
    sortDir,
    hidden,
    filters,
    columnWidths,
    columnOrder,
    groupProp,
    dateProp,
    viewId,
    editable,
    databaseId,
  ]);

  async function commitCell(row: Row, property: Property, value: unknown) {
    if (!data) return;
    const values = { ...row.values, [property.id]: value };
    setData({
      ...data,
      rows: data.rows.map((item) =>
        item.id === row.id ? { ...item, values } : item,
      ),
    });
    const response = await fetch(
      `/api/databases/${databaseId}/rows/${row.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ values }),
      },
    );
    if (!response.ok) await load();
  }

  async function addRow() {
    const response = await fetch(`/api/databases/${databaseId}/rows`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ values: {} }),
    });
    if (!response.ok) return;
    await load();
  }

  async function removeRow(row: Row) {
    const ok = await confirm({
      title: "删除这一行",
      description: "删除后无法撤销。",
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/databases/${databaseId}/rows/${row.id}`, {
      method: "DELETE",
    });
    await load();
  }

  async function addProperty() {
    if (!newName.trim()) return;
    const response = await fetch(`/api/databases/${databaseId}/properties`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        type: newType,
        options:
          newType === "select" || newType === "multi_select"
            ? {
                choices: newOptions
                  .split(/[,，]/)
                  .map((item) => item.trim())
                  .filter(Boolean),
              }
            : {},
      }),
    });
    if (!response.ok) return;
    setAdding(false);
    setNewName("");
    setNewType("text");
    setNewOptions("");
    await load();
  }

  async function saveProperty() {
    if (!editingProp) return;
    const titleColumn =
      editingProp.type === "title" ||
      data?.properties[0]?.id === editingProp.id;
    await fetch(
      `/api/databases/${databaseId}/properties/${editingProp.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: editingName,
          type: titleColumn ? "title" : editingType,
          options:
            editingType === "select" || editingType === "multi_select"
              ? {
                  choices: editingOptions
                    .split(/[,，]/)
                    .map((item) => item.trim())
                    .filter(Boolean),
                  alignment: editingAlign,
                }
              : { ...editingProp.options, alignment: editingAlign },
        }),
      },
    );
    setEditingProp(null);
    await load();
  }

  async function removeProperty(property: Property) {
    const ok = await confirm({
      title: `删除属性「${property.name}」`,
      description: "该列数据会一并删除。",
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    await fetch(
      `/api/databases/${databaseId}/properties/${property.id}`,
      { method: "DELETE" },
    );
    setEditingProp(null);
    await load();
  }

  async function renameDatabase(title: string) {
    if (!data || !title.trim() || title === data.title) return;
    await fetch(`/api/databases/${databaseId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: title.trim() }),
    });
    setData({ ...data, title: title.trim() });
  }

  if (loading) {
    return (
      <div className="my-2 rounded-[var(--lm-radius-card)] border border-line bg-surface/40 px-3 py-4 text-[12px] text-faint">
        正在加载数据表格…
      </div>
    );
  }

  if (missing) {
    const canRecreate =
      editable &&
      Boolean(onReplace) &&
      typeof window !== "undefined" &&
      /^\/p\//.test(window.location.pathname);
    return (
      <div className="my-2 rounded-[var(--lm-radius-card)] border border-line bg-surface/40 px-3 py-4 text-[12px] text-faint">
        <p>{error ?? "数据表格不存在"}</p>
        <p className="mt-1">它可能已被删除，或来自其他工作区。</p>
        {canRecreate && (
          <button
            type="button"
            onClick={() => void recreate()}
            disabled={recreating}
            className="lm-btn-secondary mt-2 h-8 px-3 text-[12.5px] disabled:opacity-50"
          >
            {recreating ? "重建中…" : "重建空白表格"}
          </button>
        )}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="my-2 rounded-[var(--lm-radius-card)] border border-line bg-surface/40 px-3 py-4 text-[12px] text-faint">
        {error ?? "数据表格不存在"}
      </div>
    );
  }

  const visibleProperties = data.properties.filter(
    (property) => property.type === "title" || !hidden.includes(property.id),
  );
  const orderedProperties = [...visibleProperties].sort((a, b) => {
    const ai = columnOrder.indexOf(a.id);
    const bi = columnOrder.indexOf(b.id);
    if (ai < 0 && bi < 0) return 0;
    if (ai < 0) return 1;
    if (bi < 0) return -1;
    return ai - bi;
  });
  const detailRow = detailRowId
    ? data.rows.find((row) => row.id === detailRowId) ?? null
    : null;
  const query = search.trim().toLowerCase();
  const visibleRows = data.rows
    .filter((row) => {
      const matchesQuery =
        !query ||
        Object.values(row.values).some((value) =>
          String(value ?? "").toLowerCase().includes(query),
        );
      if (!matchesQuery) return false;
      return filters.every((filter) => {
        if (!filter.propertyId || !filter.value.trim()) return true;
        const value = row.values[filter.propertyId];
        const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
        return text.toLowerCase().includes(filter.value.trim().toLowerCase());
      });
    })
    .sort((a, b) => {
      if (!sortProp) return 0;
      const left = String(a.values[sortProp] ?? "");
      const right = String(b.values[sortProp] ?? "");
      const result = left.localeCompare(right, "zh-CN", { numeric: true });
      return sortDir === "asc" ? result : -result;
    });
  const groupCandidates = data.properties.filter(
    (property) =>
      property.type === "select" || property.type === "multi_select",
  );
  const activeGroupId = groupCandidates.some(
    (property) => property.id === groupProp,
  )
    ? groupProp
    : (groupCandidates[0]?.id ?? "");
  const dateCandidates = data.properties.filter(
    (property) => property.type === "date",
  );
  const activeDateId = dateCandidates.some(
    (property) => property.id === dateProp,
  )
    ? dateProp
    : (dateCandidates[0]?.id ?? "");

  function exportCsv() {
    if (!data) return;
    downloadCsv(data.title, data.properties, visibleRows);
  }

  function startColumnResize(
    event: React.PointerEvent<HTMLSpanElement>,
    property: Property,
  ) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth =
      event.currentTarget.parentElement?.getBoundingClientRect().width ?? 140;
    const move = (moveEvent: PointerEvent) => {
      setColumnWidths((current) => ({
        ...current,
        [property.id]: Math.max(
          88,
          Math.round(startWidth + moveEvent.clientX - startX),
        ),
      }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function moveColumn(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const order = orderedProperties.map((property) => property.id);
    const from = order.indexOf(sourceId);
    const to = order.indexOf(targetId);
    if (from < 0 || to < 0) return;
    order.splice(from, 1);
    order.splice(to, 0, sourceId);
    setColumnOrder(order);
  }

  async function importCsv(file: File) {
    if (!data) return;
    const rows = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
    if (rows.length < 2) return;
    const header = rows[0].map((item) => item.trim());
    for (const row of rows.slice(1)) {
      const values = csvValuesForRow(data.properties, header, row);
      await fetch(`/api/databases/${databaseId}/rows`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ values }),
      });
    }
    await load();
  }

  return (
    <div
      ref={rootRef}
      className="lm-database my-2 w-full overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg"
    >
      <div className="border-b border-line">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-1.5 pt-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <input
              defaultValue={data.title}
              readOnly={!editable}
              onBlur={(event) => void renameDatabase(event.target.value)}
              className="min-w-0 flex-1 border-none bg-transparent text-[15px] font-semibold tracking-[-0.01em] text-ink outline-none"
            />
            <span className="shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[10.5px] tabular-nums text-faint">
              {data.rows.length} 条
            </span>
          </div>
          {editable && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAdding((value) => !value);
                  setNewName("");
                }}
                className="lm-btn-secondary h-7 gap-1.5 px-2 text-[12px]"
              >
                <Plus size={13} />
                属性
              </button>
              <button
                type="button"
                onClick={() => void addRow()}
                className="lm-btn-accent h-7 gap-1.5 px-2 text-[12px]"
              >
                <Plus size={13} />
                新行
              </button>
            </div>
          )}
        </div>

        <div
          className={
            viewType === "board" || viewType === "calendar"
              ? "hidden"
              : "flex flex-wrap items-center gap-2 border-t border-line/60 px-3 py-1.5"
          }
        >
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索记录…"
            className="lm-field h-7 w-36 rounded-[var(--lm-radius-control)] px-2 text-[12px]"
          />
          <select
            value={sortProp}
            onChange={(event) => setSortProp(event.target.value)}
            className="lm-field h-7 max-w-[130px] rounded-[var(--lm-radius-control)] px-1.5 text-[11.5px]"
          >
            <option value="">排序</option>
            {data.properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
          {sortProp && (
            <button
              type="button"
              onClick={() =>
                setSortDir((value) => (value === "asc" ? "desc" : "asc"))
              }
              className="lm-btn-secondary h-7 px-2 text-[11.5px]"
            >
              {sortDir === "asc" ? "升序" : "降序"}
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => setFilterOpen((value) => !value)}
              className="lm-btn-secondary h-7 px-2 text-[11.5px]"
            >
              筛选{filters.length > 0 ? ` (${filters.length})` : ""}
            </button>
          )}
          {editable && viewType === "table" && (
            <button
              type="button"
              onClick={() => setColumnsOpen((value) => !value)}
              className="lm-btn-secondary h-7 px-2 text-[11.5px]"
            >
              列
            </button>
          )}
          {editable && viewType === "table" && (
            <button
              type="button"
              onClick={exportCsv}
              className="lm-btn-secondary h-7 px-2 text-[11.5px]"
            >
              导出 CSV
            </button>
          )}
          {editable && viewType === "table" && (
            <>
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="lm-btn-secondary h-7 px-2 text-[11.5px]"
              >
                导入 CSV
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importCsv(file);
                }}
              />
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-1.5">
        {data.views.map((view) => (
          <button
            key={view.id}
            type="button"
            onClick={() => applyView(view)}
            aria-current={view.id === viewId ? "true" : undefined}
            className={
              view.id === viewId
                ? "lm-btn-accent h-7 px-2 text-[12px]"
                : "lm-btn-secondary h-7 px-2 text-[12px]"
            }
          >
            {view.name}
          </button>
        ))}
        {editable && data.views.length > 1 && (
          <button
            type="button"
            title="删除当前视图"
            aria-label="删除当前视图"
            onClick={() => {
              const active = data.views.find((view) => view.id === viewId);
              if (active) void removeView(active);
            }}
            className="ghost-btn h-7 w-7 justify-center p-0 text-faint hover:text-danger"
          >
            <Trash size={13} />
          </button>
        )}
        {editable && (
          <select
            value=""
            onChange={(event) => {
              const type = event.target.value as ViewType | "";
              if (type) void addView(type);
            }}
            className="lm-field h-7 rounded-[var(--lm-radius-control)] px-2 text-[12px] text-muted"
          >
            <option value="">视图</option>
            <option value="table">表格</option>
            <option value="board">看板</option>
            <option value="calendar">日历</option>
            <option value="gallery">画廊</option>
            <option value="list">列表</option>
          </select>
        )}
      </div>

      {filterOpen && editable && (
        <div className="space-y-2 border-b border-line bg-surface/40 px-3 py-2">
          {filters.map((filter, index) => (
            <div
              key={index}
              className="flex max-w-[520px] flex-wrap items-center gap-2"
            >
              <select
                value={filter.propertyId}
                onChange={(event) => {
                  const next = [...filters];
                  next[index] = { ...filter, propertyId: event.target.value };
                  setFilters(next);
                }}
                className="lm-field h-7 w-28 rounded-[var(--lm-radius-control)] px-1.5 text-[12px]"
              >
                <option value="">属性</option>
                {data.properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
              <input
                value={filter.value}
                onChange={(event) => {
                  const next = [...filters];
                  next[index] = { ...filter, value: event.target.value };
                  setFilters(next);
                }}
                placeholder="包含…"
                className="lm-field h-7 w-48 rounded-[var(--lm-radius-control)] px-2 text-[12px]"
              />
              <button
                type="button"
                onClick={() =>
                  setFilters(filters.filter((_, item) => item !== index))
                }
                className="h-7 px-2 text-[12px] text-danger hover:bg-danger/10"
              >
                删除
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setFilters([
                ...filters,
                { propertyId: data.properties[0]?.id ?? "", value: "" },
              ])
            }
            className="lm-btn-ghost h-7 px-2 text-[12px]"
          >
            + 添加筛选
          </button>
        </div>
      )}

      {columnsOpen && editable && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface/40 px-3 py-2 text-[12px] text-muted">
          <span className="text-faint">显示列</span>
          {data.properties.map((property) => {
            const visible =
              property.type === "title" || !hidden.includes(property.id);
            return (
              <div key={property.id} className="flex items-center gap-1.5">
                <Checkbox
                  checked={visible}
                  disabled={property.type === "title"}
                  label={`显示 ${property.name}`}
                  onChange={() =>
                    setHidden((current) =>
                      visible
                        ? [...current, property.id]
                        : current.filter((id) => id !== property.id),
                    )
                  }
                />
                {property.name}
              </div>
            );
          })}
        </div>
      )}

      {adding && editable && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/40 px-3 py-2">
          <input
            autoFocus
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void addProperty();
            }}
            placeholder="属性名称"
            className="lm-field h-7 w-48 rounded-[var(--lm-radius-control)] px-2 text-[12px]"
          />
          <select
            value={newType}
            onChange={(event) => setNewType(event.target.value as PropertyType)}
            className="lm-field h-7 w-28 rounded-[var(--lm-radius-control)] px-1.5 text-[12px]"
          >
            {Object.entries(TYPE_LABELS)
              .filter(([value]) => value !== "title")
              .map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </select>
          {(newType === "select" || newType === "multi_select") && (
            <input
              value={newOptions}
              onChange={(event) => setNewOptions(event.target.value)}
              placeholder="选项，用逗号分隔"
              className="lm-field h-7 min-w-[160px] rounded-[var(--lm-radius-control)] px-2 text-[12px]"
            />
          )}
          <button
            type="button"
            onClick={() => void addProperty()}
            className="lm-btn-accent h-7 px-2 text-[12px]"
          >
            添加
          </button>
        </div>
      )}

      {editingProp && editable && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/40 px-3 py-2">
          <input
            value={editingName}
            onChange={(event) => setEditingName(event.target.value)}
            className="lm-field h-7 w-48 rounded-[var(--lm-radius-control)] px-2 text-[12px]"
          />
          <select
            value={editingType}
            onChange={(event) =>
              setEditingType(event.target.value as PropertyType)
            }
            className="lm-field h-7 w-28 rounded-[var(--lm-radius-control)] px-1.5 text-[12px]"
            disabled={
              editingProp.type === "title" ||
              data.properties[0]?.id === editingProp.id
            }
          >
            {Object.entries(TYPE_LABELS)
              .filter(([value]) => value !== "title")
              .map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </select>
          {(editingType === "select" || editingType === "multi_select") && (
            <input
              value={editingOptions}
              onChange={(event) => setEditingOptions(event.target.value)}
              placeholder="选项，用逗号分隔"
              className="lm-field h-7 min-w-[160px] rounded-[var(--lm-radius-control)] px-2 text-[12px]"
            />
          )}
          <div className="flex items-center gap-1">
              {(["left", "center", "right"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setEditingAlign(value)}
                  className={
                    editingAlign === value
                      ? "h-7 rounded-[var(--lm-radius-control)] bg-accent-soft px-2 text-[12px] text-accent"
                      : "lm-btn-ghost h-7 px-2 text-[12px]"
                  }
                >
                  {value === "left"
                    ? "居左"
                    : value === "center"
                      ? "居中"
                      : "居右"}
                </button>
              ))}
          </div>
          <button
            type="button"
            onClick={() => void saveProperty()}
            className="lm-btn-accent h-7 px-2 text-[12px]"
          >
            保存
          </button>
          <button
            type="button"
            onClick={() => setEditingProp(null)}
            className="lm-btn-ghost h-7 px-2 text-[12px]"
          >
            取消
          </button>
          {editingProp.type !== "title" &&
            data.properties[0]?.id !== editingProp.id && (
            <button
              type="button"
              onClick={() => void removeProperty(editingProp)}
              className="h-7 rounded-[var(--lm-radius-control)] px-2 text-[12px] text-danger hover:bg-danger/10"
            >
              删除属性
            </button>
          )}
        </div>
      )}

      <div className={viewType === "table" ? "overflow-x-auto" : "hidden"}>
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-surface/40">
              {orderedProperties.map((property) => (
                <th
                  key={property.id}
                  draggable={editable}
                  onDragStart={() => setDraggingColumn(property.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (draggingColumn) {
                      moveColumn(draggingColumn, property.id);
                      setDraggingColumn(null);
                    }
                  }}
                  style={{
                    textAlign: alignmentOf(property),
                    width: columnWidths[property.id],
                    minWidth: 88,
                    position: "relative",
                  }}
                  className="min-w-[88px] px-2 py-1.5 text-[12px] font-medium text-faint"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!editable) return;
                      setEditingProp(property);
                      setEditingName(property.name);
                      setEditingType(
                        property.type === "title" ? "text" : property.type,
                      );
                      setEditingOptions(choicesOf(property.options).join(", "));
                      setEditingAlign(
                        property.options.alignment === "center" ||
                          property.options.alignment === "right"
                          ? property.options.alignment
                          : "left",
                      );
                    }}
                    style={{
                      justifyContent:
                        alignmentOf(property) === "center"
                          ? "center"
                          : alignmentOf(property) === "right"
                            ? "flex-end"
                            : "flex-start",
                    }}
                    className="flex w-full items-center gap-1 hover:text-ink"
                  >
                    {property.name}
                    <span className="text-[10px] text-faint/70">
                      {TYPE_LABELS[property.type]}
                    </span>
                  </button>
                  {editable && (
                    <span
                      role="separator"
                      aria-label="调整列宽"
                      onPointerDown={(event) =>
                        startColumnResize(event, property)
                      }
                      className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize touch-none bg-transparent hover:bg-accent/30"
                    />
                  )}
                </th>
              ))}
              {editable && <th className="w-12 min-w-[48px]" />}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr
                key={row.id}
                onClick={(event) => {
                  if (
                    (event.target as HTMLElement).closest(
                      "input,select,button",
                    )
                  )
                    return;
                  setDetailRowId(row.id);
                }}
                className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-hover/40"
              >
                {orderedProperties.map((property) => (
                  <td
                    key={property.id}
                    style={{ verticalAlign: "middle" }}
                    className={editable ? "p-0" : "h-7 px-2"}
                  >
                    <CellInput
                      type={property.type}
                      value={row.values[property.id]}
                      options={property.options}
                      align={alignmentOf(property)}
                      readOnly={!editable}
                      onCommit={(value) => void commitCell(row, property, value)}
                    />
                  </td>
                ))}
                {editable && (
                  <td className="relative w-12 min-w-[48px] p-0 align-middle">
                    <button
                      type="button"
                      title="删除行"
                      onClick={() => void removeRow(row)}
                      className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[var(--lm-radius-control)] text-faint hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash size={14} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && (
          <div className="px-3 py-8 text-center text-[12px] text-faint">
            还没有记录，点「新行」开始。
          </div>
        )}
      </div>
      <div
        className={
          viewType === "table"
            ? "border-t border-line px-3 py-1.5 text-[11px] text-faint"
            : "hidden"
        }
      >
        {visibleRows.length}
        {visibleRows.length !== data.rows.length ? ` / ${data.rows.length}` : ""}{" "}
        行 · {visibleProperties.length} 列
      </div>

      {viewType === "board" && (
        <>
          {editable && groupCandidates.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 text-[11.5px] text-faint">
              <span>分组</span>
              <select
                value={activeGroupId}
                onChange={(event) => setGroupProp(event.target.value)}
                className="lm-field h-7 rounded-[var(--lm-radius-control)] px-1.5 text-[11.5px]"
              >
                {groupCandidates.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <BoardView
            data={data}
            rows={visibleRows}
            groupPropertyId={activeGroupId}
            onOpen={setDetailRowId}
          />
        </>
      )}
      {viewType === "calendar" && (
        <>
          {editable && dateCandidates.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 text-[11.5px] text-faint">
              <span>日期</span>
              <select
                value={activeDateId}
                onChange={(event) => setDateProp(event.target.value)}
                className="lm-field h-7 rounded-[var(--lm-radius-control)] px-1.5 text-[11.5px]"
              >
                {dateCandidates.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <CalendarView
            data={data}
            rows={visibleRows}
            datePropertyId={activeDateId}
            onOpen={setDetailRowId}
          />
        </>
      )}
      {viewType === "gallery" && (
        <GalleryView
          data={data}
          rows={visibleRows}
          properties={visibleProperties}
          onOpen={setDetailRowId}
        />
      )}
      {viewType === "list" && (
        <ListView
          data={data}
          rows={visibleRows}
          properties={visibleProperties}
          onOpen={setDetailRowId}
        />
      )}

      {detailRow && (
        <div
          className="fixed inset-0 z-[900] flex justify-end bg-black/20 backdrop-blur-[2px]"
          onClick={() => setDetailRowId(null)}
        >
          <div
            className="h-full w-full max-w-[420px] overflow-y-auto bg-surface p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-[14px] font-semibold text-ink">行详情</p>
              <button
                type="button"
                onClick={() => setDetailRowId(null)}
                className="lm-btn-ghost h-7 px-2 text-[12px]"
              >
                关闭
              </button>
            </div>
            <div className="space-y-3">
              {visibleProperties.map((property) => (
                <label key={property.id} className="block">
                  <span className="mb-1 block text-[11.5px] text-faint">
                    {property.name}
                  </span>
                  <div>
                    <CellInput
                      type={property.type}
                      value={detailRow.values[property.id]}
                      options={property.options}
                      align={alignmentOf(property)}
                      readOnly={!editable}
                      onCommit={(value) =>
                        void commitCell(detailRow, property, value)
                      }
                    />
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const Database = createReactBlockSpec(
  {
    type: "database",
    propSchema: {
      databaseId: { default: "" },
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => (
      <DatabaseView
        databaseId={block.props.databaseId}
        editable={editor.isEditable !== false}
        onReplace={(nextId) =>
          editor.updateBlock(block, { props: { databaseId: nextId } })
        }
      />
    ),
  },
);
