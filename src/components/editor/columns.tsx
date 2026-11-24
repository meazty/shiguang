"use client";

import { createReactBlockSpec } from "@blocknote/react";

/**
 * Two-column layout: `columns` holds `column` children, each column holds
 * ordinary blocks. The empty wrappers only exist so CSS can lay the children
 * out side by side.
 */
export const Columns = createReactBlockSpec(
  {
    type: "columns",
    content: "none",
    propSchema: {},
  },
  {
    render: () => <div className="lm-columns" />,
    toExternalHTML: () => <div className="lm-columns" />,
  },
);

export const Column = createReactBlockSpec(
  {
    type: "column",
    content: "none",
    propSchema: {},
  },
  {
    render: () => <div className="lm-column" />,
    toExternalHTML: () => <div className="lm-column" />,
  },
);
