import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});

for (const height of [900, 800, 700]) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height, deviceScaleFactor: 1 });
  await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 500));
  await page.evaluate(() => {
    document.querySelector('button[title="设置"]')?.click();
  });
  await new Promise((r) => setTimeout(r, 400));
  console.log(
    height,
    JSON.stringify(
      await page.evaluate(() => {
        const nav = document.querySelector('[role="dialog"] nav');
        const modal = document.querySelector('.surface[role="dialog"]');
        return {
          modal: modal ? Math.round(modal.getBoundingClientRect().height) : null,
          client: nav?.clientHeight,
          scroll: nav?.scrollHeight,
          overflow: nav ? nav.scrollHeight - nav.clientHeight : null,
        };
      }),
    ),
  );
  if (height === 900) {
    await page.screenshot({ path: "shots/settings-height-720.png" });
  }
  await page.close();
}
await browser.close();
