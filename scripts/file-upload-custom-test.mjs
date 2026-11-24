import puppeteer from "puppeteer-core";
import fs from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
await fs.writeFile("shots/file-upload-test.txt", "file upload works");
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时文件上传测试" }),
  })
).json();
const id = created.page.id;
console.log("temp page:", id);

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 200)));
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));

  await page.click(".ProseMirror");
  await page.keyboard.type("/文件");
  await new Promise((r) => setTimeout(r, 500));
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 700));
  console.log(
    "file block inserted:",
    await page.evaluate(() => Boolean(document.querySelector('[data-content-type="file"]'))),
  );

  const button = await page.$(".bn-add-file-button");
  if (!button) throw new Error("add-file button missing");
  const [chooser] = await Promise.all([
    page.waitForFileChooser({ timeout: 5000 }),
    button.click(),
  ]);
  await chooser.accept(["shots/file-upload-test.txt"]);
  await new Promise((r) => setTimeout(r, 1800));
  console.log(
    "after upload:",
    JSON.stringify(
      await page.evaluate(() => {
        const block = document.querySelector('[data-content-type="file"]');
        return {
          text: block?.textContent?.slice(0, 120),
          href: block?.querySelector("a")?.getAttribute("href") ?? null,
        };
      }),
    ),
  );
  await page.screenshot({ path: "shots/file-upload-success.png" });
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
  console.log("cleaned");
}
