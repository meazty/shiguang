import puppeteer from "puppeteer-core";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "临时表格颜色测试" }),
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
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));
  await page.click(".ProseMirror");
  await page.keyboard.type("/表格");
  await new Promise((r) => setTimeout(r, 400));
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 700));

  const cell = await page.$("td .bn-inline-content, td p");
  await cell.click();
  await page.keyboard.type("单元格");
  await new Promise((r) => setTimeout(r, 300));
  await cell.click();
  await new Promise((r) => setTimeout(r, 400));

  console.log(
    "toolbar:",
    await page.evaluate(() => Boolean(document.querySelector(".lm-table-tools"))),
  );
  await page.evaluate(() => {
    [...document.querySelectorAll(".lm-table-tool")]
      .find((b) => b.textContent.trim() === "颜色")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
  console.log(
    "palette:",
    await page.evaluate(() => Boolean(document.querySelector(".lm-table-palette"))),
  );

  await page.evaluate(() => {
    const palette = document.querySelector(".lm-table-palette");
    const textGrid = palette?.querySelectorAll(".lm-table-swatches")[0];
    [...(textGrid?.querySelectorAll("button") ?? [])]
      .find((b) => b.title === "橙色")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 500));
  console.log(
    "text color:",
    await page.evaluate(() => {
      const cell = document.querySelector("td");
      return cell ? getComputedStyle(cell).color : null;
    }),
  );

  await page.evaluate(() => {
    [...document.querySelectorAll(".lm-table-tool")]
      .find((b) => b.textContent.trim() === "颜色")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 250));
  await page.evaluate(() => {
    const palette = document.querySelector(".lm-table-palette");
    const bgGrid = palette?.querySelectorAll(".lm-table-swatches")[1];
    [...(bgGrid?.querySelectorAll("button") ?? [])]
      .find((b) => b.title === "紫色")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 500));
  console.log(
    "background:",
    await page.evaluate(() => {
      const cell = document.querySelector("td");
      return cell ? getComputedStyle(cell).backgroundColor : null;
    }),
  );
  await page.screenshot({ path: "shots/table-colors.png" });

  await page.evaluate(() => {
    [...document.querySelectorAll(".lm-table-tool")]
      .find((b) => b.textContent.trim() === "清除内容")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 400));
  console.log(
    "cleared:",
    await page.evaluate(() => document.querySelector("td")?.textContent?.trim()),
  );
} finally {
  await browser.close();
  const db = new DatabaseSync(
    path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db"),
  );
  db.prepare("DELETE FROM pages WHERE id = ?").run(id);
  db.close();
  console.log("cleaned");
}
