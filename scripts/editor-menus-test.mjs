import puppeteer from "puppeteer-core";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时菜单测试" }),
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
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 200)));
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));
  await page.click(".ProseMirror");
  await page.keyboard.type("hello world");
  await page.keyboard.down("Shift");
  await page.keyboard.press("Home");
  await page.keyboard.up("Shift");
  await new Promise((r) => setTimeout(r, 500));

  console.log(
    "toolbar:",
    JSON.stringify(
      await page.evaluate(() => ({
        visible: Boolean(document.querySelector(".lm-toolbar")),
        labels: [...document.querySelectorAll(".lm-toolbar .lm-tb-btn")].map((b) =>
          b.getAttribute("title"),
        ),
      })),
    ),
  );

  await page.evaluate(() => {
    document.querySelector('.lm-toolbar .lm-tb-btn[title="文字与背景颜色"]')?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
  console.log(
    "palette:",
    await page.evaluate(() => Boolean(document.querySelector(".lm-toolbar-palette"))),
  );
  await page.evaluate(() => {
    const grid = document
      .querySelector(".lm-toolbar-palette")
      ?.querySelectorAll(".lm-table-swatches")[0];
    [...(grid?.querySelectorAll("button") ?? [])].find((b) => b.title === "橙色")?.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  console.log(
    "colored text:",
    await page.evaluate(() => {
      const span = [...document.querySelectorAll(".bn-inline-content span")].find(
        (el) => el.textContent?.includes("hello"),
      );
      return span ? getComputedStyle(span).color : null;
    }),
  );

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".lm-toolbar .lm-tb-text")][0];
    btn?.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  console.log(
    "after clear:",
    await page.evaluate(() => {
      const span = [...document.querySelectorAll(".bn-inline-content span")].find(
        (el) => el.textContent?.includes("hello"),
      );
      return span ? getComputedStyle(span).color : document.querySelector(".bn-inline-content")?.innerHTML;
    }),
  );

  /* block handle menu */
  const block = await page.$(".bn-block-outer");
  const box = await block.boundingBox();
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 300));
  const handleButtons = await page.$$(".lm-handle-btn");
  await handleButtons[1].click();
  await new Promise((r) => setTimeout(r, 300));
  console.log(
    "block menu:",
    JSON.stringify(
      await page.evaluate(() => ({
        items: [...document.querySelectorAll(".lm-block-menu button")].map((b) =>
          b.textContent?.trim(),
        ),
      })),
    ),
  );
  await page.screenshot({ path: "shots/editor-menus.png" });
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
}
