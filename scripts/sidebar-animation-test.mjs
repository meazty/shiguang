import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/c192b37a-beda-4ab1-94ae-6739ef810291", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
const read = () =>
  page.evaluate(() => {
    const shell = document.querySelector(".sidebar-shell");
    const tab = document.querySelector(".sidebar-edge-tab");
    return {
      width: Math.round(shell.getBoundingClientRect().width),
      left: Math.round(tab.getBoundingClientRect().left),
      label: tab.getAttribute("aria-label"),
      display: getComputedStyle(shell).display,
    };
  });
console.log("before", await read());
const tab = await page.$(".sidebar-edge-tab");
const box = await tab.boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
for (const wait of [16, 50, 100, 200, 350]) {
  await new Promise((r) => setTimeout(r, wait === 16 ? 16 : 30));
  console.log(wait, await read());
}
await page.screenshot({ path: "shots/sidebar-animated-hidden.png" });
const tab2 = await page.$(".sidebar-edge-tab");
const box2 = await tab2.boundingBox();
await page.mouse.click(box2.x + box2.width / 2, box2.y + box2.height / 2);
await new Promise((r) => setTimeout(r, 250));
console.log("shown", await read());
await page.screenshot({ path: "shots/sidebar-animated-shown.png" });
await browser.close();
