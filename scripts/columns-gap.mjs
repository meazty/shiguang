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
  await page.evaluate(() => {
    const columns = [...document.querySelectorAll('[data-content-type="columns"]')].pop();
    const block = columns?.closest(".bn-block");
    const group = block?.querySelector(":scope > .bn-block-group");
    const first = group?.querySelector(":scope > .bn-block-outer");
    const p = first?.querySelector('[data-content-type="paragraph"]');
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        top: Math.round(r.top),
        height: Math.round(r.height),
        padding: s.padding,
        margin: s.margin,
        display: s.display,
      };
    };
    return {
      block: rect(block),
      group: rect(group),
      firstColumn: rect(first),
      content: rect(first?.querySelector(".bn-block-content")),
      paragraph: rect(p),
      text: rect(p?.querySelector(".bn-inline-content")),
      html: first?.outerHTML.slice(0, 900),
    };
  }),
);
await browser.close();
