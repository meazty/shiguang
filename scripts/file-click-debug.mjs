import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((p) => p.title === "2026-11-25") ?? pages.pages[0];

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("console", (message) => console.log("CONSOLE", message.text().slice(0, 200)));
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

await page.evaluate(() => {
  window.__fileClicks = 0;
  const original = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function (...args) {
    window.__fileClicks += 1;
    return original.apply(this, args);
  };
  window.__events = [];
  document.addEventListener(
    "click",
    (event) => {
      window.__events.push(
        `${event.eventPhase}:${event.target.className}`,
      );
    },
    true,
  );
});

await page.click(".bn-add-file-button");
await new Promise((r) => setTimeout(r, 600));
console.log(
  JSON.stringify(
    await page.evaluate(() => ({
      fileClicks: window.__fileClicks,
      events: window.__events.slice(0, 5),
      inputs: document.querySelectorAll('input[type="file"]').length,
    })),
  ),
);
await browser.close();
