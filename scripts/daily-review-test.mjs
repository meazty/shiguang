import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
for (const item of (await (await fetch(`${base}/api/notifications`)).json()).items) {
  await fetch(`${base}/api/notifications/${item.id}`, { method: "DELETE" });
}
const due = await fetch(`${base}/api/review/due`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    enabled: true,
    time: "00:00",
    includeTodos: true,
    includeRandom: true,
  }),
});
console.log("due:", due.status, await due.text());
const list = await (await fetch(`${base}/api/notifications`)).json();
console.log(
  "notification:",
  list.items.map((item) => ({ title: item.title, url: item.url })),
);

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/review`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: "shots/daily-review.png" });
console.log(
  "page:",
  await page.evaluate(() => document.body.innerText.slice(0, 300)),
);
await browser.close();

for (const item of list.items) {
  await fetch(`${base}/api/notifications/${item.id}`, { method: "DELETE" });
}
