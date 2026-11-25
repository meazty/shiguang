import puppeteer from "puppeteer-core";
import fs from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
await fs.writeFile("shots/fake-video.mp4", Buffer.alloc(2048, 1));
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时视频测试" }),
  })
).json();
const id = created.page.id;

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  page.on("request", (request) => {
    if (request.url().includes("/api/upload")) {
      console.log("REQ", request.method(), request.headers()["content-type"]);
    }
  });
  page.on("response", async (response) => {
    if (response.url().includes("/api/upload")) {
      console.log("RES", response.status(), await response.text().catch(() => ""));
    }
  });
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 240)));
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 700));
  await page.click(".ProseMirror");
  await page.keyboard.type("/视频");
  await new Promise((r) => setTimeout(r, 400));
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 600));
  console.log(
    "video block:",
    await page.evaluate(() => {
      const block = document.querySelector('[data-content-type="video"]');
      return block
        ? { html: block.innerHTML.slice(0, 260), buttons: block.querySelectorAll("button").length }
        : null;
    }),
  );
  const button = await page.$('[data-content-type="video"] .bn-add-file-button');
  console.log("add button:", Boolean(button));
  if (button) {
    const [chooser] = await Promise.all([
      page.waitForFileChooser({ timeout: 5000 }),
      button.click(),
    ]);
    await chooser.accept(["shots/fake-video.mp4"]);
    await new Promise((r) => setTimeout(r, 2000));
    console.log(
      "after upload:",
      await page.evaluate(() => {
        const block = document.querySelector('[data-content-type="video"]');
        return block?.textContent?.slice(0, 120);
      }),
    );
  }
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
}
