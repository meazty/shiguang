import fs from "node:fs";
import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
  "base64",
);
fs.writeFileSync("shots/test-image.png", PNG);

/* 1. API: upload + read back */
const form = new FormData();
form.append("file", new Blob([PNG], { type: "image/png" }), "pixel.png");
const upload = await fetch(`${base}/api/upload`, { method: "POST", body: form });
const payload = await upload.json();
console.log("upload", upload.status, payload.url);

const file = await fetch(base + payload.url);
console.log(
  "file",
  file.status,
  file.headers.get("content-type"),
  (await file.arrayBuffer()).byteLength,
);

/* 2. UI: drive the hidden file input and check the block renders */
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

const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((item) => item.title.includes("安放")) ?? pages.pages[0];
await page.goto(`${base}/p/${target.id}`, { waitUntil: "domcontentloaded" });
await new Promise((resolve) => setTimeout(resolve, 1500));

const base64 = PNG.toString("base64");
await page.evaluate((data) => {
  const input = document.querySelector('input[type="file"]');
  if (!input) throw new Error("file input missing");
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  const transfer = new DataTransfer();
  transfer.items.add(new File([bytes], "pixel.png", { type: "image/png" }));
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}, base64);

await new Promise((resolve) => setTimeout(resolve, 1800));

const result = await page.evaluate(() => {
  const images = Array.from(document.querySelectorAll("img")).map((image) => image.getAttribute("src"));
  const blocks = document.querySelectorAll('[data-content-type="image"]').length;
  return { images, blocks };
});
console.log("ui", JSON.stringify(result));

await page.screenshot({ path: "shots/image-upload.png" });
await browser.close();
