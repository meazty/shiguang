import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const pageId = "1ee89246-7ec1-4738-9e7c-f00171b08434";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));

/* code block tools */
const code = await page.$('[data-content-type="codeBlock"]');
if (code) {
  const box = await code.boundingBox();
  if (box) await page.mouse.move(box.x + 100, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: "shots/code-block-tools.png" });
  const lang = await page.$(".lm-code-lang");
  console.log("language select:", await page.evaluate(() => Boolean(document.querySelector("select.lm-code-lang"))));
  if (lang) {
    await page.select("select.lm-code-lang", "javascript");
    await new Promise((r) => setTimeout(r, 700));
  }
}
const doc = await (await fetch(`${base}/api/pages/${pageId}/doc`)).json();
console.log(
  "code language:",
  JSON.parse(doc.doc)
    .filter((block) => block.type === "codeBlock")
    .map((block) => block.props.language),
);

/* AI toolbar */
await page.evaluate(() => {
  const target = [...document.querySelectorAll(".bn-inline-content")].find(
    (el) => el.textContent?.includes("普通正文"),
  );
  if (!target) return;
  const range = document.createRange();
  range.selectNodeContents(target);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  document.querySelector('button[title="AI 写作"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "AI toolbar menu:",
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-toolbar-menu-item")].map((item) =>
      item.textContent?.trim(),
    ),
  ),
);
await page.screenshot({ path: "shots/ai-toolbar-menu.png" });
await browser.close();
