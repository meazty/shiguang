import { mkdirSync } from "node:fs";
import { makeChecker, installOwner, login, req, startServer, tempDb, resolveChrome, sleep } from "./harness.mjs";

mkdirSync("shots", { recursive: true });
const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3297 });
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

  const pageRes = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title: "数据库视图 UI" }),
  });
  const pageId = pageRes.json()?.page?.id;
  checker.check("创建页面", Boolean(pageId), `status=${pageRes.status}`);

  const tableRes = await req(base, "/api/databases", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ pageId, title: "视图演示" }),
  });
  const databaseId = tableRes.json()?.database?.id;
  checker.check("创建数据表", Boolean(databaseId), `status=${tableRes.status}`);

  const createProp = (name, type, options = {}) =>
    req(base, `/api/databases/${databaseId}/properties`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ name, type, options }),
    });
  const statusProp = await createProp("状态", "select", {
    choices: ["待办", "完成"],
  });
  const priorityProp = await createProp("优先级", "select", {
    choices: ["高", "低"],
  });
  const dateProp = await createProp("日期", "date");
  const dueProp = await createProp("截止日期", "date");
  const statusId = statusProp.json()?.property?.id;
  const priorityId = priorityProp.json()?.property?.id;
  const dateId = dateProp.json()?.property?.id;
  const dueId = dueProp.json()?.property?.id;
  checker.check(
    "创建属性",
    Boolean(statusId && priorityId && dateId && dueId),
    `status=${statusProp.status}`,
  );

  const database = await req(base, `/api/databases/${databaseId}`, {
    headers: { cookie },
  });
  const titleId = database.json()?.database?.properties?.find(
    (property) => property.type === "title",
  )?.id;
  const rows = [
    { [titleId]: "任务一", [statusId]: "待办", [priorityId]: "高", [dateId]: "2026-12-05" },
    { [titleId]: "任务二", [statusId]: "完成", [priorityId]: "低", [dueId]: "2026-12-18" },
  ];
  for (const values of rows) {
    const row = await req(base, `/api/databases/${databaseId}/rows`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ values }),
    });
    checker.check(`创建记录 ${values[titleId]}`, row.status === 201, `status=${row.status}`);
  }

  const doc = [
    {
      id: "db-view-heading",
      type: "paragraph",
      props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
      content: [{ type: "text", text: "数据库多视图", styles: {} }],
      children: [],
    },
    {
      id: "db-view-block",
      type: "database",
      props: { databaseId },
      content: undefined,
      children: [],
    },
  ];
  const saved = await req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc, force: true }),
  });
  checker.check("保存含数据表的页面", saved.status === 200, `status=${saved.status}`);

  for (const type of ["gallery", "list", "board", "calendar"]) {
    const view = await req(base, `/api/databases/${databaseId}/views`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ type }),
    });
    checker.check(
      `创建 ${type} 视图`,
      view.status === 201 && view.json()?.view?.type === type,
      `status=${view.status}`,
    );
  }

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
    await page.setViewport({ width: 1366, height: 900 });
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
    await page.waitForSelector(".lm-database", { timeout: 20_000 });
    await page.waitForSelector(".lm-database table", { timeout: 20_000 });
    checker.check("数据表渲染", true);

    const clickTab = async (name, expectText) => {
      const clicked = await page.evaluate((label) => {
        const button = [...document.querySelectorAll(".lm-database button")].find(
          (item) => item.textContent?.trim() === label,
        );
        button?.click();
        return Boolean(button);
      }, name);
      await page.waitForFunction(
        (text) => document.querySelector(".lm-database")?.innerText.includes(text),
        { timeout: 20_000 },
        expectText,
      );
      return clicked;
    };
    const setSelect = async (target, value) => {
      const changed = await page.evaluate(
        ({ target, value }) => {
          const select = [...document.querySelectorAll(".lm-database select")].find(
            (item) => item.previousElementSibling?.textContent === target,
          );
          if (!select) return false;
          const setter = Object.getOwnPropertyDescriptor(
            HTMLSelectElement.prototype,
            "value",
          )?.set;
          setter?.call(select, value);
          select.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        },
        { target, value },
      );
      return changed;
    };

    const galleryTab = await clickTab("画廊", "状态：待办");
    checker.check("画廊视图渲染记录卡片", galleryTab);
    const galleryOk = await page.evaluate(() => {
      const text = document.querySelector(".lm-database")?.innerText ?? "";
      return text.includes("任务一") && text.includes("任务二") && text.includes("2 条记录");
    });
    checker.check("画廊视图渲染全部记录", galleryOk);
    await page.screenshot({ path: "shots/database-gallery.png" });

    const listTab = await clickTab("列表", "2 条记录");
    checker.check("列表视图切换", listTab);
    const listOk = await page.evaluate(() => {
      const text = document.querySelector(".lm-database")?.innerText ?? "";
      return (
        text.includes("任务一") &&
        text.includes("任务二") &&
        text.includes("待办") &&
        !text.includes("状态：待办")
      );
    });
    checker.check("列表视图渲染记录", listOk);
    await page.screenshot({ path: "shots/database-list.png" });

    const boardTab = await clickTab("看板", "完成");
    checker.check("看板视图切换", boardTab);
    const boardGroupExists = await page.evaluate(() =>
      [...document.querySelectorAll(".lm-database select")].some(
        (select) => select.previousElementSibling?.textContent === "分组",
      ),
    );
    checker.check("看板分组选择器", boardGroupExists);
    const boardOk = await page.evaluate(() => {
      const text = document.querySelector(".lm-database")?.innerText ?? "";
      return text.includes("待办") && text.includes("完成") && text.includes("任务一");
    });
    checker.check("看板视图按状态分组", boardOk);
    if (boardGroupExists) {
      await setSelect("分组", priorityId);
      await sleep(800);
      const dbNow = await req(base, `/api/databases/${databaseId}`, {
        headers: { cookie },
      });
      const boardView = (dbNow.json()?.database?.views ?? []).find(
        (view) => view.type === "board",
      );
      checker.check(
        "看板配置写入后端",
        boardView?.config?.groupProp === priorityId,
        `group=${boardView?.config?.groupProp}`,
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(".lm-database table", { timeout: 20_000 });
      await clickTab("看板", "高");
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll(".lm-database select")].some(
            (select) =>
              select.previousElementSibling?.textContent === "分组" &&
              select.value !== "",
          ),
        { timeout: 20_000 },
      );
      const persisted = await page.evaluate(
        (expected) =>
          [...document.querySelectorAll(".lm-database select")].find(
            (select) => select.previousElementSibling?.textContent === "分组",
          )?.value === expected,
        priorityId,
      );
      checker.check("看板分组配置持久化", persisted);
    }

    const calendarTab = await clickTab("日历", "2026 年 12 月");
    checker.check("日历视图切换", calendarTab);
    const calendarExists = await page.evaluate(() =>
      [...document.querySelectorAll(".lm-database select")].some(
        (select) => select.previousElementSibling?.textContent === "日期",
      ),
    );
    checker.check("日历日期选择器", calendarExists);
    const calendarOk = await page.evaluate(() => {
      const text = document.querySelector(".lm-database")?.innerText ?? "";
      return text.includes("任务一") && text.includes("2026 年 12 月");
    });
    checker.check("日历视图渲染本月记录", calendarOk);
    if (calendarExists) {
      await setSelect("日期", dueId);
      await sleep(800);
      const dbNow = await req(base, `/api/databases/${databaseId}`, {
        headers: { cookie },
      });
      const calendarView = (dbNow.json()?.database?.views ?? []).find(
        (view) => view.type === "calendar",
      );
      checker.check(
        "日历日期配置写入后端",
        calendarView?.config?.dateProp === dueId,
        `date=${calendarView?.config?.dateProp}`,
      );
      const chipText = await page.evaluate(
        () => document.querySelector(".lm-database")?.innerText ?? "",
      );
      checker.check("日历切换日期属性后重绘", chipText.includes("任务二"));
    }
    await page.screenshot({ path: "shots/database-calendar.png" });

    await sleep(500);
    const addBoard = await page.evaluate(() => {
      const select = [...document.querySelectorAll(".lm-database select")].find(
        (item) => item.querySelector('option[value="gallery"]'),
      );
      if (!select) return false;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value",
      )?.set;
      setter?.call(select, "board");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    });
    const boardTabCount = await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll(".lm-database button")].filter(
            (item) => item.textContent?.trim() === "看板",
          ).length >= 2,
        { timeout: 20_000 },
      )
      .then(() => true)
      .catch(() => false);
    checker.check(
      "视图下拉新增看板",
      addBoard && boardTabCount,
      `dispatch=${addBoard} tab=${boardTabCount}`,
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
