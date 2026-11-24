import puppeteer from "puppeteer-core";
import fs from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
await fs.writeFile("shots/open-file-test.txt", "open me");
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时打开文件测试" }),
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
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));
  await page.click(".ProseMirror");
  await page.keyboard.type("/文件");
  await new Promise((r) => setTimeout(r, 400));
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 500));
  const [chooser] = await Promise.all([
    page.waitForFileChooser(),
    (await page.$(".bn-add-file-button")).click(),
  ]);
  await chooser.accept(["shots/open-file-test.txt"]);
  await new Promise((r) => setTimeout(r, 1500));

  const blockInfo = await page.evaluate(() => {
    const block = document.querySelector('[data-content-type="file"]');
    return {
      id: block?.closest("[data-id]")?.getAttribute("data-id") ?? null,
      text: block?.textContent,
    };
  });
  console.log("block:", JSON.stringify(blockInfo));

  const popupPromise = new Promise((resolve) => {
    page.once("popup", async (popup) => resolve(popup.url()));
  });
  await page.click(".bn-file-block-content-wrapper");
  const url = await Promise.race([
    popupPromise,
    new Promise((resolve) => setTimeout(() => resolve("timeout"), 3000)),
  ]);
  console.log("popup:", url);
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
}
