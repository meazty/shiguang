import puppeteer from "puppeteer-core";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const base = process.env.BASE_URL ?? "http://localhost:3210";

const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时图片测试" }),
  })
).json();
const id = created.page?.id ?? created.id;
console.log("temp page:", id);

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));
  await page.click(".ProseMirror");
  await page.keyboard.type("/");
  await new Promise((r) => setTimeout(r, 500));
  const target = await page.evaluateHandle(() =>
    [...document.querySelectorAll(".lm-menu [role='option']")].find((el) =>
      el.textContent?.includes("粘贴、拖入"),
    ),
  );
  const element = target.asElement();
  console.log("menu target:", Boolean(element));
  if (element) {
    const rect = await element.boundingBox();
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  }
  await new Promise((r) => setTimeout(r, 900));
  const dialog = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    return {
      tabs: [...d.querySelectorAll("button")]
        .map((b) => b.textContent.trim())
        .filter((t) => ["上传", "图库"].includes(t)),
      thumbs: d.querySelectorAll(".grid button").length,
    };
  });
  console.log("image dialog:", JSON.stringify(dialog));
  await page.screenshot({ path: "shots/image-picker.png" });
} finally {
  await browser.close();
  const dbPath = path.join(
    process.env.LOCALAPPDATA ?? "",
    "Shiguang",
    "shiguang.db",
  );
  const db = new DatabaseSync(dbPath);
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
  console.log("temp page deleted");
}
