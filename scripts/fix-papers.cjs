const fs = require("node:fs");
const path = "src/app/globals.css";
let css = fs.readFileSync(path, "utf8");

for (const name of ["sand", "linen", "butter"]) {
  const light = new RegExp(`html\\[data-paper="${name}"\\] \\{[\\s\\S]*?\\}\\n\\n`, "m");
  const dark = new RegExp(`html\\.dark\\[data-paper="${name}"\\] \\{[\\s\\S]*?\\}\\n\\n`, "m");
  css = css.replace(light, "");
  css = css.replace(dark, "");
}

const newBlocks = `html[data-paper="sky"] {
  --lm-bg: #eef5fd;
  --lm-bg-subtle: #e6effa;
  --lm-bg-hover: #dbe8f7;
  --lm-bg-active: #cddcf0;
  --lm-border: #d8e6f5;
  --lm-border-strong: #bfd3ea;
}

html[data-paper="peach"] {
  --lm-bg: #fdf1e9;
  --lm-bg-subtle: #f8e7dc;
  --lm-bg-hover: #f1dbcc;
  --lm-bg-active: #e8cdbb;
  --lm-border: #f0dfd3;
  --lm-border-strong: #e2c7b6;
}

html[data-paper="olive"] {
  --lm-bg: #f2f4e7;
  --lm-bg-subtle: #e9edda;
  --lm-bg-hover: #dfe5ce;
  --lm-bg-active: #d3dcc0;
  --lm-border: #e1e6d3;
  --lm-border-strong: #ccd5b8;
}

html.dark[data-paper="sky"] {
  --lm-bg: #141a21;
  --lm-bg-subtle: #1b232c;
  --lm-bg-hover: #232d38;
  --lm-bg-active: #2a3642;
  --lm-border: #2d3944;
  --lm-border-strong: #3e4f5f;
}

html.dark[data-paper="peach"] {
  --lm-bg: #1f1814;
  --lm-bg-subtle: #281f1a;
  --lm-bg-hover: #332821;
  --lm-bg-active: #3d3027;
  --lm-border: #3c2f27;
  --lm-border-strong: #513f33;
}

html.dark[data-paper="olive"] {
  --lm-bg: #191c15;
  --lm-bg-subtle: #21251c;
  --lm-bg-hover: #2a3024;
  --lm-bg-active: #333a2b;
  --lm-border: #343b2c;
  --lm-border-strong: #47513c;
}

`;
css = css.replace("@media (max-width: 767px) {", newBlocks + "@media (max-width: 767px) {");
fs.writeFileSync(path, css);
