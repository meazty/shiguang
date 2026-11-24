import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pages = await (await fetch(`${base}/api/pages`)).json();
const plain = pages.pages.find((p) => p.title === "哈哈") ?? pages.pages[0];
const covered = pages.pages.find((p) => p.id === "c192b37a-beda-4ab1-94ae-6739ef810291");

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});

for (const [name, target] of [
  ["plain", plain],
  ["cover", covered],
]) {
  if (!target) continue;
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  page.on("pageerror", (error) => console.log(name, "PAGEERROR", error.message.slice(0, 120)));
  await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 900));

  const title = await page.$(".page-title");
  const titleBox = await title.boundingBox();
  await page.mouse.move(titleBox.x + 40, titleBox.y + 10);
  await new Promise((r) => setTimeout(r, 350));

  const info = await page.evaluate(() => {
    const head = document.querySelector(".group\\/head");
    const actions = head?.querySelector("div.h-7");
    const iconBox = document.querySelector(".group\\/icon");
    const iconButton = iconBox?.querySelector("button");
    return {
      opacity: actions ? getComputedStyle(actions).opacity : null,
      labels: actions
        ? [...actions.querySelectorAll("button")].map((b) => b.textContent.trim())
        : [],
      icon: iconButton
        ? {
            width: Math.round(iconButton.getBoundingClientRect().width),
            height: Math.round(iconButton.getBoundingClientRect().height),
            fontSize: getComputedStyle(iconButton).fontSize,
          }
        : null,
    };
  });

  /* move pointer onto the actions row itself */
  const rowBox = await page.evaluate(() => {
    const head = document.querySelector(".group\\/head");
    const row = head?.querySelector("div.h-7");
    const r = row.getBoundingClientRect();
    return { x: r.x + 20, y: r.y + r.height / 2 };
  });
  await page.mouse.move(rowBox.x, rowBox.y);
  await new Promise((r) => setTimeout(r, 250));
  const rowHover = await page.evaluate(() => {
    const head = document.querySelector(".group\\/head");
    return getComputedStyle(head.querySelector("div.h-7")).opacity;
  });

  console.log(name, JSON.stringify({ ...info, rowHoverOpacity: rowHover }));
  await page.screenshot({ path: `shots/header-final-${name}.png` });
  await page.close();
}

await browser.close();
