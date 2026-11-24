import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";

const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "菜单测试页", parentId: null }),
  })
).json();
const testId = created.page.id;

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));

const row = await page.evaluateHandle((text) => {
  const links = [...document.querySelectorAll("nav a")];
  const match = links.find((a) => a.textContent?.includes(text));
  return match?.parentElement ?? null;
}, "菜单测试页");
const rowEl = row.asElement();
if (!rowEl) {
  console.log("row not found");
} else {
  const box = await rowEl.boundingBox();
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 250));
  const trigger = await rowEl.$('[aria-label="页面更多"]');
  await trigger.click();
  await new Promise((r) => setTimeout(r, 400));

  const labels = await page.evaluate(() =>
    [...document.querySelectorAll(".page-row-menu .lm-popover-label")].map(
      (node) => node.textContent,
    ),
  );
  console.log("menu:", JSON.stringify(labels));
  await page.screenshot({ path: "shots/sidebar-menu.png" });

  /* favorite */
  await page.evaluate(() => {
    [...document.querySelectorAll(".page-row-menu button")].find((b) =>
      b.textContent?.includes("添加到最爱"),
    )?.click();
  });
  await new Promise((r) => setTimeout(r, 900));
  const pinned = await page.evaluate(async (pageId) => {
    const data = await (await fetch(`/api/pages/${pageId}`)).json();
    return data.page.pinned;
  }, testId);
  console.log("pinned:", pinned);

  /* duplicate */
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await (await rowEl.$('[aria-label="页面更多"]')).click();
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => {
    [...document.querySelectorAll(".page-row-menu button")].find((b) =>
      b.textContent?.includes("创建副本"),
    )?.click();
  });
  await new Promise((r) => setTimeout(r, 1200));
  const pages = await (await fetch(`${base}/api/pages`)).json();
  const copy = pages.pages.find((p) => p.title === "菜单测试页 副本");
  console.log("duplicate:", Boolean(copy));

  /* rename */
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 700));
  const row2 = await page.evaluateHandle(() => {
    const links = [...document.querySelectorAll("nav a")];
    const match = links.find((a) => a.textContent?.includes("菜单测试页"));
    return match?.parentElement ?? null;
  });
  const rowEl2 = row2.asElement();
  const box2 = await rowEl2.boundingBox();
  await page.mouse.move(box2.x + 60, box2.y + box2.height / 2);
  await (await rowEl2.$('[aria-label="页面更多"]')).click();
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => {
    [...document.querySelectorAll(".page-row-menu button")].find((b) =>
      b.textContent?.includes("重命名"),
    )?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
  await page.keyboard.type("改名后的页面");
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 900));
  const renamed = await page.evaluate(async (pageId) => {
    const data = await (await fetch(`/api/pages/${pageId}`)).json();
    return data.page.title;
  }, testId);
  console.log("renamed:", renamed);

  /* move dialog */
  await page.mouse.move(box2.x + 60, box2.y + box2.height / 2);
  await (await rowEl2.$('[aria-label="页面更多"]')).click();
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => {
    [...document.querySelectorAll(".page-row-menu button")].find((b) =>
      b.textContent?.includes("移动到"),
    )?.click();
  });
  await new Promise((r) => setTimeout(r, 400));
  console.log(
    "move dialog:",
    await page.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))),
  );
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 200));

  /* trash */
  await page.mouse.move(box2.x + 60, box2.y + box2.height / 2);
  await (await rowEl2.$('[aria-label="页面更多"]')).click();
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => {
    [...document.querySelectorAll(".page-row-menu button")].find((b) =>
      b.textContent?.includes("移至垃圾箱"),
    )?.click();
  });
  await new Promise((r) => setTimeout(r, 900));
  const after = await (await fetch(`${base}/api/pages`)).json();
  console.log("archived:", !after.pages.some((p) => p.id === testId));
}

await browser.close();
for (const p of (await (await fetch(`${base}/api/pages`)).json()).pages) {
  if (p.title === "菜单测试页" || p.title === "菜单测试页 副本" || p.title === "改名后的页面") {
    await fetch(`${base}/api/pages/${p.id}`, { method: "DELETE" });
  }
}
