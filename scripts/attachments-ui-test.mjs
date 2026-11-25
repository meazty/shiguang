import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));

/* switch to 生活 via brand menu */
await page.evaluate(() => {
  const button = [...document.querySelectorAll("aside button")].find((b) =>
    b.textContent?.includes("工作"),
  );
  button?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-popover-item")]
    .find((n) => n.textContent?.includes("生活"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
const active = await (await fetch(`${base}/api/workspaces`)).json();
console.log("server active after switch:", active.activeId, "life id:", active.workspaces.find((w) => w.name === "生活")?.id);

/* switch back to 工作 */
await page.evaluate(() => {
  const button = [...document.querySelectorAll("aside button")].find((b) =>
    b.textContent?.includes("生活"),
  );
  button?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-popover-item")]
    .find((n) => n.textContent?.includes("工作"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
console.log("restored active:", (await (await fetch(`${base}/api/workspaces`)).json()).activeId);

/* attachments UI */
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "附件")
    ?.click();
});
await new Promise((r) => setTimeout(r, 1200));
console.log(
  "attachments UI:",
  await page.evaluate(() => ({
    texts: [...document.querySelectorAll('[role="dialog"] .border-b')]
      .map((n) => n.textContent?.trim())
      .filter(Boolean)
      .slice(0, 3),
    hasVideo: document.body.innerText.includes(".mp4"),
  })),
);
await page.screenshot({ path: "shots/attachments-video.png" });
await browser.close();
