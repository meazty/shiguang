"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { useEditorState } from "@blocknote/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  DistributeHorizontal,
  Highlighter,
  Italic,
  Strikethrough,
  Underline,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type InlineStyleKey = "bold" | "italic" | "underline" | "strike" | "code";

const INLINE_STYLES: {
  key: InlineStyleKey;
  label: string;
  icon: React.ReactNode;
}[] = [
  { key: "bold", label: "加粗", icon: <Bold size={15} /> },
  { key: "italic", label: "斜体", icon: <Italic size={15} /> },
  { key: "underline", label: "下划线", icon: <Underline size={15} /> },
  { key: "strike", label: "删除线", icon: <Strikethrough size={15} /> },
  { key: "code", label: "行内代码", icon: <Code2 size={15} /> },
];

type Cell = {
  type: "tableCell";
  props: { colspan?: number; rowspan?: number; [key: string]: unknown };
  content: unknown[];
};
type Row = { cells: Cell[] };
type TableContent = {
  type: "tableContent";
  rows: Row[];
  columnWidths?: (number | null)[];
  [key: string]: unknown;
};

type Rect = { r1: number; c1: number; r2: number; c2: number };
type Owner = { r: number; i: number };

type Selection = {
  tableId: string;
  rect: Rect;
  cells: Array<{ top: number; left: number; width: number; height: number }>;
  tableLeft: number;
  tableRight: number;
  containerWidth: number;
  bottom: number;
  hasSpans: boolean;
  mergeable: boolean;
  splittable: boolean;
  alignment: "left" | "center" | "right" | null;
};

const TABLE_COLORS = [
  { name: "default", label: "默认", text: "#37352f", bg: "transparent" },
  { name: "gray", label: "灰色", text: "#787774", bg: "#f1f1ef" },
  { name: "brown", label: "棕色", text: "#9f6b53", bg: "#f4eeee" },
  { name: "orange", label: "橙色", text: "#d9730d", bg: "#faebdd" },
  { name: "yellow", label: "黄色", text: "#cb912f", bg: "#fbf3db" },
  { name: "green", label: "绿色", text: "#448361", bg: "#edf3ec" },
  { name: "blue", label: "蓝色", text: "#337ea9", bg: "#e7f3f8" },
  { name: "purple", label: "紫色", text: "#9065b0", bg: "#f6f3f9" },
  { name: "pink", label: "粉色", text: "#c14c8a", bg: "#faf1f5" },
  { name: "red", label: "红色", text: "#d44c47", bg: "#fdebec" },
];

const span = (value: unknown) => (typeof value === "number" ? value : 1);

type InlineItem = {
  type?: string;
  styles?: Record<string, unknown>;
  content?: InlineItem[];
};

function setInlineBold(nodes: unknown[], bold: boolean): unknown[] {
  return nodes.map((node) => {
    const item = node as InlineItem;
    if (item.type === "link") {
      return { ...item, content: setInlineBold(item.content ?? [], bold) };
    }
    if (item.type !== "text") return node;
    const styles = { ...(item.styles ?? {}) };
    if (bold) styles.bold = true;
    else delete styles.bold;
    return { ...item, styles };
  });
}

function isInlineBold(nodes: unknown[]): boolean {
  return nodes.every((node) => {
    const item = node as InlineItem;
    if (item.type === "link") return isInlineBold(item.content ?? []);
    if (item.type !== "text") return true;
    return Boolean(item.styles?.bold);
  });
}

/** 表头 = 首行单元格使用灰色底且文字全部加粗。 */
function isHeaderRow(content: TableContent): boolean {
  const row = content.rows[0];
  if (!row || row.cells.length === 0) return false;
  return row.cells.every(
    (cell) =>
      cell.props.backgroundColor === "gray" && isInlineBold(cell.content),
  );
}

