import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));

const nav = await page.evaluate(() => ({
  items: [...document.querySelectorAll("nav button")].map((b) =>
    b.textContent?.trim(),
  ),
  badges: [...document.querySelectorAll("nav span")].map((s) => s.textContent).filter((t) => t === "即将推出").length,
}));
console.log("nav:", JSON.stringify(nav));
await page.screenshot({ path: "shots/settings-nav-v3.png" });

const search = await page.$('input[placeholder="搜索设置"]');
await search.type("S3");
await new Promise((r) => setTimeout(r, 300));
console.log(
  "search S3:",
  await page.evaluate(() =>
    [...document.querySelectorAll("nav button")].map((b) => b.textContent?.trim()),
  ),
);
await page.click('input[placeholder="搜索设置"]');
await page.keyboard.down("Control");
await page.keyboard.press("KeyA");
await page.keyboard.up("Control");
await page.keyboard.press("Backspace");
await new Promise((r) => setTimeout(r, 400));

await page.evaluate(() => {
  [...document.querySelectorAll("nav button")].find((b) => b.textContent?.includes("账户"))?.click();
});
await new Promise((r) => setTimeout(r, 400));
const profileInput = await page.$('input[value]');
console.log(
  "profile:",
  await page.evaluate(() => ({
    heading: document.querySelector("h1")?.textContent,
    hasAvatarHint: document.body.innerText.includes("头像"),
  })),
);
if (profileInput) {
  await profileInput.click({ clickCount: 3 });
  await page.keyboard.type("测试号");
  await new Promise((r) => setTimeout(r, 400));
}
console.log(
  "card name:",
  await page.evaluate(() => document.querySelector("aside button span span")?.textContent),
);
await page.screenshot({ path: "shots/settings-profile.png" });

await page.evaluate(() => {
  [...document.querySelectorAll("nav button")].find((b) => b.textContent?.includes("通用"))?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log("workspace heading:", await page.evaluate(() => document.querySelector("h1")?.textContent));

await page.evaluate(() => {
  [...document.querySelectorAll("nav button")].find((b) => b.textContent?.includes("备份"))?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "backup has import:",
  await page.evaluate(() => document.body.innerText.includes("Markdown 文件")),
);

/* restore account name */
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.accountName = "本地账户";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await browser.close();
