import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "回顾勾选测试",
      workspaceId: workspaces.activeId,
    }),
  })
).json();
const pageId = created.page.id;
const doc = [
  {
    id: crypto.randomUUID(),
    type: "paragraph",
    props: {},
    content: [{ type: "text", text: "测试页面", styles: {} }],
    children: [],
  },
  {
    id: crypto.randomUUID(),
    type: "checkListItem",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      checked: false,
    },
    content: [{ type: "text", text: "交互测试待办", styles: {} }],
    children: [],
  },
];
await fetch(`${base}/api/pages/${pageId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc }),
});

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
const clicked = await page.evaluate(() => {
  const link = [...document.querySelectorAll("a")].find((anchor) =>
    anchor.textContent?.includes("交互测试待办"),
  );
  const row = link?.closest("div");
  const checkbox = row?.querySelector(".lm-review-checkbox");
  if (!checkbox) return false;
  checkbox.click();
  return true;
});
console.log("clicked:", clicked);
await new Promise((r) => setTimeout(r, 200));
await page.screenshot({ path: "shots/review-checkbox-checked.png" });
await new Promise((r) => setTimeout(r, 900));

const updated = await (await fetch(`${base}/api/pages/${pageId}/doc`)).json();
console.log(
  "checked:",
  JSON.parse(updated.doc)
    .filter((block) => block.type === "checkListItem")
    .map((block) => block.props.checked),
);
console.log(
  "still on page after refresh:",
  await page.evaluate(() => document.body.innerText.includes("交互测试待办")),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
