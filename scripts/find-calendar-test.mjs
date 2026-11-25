import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/diary", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
console.log(
  "calendar:",
  await page.evaluate(() => ({
    heading: document.querySelector("h1")?.textContent?.trim(),
    count: document.body.innerText.match(/本月写了 (\d+) 篇日记/)?.[1],
    links: [...document.querySelectorAll("a")].filter((a) =>
      a.getAttribute("href")?.startsWith("/p/"),
    ).length,
  })),
);
await page.screenshot({ path: "shots/diary-calendar.png" });

await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
await page.keyboard.down("Control");
await page.keyboard.press("f");
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 300));
const input = await page.$(".lm-find input");
if (input) {
  await input.type("标题");
  await new Promise((r) => setTimeout(r, 300));
  console.log(
    "find:",
    await page.evaluate(() => ({
      open: Boolean(document.querySelector(".lm-find")),
      count: document.querySelector(".lm-find")?.textContent,
    })),
  );
  await page.keyboard.press("Enter");
}
await page.screenshot({ path: "shots/page-find.png" });
await browser.close();
