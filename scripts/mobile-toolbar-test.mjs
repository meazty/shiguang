import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
for (const width of [390, 320]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 800, deviceScaleFactor: 2 });
  await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
    waitUntil: "networkidle0",
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.evaluate(() => {
    const el = document.querySelector(".bn-inline-content");
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
  await new Promise((r) => setTimeout(r, 500));
  console.log(
    width,
    await page.evaluate(() => {
      const toolbar = document.querySelector(".lm-toolbar");
      return toolbar
        ? {
            x: Math.round(toolbar.getBoundingClientRect().x),
            width: Math.round(toolbar.getBoundingClientRect().width),
            scrollWidth: toolbar.scrollWidth,
            overflowX: getComputedStyle(toolbar).overflowX,
          }
        : null;
    }),
  );
  await page.screenshot({ path: `shots/toolbar-${width}.png` });
  await page.close();
}
await browser.close();
