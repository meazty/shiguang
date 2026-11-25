import puppeteer from "puppeteer-core";
import fs from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
await fs.writeFile("shots/large-video.mp4", Buffer.alloc(12 * 1024 * 1024, 2));
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时大视频测试" }),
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
  await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  page.on("response", async (response) => {
    if (response.url().includes("/api/upload")) {
      console.log("UPLOAD", response.status());
    }
  });
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 700));
  await page.click(".ProseMirror");
  await page.keyboard.type("/视频");
  await new Promise((r) => setTimeout(r, 400));
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 600));
  const button = await page.$('[data-content-type="video"] .bn-add-file-button');
  const [chooser] = await Promise.all([
    page.waitForFileChooser(),
    button.click(),
  ]);
  await chooser.accept(["shots/large-video.mp4"]);
  await new Promise((r) => setTimeout(r, 20000));
  console.log(
    "video block:",
    JSON.stringify(
      await page.evaluate(() => {
        const block = document.querySelector('[data-content-type="video"]');
        const media = block?.querySelector("video");
        return {
          text: block?.textContent?.slice(0, 80),
          src: media?.getAttribute("src") ?? null,
          radius: block
            ? getComputedStyle(block.querySelector(".bn-add-file-button") ?? block)
                .borderRadius
            : null,
        };
      }),
    ),
  );
  await page.screenshot({ path: "shots/video-block-upload.png" });
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
}
