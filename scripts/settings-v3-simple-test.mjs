import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1100 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));

async function clickNav(label) {
  const ok = await page.evaluate((value) => {
    const button = [...document.querySelectorAll("nav button")].find((b) =>
      b.textContent?.includes(value),
    );
    button?.click();
    return Boolean(button);
  }, label);
  await new Promise((r) => setTimeout(r, 400));
  return { ok, heading: await page.evaluate(() => document.querySelector("h1")?.textContent) };
}

console.log("workspace:", JSON.stringify(await clickNav("通用")));
console.log("backup:", JSON.stringify(await clickNav("备份")));
console.log(
  "backup text:",
  await page.evaluate(() => ({
    import: document.body.innerText.includes("Markdown 文件"),
    backup: document.body.innerText.includes("自动备份"),
  })),
);
console.log("profile:", JSON.stringify(await clickNav("账户")));
const nameInput = await page.$('input.lm-field');
if (nameInput) {
  await nameInput.click({ clickCount: 3 });
  await page.keyboard.type("测试号");
  await new Promise((r) => setTimeout(r, 500));
}
console.log(
  "name shown:",
  await page.evaluate(() => document.body.innerText.includes("测试号")),
);
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.accountName = "本地账户";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await browser.close();
