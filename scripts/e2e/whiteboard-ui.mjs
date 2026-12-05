// G5 画板 UI 回归：历史版本画板预览、同页多画板懒加载、触摸手势 CSS 与双指捏合。
import { mkdirSync } from "node:fs";
import {
  makeChecker,
  installOwner,
  login,
  req,
  startServer,
  tempDb,
  resolveChrome,
  sleep,
} from "./harness.mjs";

async function pinch(client, cx, cy) {
  const point = (id, x, y) => ({ id, x, y, radiusX: 1, radiusY: 1, force: 1 });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point(1, cx - 28, cy), point(2, cx + 28, cy)],
  });
  for (let step = 1; step <= 6; step += 1) {
    const spread = 28 + step * 16;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [point(1, cx - spread, cy), point(2, cx + spread, cy)],
    });
    await sleep(30);
  }
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

mkdirSync("shots", { recursive: true });
const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3299 });
const { base } = server;

function boardScene(id, color) {
  return JSON.stringify({
    elements: [
      {
        id,
        type: "rectangle",
        x: 40,
        y: 40,
        width: 160,
        height: 90,
        angle: 0,
        strokeColor: "#1e1e1e",
        backgroundColor: color,
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        roundness: { type: 3 },
        seed: 1,
        version: 1,
        versionNonce: 1,
        isDeleted: false,
        boundElements: [],
        updated: 1,
        link: null,
        locked: false,
      },
    ],
    appState: { viewBackgroundColor: "#ffffff", scrollX: 0, scrollY: 0, zoom: { value: 1 } },
    files: {},
    assets: {},
  });
}

function paragraph(id, text) {
  return {
    id,
    type: "paragraph",
    props: { textAlignment: "left" },
    content: text ? [{ type: "text", text, styles: {} }] : [],
    children: [],
  };
}

function board(id, scene) {
  return {
    id,
    type: "whiteboard",
    props: { scene, height: 300, width: 600 },
    content: [],
    children: [],
  };
}

