import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
let workspaceRequests = 0;
page.on("request", (request) => {
  if (request.url().includes("/api/workspaces")) workspaceRequests += 1;
});
await page.goto(`${base}/p/1ee89246-7ec1-4738-9e7c-f00171b08434`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
const initialRequests = workspaceRequests;
console.log("initial workspace requests:", initialRequests);
await page.click(".sidebar-edge-tab-collapse");
await new Promise((r) => setTimeout(r, 400));
console.log(
  "hidden:",
  await page.evaluate(() => ({
    width: Math.round(
      document.querySelector("aside")?.getBoundingClientRect().width ?? 0,
    ),
    tab: Boolean(document.querySelector(".sidebar-edge-tab-expand")),
  })),
);
const expand = await page.$(".sidebar-edge-tab-expand");
const ebox = await expand.boundingBox();
await page.mouse.move(ebox.x + ebox.width / 2, ebox.y + ebox.height / 2);
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/sidebar-handle-20-hidden.png" });
const elapsed = await page.evaluate(async () => {
  const start = performance.now();
  document.querySelector(".sidebar-edge-tab-expand").click();
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  return Math.round(performance.now() - start);
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "show:",
  await page.evaluate(() => ({
    width: Math.round(
      document.querySelector("aside")?.getBoundingClientRect().width ?? 0,
    ),
    tab: Boolean(document.querySelector(".sidebar-edge-tab-collapse")),
  })),
  "two-frame ms:",
  elapsed,
  "workspace requests after toggle:",
  workspaceRequests,
);
const tab = await page.$(".sidebar-edge-tab-collapse");
const box = await tab.boundingBox();
if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/sidebar-handle-20.png" });
await browser.close();
