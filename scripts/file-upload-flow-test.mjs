import puppeteer from "puppeteer-core";
import fs from "node:fs/promises";

await fs.writeFile("shots/upload-sample.txt", "hello file block");

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pages = await (await fetch(`${base}/api/pages`)).json();
const target =
  pages.pages.find((p) => p.title === "2026-11-25") ?? pages.pages[0];

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("response", (response) => {
  if (response.url().includes("/api/upload")) {
    console.log("upload response:", response.status());
  }
});
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));

const block = await page.$('[data-content-type="file"]');
const box = await block.boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 400));

const input = await page.$('input[type="file"]');
console.log("file input found:", Boolean(input));
if (input) {
  await input.uploadFile("shots/upload-sample.txt");
  await new Promise((r) => setTimeout(r, 1500));
}
console.log(
  JSON.stringify(
    await page.evaluate(() => {
      const file = document.querySelector('[data-content-type="file"]');
      return {
        text: file?.textContent?.slice(0, 120),
        href: file?.querySelector("a")?.getAttribute("href") ?? null,
      };
    }),
  ),
);
await page.screenshot({ path: "shots/file-block-after-upload.png" });
await browser.close();
