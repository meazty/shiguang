import puppeteer from "puppeteer-core";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
const expires = Date.now() + 3_600_000;
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v1:${expires}`)
  .digest("hex");
const image =
  "/api/files/s3/shiguang/uploads/e21bdd67-7947-4db7-a7ae-954d3e71c743.jpg";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setCookie({
  name: "sg_session",
  value: `${expires}.${signature}`,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
const configure = async (opacity) => {
  await page.evaluate(
    ({ image, opacity }) => {
      localStorage.setItem(
        "lumen-settings",
        JSON.stringify({
          backgroundType: "image",
          backgroundUrl: image,
          backgroundOpacity: opacity,
          backgroundBlur: 0,
        }),
      );
    },
    { image, opacity },
  );
  await page.reload({ waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));
  return page.evaluate(() => {
    const aside = document.querySelector(".sidebar-shell aside");
    return {
      background: aside ? getComputedStyle(aside).backgroundColor : null,
      backdrop: aside ? getComputedStyle(aside).backdropFilter : null,
      veil: getComputedStyle(document.documentElement).getPropertyValue(
        "--lm-sidebar-veil",
      ),
    };
  });
};
console.log("opacity 32", await configure(32));
await page.screenshot({ path: "shots/sidebar-bg-32.png" });
console.log("opacity 90", await configure(90));
await page.screenshot({ path: "shots/sidebar-bg-90.png" });
await browser.close();
