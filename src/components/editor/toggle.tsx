"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { ChevronRight } from "@/components/ui/icons";

/**
 * A collapsible block. The open state lives in block props so it survives
 * reloads and markdown export; children are ordinary nested blocks hidden by
 * CSS when the block is closed.
 */
export const Toggle = createReactBlockSpec(
  {
    type: "toggle",
    propSchema: {
      open: { default: true },
    },
    content: "inline",
  },
  {
    render: ({ block, editor, contentRef }) => {
      const open = block.props.open !== false;
      const content = block.content as
        | Array<{ type?: string; text?: string }>
        | undefined;
      const empty =
        !content ||
        content.length === 0 ||
        content.every((node) => !node.text || !node.text.trim());
      return (
        <div className="lm-toggle" data-open={open ? "true" : "false"}>
          <button
            type="button"
            className="lm-toggle-chevron"
            contentEditable={false}
            aria-label={open ? "折叠" : "展开"}
            aria-expanded={open}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              editor.updateBlock(block.id, { props: { open: !open } });
            }}
          >
            <ChevronRight size={16} />
          </button>
          {empty && (
            <span
              className="lm-toggle-placeholder"
              contentEditable={false}
              style={{ whiteSpace: "nowrap", width: "max-content" }}
            >
              折叠标题
            </span>
          )}
          <div className="lm-toggle-body" ref={contentRef} />
        </div>
      );
    },
    toExternalHTML: ({ block, contentRef }) => {
      const open = block.props.open !== false;
      return (
        <div className="lm-toggle" data-open={open ? "true" : "false"}>
          <span className="lm-toggle-chevron" aria-hidden="true">
            <ChevronRight size={16} />
          </span>
          <div className="lm-toggle-body" ref={contentRef} />
        </div>
      );
    },
  },
);
