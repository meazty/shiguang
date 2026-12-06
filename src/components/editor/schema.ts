"use client";

import {
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
} from "@blocknote/core";
import {
  createReactInlineMathSpec,
  createReactMathBlockSpec,
} from "@blocknote/math-block";
import { Callout } from "@/components/editor/callout";
import { HtmlEmbed } from "@/components/editor/html-embed";
import { MermaidBlock } from "@/components/editor/mermaid-block";
import { Whiteboard } from "@/components/editor/whiteboard";
import { Database } from "@/components/editor/database-block";
import { Column, Columns } from "@/components/editor/columns";
import { PageLink } from "@/components/editor/page-link";
import { Toggle } from "@/components/editor/toggle";

/**
 * The single source of truth for what a page can contain. Every editor
 * (page view, share view, markdown import) must use this schema — otherwise
 * a block saved by one of them renders as a blank page in the others.
 */
export const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    callout: Callout(),
    htmlEmbed: HtmlEmbed(),
    mermaid: MermaidBlock(),
    whiteboard: Whiteboard(),
    database: Database(),
    toggle: Toggle(),
    columns: Columns(),
    column: Column(),
    mathBlock: createReactMathBlockSpec(),
  },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    pageLink: PageLink,
    math: createReactInlineMathSpec(),
  },
});
