"use client";

import {
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
} from "@blocknote/core";
import { Callout } from "@/components/editor/callout";
import { HtmlEmbed } from "@/components/editor/html-embed";
import { Whiteboard } from "@/components/editor/whiteboard";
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
    whiteboard: Whiteboard(),
    toggle: Toggle(),
    columns: Columns(),
    column: Column(),
  },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    pageLink: PageLink,
  },
});
