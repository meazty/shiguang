import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
await page.evaluate(() => {
  const aside = document.querySelector("aside");
  const wrapper = aside?.parentElement;
  window.__log = [];
  const stamp = (label) => window.__log.push([label, performance.now()]);
  document.addEventListener("pointerdown", () => stamp("pointerdown"), true);
  document.addEventListener("pointerup", () => stamp("pointerup"), true);
  document.addEventListener("click", () => stamp("click"), true);
  if (wrapper) {
    new MutationObserver(() => stamp("mutation")).observe(wrapper, {
      attributes: true,
      attributeFilter: ["style", "class"],
    });
  }
  const btn = document.querySelector(".sidebar-edge-tab-collapse");
  const rect = btn.getBoundingClientRect();
  const hit = document.elementFromPoint(
    rect.left + rect.width / 2,
    rect.top + rect.height / 2,
  );
  window.__hit = {
    tag: hit?.tagName,
    className: hit?.className,
    same: hit === btn || btn.contains(hit),
  };
  requestAnimationFrame(() => stamp("raf1"));
  requestAnimationFrame(() => requestAnimationFrame(() => stamp("raf2")));
});
const box = await page.$eval(".sidebar-edge-tab-collapse", (el) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
});
await page.evaluate(() => {
  window.__log = [];
});
await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 200));
await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 400));
console.log(
  await page.evaluate(() => ({
    hit: window.__hit,
    log: window.__log.map(([l, t]) => [l, Math.round(t)]),
    asideDisplay: getComputedStyle(document.querySelector("aside")?.parentElement)
      .display,
  })),
);
await browser.close();
