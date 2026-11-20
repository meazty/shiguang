"use client";

import Link from "next/link";
import { FileText } from "@/components/ui/icons";
import { createReactInlineContentSpec } from "@blocknote/react";

/**
 * An inline chip that links to another page. Backlinks are derived from
 * these nodes (plus `[[title]]` text) whenever the document is saved.
 */
export const PageLink = createReactInlineContentSpec(
  {
    type: "pageLink",
    propSchema: {
      pageId: { default: "" },
      title: { default: "" },
    },
    content: "none",
  },
  {
    render: ({ inlineContent }) => (
      <Link
        href={`/p/${inlineContent.props.pageId}`}
        className="page-link-chip"
        contentEditable={false}
      >
        <FileText size={12} />
        {inlineContent.props.title || "未命名"}
      </Link>
    ),
    toExternalHTML: ({ inlineContent }) => (
      <a
        href={`/p/${inlineContent.props.pageId}`}
        className="page-link-chip"
      >
        {inlineContent.props.title || "未命名"}
      </a>
    ),
  },
);