/** Expand the table into a row/column grid of cell owners. */
function buildGrid(content: TableContent): {
  grid: Array<Array<Owner | null>>;
  cols: number;
  start: Map<string, number>;
} {
  const rowCount = content.rows.length;
  const grid: Array<Array<Owner | null>> = Array.from({ length: rowCount }, () => []);
  const start = new Map<string, number>();

  for (let r = 0; r < rowCount; r += 1) {
    let col = 0;
    for (let i = 0; i < content.rows[r].cells.length; i += 1) {
      while (grid[r][col]) col += 1;
      const cell = content.rows[r].cells[i];
      start.set(`${r}:${i}`, col);
      const colspan = span(cell.props.colspan);
      const rowspan = span(cell.props.rowspan);
      for (let dr = 0; dr < rowspan && r + dr < rowCount; dr += 1) {
        for (let dc = 0; dc < colspan; dc += 1) {
          grid[r + dr][col + dc] = { r, i };
        }
      }
      col += colspan;
    }
  }

  const cols = Math.max(1, ...grid.map((row) => row.length));
  for (const row of grid) {
    for (let c = 0; c < cols; c += 1) if (!row[c]) row[c] = null;
  }
  return { grid, cols, start };
}

function ownerExtent(content: TableContent, owner: Owner) {
  const { grid } = buildGrid(content);
  let c1 = 0;
  outer: for (let r = 0; r < grid.length; r += 1) {
    for (let c = 0; c < grid[r].length; c += 1) {
      const cell = grid[r][c];
      if (cell && cell.r === owner.r && cell.i === owner.i) {
        c1 = c;
        break outer;
      }
    }
  }
  const cell = content.rows[owner.r].cells[owner.i];
  return {
    r1: owner.r,
    c1,
    r2: owner.r + span(cell.props.rowspan) - 1,
    c2: c1 + span(cell.props.colspan) - 1,
  };
}

/** Rewrite the table so a rectangular selection becomes one merged cell. */
function mergeRect(content: TableContent, rect: Rect): boolean {
  const { grid } = buildGrid(content);
  const owners = new Map<string, Owner>();
  for (let r = rect.r1; r <= rect.r2; r += 1) {
    for (let c = rect.c1; c <= rect.c2; c += 1) {
      const owner = grid[r]?.[c];
      if (!owner) return false;
      owners.set(`${owner.r}:${owner.i}`, owner);
    }
  }

  // every touching cell must be fully inside the rectangle
  for (const owner of owners.values()) {
    const extent = ownerExtent(content, owner);
    if (
      extent.r1 < rect.r1 ||
      extent.c1 < rect.c1 ||
      extent.r2 > rect.r2 ||
      extent.c2 > rect.c2
    ) {
      return false;
    }
  }

  const ordered = [...owners.values()].sort((a, b) =>
    a.r === b.r ? a.i - b.i : a.r - b.r,
  );
  const collected: unknown[] = [];
  for (const owner of ordered) {
    collected.push(...content.rows[owner.r].cells[owner.i].content);
  }

  // drop the merged cells, remembering where the first one sat in the top row
  const ownerKeys = new Set(ordered.map((owner) => `${owner.r}:${owner.i}`));
  let insertIndex = 0;
  for (let r = rect.r1; r <= rect.r2; r += 1) {
    const row = content.rows[r];
    const kept: Cell[] = [];
    row.cells.forEach((cell, index) => {
      if (!ownerKeys.has(`${r}:${index}`)) kept.push(cell);
      else if (r === rect.r1 && !insertIndex) insertIndex = kept.length;
    });
    row.cells = kept;
  }

  // BlockNote requires every row to keep at least one cell, so rows that the
  // merge covers completely are removed instead of being left empty.
  const emptyRows: number[] = [];
  for (let r = rect.r1 + 1; r <= rect.r2; r += 1) {
    if (content.rows[r].cells.length === 0) emptyRows.push(r);
  }
  const rowspan = rect.r2 - rect.r1 + 1 - emptyRows.length;

  const merged: Cell = {
    type: "tableCell",
    props: {
      colspan: rect.c2 - rect.c1 + 1,
      rowspan: Math.max(1, rowspan),
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
    },
    content: collected,
  };
  content.rows[rect.r1].cells.splice(
    Math.min(insertIndex, content.rows[rect.r1].cells.length),
    0,
    merged,
  );

  for (const r of emptyRows.reverse()) content.rows.splice(r, 1);
  return true;
}

