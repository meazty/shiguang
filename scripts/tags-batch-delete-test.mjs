import puppeteer from "puppeteer-core";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
const expires = Date.now() + 3_600_000;
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v1:${expires}`)
  .digest("hex");
const session = `${expires}.${signature}`;
const headers = { cookie: `sg_session=${session}` };

const workspace = await (
  await fetch("http://localhost:3210/api/workspaces", { headers })
).json();
const ids = [];
for (const [index, tag] of ["测试删除A", "测试删除B"].entries()) {
  const created = await (
    await fetch("http://localhost:3210/api/pages", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        title: `批量删除测试${index + 1}`,
        workspaceId: workspace.activeId,
      }),
    })
  ).json();
  ids.push(created.page.id);
  await fetch(`http://localhost:3210/api/pages/${created.page.id}`, {
    method: "PATCH",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ tags: [tag] }),
  });
}

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setCookie({
  name: "sg_session",
  value: session,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/tags", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  for (const label of ["测试删除A", "测试删除B"]) {
    const row = [...document.querySelectorAll("div.border-b")].find((element) =>
      element.textContent?.includes(`#${label}`),
    );
    row?.querySelector('input[type="checkbox"]')?.click();
  }
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "删除")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent?.trim() === "删除标签")
    ?.click();
});
await new Promise((r) => setTimeout(r, 1500));
console.log(
  await page.evaluate(() => ({
    message: document.body.innerText.match(/已删除[^\n]*|删除失败[^\n]*/)?.[0],
    hasA: document.body.innerText.includes("#测试删除A"),
    hasB: document.body.innerText.includes("#测试删除B"),
  })),
);
await page.screenshot({ path: "shots/tags-batch-delete.png" });
await browser.close();

for (const id of ids) {
  await fetch(`http://localhost:3210/api/pages/${id}`, {
    method: "DELETE",
    headers,
  });
}
