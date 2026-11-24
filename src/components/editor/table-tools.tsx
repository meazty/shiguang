"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";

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

type Selection = {
  tableId: string;
  rect: Rect;
  cells: Array<{ top: number; left: number; width: number; height: number }>;
  tableTop: number;
  tableLeft: number;
  tableRight: number;
  containerWidth: number;
  bottom: number;
  hasSpans: boolean;
  mergeable: boolean;
  splittable: boolean;
};

const span = (value: unknown) => (typeof value === "number" ? value : 1);

function normalize(anchor: { row: number; cell: number }, current: { row: number; cell: number }): Rect {
  return {
    r1: Math.min(anchor.row, current.row),
    c1: Math.min(anchor.cell, current.cell),
    r2: Math.max(anchor.row, current.row),
    c2: Math.max(anchor.cell, current.cell),
  };
}

/**
 * Cell-range selection for tables: drag (or Shift-click) to select a block of
 * cells, then merge / split / insert rows or columns from the floating menu.
 *
 * BlockNote 0.57 ships no table commands, so every action rewrites the table
 * block's content and calls updateBlock.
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
  const anchor = useRef<{ row: number; cell: number } | null>(null);
  const dragging = useRef(false);

  function cellAt(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return null;
    const cellEl = target.closest<HTMLTableCellElement>("td");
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
      cell: cellEl.cellIndex,
    };
  }

  function contentOf(tableId: string): TableContent | null {
    const content = editor.getBlock(tableId)?.content as unknown as TableContent | undefined;
    return content && content.type === "tableContent" ? content : null;
  }

  function buildSelection(
    tableId: string,
    rect: Rect,
    tableEl: HTMLTableElement,
  ): Selection | null {
    const container = containerRef.current;
    const content = contentOf(tableId);
    if (!container || !content) return null;

    const base = container.getBoundingClientRect();
    const tableRect = tableEl.getBoundingClientRect();
    const cells: Selection["cells"] = [];
    for (let r = rect.r1; r <= rect.r2; r += 1) {
      const rowEl = tableEl.rows[r];
      if (!rowEl) continue;
      for (let c = rect.c1; c <= rect.c2; c += 1) {
        const cellEl = rowEl.cells[c];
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
    if (cells.length === 0) return null;

    const hasSpans = content.rows.some((row) =>
      row.cells.some((cell) => span(cell.props.colspan) > 1 || span(cell.props.rowspan) > 1),
    );
    const target = content.rows[rect.r1]?.cells[rect.c1];
    const single = rect.r1 === rect.r2 && rect.c1 === rect.c2;
    const mergeable =
      !hasSpans && (rect.r2 > rect.r1 || rect.c2 > rect.c1);

    return {
      tableId,
      rect,
      cells,
      tableTop: tableRect.top - base.top,
      tableLeft: tableRect.left - base.left,
      tableRight: tableRect.right - base.left,
      containerWidth: base.width,
      bottom: Math.max(...cells.map((cell) => cell.top + cell.height)),
      hasSpans,
      mergeable,
      splittable: Boolean(
        single &&
          target &&
          (span(target.props.colspan) > 1 || span(target.props.rowspan) > 1),
      ),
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
        // extend from the existing anchor
        const rect = normalize(anchor.current, hit);
        setSelection(buildSelection(hit.tableId, rect, hit.table));
        event.preventDefault();
        return;
      }
      anchor.current = { row: hit.row, cell: hit.cell };
      dragging.current = false;
      setSelection(buildSelection(hit.tableId, normalize(hit, hit), hit.table));
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!anchor.current || event.buttons === 0) return;
      const hit = cellAt(event.target);
      if (!hit || !hit.table) return;
      if (hit.row === anchor.current.row && hit.cell === anchor.current.cell && !dragging.current) {
        return;
      }
      dragging.current = true;
      // stop the browser from selecting text while dragging across cells
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      const rect = normalize(anchor.current, hit);
      setSelection(buildSelection(hit.tableId, rect, hit.table));
    };

    const onPointerUp = () => {
      dragging.current = false;
    };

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
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, editor]);

  function rewrite(mutate: (content: TableContent) => void) {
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
    setSelection(null);
    anchor.current = null;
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
    if (!current || !current.mergeable) return;
    rewrite((content) => {
      const { r1, c1, r2, c2 } = current.rect;
      const collected: unknown[] = [];
      for (let r = r1; r <= r2; r += 1) {
        const row = content.rows[r];
        if (!row) continue;
        for (let c = c1; c <= c2; c += 1) {
          const cell = row.cells[c];
          if (cell) collected.push(...cell.content);
        }
        row.cells.splice(c1, c2 - c1 + 1);
      }
      const merged: Cell = {
        ...emptyCell(),
        props: {
          ...emptyCell().props,
          colspan: c2 - c1 + 1,
          rowspan: r2 - r1 + 1,
        },
        content: collected,
      };
      content.rows[r1].cells.splice(c1, 0, merged);
    });
  }

  function split() {
    const current = selection;
    if (!current || !current.splittable) return;
    rewrite((content) => {
      const { r1, c1 } = current.rect;
      const row = content.rows[r1];
      const cell = row.cells[c1];
      const colspan = span(cell.props.colspan);
      if (span(cell.props.rowspan) > 1) return;
      const replacements = Array.from({ length: colspan }, (_, index) => ({
        ...emptyCell(),
        content: index === 0 ? cell.content : [],
      }));
      row.cells.splice(c1, 1, ...replacements);
    });
  }

  function insertRow() {
    const current = selection;
    if (!current || current.hasSpans) return;
    rewrite((content) => {
      const width = content.rows[0]?.cells.length ?? 1;
      const row: Row = { cells: Array.from({ length: width }, emptyCell) };
      content.rows.splice(current.rect.r2 + 1, 0, row);
    });
  }

  function insertColumn() {
    const current = selection;
    if (!current || current.hasSpans) return;
    rewrite((content) => {
      const at = current.rect.c2 + 1;
      for (const row of content.rows) {
        row.cells.splice(Math.min(at, row.cells.length), 0, emptyCell());
      }
    });
  }

  if (!selection) return null;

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
          top:
            selection.tableRight + 250 <= selection.containerWidth
              ? selection.cells[0].top
              : selection.bottom + 8,
          left:
            selection.tableRight + 250 <= selection.containerWidth
              ? selection.tableRight + 10
              : Math.max(selection.tableLeft, 8),
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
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
          disabled={selection.hasSpans}
          onClick={insertRow}
          title="在下方插入一行"
        >
          插入行
        </button>
        <button
          type="button"
          className="lm-table-tool"
          disabled={selection.hasSpans}
          onClick={insertColumn}
          title="在右侧插入一列"
        >
          插入列
        </button>
      </div>
    </>
  );
}
