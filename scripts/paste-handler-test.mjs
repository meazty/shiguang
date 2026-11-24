import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const markdown = `# 粘贴标题

| 列 A | 列 B |
|---|---|
| 1 | 2 |

## 章节一

- 第一条
- 第二条
- 第三条

\`\`\`ts
const x = 1;
\`\`\`

结尾段落 END。`;

const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "粘贴处理测试", parentId: null }),
  })
).json();
const id = created.page.id;

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 200)));
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await page.waitForSelector(".bn-editor");
await new Promise((r) => setTimeout(r, 800));

async function paste({ text, html }) {
  await page.evaluate(
    ({ text, html }) => {
      const editor = document.querySelector(".bn-editor");
      editor.focus();
      const data = new DataTransfer();
      if (text) data.setData("text/plain", text);
      if (html) data.setData("text/html", html);
      editor.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
      );
    },
    { text, html },
  );
  await new Promise((r) => setTimeout(r, 2000));
}

async function read() {
  return page.evaluate(async (pageId) => {
    const data = await (await fetch(`/api/pages/${pageId}/doc`)).json();
    return JSON.parse(data.doc);
  }, id);
}

/* 1. plain markdown */
await paste({ text: markdown });
let doc = await read();
const flat = (blocks, out = []) => {
  for (const b of blocks) {
    out.push(b);
    if (b.children?.length) flat(b.children, out);
  }
  return out;
};
let all = flat(doc);
console.log("plain:", JSON.stringify({
  blocks: all.length,
  bullets: all.filter((b) => b.type === "bulletListItem").length,
  code: all.filter((b) => b.type === "codeBlock").length,
  tables: all.filter((b) => b.type === "table").length,
}));

/* 2. HTML that would render literal dashes + markdown text in text/plain */
const html = `<p>- 第一条</p><p>- 第二条</p>`;
await paste({ text: "## HTML 干扰测试\n\n- 甲\n- 乙", html });
doc = await read();
all = flat(doc);
const literal = all.filter(
  (b) => b.type === "paragraph" && (b.content?.[0]?.text ?? "").trimStart().startsWith("- "),
).length;
console.log("html+text:", JSON.stringify({
  blocks: all.length,
  bullets: all.filter((b) => b.type === "bulletListItem").length,
  literalDashes: literal,
  headings: all.filter((b) => b.type === "heading").length,
}));

/* 3. paste inside a code block should stay raw */
await page.evaluate(() => {
  const editor = document.querySelector(".bn-editor");
  editor.focus();
});
const code = await page.$('[data-content-type="codeBlock"]');
if (code) {
  await code.click();
  await paste({ text: "## 不该变成标题\n\n- 不该变成列表" });
  doc = await read();
  all = flat(doc);
  const paragraphsWithDash = all.filter(
    (b) => b.type === "paragraph" && (b.content?.[0]?.text ?? "").includes("不该变成"),
  ).length;
  console.log("code block paste:", JSON.stringify({
    headings: all.filter((b) => b.type === "heading").length,
    strayParagraphs: paragraphsWithDash,
  }));
}

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
