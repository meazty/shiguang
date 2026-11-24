import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const tokens = {
  cover: "63632635b5ed48bd",
  doc: "90e8d246125d4402",
};

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});

for (const [name, token] of Object.entries(tokens)) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
  page.on("pageerror", (error) => console.log(name, "PAGEERROR", error.message.slice(0, 160)));
  await page.goto(`${base}/s/${token}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 1200));

  const info = await page.evaluate(() => {
    const cover = Array.from(document.querySelectorAll("div")).find((node) =>
      node.className.toString().includes("h-[180px]"),
    );
    const icons = document.querySelectorAll(".lumen-editor code").length;
    const gutters = document.querySelectorAll(".lm-code-gutter").length;
    const langs = [...document.querySelectorAll(".lm-code-lang")].map((e) => e.textContent);
    const title = document.querySelector("h1");
    return {
      cover: cover
        ? {
            height: Math.round(cover.getBoundingClientRect().height),
            position: getComputedStyle(cover).backgroundPosition,
          }
        : null,
      iconRadius: icons,
      codeGutters: gutters,
      languages: langs,
      titleSize: title ? getComputedStyle(title).fontSize : null,
      width: Math.round(document.querySelector(".lumen-editor").getBoundingClientRect().width),
    };
  });
  console.log(name, JSON.stringify(info));
  await page.screenshot({ path: `shots/share-${name}.png`, fullPage: false });
  await page.close();
}

await browser.close();
