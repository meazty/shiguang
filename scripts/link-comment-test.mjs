import puppeteer from "puppeteer-core";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时菜单测试2" }),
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
  await new Promise((r) => setTimeout(r, 700));
  await page.click(".ProseMirror");
  await page.keyboard.type("link me");
  await page.keyboard.down("Shift");
  await page.keyboard.press("Home");
  await page.keyboard.up("Shift");
  await new Promise((r) => setTimeout(r, 400));

  await page.evaluate(() => {
    document.querySelector('.lm-toolbar .lm-tb-btn[title="链接"]')?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
  await page.type(".lm-toolbar-link input", "https://example.com");
  await page.evaluate(() => {
    [...document.querySelectorAll(".lm-toolbar-link button")]
      .find((button) => button.textContent?.includes("应用"))
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 700));
  console.log(
    "link:",
    await page.evaluate(
      () => document.querySelector(".bn-inline-content a")?.getAttribute("href") ?? null,
    ),
  );

  await page.evaluate(() => {
    [...document.querySelectorAll(".lm-toolbar .lm-tb-btn")]
      .find((button) => button.getAttribute("title") === "评论")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 500));
  console.log(
    "comments panel:",
    await page.evaluate(() => document.body.innerText.includes("评论")),
  );
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
}
