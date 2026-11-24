import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";

for (const path of ["/manifest.webmanifest", "/sw.js", "/icons/icon-192.png"]) {
  const response = await fetch(base + path);
  console.log(path, response.status, response.headers.get("content-type"));
}

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 120)));

const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((item) => item.title.includes("安放")) ?? pages.pages[0];
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 1200));

const layout = await page.evaluate(() => {
  const header = document.querySelector("header");
  const title = document.querySelector(".page-title");
  return {
    sidebarVisible: Boolean(
      document.querySelector("aside")?.getBoundingClientRect().width,
    ),
    topBar: document.querySelector("main")?.firstElementChild?.textContent?.slice(0, 20),
    headerWidth: header ? Math.round(header.getBoundingClientRect().width) : null,
    titleSize: title ? getComputedStyle(title).fontSize : null,
    viewport: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  };
});
console.log(JSON.stringify(layout));
await page.screenshot({ path: "shots/mobile-page.png" });

/* open the drawer */
await page.click('[aria-label="打开导航"]');
await new Promise((resolve) => setTimeout(resolve, 500));
await page.screenshot({ path: "shots/mobile-nav.png" });
await browser.close();
