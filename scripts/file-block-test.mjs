import puppeteer from "puppeteer-core";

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
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));

const info = await page.evaluate(() => {
  const block = document.querySelector('[data-content-type="file"]');
  if (!block) return { found: false };
  const buttons = [...block.querySelectorAll("button")].map((b) => b.textContent?.trim());
  return { found: true, html: block.innerHTML.slice(0, 300), buttons };
});
console.log("file block:", JSON.stringify(info));

if (info.found) {
  const block = await page.$('[data-content-type="file"]');
  const box = await block.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 600));
  console.log(
    "after click:",
    JSON.stringify(
      await page.evaluate(() => ({
        fileInputs: document.querySelectorAll('input[type="file"]').length,
        dialogs: document.querySelectorAll('[role="dialog"]').length,
        panels: document.querySelectorAll('[class*="file-panel"], [class*="Panel"]').length,
      })),
    ),
  );
  await page.screenshot({ path: "shots/file-block-click.png" });
}
await browser.close();
