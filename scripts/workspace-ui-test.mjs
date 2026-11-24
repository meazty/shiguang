import puppeteer from "puppeteer-core";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/workspaces`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "写作", description: "长文与草稿", icon: "✍️" }),
  })
).json();
const workspace = created.workspace;
console.log("workspace:", workspace?.id, workspace?.name);

const page = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "写作空间里的页面", workspaceId: workspace.id }),
  })
).json();
console.log("page:", page.page?.id, page.page?.workspaceId);

const scoped = await (
  await fetch(`${base}/api/pages?workspaceId=${workspace.id}`)
).json();
console.log("scoped pages:", scoped.pages.length);

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
  await tab.goto(`${base}/`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 900));
  await tab.evaluate(() => {
    const button = [...document.querySelectorAll("aside button")].find((b) =>
      b.textContent?.includes("拾光"),
    );
    button?.click();
  });
  await new Promise((r) => setTimeout(r, 400));
  console.log(
    "workspace menu:",
    JSON.stringify(
      await tab.evaluate(() =>
        [...document.querySelectorAll(".lm-popover-item")].map((n) =>
          n.textContent?.trim(),
        ),
      ),
    ),
  );
  await tab.evaluate(() => {
    [...document.querySelectorAll(".lm-popover-item")]
      .find((n) => n.textContent?.includes("写作"))
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 700));
  console.log(
    "sidebar after switch:",
    await tab.evaluate(() => document.body.innerText.includes("写作空间里的页面")),
  );
  await tab.screenshot({ path: "shots/workspace-switch.png" });

  await tab.evaluate(() => {
    document.querySelector('button[title="设置"]')?.click();
  });
  await new Promise((r) => setTimeout(r, 500));
  await tab.evaluate(() => {
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent.trim() === "工作空间")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await tab.screenshot({ path: "shots/settings-workspace.png" });
} finally {
  await browser.close();
  const dbPath = path.join(process.env.LOCALAPPDATA ?? "", "Shiguang", "shiguang.db");
  const db = new DatabaseSync(dbPath);
  db.prepare("DELETE FROM pages WHERE id = ?").run(page.page.id);
  db.prepare("DELETE FROM workspaces WHERE id = ?").run(workspace.id);
  db.close();
  console.log("cleaned");
}
