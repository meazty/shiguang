import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

const created = await (
  await fetch(base + "/api/pages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "拖拽测试" }),
  })
).json();

const doc = [
  { id: "d1", type: "paragraph", props: {}, content: [{ type: "text", text: "第一段", styles: {} }], children: [] },
  { id: "d2", type: "paragraph", props: {}, content: [{ type: "text", text: "第二段", styles: {} }], children: [] },
  { id: "d3", type: "paragraph", props: {}, content: [{ type: "text", text: "第三段", styles: {} }], children: [] },
];
await fetch(`${base}/api/pages/${created.page.id}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc }),
});

await page.goto(`${base}/p/${created.page.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1300));

const first = await page.$('[data-id="d1"]');
const fb = await first.boundingBox();
await page.mouse.move(fb.x + 60, fb.y + 8);
await new Promise((r) => setTimeout(r, 400));

const gripBox = await page.evaluate(() => {
  const grip = document.querySelectorAll(".lm-handle-btn")[1];
  const rect = grip?.getBoundingClientRect();
  return rect ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height } : null;
});
console.log("grip:", JSON.stringify(gripBox));

const third = await page.$('[data-id="d3"]');
const tb = await third.boundingBox();

if (gripBox) {
  await page.mouse.move(gripBox.x + gripBox.w / 2, gripBox.y + gripBox.h / 2);
  await page.mouse.down();
  await page.mouse.move(gripBox.x + 4, gripBox.y + 30, { steps: 5 });
  await page.mouse.move(tb.x + 120, tb.y + tb.height - 2, { steps: 12 });
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({ path: "shots/drag.png" });
  await page.mouse.up();
}

await new Promise((r) => setTimeout(r, 1600));
const saved = await (await fetch(`${base}/api/pages/${created.page.id}/doc`)).json();
const text = saved.doc ?? "";
console.log(
  text.indexOf("第一段") > text.indexOf("第三段")
    ? "PASS 第一段已移动到第三段之后"
    : `FAIL 顺序未变化: ${["第一段", "第二段", "第三段"].filter((t) => text.includes(t)).join(" / ")}`,
);

await fetch(`${base}/api/pages/${created.page.id}`, { method: "DELETE" });
await browser.close();
