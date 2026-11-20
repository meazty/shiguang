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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));

async function capture(mode, file) {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate((value) => {
    const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
    settings.pageIcons = value;
    localStorage.setItem("lumen-settings", JSON.stringify(settings));
  }, mode);
  await page.reload({ waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 1200));
  const box = await page.evaluate(() => {
    const el = document.querySelector("aside");
    const rect = el.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: Math.min(rect.height, 700) };
  });
  await page.screenshot({ path: file, clip: box });
}

await capture("emoji", "shots/sidebar-emoji.png");
await capture("mono", "shots/sidebar-mono.png");
await browser.close();
