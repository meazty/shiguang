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
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "偏好")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "accent buttons:",
  await page.evaluate(() =>
    [...document.querySelectorAll('[aria-label^="强调色"]')].map((node) =>
      node.getAttribute("aria-label"),
    ),
  ),
);
await page.evaluate(() => {
  document.querySelector('[aria-label="强调色 moss"]')?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const selects = [...document.querySelectorAll('[role="dialog"] select')];
  const paper = selects.find((select) =>
    [...select.options].some((option) => option.value === "warm"),
  );
  if (paper) {
    paper.value = "warm";
    paper.dispatchEvent(new Event("change", { bubbles: true }));
  }
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => ({
    accent: document.documentElement.dataset.accent,
    paper: document.documentElement.dataset.paper,
    accentColor: getComputedStyle(document.documentElement).getPropertyValue("--lm-accent"),
    bg: getComputedStyle(document.documentElement).getPropertyValue("--lm-bg"),
  })),
);
await page.screenshot({ path: "shots/theme-accent.png" });
await browser.close();