/** Split one merged cell back into the cells it covers. */
function splitCell(content: TableContent, row: number, index: number): boolean {
  const cell = content.rows[row]?.cells[index];
  if (!cell) return false;
  const colspan = span(cell.props.colspan);
  const rowspan = span(cell.props.rowspan);
  if (colspan === 1 && rowspan === 1) return false;

  const startCol = ownerExtent(content, { r: row, i: index }).c1;

  const replacements: Cell[] = Array.from({ length: colspan }, (_, offset) => ({
    type: "tableCell",
    props: {
      colspan: 1,
      rowspan: 1,
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
    },
    content: offset === 0 ? cell.content : [],
  }));
  content.rows[row].cells.splice(index, 1, ...replacements);

  for (let dr = 1; dr < rowspan; dr += 1) {
    const target = content.rows[row + dr];
    if (!target) break;
    let insertAt = 0;
    let col = 0;
    for (let i = 0; i < target.cells.length; i += 1) {
      if (col >= startCol) break;
      col += span(target.cells[i].props.colspan);
      insertAt = i + 1;
    }
    target.cells.splice(
      insertAt,
      0,
      ...Array.from({ length: colspan }, (): Cell => ({
        type: "tableCell",
        props: {
          colspan: 1,
          rowspan: 1,
          backgroundColor: "default",
          textColor: "default",
          textAlignment: "left",
        },
        content: [],
      })),
    );
  }
  return true;
}

/**
 * Cell-range selection for tables: drag (or Shift-click) to select, then merge,
 * split, or insert rows/columns. Works on tables that already contain spans.
 */