try {
  const install = await installOwner(base, {
    username: "wbe2e",
    password: "Wb-e2e-pass-123",
    displayName: "Whiteboard E2E",
  });
  checker.check("安装管理员", install.status === 200, `status=${install.status}`);
  const auth = await login(base, "wbe2e", "Wb-e2e-pass-123");
  checker.check("登录", auth.ok, `status=${auth.status}`);
  const cookie = auth.pair;

  const created = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title: "画板回归页" }),
  });
  const pageId = created.json()?.page?.id;
  checker.check("创建画板页面", created.status === 201, `id=${pageId}`);

  const spacer = Array.from({ length: 60 }, (_, index) =>
    paragraph(`spacer-${index}`, `间隔段落 ${index + 1}`),
  );
  const doc = [
    board("board-top", boardScene("rect-top", "#a5d8ff")),
    ...spacer,
    board("board-bottom", boardScene("rect-bottom", "#ffd8a8")),
  ];
  const saved = await req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc }),
  });
  checker.check("保存双画板文档", saved.status === 200, `status=${saved.status}`);

  const snapshot = await req(base, `/api/pages/${pageId}/versions`, {
    method: "POST",
    headers: { cookie },
  });
  checker.check(
    "生成历史版本",
    snapshot.status === 201 && Boolean(snapshot.json()?.version?.id),
    `status=${snapshot.status}`,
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
    await page.goto(`${base}/p/${pageId}`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForSelector(".lm-whiteboard", { timeout: 30_000 });
    await page.waitForFunction(
      () => document.querySelectorAll(".lm-whiteboard .excalidraw").length >= 1,
      { timeout: 30_000 },
    );

    const initial = await page.evaluate(() => ({
      boards: document.querySelectorAll(".lm-whiteboard").length,
      mounted: document.querySelectorAll(".lm-whiteboard .excalidraw").length,
      touchAction: getComputedStyle(
        document.querySelector(".lm-whiteboard .excalidraw"),
      ).touchAction,
    }));
    checker.check(
      "双画板容器均渲染，仅可见画板挂载 Excalidraw",
      initial.boards === 2 && initial.mounted === 1,
      `boards=${initial.boards} mounted=${initial.mounted}`,
    );
    checker.check(
      "画板禁用页面级触摸缩放",
      initial.touchAction === "none",
      `touch-action=${initial.touchAction}`,
    );

    await page.evaluate(() => {
      document.querySelectorAll(".lm-whiteboard")[1]?.scrollIntoView({
        block: "center",
      });
    });
    await page.waitForFunction(
      () => document.querySelectorAll(".lm-whiteboard .excalidraw").length >= 2,
      { timeout: 30_000 },
    );
    checker.check(
      "滚动到第二个画板后按需挂载",
      true,
      "mounted=2",
    );

    // 双指捏合：CDP 触摸事件驱动真实手势，确认画板自身缩放且页面视口不变。
    await page.setViewport({
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    await page.goto(`${base}/p/${pageId}`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForSelector(".lm-whiteboard .excalidraw", { timeout: 30_000 });
    await page.evaluate(() => {
      document.querySelector(".lm-whiteboard")?.scrollIntoView({ block: "center" });
    });
    await sleep(300);
    // 触摸设备上 Excalidraw 不渲染缩放百分比控件，改读组件树的 zoom 状态。
    const readZoom = () => {
      const node = document.querySelector(".lm-whiteboard .excalidraw");
      const key = node
        ? Object.keys(node).find((name) => name.startsWith("__reactFiber$"))
        : null;
      let fiber = key ? node[key] : null;
      while (fiber) {
        const state = fiber.stateNode?.state;
        if (state?.zoom && typeof state.zoom.value === "number") {
          return Math.round(state.zoom.value * 100);
        }
        fiber = fiber.return;
      }
      const text =
        document.querySelector(".lm-whiteboard .reset-zoom-button")
          ?.textContent ?? "";
      const match = /(\d+(?:\.\d+)?)\s*%/.exec(text);
      return match ? Number(match[1]) : NaN;
    };
    const readViewport = () => ({
      width: window.innerWidth,
      scale: window.visualViewport?.scale ?? 1,
    });
    const zoomBefore = await page.evaluate(readZoom);
    const viewportBefore = await page.evaluate(readViewport);
    const box = await page.evaluate(() => {
      const rect = document
        .querySelector(".lm-whiteboard canvas")
        ?.getBoundingClientRect();
      return rect
        ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        : null;
    });
    checker.check(
      "触摸视口渲染画板",
      Boolean(box) && box.width > 0 && box.height > 0,
      box ? `canvas=${Math.round(box.width)}x${Math.round(box.height)}` : "无 canvas",
    );
    if (box) {
      const client = await page.createCDPSession();
      await pinch(client, box.x + box.width / 2, box.y + box.height / 2);
      await client.detach();
      await sleep(400);
    }
    const zoomAfter = await page.evaluate(readZoom);
    checker.check(
      "双指捏合放大画板",
      Number.isFinite(zoomBefore) &&
        Number.isFinite(zoomAfter) &&
        zoomAfter > zoomBefore,
      `zoom=${zoomBefore}% → ${zoomAfter}%`,
    );
    const viewportAfter = await page.evaluate(readViewport);
    checker.check(
      "捏合不缩放页面视口",
      viewportAfter.scale === 1 &&
        viewportAfter.width === viewportBefore.width,
      `scale=${viewportAfter.scale} width=${viewportAfter.width}`,
    );

    // 恢复桌面视口，继续历史版本预览检查。
    await page.setViewport({ width: 1366, height: 960 });
    await page.goto(`${base}/p/${pageId}`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForSelector(".lm-whiteboard .excalidraw", { timeout: 30_000 });

    await page.click('button[title="历史版本"]');
    await page.waitForSelector('[role="dialog"][aria-label="历史版本"]', {
      timeout: 20_000,
    });
    await page.waitForSelector(
      '[role="dialog"][aria-label="历史版本"] .lm-whiteboard .excalidraw',
      { timeout: 30_000 },
    );
    const preview = await page.evaluate(() => {
      const dialog = document.querySelector(
        '[role="dialog"][aria-label="历史版本"]',
      );
      return {
        boards: dialog?.querySelectorAll(".lm-whiteboard").length ?? 0,
        canvases: dialog?.querySelectorAll(".lm-whiteboard canvas").length ?? 0,
      };
    });
    checker.check(
      "历史版本预览渲染画板",
      preview.boards === 2 && preview.canvases >= 1,
      `boards=${preview.boards} canvases=${preview.canvases}`,
    );

    await page.screenshot({ path: "shots/whiteboard-history.png" });
    checker.check(
      "页面无运行时错误",
      errors.length === 0,
      errors.slice(0, 2).join(" | "),
    );
    await browser.close();
  }
} finally {
  server.stop();
  db.cleanup();
}

process.exitCode = checker.summary() ? 1 : 0;
