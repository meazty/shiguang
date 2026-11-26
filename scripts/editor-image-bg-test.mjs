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
await page.goto(
  "http://localhost:3210/p/4badc096-c493-403c-9b02-e8f88b87e12a",
  { waitUntil: "networkidle0" },
);
await page.evaluate(() => {
  localStorage.setItem(
    "lumen-settings",
    JSON.stringify({
      backgroundType: "image",
      backgroundUrl:
        "/api/files/s3/shiguang/uploads/e21bdd67-7947-4db7-a7ae-954d3e71c743.jpg",
      backgroundOpacity: 80,
      backgroundBlur: 0,
    }),
  );
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));
console.log(
  JSON.stringify(
    await page.evaluate(() => {
      const header = document.querySelector(".page-topbar");
      const wrapper = document.querySelector(
        '[data-content-type="image"] .bn-file-block-content-wrapper',
      );
      const image = document.querySelector(
        '[data-content-type="image"] img',
      );
      const style = (el, props) => {
        if (!el) return null;
        const s = getComputedStyle(el);
        return Object.fromEntries(props.map((prop) => [prop, s[prop]]));
      };
      return {
        header: style(header, ["backgroundColor", "backdropFilter"]),
        wrapper: style(wrapper, [
          "padding",
          "border",
          "backgroundColor",
          "backdropFilter",
          "width",
        ]),
        image: style(image, ["width", "height", "borderRadius"]),
        veil: getComputedStyle(document.documentElement).getPropertyValue(
          "--lm-header-veil",
        ),
      };
    }),
    null,
    2,
  ),
);
await page.screenshot({ path: "shots/editor-image-bg.png" });
await browser.close();
