import fs from "node:fs";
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
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));

const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((item) => item.title.includes("安放")) ?? pages.pages[0];
await page.goto(`${base}/p/${target.id}`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('input[type="file"]', { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 800));

/* paste a real screenshot into the editor */
const bytes = fs.readFileSync("shots/popover-page.png").toString("base64");
await page.evaluate((data) => {
  const editor = document.querySelector(".bn-editor");
  editor.focus();
  const array = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  const file = new File([array], "paste.png", { type: "image/png" });
  const transfer = new DataTransfer();
  transfer.items.add(file);
  editor.dispatchEvent(
    new ClipboardEvent("paste", {
      clipboardData: transfer,
      bubbles: true,
      cancelable: true,
    }),
  );
}, bytes);

await new Promise((resolve) => setTimeout(resolve, 3000));

const result = await page.evaluate(() => ({
  images: Array.from(document.querySelectorAll(".bn-editor img")).map((image) => ({
    src: image.getAttribute("src"),
    width: Math.round(image.getBoundingClientRect().width),
  })),
  saved: document.body.innerText.includes("已保存"),
}));
console.log(JSON.stringify(result, null, 1));
await page.screenshot({ path: "shots/image-paste.png" });
await browser.close();
