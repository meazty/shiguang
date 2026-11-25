import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "折叠DOM", workspaceId: data.activeId }),
  })
).json();
const pageId = created.page.id;
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 700 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("/折叠");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const toggle = document.querySelector(".lm-toggle");
    const outer = toggle?.closest(".bn-block-outer");
    const child = outer?.querySelector(":scope > .bn-block > .bn-block-group .bn-block-content[data-content-type='paragraph']");
    const chain = [];
    let node = child;
    while (node && node !== outer?.parentElement) {
      const s = getComputedStyle(node);
      chain.push({
        cls: String(node.className).slice(0, 60),
        borderLeft: s.borderLeft,
        paddingLeft: s.paddingLeft,
        marginLeft: s.marginLeft,
        background: s.backgroundImage,
        before: getComputedStyle(node, "::before").content,
      });
      node = node.parentElement;
    }
    return { html: outer?.outerHTML.slice(0, 1800), chain };
  }),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
