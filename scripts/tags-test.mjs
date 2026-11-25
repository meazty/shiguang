import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const ws = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "标签测试页", workspaceId: ws.activeId }),
  })
).json();
const id = created.page.id;
await fetch(`${base}/api/pages/${id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ tags: ["设计", "灵感"] }),
});

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));
console.log(
  "page tags:",
  await page.evaluate(() =>
    [...document.querySelectorAll("span")]
      .filter((node) => node.textContent?.trim() === "设计" || node.textContent?.trim() === "灵感")
      .map((node) => node.textContent?.trim()),
  ),
);
await page.screenshot({ path: "shots/page-tags.png" });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  "home tags:",
  await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((node) => node.textContent?.trim().startsWith("#"))
      .map((node) => node.textContent?.trim()),
  ),
);
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "#设计")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log(
  "filtered:",
  await page.evaluate(() =>
    [...document.querySelectorAll("section a")].map((node) =>
      node.textContent?.trim(),
    ),
  ),
);
await page.screenshot({ path: "shots/home-tags.png" });
await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
