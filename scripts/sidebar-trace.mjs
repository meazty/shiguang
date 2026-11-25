import puppeteer from "puppeteer-core";
import fs from "node:fs";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto("http://localhost:3210/p/c192b37a-beda-4ab1-94ae-6739ef810291", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
await page.tracing.start({
  path: "shots/sidebar-trace.json",
  categories: [
    "devtools.timeline",
    "disabled-by-default-devtools.timeline",
    "blink.user_timing",
  ],
});
await page.evaluate(() => {
  document.querySelector(".sidebar-edge-tab-collapse").click();
});
await new Promise((r) => setTimeout(r, 350));
await page.tracing.stop();
await browser.close();

const trace = JSON.parse(fs.readFileSync("shots/sidebar-trace.json", "utf8"));
const events = trace.traceEvents.filter((event) => event.ph === "X");
const wanted = new Set([
  "Layout",
  "UpdateLayoutTree",
  "Paint",
  "PrePaint",
  "Layerize",
  "RasterTask",
  "FunctionCall",
  "EventDispatch",
  "HitTest",
  "Commit",
  "PaintImage",
  "Decode Image",
]);
const totals = new Map();
for (const event of events) {
  if (!wanted.has(event.name)) continue;
  totals.set(event.name, (totals.get(event.name) ?? 0) + (event.dur ?? 0));
}
console.log(
  [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, dur]) => [name, Math.round(dur / 1000) + "ms"]),
);
const top = events
  .filter((event) => event.dur > 2000)
  .sort((a, b) => b.dur - a.dur)
  .slice(0, 15)
  .map((event) => [event.name, Math.round(event.dur / 1000) + "ms"]);
console.log("top:", top);
