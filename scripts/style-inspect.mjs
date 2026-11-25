import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
await page.goto(`${base}/p/1ee89246-7ec1-4738-9e7c-f00171b08434`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1500));

console.log(
  "inline:",
  await page.evaluate(() =>
    [...document.querySelectorAll(".bn-inline-content span")].slice(0, 40).map((span) => {
      const s = getComputedStyle(span);
      return {
        text: span.textContent?.slice(0, 12),
        style: span.getAttribute("style"),
        color: s.color,
        background: s.backgroundColor,
      };
    }),
  ),
);

console.log(
  "table:",
  await page.evaluate(() => {
    const table = document.querySelector('[data-content-type="table"] table');
    const last = document.querySelector('[data-content-type="table"] td:last-child');
    const first = document.querySelector('[data-content-type="table"] td');
    const s = (el) => (el ? { borderRight: getComputedStyle(el).borderRight, borderLeft: getComputedStyle(el).borderLeft } : null);
    return {
      table: table ? { border: getComputedStyle(table).border, width: Math.round(table.getBoundingClientRect().width) } : null,
      last: s(last),
      first: s(first),
    };
  }),
);

console.log(
  "divider:",
  await page.evaluate(() => {
    const el = document.querySelector('[data-content-type="divider"]');
    if (!el) return null;
    const hr = el.querySelector("hr") ?? el;
    const s = getComputedStyle(hr);
    return { border: s.border, borderTop: s.borderTop, height: s.height, margin: s.margin, background: s.backgroundColor, color: s.color };
  }),
);

/* select image and inspect outline */
const image = await page.$('[data-content-type="image"]');
if (image) {
  await image.click();
  await new Promise((r) => setTimeout(r, 400));
  console.log(
    "image selected:",
    await page.evaluate(() => {
      const content = document.querySelector('[data-content-type="image"]');
      if (!content) return null;
      const chain = [];
      let node = content;
      for (let i = 0; i < 4 && node; i += 1) {
        const s = getComputedStyle(node);
        chain.push({
          tag: node.tagName,
          cls: String(node.className).slice(0, 80),
          outline: s.outline,
          border: s.border,
          borderRadius: s.borderRadius,
          boxShadow: s.boxShadow,
        });
        node = node.parentElement;
      }
      return chain;
    }),
  );
  await page.screenshot({ path: "shots/image-selected.png" });
}
await browser.close();
