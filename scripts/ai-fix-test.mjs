import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const put = await fetch(`${base}/api/ai/config`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    enabled: true,
    baseUrl: "http://127.0.0.1:3299/v1",
    model: "deepseek-chat",
    apiKey: "test-key",
  }),
});
console.log("config:", put.status, await put.text());
const models = await fetch(`${base}/api/ai/models`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    baseUrl: "http://127.0.0.1:3299/v1",
    apiKey: "test-key",
  }),
});
console.log("models:", models.status, await models.text());
const test = await fetch(`${base}/api/ai/test`, { method: "POST" });
console.log("test:", test.status, await test.text());

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "AI")
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
console.log(
  "switch:",
  await page.evaluate(() => {
    const toggle = document.querySelector('[role="dialog"] [role="switch"]');
    if (!toggle) return null;
    const s = getComputedStyle(toggle);
    const knob = toggle.querySelector("span");
    return {
      checked: toggle.getAttribute("aria-checked"),
      width: s.width,
      knob: knob ? getComputedStyle(knob).transform : null,
    };
  }),
);
console.log(
  "model options:",
  await page.evaluate(() =>
    [...document.querySelectorAll('[role="dialog"] select option')].map(
      (option) => option.textContent,
    ),
  ),
);
await page.screenshot({ path: "shots/ai-settings-fixed.png" });
await browser.close();
await fetch(`${base}/api/ai/config`, { method: "DELETE" });
