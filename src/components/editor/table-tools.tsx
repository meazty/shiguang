"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";

type Cell = {
  type: "tableCell";
  props: {
    colspan?: number;
    rowspan?: number;
    [key: string]: unknown;
  };
  content: unknown[];
};

type Row = { cells: Cell[] };
type TableContent = { type: "tableContent"; rows: Row[]; [key: string]: unknown };

type Focus = {
  tableId: string;
  row: number;
  cell: number;
  top: number;
  left: number;
  canRight: boolean;
  canDown: boolean;
  canSplit: boolean;
  splitHint: string | null;
};

const span = (value: unknown) => (typeof value === "number" ? value : 1);

/**
 * Merge / split toolbar for tables. BlockNote 0.57 has no merge commands, so
 * this rewrites the table block's content (colspan / rowspan) directly.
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
  const [focus, setFocus] = useState<Focus | null>(null);
  const lastFocus = useRef<Focus | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".lm-table-tools")) return;

      const cellEl = target?.closest<HTMLElement>("td");
      const table = cellEl?.closest("table");
      const blockEl = table?.closest<HTMLElement>(".bn-block");
      if (!cellEl || !table || !blockEl) {
        if (!target?.closest(".lm-table-tools")) {
          lastFocus.current = null;
          setFocus(null);
        }
        return;
      }

      const tableId = blockEl.dataset.id;
      const block = tableId ? editor.getBlock(tableId) : undefined;
      const content = block?.content as unknown as TableContent | undefined;
      if (!tableId || !content || content.type !== "tableContent") return;

      const rows = [...table.rows];
      const tr = cellEl.parentElement as HTMLTableRowElement | null;
      const row = tr ? rows.indexOf(tr) : -1;
      const cell = (cellEl as HTMLTableCellElement).cellIndex;
      if (row < 0 || cell < 0) return;

      const current = content.rows[row]?.cells[cell];
      const rightNeighbour = content.rows[row]?.cells[cell + 1];
      const belowNeighbour = content.rows[row + 1]?.cells[cell];
      const spanned = content.rows.some((item) =>
        item.cells.some((itemCell) => span(itemCell.props.rowspan) > 1),
      );

      const simple = (item?: Cell) =>
        Boolean(item && span(item.props.colspan) === 1 && span(item.props.rowspan) === 1);

      const base = container.getBoundingClientRect();
      const rect = cellEl.getBoundingClientRect();
      const tableRect = table.getBoundingClientRect();

      const next: Focus = {
        tableId,
        row,
        cell,
        top: tableRect.bottom - base.top + 8,
        left: tableRect.right - base.left - 132,
        canRight: simple(current) && simple(rightNeighbour) && !spanned,
        canDown: simple(current) && simple(belowNeighbour) && !spanned,
        canSplit:
          span(current?.props.colspan) > 1 || span(current?.props.rowspan) > 1,
        splitHint:
          span(current?.props.rowspan) > 1
            ? "跨行合并的单元格暂不支持拆分"
            : null,
      };

      lastFocus.current = next;
      setFocus(next);
    };

    const onLeave = () => {
      lastFocus.current = null;
      setFocus(null);
    };

    container.addEventListener("pointermove", onMove, { passive: true });
    container.addEventListener("pointerleave", onLeave);
    return () => {
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerleave", onLeave);
    };
  }, [editor, containerRef]);

  function rewrite(mutate: (content: TableContent) => void) {
    const current = lastFocus.current;
    if (!current) return;
    const block = editor.getBlock(current.tableId);
    const content = block?.content as unknown as TableContent | undefined;
    if (!content || content.type !== "tableContent") return;

    const copy = {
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
    setFocus(null);
    lastFocus.current = null;
  }

  function mergeRight() {
    rewrite((content) => {
      const focusRow = content.rows[focus!.row];
      const left = focusRow.cells[focus!.cell];
      const right = focusRow.cells[focus!.cell + 1];
      left.content = [...left.content, ...right.content];
      left.props.colspan = span(left.props.colspan) + span(right.props.colspan);
      focusRow.cells.splice(focus!.cell + 1, 1);
    });
  }

  function mergeDown() {
    rewrite((content) => {
      const top = content.rows[focus!.row].cells[focus!.cell];
      const below = content.rows[focus!.row + 1].cells[focus!.cell];
      top.content = [...top.content, ...below.content];
      top.props.rowspan = span(top.props.rowspan) + span(below.props.rowspan);
      content.rows[focus!.row + 1].cells.splice(focus!.cell, 1);
    });
  }

  function splitCell() {
    rewrite((content) => {
      const row = content.rows[focus!.row];
      const cell = row.cells[focus!.cell];
      const colspan = span(cell.props.colspan);
      const rowspan = span(cell.props.rowspan);
      if (rowspan > 1) return;

      const replacements = Array.from({ length: colspan }, (_, index) => ({
        ...cell,
        props: { ...cell.props, colspan: 1, rowspan: 1 },
        content: index === 0 ? cell.content : [],
      }));
      row.cells.splice(focus!.cell, 1, ...replacements);
    });
  }

  if (!focus) return null;

  return (
    <div
      className="lm-table-tools"
      style={{ top: focus.top + 2, left: Math.max(focus.left, 8) }}
    >
      <button
        type="button"
        className="lm-table-tool"
        disabled={!focus.canRight}
        onClick={mergeRight}
        title="与右侧单元格合并"
      >
        右并
      </button>
      <button
        type="button"
        className="lm-table-tool"
        disabled={!focus.canDown}
        onClick={mergeDown}
        title="与下方单元格合并"
      >
        下并
      </button>
      <button
        type="button"
        className="lm-table-tool"
        disabled={!focus.canSplit || Boolean(focus.splitHint)}
        onClick={splitCell}
        title={focus.splitHint ?? "拆分单元格"}
      >
        拆分
      </button>
    </div>
  );
}
