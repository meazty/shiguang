import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 2 });
await page.goto(`${base}/p/a951150b-fa2a-47d1-9be6-d9b0f46897ae`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));

const read = () =>
  page.evaluate(() => {
    const box = document.querySelector('input[type="checkbox"]');
    if (!box) return null;
    const style = getComputedStyle(box);
    return {
      width: style.width,
      height: style.height,
      radius: style.borderRadius,
      appearance: style.appearance,
    };
  });
console.log("default:", JSON.stringify(await read()));
await page.screenshot({ path: "shots/checkbox-style.png" });

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.radiusControl = "none";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log("control none:", JSON.stringify(await read()));

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.radiusControl = "large";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log("control large:", JSON.stringify(await read()));

/* restore medium */
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.radiusControl = "medium";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await browser.close();
