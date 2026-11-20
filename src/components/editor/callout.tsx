"use client";

import { createReactBlockSpec } from "@blocknote/react";

export const Callout = createReactBlockSpec(
  {
    type: "callout",
    propSchema: {
      emoji: { default: "💡" },
      variant: { default: "info" },
    },
    content: "inline",
  },
  {
    render: ({ block, contentRef }) => (
      <div className="lm-callout" data-variant={block.props.variant}>
        <span className="lm-callout-emoji" contentEditable={false}>
          {block.props.emoji}
        </span>
        <div className="lm-callout-body" ref={contentRef} />
      </div>
    ),
    toExternalHTML: ({ block, contentRef }) => (
      <div className="lm-callout" data-variant={block.props.variant}>
        <span className="lm-callout-emoji">{block.props.emoji}</span>
        <div className="lm-callout-body" ref={contentRef} />
      </div>
    ),
  },
);