export function TableTools({
  editor,
  containerRef,
  onEdit,
}: {
  editor: BlockNoteEditor<any, any, any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onEdit: () => void;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [colorMenu, setColorMenu] = useState<"text" | "background" | null>(null);
  const anchor = useRef<{ row: number; i: number } | null>(null);
  const dragging = useRef(false);

  const activeStyles = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const styles = current.getActiveStyles();
      return {
        bold: Boolean(styles.bold),
        italic: Boolean(styles.italic),
        underline: Boolean(styles.underline),
        strike: Boolean(styles.strike),
        code: Boolean(styles.code),
        highlight: styles.backgroundColor === "yellow",
      };
    },
  });

  function cellAt(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return null;
    const cellEl = target.closest<HTMLTableCellElement>("td,th");
    const table = cellEl?.closest("table");
    const blockEl = table?.closest<HTMLElement>(".bn-block");
    if (!cellEl || !table || !blockEl) return null;
    const rowEl = cellEl.parentElement as HTMLTableRowElement | null;
    const rows = [...table.rows];
    return {
      cellEl,
      table,
      tableId: blockEl.dataset.id ?? "",
      row: rowEl ? rows.indexOf(rowEl) : -1,
      i: cellEl.cellIndex,
    };
  }

  function contentOf(tableId: string): TableContent | null {
    const content = editor.getBlock(tableId)?.content as unknown as
      | TableContent
      | undefined;
    return content && content.type === "tableContent" ? content : null;
  }

  function buildSelection(
    tableId: string,
    start: { row: number; i: number },
    end: { row: number; i: number },
    tableEl: HTMLTableElement,
  ): Selection | null {
    const container = containerRef.current;
    const content = contentOf(tableId);
    if (!container || !content || start.row < 0 || end.row < 0) return null;

    const a = ownerExtent(content, { r: start.row, i: start.i });
    const b = ownerExtent(content, { r: end.row, i: end.i });
    const rect: Rect = {
      r1: Math.min(a.r1, b.r1),
      c1: Math.min(a.c1, b.c1),
      r2: Math.max(a.r2, b.r2),
      c2: Math.max(a.c2, b.c2),
    };

    const base = container.getBoundingClientRect();
    const tableRect = tableEl.getBoundingClientRect();
    const { grid } = buildGrid(content);
    const cells: Selection["cells"] = [];
    const seen = new Set<string>();
    for (let r = rect.r1; r <= rect.r2; r += 1) {
      for (let c = rect.c1; c <= rect.c2; c += 1) {
        const owner = grid[r]?.[c];
        if (!owner) continue;
        const key = `${owner.r}:${owner.i}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const cellEl = tableEl.rows[owner.r]?.cells[owner.i];
        if (!cellEl) continue;
        const cellRect = cellEl.getBoundingClientRect();
        cells.push({
          top: cellRect.top - base.top,
          left: cellRect.left - base.left,
          width: cellRect.width,
          height: cellRect.height,
        });
      }
    }

    const hasSpans = content.rows.some((row) =>
      row.cells.some(
        (cell) => span(cell.props.colspan) > 1 || span(cell.props.rowspan) > 1,
      ),
    );

    // which individual cells does the rectangle touch?
    const touched = new Map<string, Owner>();
    let covered = true;
    for (let r = rect.r1; r <= rect.r2 && covered; r += 1) {
      for (let c = rect.c1; c <= rect.c2; c += 1) {
        const owner = grid[r]?.[c];
        if (!owner) {
          covered = false;
          break;
        }
        touched.set(`${owner.r}:${owner.i}`, owner);
      }
    }
    const owners = [...touched.values()];
    const alignments = new Set(
      owners.map((owner) =>
        String(content.rows[owner.r]?.cells[owner.i]?.props?.textAlignment ?? "left"),
      ),
    );
    const alignment =
      alignments.size === 1
        ? (([...alignments][0] as "left" | "center" | "right") ?? "left")
        : null;
    let splittable = false;
    if (covered && owners.length === 1) {
      const only = content.rows[owners[0].r]?.cells[owners[0].i];
      splittable = Boolean(
        only && (span(only.props.colspan) > 1 || span(only.props.rowspan) > 1),
      );
    }

    return {
      tableId,
      rect,
      cells,
      tableLeft: tableRect.left - base.left,
      tableRight: tableRect.right - base.left,
      containerWidth: base.width,
      bottom: Math.max(...cells.map((cell) => cell.top + cell.height)),
      hasSpans,
      mergeable: covered && owners.length > 1,
      splittable,
      alignment,
    };
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if ((event.target as HTMLElement)?.closest(".lm-table-tools")) return;
      const hit = cellAt(event.target);
      if (!hit || !hit.table) {
        setSelection(null);
        anchor.current = null;
        return;
      }
      if (event.shiftKey && anchor.current) {
        setSelection(buildSelection(hit.tableId, anchor.current, hit, hit.table));
        event.preventDefault();
        return;
      }
      anchor.current = { row: hit.row, i: hit.i };
      dragging.current = false;
      setSelection(buildSelection(hit.tableId, hit, hit, hit.table));
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!anchor.current || event.buttons === 0) return;
      const hit = cellAt(event.target);
      if (!hit || !hit.table) return;
      if (
        hit.row === anchor.current.row &&
        hit.i === anchor.current.i &&
        !dragging.current
      ) {
        return;
      }
      dragging.current = true;
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      setSelection(buildSelection(hit.tableId, anchor.current, hit, hit.table));
    };

    const onPointerUp = () => {
      dragging.current = false;
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      const node = sel.anchorNode;
      if (!node) return;
      const element =
        node instanceof HTMLElement ? node : node.parentElement;
      if (element?.closest("td,th")) return;
      setSelection(null);
      anchor.current = null;
    };
    document.addEventListener("selectionchange", onSelectionChange);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelection(null);
        anchor.current = null;
      }
    };

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, editor]);

  function rewrite(mutate: (content: TableContent) => void, keepSelection = false) {
    const current = selection;
    if (!current) return;
    const content = contentOf(current.tableId);
    if (!content) return;

    const copy: TableContent = {
      ...content,
      rows: content.rows.map((row) => ({
        ...row,
        cells: row.cells.map((cell) => ({
          ...cell,
          props: { ...cell.props },
          content: [...cell.content],
        })),
      })),
    };
    mutate(copy);
    editor.updateBlock(current.tableId, { content: copy as never });
    onEdit();
    if (!keepSelection) {
      setSelection(null);
      anchor.current = null;
    }
  }

  const emptyCell = (): Cell => ({
    type: "tableCell",
    props: {
      colspan: 1,
      rowspan: 1,
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
    },
    content: [],
  });

  function merge() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      mergeRect(content, current.rect);
    });
  }

  function split() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const header = buildGrid(content).grid[current.rect.r1]?.[current.rect.c1];
      if (header) splitCell(content, header.r, header.i);
    });
  }

  function align(value: "left" | "center" | "right") {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const { grid } = buildGrid(content);
      const touched = new Map<string, Owner>();
      for (let r = current.rect.r1; r <= current.rect.r2; r += 1) {
        for (let c = current.rect.c1; c <= current.rect.c2; c += 1) {
          const owner = grid[r]?.[c];
          if (owner) touched.set(`${owner.r}:${owner.i}`, owner);
        }
      }
      for (const owner of touched.values()) {
        const cell = content.rows[owner.r]?.cells[owner.i];
        if (cell) cell.props.textAlignment = value;
      }
    }, true);
    setSelection((prev) => (prev ? { ...prev, alignment: value } : prev));
  }

  function clearContent() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const { grid } = buildGrid(content);
      const touched = new Map<string, Owner>();
      for (let r = current.rect.r1; r <= current.rect.r2; r += 1) {
        for (let c = current.rect.c1; c <= current.rect.c2; c += 1) {
          const owner = grid[r]?.[c];
          if (owner) touched.set(`${owner.r}:${owner.i}`, owner);
        }
      }
      for (const owner of touched.values()) {
        const cell = content.rows[owner.r]?.cells[owner.i];
        if (cell) cell.content = [];
      }
    }, true);
  }

  function applyColor(kind: "text" | "background", color: string) {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const { grid } = buildGrid(content);
      const touched = new Map<string, Owner>();
      for (let r = current.rect.r1; r <= current.rect.r2; r += 1) {
        for (let c = current.rect.c1; c <= current.rect.c2; c += 1) {
          const owner = grid[r]?.[c];
          if (owner) touched.set(`${owner.r}:${owner.i}`, owner);
        }
      }
      for (const owner of touched.values()) {
        const cell = content.rows[owner.r]?.cells[owner.i];
        if (!cell) continue;
        if (kind === "text") cell.props.textColor = color;
        else cell.props.backgroundColor = color;
      }
    }, true);
    setColorMenu(null);
  }

  function insertRow() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const insertAt = current.rect.r2 + 1;
      const { cols } = buildGrid(content);

      // a row inserted inside a vertical span extends that span
      let covered = 0;
      for (let r = 0; r < content.rows.length; r += 1) {
        for (const cell of content.rows[r].cells) {
          const rowspan = span(cell.props.rowspan);
          if (r < insertAt && r + rowspan - 1 >= insertAt) {
            cell.props.rowspan = rowspan + 1;
            covered += span(cell.props.colspan);
          }
        }
      }

      const free = Math.max(1, cols - covered);
      content.rows.splice(insertAt, 0, {
        cells: Array.from({ length: free }, emptyCell),
      });
    });
  }

  function insertColumn() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const at = current.rect.c2 + 1;
      const { grid, start } = buildGrid(content);
      const extended = new Set<string>();

      for (let r = 0; r < content.rows.length; r += 1) {
        const left = grid[r]?.[at - 1];
        const right = grid[r]?.[at];
        if (left && right && left.r === right.r && left.i === right.i) {
          // the column falls inside an existing horizontal span: widen it
          const key = `${left.r}:${left.i}`;
          if (!extended.has(key)) {
            const cell = content.rows[left.r].cells[left.i];
            cell.props.colspan = span(cell.props.colspan) + 1;
            extended.add(key);
          }
          continue;
        }

        let insertIndex = 0;
        for (let i = 0; i < content.rows[r].cells.length; i += 1) {
          const c = start.get(`${r}:${i}`) ?? 0;
          if (c < at) insertIndex = i + 1;
          else break;
        }
        content.rows[r].cells.splice(insertIndex, 0, emptyCell());
      }
    });
  }

  function deleteRows() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const count = current.rect.r2 - current.rect.r1 + 1;
      content.rows.splice(current.rect.r1, count);
      if (content.rows.length === 0) {
        const cols = Math.max(1, current.rect.c2 - current.rect.c1 + 1);
        content.rows.push({ cells: Array.from({ length: cols }, emptyCell) });
      }
    });
  }

  function deleteColumns() {
    const current = selection;
    if (!current) return;
    rewrite((content) => {
      const count = current.rect.c2 - current.rect.c1 + 1;
      for (const row of content.rows) {
        row.cells.splice(current.rect.c1, count);
        if (row.cells.length === 0) row.cells.push(emptyCell());
      }
      if (content.columnWidths?.length) {
        content.columnWidths.splice(current.rect.c1, count);
      }
    });
  }

  function equalizeColumns() {
    const current = selection;
    if (!current) return;
    const content = contentOf(current.tableId);
    if (!content) return;
    const { cols } = buildGrid(content);
    const total = current.tableRight - current.tableLeft;
    if (cols < 1 || total < cols * 24) return;
    const width = Math.max(48, Math.round(total / cols));
    rewrite((draft) => {
      draft.columnWidths = Array.from({ length: cols }, () => width);
    }, true);
  }

  function toggleHighlight() {
    if (activeStyles.highlight) {
      editor.removeStyles({ backgroundColor: "yellow" } as never);
    } else {
      editor.addStyles({ backgroundColor: "yellow" } as never);
    }
  }

  function toggleHeaderRow() {
    const current = selection;
    if (!current) return;
    const content = contentOf(current.tableId);
    if (!content) return;
    const active = isHeaderRow(content);
    rewrite((draft) => {
      for (const cell of draft.rows[0].cells) {
        cell.props.backgroundColor = active ? "default" : "gray";
        cell.content = setInlineBold(cell.content, !active);
      }
    }, true);
    setSelection((prev) => (prev ? { ...prev } : prev));
  }

  function deleteTable() {
    const current = selection;
    if (!current) return;
    editor.removeBlocks([current.tableId]);
    onEdit();
    setSelection(null);
    anchor.current = null;
  }

  useEffect(() => {
    const root = document.documentElement;
    const multi =
      selection &&
      (selection.rect.r2 > selection.rect.r1 ||
        selection.rect.c2 > selection.rect.c1);
    if (multi) root.dataset.tableSelecting = "1";
    else delete root.dataset.tableSelecting;
    return () => {
      delete root.dataset.tableSelecting;
    };
  }, [selection]);
  if (!selection) return null;

  const currentContent = contentOf(selection.tableId);
  const headerActive = currentContent ? isHeaderRow(currentContent) : false;

  const beside = selection.tableRight + 450 <= selection.containerWidth;
  const rawLeft = beside
    ? selection.tableRight + 10
    : Math.max(selection.cells[0].left, 8);
  const toolLeft = Math.min(
    rawLeft,
    Math.max(8, selection.containerWidth - 448),
  );

  return (
    <>
      {selection.cells.map((cell, index) => (
        <div
          key={index}
          className="lm-table-selected"
          style={{
            top: cell.top,
            left: cell.left,
            width: cell.width,
            height: cell.height,
          }}
        />
      ))}
      <div
        className="lm-table-tools"
        style={{
          top: beside ? selection.cells[0].top : selection.bottom + 8,
          left: toolLeft,
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="lm-table-tools-row">
          <div className="relative">
            <button
              type="button"
              className={cn("lm-table-tool", colorMenu && "is-active")}
              onClick={() =>
                setColorMenu((value) => (value ? null : "text"))
              }
              title="文字与背景颜色"
            >
              颜色
            </button>
          </div>
          {colorMenu && (
            <div
              className="lm-table-palette"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <p className="lm-table-palette-title">文本颜色</p>
              <div className="lm-table-swatches">
                {TABLE_COLORS.map((color) => (
                  <button
                    key={color.name}
                    type="button"
                    title={color.label}
                    onClick={() => applyColor("text", color.name)}
                    className="lm-table-swatch"
                    style={{ color: color.text }}
                  >
                    A
                  </button>
                ))}
              </div>
              <p className="lm-table-palette-title">背景颜色</p>
              <div className="lm-table-swatches">
                {TABLE_COLORS.map((color) => (
                  <button
                    key={color.name}
                    type="button"
                    title={color.label}
                    onClick={() => applyColor("background", color.name)}
                    className="lm-table-swatch lm-table-swatch-bg"
                    style={{ background: color.bg }}
                  />
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className="lm-table-tool"
            onClick={clearContent}
            title="清除选中单元格内容"
          >
            清除
          </button>
          <span className="lm-table-sep" />
          {INLINE_STYLES.map((style) => (
            <button
              key={style.key}
              type="button"
              className={cn(
                "lm-table-tool lm-table-icon",
                activeStyles[style.key] && "is-active",
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() =>
                editor.toggleStyles({ [style.key]: true } as never)
              }
              title={style.label}
              aria-label={style.label}
            >
              {style.icon}
            </button>
          ))}
          <button
            type="button"
            className={cn(
              "lm-table-tool lm-table-icon",
              activeStyles.highlight && "is-active",
            )}
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggleHighlight}
            title="高亮"
            aria-label="高亮"
          >
            <Highlighter size={15} />
          </button>
          <span className="lm-table-sep" />
          <button
            type="button"
            className={cn(
              "lm-table-tool lm-table-icon",
              selection.alignment === "left" && "is-active",
            )}
            onClick={() => align("left")}
            title="左对齐"
            aria-label="左对齐"
          >
            <AlignLeft size={15} />
          </button>
          <button
            type="button"
            className={cn(
              "lm-table-tool lm-table-icon",
              selection.alignment === "center" && "is-active",
            )}
            onClick={() => align("center")}
            title="居中对齐"
            aria-label="居中对齐"
          >
            <AlignCenter size={15} />
          </button>
          <button
            type="button"
            className={cn(
              "lm-table-tool lm-table-icon",
              selection.alignment === "right" && "is-active",
            )}
            onClick={() => align("right")}
            title="右对齐"
            aria-label="右对齐"
          >
            <AlignRight size={15} />
          </button>
          <span className="lm-table-sep" />
          <button
            type="button"
            className="lm-table-tool lm-table-icon"
            onClick={equalizeColumns}
            title="均分列宽"
            aria-label="均分列宽"
          >
            <DistributeHorizontal size={15} />
          </button>
        </div>
        <div className="lm-table-tools-row">
          <button
            type="button"
            className="lm-table-tool"
            disabled={!selection.mergeable}
            onClick={merge}
            title="合并选中的单元格"
          >
            合并
          </button>
          <button
            type="button"
            className="lm-table-tool"
            disabled={!selection.splittable}
            onClick={split}
            title="拆分合并单元格"
          >
            拆分
          </button>
          <span className="lm-table-sep" />
          <button
            type="button"
            className="lm-table-tool"
            onClick={insertRow}
            title="在下方插入一行"
          >
            插入行
          </button>
          <button
            type="button"
            className="lm-table-tool"
            onClick={insertColumn}
            title="在右侧插入一列"
          >
            插入列
          </button>
          <span className="lm-table-sep" />
          <button
            type="button"
            className="lm-table-tool lm-table-danger"
            onClick={deleteRows}
            disabled={selection.hasSpans}
            title={
              selection.hasSpans
                ? "含合并单元格时请先拆分"
                : "删除选中的行"
            }
          >
            删除行
          </button>
          <button
            type="button"
            className="lm-table-tool lm-table-danger"
            onClick={deleteColumns}
            disabled={selection.hasSpans}
            title={
              selection.hasSpans
                ? "含合并单元格时请先拆分"
                : "删除选中的列"
            }
          >
            删除列
          </button>
          <span className="lm-table-sep" />
          <button
            type="button"
            className={cn("lm-table-tool", headerActive && "is-active")}
            onClick={toggleHeaderRow}
            title="首行设为表头（加粗 + 灰色底）"
            aria-label="表头"
          >
            表头
          </button>
          <button
            type="button"
            className="lm-table-tool lm-table-danger"
            onClick={deleteTable}
            title="删除整个表格"
          >
            删除表格
          </button>
        </div>
      </div>
    </>
  );
}
