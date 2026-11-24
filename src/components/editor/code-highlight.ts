import hljs from "highlight.js/lib/core";
import type { LanguageFn } from "highlight.js";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { createExtension, type BlockNoteEditor } from "@blocknote/core";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const LANGUAGES: Record<string, LanguageFn> = {
  bash,
  css,
  go,
  java,
  javascript,
  json,
  markdown,
  python,
  rust,
  sql,
  typescript,
  xml,
  yaml,
};

const ALIASES: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  py: "python",
  rs: "rust",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  html: "xml",
  svg: "xml",
  md: "markdown",
  yml: "yaml",
};

for (const [name, language] of Object.entries(LANGUAGES)) {
  hljs.registerLanguage(name, language);
}

/** Skip very large blocks: plain text is fine and keeps typing smooth. */
const MAX_CHARS = 20_000;
const MAX_LINES = 300;
const CACHE_LIMIT = 200;

type Token = { start: number; end: number; className: string };

const cache = new Map<string, Token[]>();

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * highlight.js emits HTML; decorations need character ranges, so walk its
 * spans and rebuild a flat token list.
 */
function parseHighlighted(html: string): Token[] {
  const tokens: Token[] = [];
  const open: string[] = [];
  let index = 0;
  const pattern = /<span class="([^"]*)">|<\/span>|([^<]+)|<[^>]*>/g;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    if (match[1]) {
      open.push(match[1]);
      continue;
    }
    if (match[0] === "</span>") {
      open.pop();
      continue;
    }
    if (match[2] !== undefined) {
      const text = decodeEntities(match[2]);
      if (open.length > 0 && text.length > 0) {
        tokens.push({
          start: index,
          end: index + text.length,
          className: open.join(" "),
        });
      }
      index += text.length;
    }
  }
  // merge adjacent tokens sharing a class: fewer decorations to diff
  const merged: Token[] = [];
  for (const token of tokens) {
    const previous = merged[merged.length - 1];
    if (
      previous &&
      previous.className === token.className &&
      previous.end === token.start
    ) {
      previous.end = token.end;
    } else {
      merged.push({ ...token });
    }
  }
  return merged;
}

function highlight(code: string, language: string): Token[] {
  const key = `${language}\u0000${code}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const resolved = ALIASES[language] ?? language;
  let tokens: Token[] = [];
  if (LANGUAGES[resolved]) {
    try {
      tokens = parseHighlighted(hljs.highlight(code, { language: resolved }).value);
    } catch {
      tokens = [];
    }
  }

  cache.set(key, tokens);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return tokens;
}

const key = new PluginKey("shiguang-code-highlight");

let lastDoc: ProseMirrorNode | null = null;
let lastSet: DecorationSet | null = null;

export const codeHighlightPlugin = new Plugin({
  key,
  props: {
    decorations(state: EditorState) {
      if (document.documentElement.dataset.codeHighlight === "0") return null;
      // selection-only transactions keep the same doc: reuse the last set
      if (state.doc === lastDoc) return lastSet;
      lastDoc = state.doc;

      const decorations: Decoration[] = [];
      state.doc.descendants((node: ProseMirrorNode, pos: number) => {
        if (node.type.name !== "codeBlock") return;
        const text = node.textContent;
        if (!text || text.length > MAX_CHARS) return;
        if (text.split("\n").length > MAX_LINES) return;

        const language = String(
          (node.attrs as { language?: string }).language ?? "text",
        );
        for (const token of highlight(text, language)) {
          decorations.push(
            Decoration.inline(pos + 1 + token.start, pos + 1 + token.end, {
              class: token.className,
            }),
          );
        }
      });

      lastSet = DecorationSet.create(state.doc, decorations);
      return lastSet;
    },
  },
});

export const codeHighlightExtension = createExtension({
  key: "shiguangCodeHighlight",
  prosemirrorPlugins: [codeHighlightPlugin],
});

/** Repaint decorations after the highlight toggle changes. */
export function repaintCodeHighlight(editor: BlockNoteEditor<any, any, any>) {
  const view = editor._tiptapEditor?.view;
  if (!view) return;
  view.dispatch(view.state.tr.setMeta("addToHistory", false));
}
