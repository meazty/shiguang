import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1500));
console.log(
  await page.evaluate(() => {
    const callout = document.querySelector(".lm-callout");
    const emoji = document.querySelector(".lm-callout-emoji");
    const body = document.querySelector(".lm-callout-body");
    const inline = body?.querySelector(".bn-inline-content");
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        top: Math.round(r.top * 10) / 10,
        height: Math.round(r.height * 10) / 10,
        center: Math.round((r.top + r.height / 2) * 10) / 10,
        align: s.alignItems,
        lineHeight: s.lineHeight,
        display: s.display,
        fontSize: s.fontSize,
      };
    };
    return {
      callout: rect(callout),
      emoji: rect(emoji),
      body: rect(body),
      inline: rect(inline),
    };
  }),
);
console.log(
  await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-content-type="table"] td')];
    return cells.slice(0, 4).map((cell) => {
      const s = getComputedStyle(cell);
      return {
        borderTop: s.borderTop,
        borderRight: s.borderRight,
        borderBottom: s.borderBottom,
        borderLeft: s.borderLeft,
      };
    });
  }),
);
await browser.close();
