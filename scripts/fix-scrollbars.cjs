const fs = require("node:fs");
const path = "src/app/globals.css";
let css = fs.readFileSync(path, "utf8");

css = css.replace(`* {
  scrollbar-width: thin;
  scrollbar-color: var(--lm-border-strong) transparent;
}

*::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
*::-webkit-scrollbar-thumb {
  background: var(--lm-border-strong);
  border-radius: 8px;
}
*::-webkit-scrollbar-track {
  background: transparent;
}
`, "");

css = css.replace(`  scrollbar-width: thin;
  scrollbar-color: var(--lm-border-strong) transparent;
`, "");

const oldSectionStart = css.indexOf("/* -------------------------------- scrollbars ----------------------------- */");
const oldSectionEnd = css.indexOf("/* ------------------------------ inline code ------------------------------ */");
if (oldSectionStart >= 0 && oldSectionEnd > oldSectionStart) {
  css = css.slice(0, oldSectionStart) + css.slice(oldSectionEnd);
}

const cleanScrollbars = `/* --------------------------- overlay scrollbars --------------------------- */

/* Custom scrollbars: a slim thumb that appears only while the area is hovered.
   Avoid the standard scrollbar-color/width properties here: in Chromium they
   take precedence and fall back to the native arrow scrollbar. */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track,
::-webkit-scrollbar-corner {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: transparent;
}

*:hover::-webkit-scrollbar-thumb,
*:focus-within::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--lm-fg-faint) 55%, transparent);
}

::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--lm-fg-faint) 72%, transparent);
}

/* Firefox has no WebKit scrollbar pseudo-elements. */
@supports not selector(::-webkit-scrollbar) {
  * {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--lm-fg-faint) 55%, transparent) transparent;
  }
}

`;
const overlayStart = css.indexOf("/* --------------------------- overlay scrollbars --------------------------- */");
const printStart = css.indexOf("/* -------------------------------- printing ------------------------------- */");
if (overlayStart >= 0 && printStart > overlayStart) {
  css = css.slice(0, overlayStart) + cleanScrollbars + css.slice(printStart);
} else {
  css = css.replace("/* -------------------------------- printing ------------------------------- */", cleanScrollbars + "/* -------------------------------- printing ------------------------------- */");
}
fs.writeFileSync(path, css);
