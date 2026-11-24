import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1100));

/* open the cover picker from the "..." menu */
await page.click('[title="更多"]').catch(() => {});
await new Promise((r) => setTimeout(r, 400));
const opened = await page.evaluate(() => {
  const items = [...document.querySelectorAll("button")].filter((b) => /封面/.test(b.textContent ?? ""));
  if (items[0]) {
    items[0].click();
    return true;
  }
  return false;
});
console.log("cover menu clicked:", opened);
await new Promise((r) => setTimeout(r, 500));

const info = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return { error: "no dialog" };
  const style = getComputedStyle(dialog);
  const tiles = [...dialog.querySelectorAll("button")].filter((b) => b.style.background.includes("gradient"));
  const colorInputs = dialog.querySelectorAll('input[type="color"]');
  return {
    border: style.borderWidth,
    radius: style.borderRadius,
    tileCount: tiles.length,
    tileShadow: tiles[0] ? getComputedStyle(tiles[0]).boxShadow : null,
    colorInputs: colorInputs.length,
    hasUpload: [...dialog.querySelectorAll("button")].some((b) => /上传图片/.test(b.textContent ?? "")),
  };
});
console.log("cover dialog:", JSON.stringify(info, null, 1));
await page.screenshot({ path: "shots/cover-dialog.png" });

/* apply a custom gradient and verify it is stored on the page */
await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const apply = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "应用");
  apply?.click();
});
await new Promise((r) => setTimeout(r, 900));
const cover = await page.evaluate(() => {
  const el = document.querySelector(".group\\/cover");
  return el ? getComputedStyle(el).backgroundImage.slice(0, 80) : null;
});
console.log("applied cover:", cover);

/* menu icon radius check at two radius settings */
const radius = async () => {
  await page.evaluate(() => {
    document.querySelector('[data-content-type="paragraph"]')?.dispatchEvent(new Event("click", { bubbles: true }));
  });
  return page.evaluate(() => {
    const icon = document.querySelector(".lm-menu-icon");
    return icon ? getComputedStyle(icon).borderRadius : null;
  });
};

await browser.close();
