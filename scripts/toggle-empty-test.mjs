import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "空折叠", workspaceId: data.activeId }),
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
await page.setViewport({ width: 1440, height: 600 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("/折叠");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => ({
    placeholder: document.querySelector(".lm-toggle-placeholder")?.textContent,
    active: document.activeElement?.className,
    lines: [...document.querySelectorAll(".bn-block-outer::before")].length,
  })),
);
await page.screenshot({ path: "shots/toggle-empty.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
