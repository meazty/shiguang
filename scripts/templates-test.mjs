import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("main button")]
    .find((button) => button.textContent?.includes("新建页面"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "templates:",
  await page.evaluate(() =>
    [...document.querySelectorAll('[role="dialog"] button')].map((node) =>
      node.textContent?.trim(),
    ),
  ),
);
await page.screenshot({ path: "shots/page-templates.png" });
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((button) => button.textContent?.includes("会议记录"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 1500));
console.log(
  "created:",
  await page.evaluate(() => ({
    url: location.pathname,
    title: document.querySelector(".page-title")?.value,
    headings: [...document.querySelectorAll(".bn-inline-content")]
      .map((node) => node.textContent)
      .filter(Boolean)
      .slice(0, 8),
  })),
);
await page.screenshot({ path: "shots/template-meeting.png" });
const pageId = await page.evaluate(() => location.pathname.split("/").pop());
await browser.close();
if (pageId) {
  const doc = await (await fetch(`http://localhost:3210/api/pages/${pageId}/doc`)).json();
  console.log("doc", JSON.stringify(doc).slice(0, 500));
  await fetch(`http://localhost:3210/api/pages/${pageId}`, {
    method: "DELETE",
  });
}
