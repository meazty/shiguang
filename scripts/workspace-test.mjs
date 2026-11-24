import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
console.log("workspaces:", JSON.stringify(workspaces));
const pages = await (await fetch(`${base}/api/pages`)).json();
console.log("page workspaceId:", pages.pages[0]?.workspaceId);

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));
const brand = await page.evaluate(() => {
  const button = [...document.querySelectorAll("aside button")].find((b) =>
    b.textContent?.includes("拾光"),
  );
  return button?.textContent?.trim();
});
console.log("brand:", brand);
await page.evaluate(() => {
  const button = [...document.querySelectorAll("aside button")].find((b) =>
    b.textContent?.includes("拾光"),
  );
  button?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "menu:",
  JSON.stringify(
    await page.evaluate(() =>
      [...document.querySelectorAll(".lm-popover-item")].map((n) =>
        n.textContent?.trim(),
      ),
    ),
  ),
);
await page.screenshot({ path: "shots/workspace-menu.png" });

/* settings workspace tab */
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent.trim() === "工作空间")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  "workspace settings:",
  JSON.stringify(
    await page.evaluate(() => ({
      hasName: document.body.innerText.includes("当前空间"),
      hasCreate: document.body.innerText.includes("新建工作空间"),
      inputs: [...document.querySelectorAll("input")].map((i) => i.value).slice(0, 6),
    })),
  ),
);
await page.screenshot({ path: "shots/settings-workspace.png" });
await browser.close();
