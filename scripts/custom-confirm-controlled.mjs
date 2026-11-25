import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const ids = [];
for (const title of ["临时清理测试 A", "临时清理测试 B"]) {
  const created = await (
    await fetch(`${base}/api/pages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, workspaceId: workspaces.activeId }),
    })
  ).json();
  ids.push(created.page.id);
}
console.log("created", ids.length);

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 350));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "页面回收")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "移入回收站")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "confirm:",
  await page.evaluate(() => ({
    titles: [...document.querySelectorAll('[role="dialog"] h2')].map(
      (node) => node.textContent,
    ),
    description: [...document.querySelectorAll('[role="dialog"] p')]
      .map((node) => node.textContent)
      .find((text) => text?.includes("空白页面")),
  })),
);
await page.screenshot({ path: "shots/custom-confirm.png" });
await page.evaluate(() => {
  const dialogs = [...document.querySelectorAll('[role="dialog"]')];
  const dialog = dialogs.at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent === "取消")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
const afterCancel = await (await fetch(`${base}/api/pages/cleanup`)).json();
console.log("after cancel:", afterCancel.count);

await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "移入回收站")
    ?.click();
});
await new Promise((r) => setTimeout(r, 350));
await page.evaluate(() => {
  const dialogs = [...document.querySelectorAll('[role="dialog"]')];
  const dialog = dialogs.at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent === "移入回收站")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
const afterConfirm = await (await fetch(`${base}/api/pages/cleanup`)).json();
console.log("after confirm:", afterConfirm.count);

for (const id of ids) {
  await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
}
await browser.close();
