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
const session = `${expires}.${signature}`;

const pdf = Buffer.from(
  "JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PmVuZG9iagoyIDAgb2JqCjw8L1R5cGUvUGFnZXMvS2lkc1szIDAgUl0vQ291bnQgMT4+CmVuZG9iagozIDAgb2JqCjw8L1R5cGUvUGFnZS9QYXJlbnQgMiAwIFIvTWVkaWFCb3hbMCAwIDIwMCAyMDBdPj4KZW5kb2JqCjQgMCBvYmoKPDwvTGVuZ3RoIDQ0Pj4Kc3RyZWFtCkJUCi9GMSAxMiBUZgo3MiAxMDAgVGQKKFRlc3QpIFRqCkVUCmVuZHN0cmVhbQplbmRvYmoKeHJlZgowIDUKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTIgMDAwMDAgbiAKMDAwMDAwMDA5NSAwMDAwMCBuIAowMDAwMDAwMTQ2IDAwMDAwIG4gCnRyYWlsZXIKPDwvU2l6ZSA1L1Jvb3QgMSAwIFI+PgpzdGFydHhyZWYKMjM4CiUlRU9G",
  "base64",
);
const form = new FormData();
form.append("file", new Blob([pdf], { type: "application/pdf" }), "pdf-preview-test.pdf");
const upload = await fetch("http://localhost:3210/api/upload", {
  method: "POST",
  headers: { cookie: `sg_session=${session}` },
  body: form,
});
const uploaded = await upload.json();
console.log("uploaded", upload.status, uploaded);

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setCookie({
  name: "sg_session",
  value: session,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "附件")
    ?.click();
});
await new Promise((r) => setTimeout(r, 5000));
await page.evaluate(() => {
  const button = [...document.querySelectorAll('[role="dialog"] button')].find(
    (candidate) =>
      candidate.textContent?.trim() === "预览" &&
      candidate.closest("div.border-b")?.textContent?.includes(".pdf"),
  );
  button?.click();
});
await new Promise((r) => setTimeout(r, 1200));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      iframe: Boolean(dialog?.querySelector("iframe")),
      fullscreen: [...(dialog?.querySelectorAll("button") ?? [])].some(
        (button) => button.textContent?.trim() === "全屏",
      ),
    };
  }),
);
await page.screenshot({ path: "shots/pdf-preview.png" });
await browser.close();

const params = new URLSearchParams({
  key: uploaded.key,
  name: uploaded.name ?? "pdf-preview-test.pdf",
});
const deleted = await fetch(`http://localhost:3210/api/attachments?${params}`, {
  method: "DELETE",
  headers: { cookie: `sg_session=${session}` },
});
console.log("deleted", deleted.status, await deleted.text());
