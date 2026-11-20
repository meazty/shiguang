import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3213";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

const created = await (
  await fetch(base + "/api/pages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "暗色菜单", icon: "🌙" }),
  })
).json();

await page.goto(`${base}/p/${created.page.id}`, {
  waitUntil: "domcontentloaded",
});
await page.evaluate(() => {
  document.documentElement.classList.add("dark");
  localStorage.setItem("lumen-theme", "dark");
});
await new Promise((r) => setTimeout(r, 900));
await page.click(".bn-editor");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: "shots/ui-slash-dark.png" });

await fetch(`${base}/api/pages/${created.page.id}`, { method: "DELETE" });
await browser.close();
