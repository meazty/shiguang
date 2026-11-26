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
await new Promise((r) => setTimeout(r, 1200));
console.log(
  JSON.stringify(
    await page.evaluate(() => {
      const content = document.querySelector('[data-content-type="image"]');
      const outer = content?.closest(".bn-block-outer");
      const img = content?.querySelector("img");
      const style = (el) => {
        if (!el) return null;
        const s = getComputedStyle(el);
        return {
          tag: el.tagName,
          className: el.className,
          margin: s.margin,
          padding: s.padding,
          background: s.backgroundColor,
          border: s.border,
          width: el.getBoundingClientRect().width,
          height: el.getBoundingClientRect().height,
        };
      };
      return {
        content: style(content),
        outer: style(outer),
        img: style(img),
        parent: style(content?.parentElement),
        html: content?.outerHTML.slice(0, 1600),
      };
    }),
    null,
    2,
  ),
);
await page.screenshot({ path: "shots/editor-image-block.png" });
await browser.close();
