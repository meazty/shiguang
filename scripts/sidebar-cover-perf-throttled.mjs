import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${base}/p/1ee89246-7ec1-4738-9e7c-f00171b08434`, {
  waitUntil: "networkidle0",
});
await page.emulateCPUThrottling(6);
await new Promise((r) => setTimeout(r, 1000));
await page.evaluate(() => {
  window.__tasks = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__tasks.push(Math.round(entry.duration));
    }
  }).observe({ entryTypes: ["longtask"] });
});
const hide = await page.evaluate(async () => {
  const start = performance.now();
  document.querySelector(".sidebar-edge-tab-collapse").click();
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  return {
    ms: Math.round(performance.now() - start),
    tasks: window.__tasks,
  };
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  window.__tasks = [];
});
const show = await page.evaluate(async () => {
  const start = performance.now();
  document.querySelector(".sidebar-edge-tab-expand").click();
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  return {
    ms: Math.round(performance.now() - start),
    tasks: window.__tasks,
  };
});
console.log({ hide, show });
await browser.close();
