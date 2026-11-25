import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "斜杠分组测试", workspaceId: workspaces.activeId }),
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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));
await page.click(".bn-editor");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 600));
console.log(
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-menu-group")].map((group) => ({
      name: group.querySelector(".lm-menu-group-label")?.textContent,
      items: [...group.querySelectorAll(".lm-menu-title")].map(
        (node) => node.textContent,
      ),
    })),
  ),
);
await page.screenshot({ path: "shots/slash-groups-final.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
