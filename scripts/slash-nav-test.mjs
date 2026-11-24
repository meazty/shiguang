import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await page.waitForSelector(".bn-editor", { timeout: 20000 });
await new Promise((r) => setTimeout(r, 900));

const blocks = await page.$$(".bn-block-content");
await blocks[blocks.length - 1].click();
await page.keyboard.press("End");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 600));

const before = await page.evaluate(() => {
  const menu = document.querySelector(".lm-menu");
  return {
    height: Math.round(menu.getBoundingClientRect().height),
    scrollHeight: menu.scrollHeight,
    clientHeight: menu.clientHeight,
    groups: [...menu.querySelectorAll(".lm-menu-group-label")].map((e) => e.textContent),
    itemCount: menu.querySelectorAll(".lm-menu-item").length,
    scrollTop: menu.scrollTop,
  };
});
console.log("open:", JSON.stringify(before));

for (let i = 0; i < 14; i += 1) {
  await page.keyboard.press("ArrowDown");
  await new Promise((r) => setTimeout(r, 60));
}
await new Promise((r) => setTimeout(r, 300));

const after = await page.evaluate(() => {
  const menu = document.querySelector(".lm-menu");
  const active = menu.querySelector(".lm-menu-item.is-active");
  const menuRect = menu.getBoundingClientRect();
  const activeRect = active?.getBoundingClientRect();
  return {
    scrollTop: menu.scrollTop,
    active: active?.textContent,
    activeVisible:
      activeRect && activeRect.top >= menuRect.top - 1 && activeRect.bottom <= menuRect.bottom + 1,
  };
});
console.log("after 14 arrows:", JSON.stringify(after));
await page.screenshot({ path: "shots/slash-menu.png" });

await browser.close();
