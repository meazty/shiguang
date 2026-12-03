"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { FileText } from "@/components/ui/icons";
import { createReactInlineContentSpec } from "@blocknote/react";

type PageLinkResolver = (pageId: string) => string;

const PageLinkResolverContext = createContext<PageLinkResolver | null>(null);

/** Resolves page-link chips to a custom href (share tokens, member shares). */
export function PageLinkProvider({
  resolve,
  children,
}: {
  resolve: PageLinkResolver;
  children: ReactNode;
}) {
  return (
    <PageLinkResolverContext.Provider value={resolve}>
      {children}
    </PageLinkResolverContext.Provider>
  );
}

function PageLinkChip({ pageId, title }: { pageId: string; title: string }) {
  const resolve = useContext(PageLinkResolverContext);
  return (
    <Link
      href={resolve ? resolve(pageId) : `/p/${pageId}`}
      className="page-link-chip"
      contentEditable={false}
    >
      <FileText size={12} />
      {title || "未命名"}
    </Link>
  );
}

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
      <PageLinkChip
        pageId={inlineContent.props.pageId}
        title={inlineContent.props.title}
      />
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
