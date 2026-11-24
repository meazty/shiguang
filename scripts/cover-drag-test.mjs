import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pageId = "c192b37a-beda-4ab1-94ae-6739ef810291";
const image = "/api/files/0500e4f6-911a-4691-aeb1-62bf6fb2c35a.png";

await fetch(`${base}/api/pages/${pageId}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ cover: image, coverY: 50 }),
});

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));

const info = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll("div")).find((node) =>
    node.className.toString().includes("group/cover"),
  );
  if (!el) return null;
  const style = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return {
    height: Math.round(rect.height),
    position: style.backgroundPosition,
    cursor: style.cursor,
  };
});
console.log("before drag:", JSON.stringify(info));

const box = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll("div")).find((node) =>
    node.className.toString().includes("group/cover"),
  );
  const rect = el.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
});

await page.mouse.move(box.x, box.y);
await page.mouse.down();
await page.mouse.move(box.x, box.y + 60, { steps: 8 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 900));

const after = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll("div")).find((node) =>
    node.className.toString().includes("group/cover"),
  );
  return el ? getComputedStyle(el).backgroundPosition : null;
});
console.log("after drag:", after);

const saved = await (await fetch(`${base}/api/pages/${pageId}`)).json();
console.log("saved coverY:", saved.page.coverY);
await page.screenshot({ path: "shots/cover-drag.png" });

await browser.close();
