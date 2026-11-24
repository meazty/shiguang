import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pageId = "c192b37a-beda-4ab1-94ae-6739ef810291";
const image = "/api/files/0500e4f6-911a-4691-aeb1-62bf6fb2c35a.png";

const patch = (cover) =>
  fetch(`${base}/api/pages/${pageId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ cover }),
  });

await patch(image);

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

const result = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll("div")).find((node) =>
    node.className.toString().includes("group/cover"),
  );
  if (!el) return null;
  const style = getComputedStyle(el);
  return {
    image: style.backgroundImage.slice(0, 60),
    size: style.backgroundSize,
    position: style.backgroundPosition,
  };
});
console.log(JSON.stringify(result));
await page.screenshot({ path: "shots/cover-image.png" });

await browser.close();
await patch("mist");
