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
const cookie = `sg_session=${expires}.${signature}`;
const base = "http://localhost:3210";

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
await page.goto(base, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() =>
  document.querySelector('button[title="设置"]')?.click(),
);
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "备份")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
const input = await page.$('input[type="file"]');
await input.uploadFile(
  path.join(process.cwd(), "shots", "notion-import-sample.html"),
);
await new Promise((r) => setTimeout(r, 2200));
console.log("url", page.url());
await page.screenshot({ path: "shots/html-import.png" });
const pages = await fetch(`${base}/api/pages`, { headers: { cookie } });
const data = await pages.json();
const created = data.pages.find((item) => item.title === "Notion 导入测试");
console.log("created", Boolean(created));
if (created) {
  const doc = await fetch(`${base}/api/pages/${created.id}/doc`, {
    headers: { cookie },
  });
  const docData = await doc.json();
  const blocks = JSON.parse(docData.doc || "[]");
  console.log(
    "blocks",
    blocks.map((block) => block.type),
  );
  await fetch(`${base}/api/pages/${created.id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
await browser.close();
console.log("cleaned");
