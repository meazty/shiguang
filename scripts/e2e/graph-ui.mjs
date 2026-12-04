import { mkdirSync } from "node:fs";
import { makeChecker, installOwner, login, req, startServer, tempDb, resolveChrome, sleep } from "./harness.mjs";

mkdirSync("shots", { recursive: true });
const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3295 });
const { base } = server;
try {
  const install = await installOwner(base, {
    username: "e2e",
    password: "E2e-pass-123",
    displayName: "E2E Owner",
  });
  checker.check("安装管理员", install.status === 200, `status=${install.status}`);
  const auth = await login(base, "e2e", "E2e-pass-123");
  checker.check("登录", auth.ok, `status=${auth.status}`);
  const cookie = auth.pair;

  const createPage = async (title) => {
    const response = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    return response.json()?.page;
  };
  const source = await createPage("源页面");
  const target = await createPage("目标页面");
  const isolated = await createPage("孤立页面");
  checker.check(
    "创建图谱测试页面",
    Boolean(source?.id && target?.id && isolated?.id),
    `${source?.id} ${target?.id} ${isolated?.id}`,
  );

  const saved = await req(base, `/api/pages/${source.id}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      doc: [
        {
          id: "graph-link-block",
          type: "paragraph",
          props: { textAlignment: "left" },
          content: [
            {
              type: "pageLink",
              props: { pageId: target.id, title: target.title },
            },
            { type: "text", text: ` [[${target.title}]]`, styles: {} },
          ],
          children: [],
        },
      ],
    }),
  });
  checker.check("保存页面链接", saved.status === 200, `status=${saved.status}`);

  const graphApi = await req(base, "/api/graph", { headers: { cookie } });
  const graphNodes = graphApi.json()?.nodes ?? [];
  const graphEdges = graphApi.json()?.edges ?? [];
  checker.check(
    "图谱接口返回节点与边",
    graphApi.status === 200 &&
      graphNodes.some((node) => node.id === source.id) &&
      graphNodes.some((node) => node.id === target.id) &&
      graphEdges.some(
        (edge) => edge.source === source.id && edge.target === target.id,
      ),
    `nodes=${graphNodes.length} edges=${graphEdges.length}`,
  );

  const chrome = resolveChrome();
  if (!chrome) {
    console.log("SKIP 浏览器：未找到 Chrome");
  } else {
    const puppeteer = (await import("puppeteer-core")).default;
    const browser = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 960 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const value = cookie.slice(cookie.indexOf("=") + 1);
    await page.setCookie({
      name: "sg_session",
      value,
      domain: new URL(base).hostname,
      path: "/",
    });
    await page.goto(`${base}/graph`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForSelector("svg.graph-canvas", { timeout: 20_000 });
    await page.waitForFunction(
      () => document.querySelectorAll(".graph-node").length >= 3,
      { timeout: 20_000 },
    );

    const initial = await page.evaluate(() => ({
      nodes: document.querySelectorAll(".graph-node").length,
      edges: document.querySelectorAll(".graph-edge").length,
      labels: [...document.querySelectorAll(".graph-node-label")].map(
        (label) => label.textContent?.trim() ?? "",
      ),
      sidebarActive:
        document
          .querySelector('a[href="/graph"]')
          ?.getAttribute("aria-current") === "page",
    }));
    checker.check(
      "图谱页渲染节点与连线",
      initial.nodes === 3 &&
        initial.edges === 1 &&
        initial.labels.includes("源页面") &&
        initial.labels.includes("目标页面") &&
        initial.labels.includes("孤立页面"),
      JSON.stringify(initial),
    );
    checker.check("侧栏知识图谱高亮", initial.sidebarActive);
    await page.screenshot({ path: "shots/graph.png" });

    const search = await page.$('input[aria-label="搜索图谱"]');
    await search.type("目标");
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll(".graph-node")].some(
            (node) =>
              node.getAttribute("aria-label") === "源页面" &&
              node.getAttribute("data-dim") === "true",
          ),
        { timeout: 10_000 },
      )
      .then(() => true)
      .catch(() => false)
      .then((ok) => checker.check("搜索命中并淡化无关节点", ok));
    await page.click('button[aria-label="清空搜索"]');
    await page
      .waitForFunction(
        () => document.querySelectorAll('.graph-node[data-dim="true"]').length === 0,
        { timeout: 10_000 },
      )
      .catch(() => undefined);

    await page.evaluate(() => {
      const node = [...document.querySelectorAll(".graph-node")].find(
        (item) => item.getAttribute("aria-label") === "目标页面",
      );
      node?.focus();
    });
    await page.keyboard.press("Enter");
    const panelOk = await page
      .waitForFunction(
        () => {
          const panel = document.querySelector(".graph-panel");
          const text = panel?.textContent ?? "";
          return (
            text.includes("目标页面") &&
            text.includes("1 条关联") &&
            text.includes("来自") &&
            text.includes("源页面") &&
            text.includes("打开页面")
          );
        },
        { timeout: 10_000 },
      )
      .then(() => true)
      .catch(() => false);
    checker.check("点击节点打开关联详情", panelOk);
    await page.screenshot({ path: "shots/graph-detail.png" });

    const hidden = await page.evaluate(() => {
      const toggle = document.querySelector(
        'button[aria-label="显示孤立页面"]',
      );
      toggle?.click();
      return Boolean(toggle);
    });
    checker.check(
      "取消显示孤立页面后节点减少",
      hidden &&
        (await page
          .waitForFunction(
            () =>
              document.querySelectorAll(".graph-node").length === 2 &&
              ![...document.querySelectorAll(".graph-node")].some(
                (node) => node.getAttribute("aria-label") === "孤立页面",
              ),
            { timeout: 10_000 },
          )
          .then(() => true)
          .catch(() => false)),
    );

    checker.check("无前端异常", errors.length === 0, errors.join(" | "));
    await browser.close();
  }
} finally {
  server.stop();
  await sleep(300);
  db.cleanup();
}
process.exit(checker.failed() ? 1 : 0);
