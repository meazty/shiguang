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

  const auditPageTitle = "审计可见性页面";
  const auditPage = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title: auditPageTitle }),
  });
  const auditPageId = auditPage.json()?.page?.id;
  const auditSave = await req(base, `/api/pages/${auditPageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      doc: [
        {
          id: "audit-ui",
          type: "paragraph",
          props: { textAlignment: "left" },
          content: [{ type: "text", text: "审计正文", styles: {} }],
          children: [],
        },
      ],
    }),
  });
  checker.check(
    "审计预置页面已保存",
    auditPage.status === 201 && auditSave.status === 200,
    `page=${auditPage.status} save=${auditSave.status}`,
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
    await page.setCookie({
      name: "sg_session",
      value: cookie.slice(cookie.indexOf("=") + 1),
      domain: new URL(base).hostname,
      path: "/",
    });

    const navState = () =>
      page.evaluate(() => {
        const has = (href) => Boolean(document.querySelector(`a[href="${href}"]`));
        return {
          tasks: has("/tasks"),
          inbox: has("/inbox"),
          graph: has("/graph"),
          market: has("/market"),
          daily: has("/daily"),
        };
      });
    const openSettings = async () => {
      const selector = '[role="dialog"][aria-label="设置"]';
      // 首次点击可能发生在 hydration 完成前而被丢弃，确认未打开后重试。
      for (let attempt = 0; attempt < 6; attempt += 1) {
        if (await page.$(selector)) return;
        await page.click('button[aria-label="设置"]').catch(() => {});
        const opened = await page
          .waitForSelector(selector, { timeout: 4_000 })
          .then(() => true)
          .catch(() => false);
        if (opened) return;
        await sleep(250);
      }
      throw new Error(`设置弹窗未打开：${selector}`);
    };
    const closeSettings = async () => {
      await page.click('button[aria-label="关闭设置"]');
      await page.waitForFunction(
        () => !document.querySelector('[role="dialog"][aria-label="设置"]'),
        { timeout: 10_000 },
      );
    };
    const clickSettingsTab = (label) =>
      page.evaluate((name) => {
        const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
        const button = [...(dialog?.querySelectorAll("nav button") ?? [])].find(
          (node) => {
            const text = node.textContent?.trim() ?? "";
            return text === name || text.replace(/PRO$/, "").trim() === name;
          },
        );
        if (!button) return false;
        button.click();
        return true;
      }, label);
    const switchState = (label) =>
      page.evaluate(
        (name) =>
          document
            .querySelector(`button[role="switch"][aria-label="${name}"]`)
            ?.getAttribute("aria-checked"),
        label,
      );
    const toggle = async (label) => {
      await page.click(`button[role="switch"][aria-label="${label}"]`);
      await sleep(150);
    };

    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForSelector('a[href="/market"]', { timeout: 20_000 });
    const initial = await navState();
    checker.check(
      "默认显示待办/收集箱/知识图谱/模板市场",
      initial.tasks && initial.inbox && initial.graph && initial.market && initial.daily,
      JSON.stringify(initial),
    );

    await openSettings();
    const defaults = await Promise.all(
      ["待办", "收集箱", "知识图谱", "模板市场"].map(switchState),
    );
    checker.check(
      "设置里四个开关默认开启",
      defaults.every((value) => value === "true"),
      defaults.join(","),
    );

    await page.waitForFunction(
      () => {
        const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
        return [...(dialog?.querySelectorAll("nav button") ?? [])].some(
          (node) => node.textContent?.includes("审计"),
        );
      },
      { timeout: 10_000 },
    );
    const proNav = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
      const buttons = [...(dialog?.querySelectorAll("nav button") ?? [])];
      const has = (name) =>
        buttons.some((node) => {
          const text = node.textContent?.trim() ?? "";
          return text.startsWith(name) && text.includes("PRO");
        });
      return {
        audit: has("审计"),
        backup: has("备份与迁移"),
        ai: has("AI"),
      };
    });
    checker.check(
      "Pro 功能在设置菜单带 PRO 标识",
      proNav.audit && proNav.backup && proNav.ai,
      JSON.stringify(proNav),
    );
    const openedAudit = await clickSettingsTab("审计");
    let auditText = "";
    try {
      await page.waitForFunction(
        (title) => {
          const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
          const text = dialog?.textContent ?? "";
          return (
            text.includes("清空审计") &&
            text.includes(title) &&
            /第 \d+–\d+ 条/.test(text)
          );
        },
        { timeout: 10_000 },
        auditPageTitle,
      );
      auditText = await page.evaluate(
        () =>
          document.querySelector('[role="dialog"][aria-label="设置"]')?.textContent ??
          "",
      );
    } catch {
      auditText = "";
    }
    checker.check(
      "设置内审计页有分页与筛选",
      openedAudit &&
        auditText.includes("保存页面") &&
        auditText.includes(auditPageTitle) &&
        auditText.includes("清空审计") &&
        auditText.includes("全部") &&
        /第 1–\d+ 条/.test(auditText) &&
        !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(auditText),
      auditText.slice(0, 120).replace(/\s+/g, " "),
    );

    const openedBackup = await clickSettingsTab("备份与迁移");
    let backupText = "";
    try {
      await page.waitForFunction(
        () =>
          document
            .querySelector('[role="dialog"][aria-label="设置"]')
            ?.textContent?.includes("整包迁移") ?? false,
        { timeout: 10_000 },
      );
      backupText = await page.evaluate(
        () =>
          document.querySelector('[role="dialog"][aria-label="设置"]')?.textContent ??
          "",
      );
    } catch {
      backupText = "";
    }
    checker.check(
      "备份与迁移合并为一个菜单",
      openedBackup &&
        backupText.includes("备份与恢复") &&
        backupText.includes("整包迁移") &&
        backupText.includes("数据文件"),
      backupText.slice(0, 120).replace(/\s+/g, " "),
    );

    const clickedPrefs = await clickSettingsTab("偏好");
    checker.check("可从数据页切回偏好", clickedPrefs, String(clickedPrefs));
    await page.waitForFunction(
      () =>
        document
          .querySelector('[role="dialog"][aria-label="设置"]')
          ?.textContent?.includes("外观") ?? false,
      { timeout: 10_000 },
    );
    const tasksSwitch = await page.$(
      'button[role="switch"][aria-label="待办"]',
    );
    await tasksSwitch?.scrollIntoView();
    await sleep(250);
    await page.screenshot({ path: "shots/sidebar-settings.png" });
    for (const label of ["待办", "收集箱", "知识图谱", "模板市场"]) {
      await toggle(label);
    }
    const disabled = await Promise.all(
      ["待办", "收集箱", "知识图谱", "模板市场"].map(switchState),
    );
    checker.check(
      "四个开关可关闭",
      disabled.every((value) => value === "false"),
      disabled.join(","),
    );

    await closeSettings();
    await page.waitForFunction(
      () =>
        !document.querySelector('a[href="/tasks"]') &&
        !document.querySelector('a[href="/inbox"]') &&
        !document.querySelector('a[href="/graph"]') &&
        !document.querySelector('a[href="/market"]'),
      { timeout: 10_000 },
    );
    const hidden = await navState();
    checker.check(
      "关闭后侧边栏入口隐藏",
      !hidden.tasks && !hidden.inbox && !hidden.graph && !hidden.market && hidden.daily,
      JSON.stringify(hidden),
    );

    await openSettings();
    for (const label of ["待办", "收集箱", "知识图谱", "模板市场"]) {
      await toggle(label);
    }
    await closeSettings();
    const restored = await page
      .waitForFunction(
        () =>
          document.querySelector('a[href="/tasks"]') &&
          document.querySelector('a[href="/inbox"]') &&
          document.querySelector('a[href="/graph"]') &&
          document.querySelector('a[href="/market"]'),
        { timeout: 10_000 },
      )
      .then(() => navState())
      .catch(() => null);
    checker.check(
      "重新开启后入口恢复",
      Boolean(restored?.tasks && restored?.inbox && restored?.graph && restored?.market),
      JSON.stringify(restored),
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('a[href="/market"]', { timeout: 20_000 });
    const persisted = await navState();
    checker.check(
      "刷新后设置保持",
      persisted.tasks && persisted.inbox && persisted.graph && persisted.market,
      JSON.stringify(persisted),
    );

    checker.check(
      "侧边栏不再有审计入口",
      await page.evaluate(() => !document.querySelector('a[href="/audit"]')),
    );

    await openSettings();
    await page.waitForFunction(
      () => {
        const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
        return [...(dialog?.querySelectorAll("nav button") ?? [])].some(
          (node) => node.textContent?.includes("审计"),
        );
      },
      { timeout: 10_000 },
    );
    const navStateAfter = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
      const labels = [...(dialog?.querySelectorAll("nav button") ?? [])].map(
        (node) => node.textContent?.trim(),
      );
      const clean = (label) => (label ?? "").replace(/PRO$/, "").trim();
      return {
        hasAudit: labels.some((label) => label?.includes("审计")),
        hasBackup: labels.some((label) => clean(label) === "备份与迁移"),
        hasMigration: labels.some((label) => clean(label) === "迁移"),
      };
    });
    checker.check(
      "设置数据菜单含审计且迁移已并入",
      navStateAfter.hasAudit && navStateAfter.hasBackup && !navStateAfter.hasMigration,
      JSON.stringify(navStateAfter),
    );
    await closeSettings();

    await page.click('button[aria-label="切换工作空间"]');
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("button")].some((node) =>
          node.textContent?.includes("管理工作空间"),
        ),
      { timeout: 10_000 },
    );
    await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find((node) =>
        node.textContent?.includes("管理工作空间"),
      );
      button?.click();
    });
    await page.waitForSelector('[role="dialog"][aria-label="设置"]', {
      timeout: 10_000,
    });
    const workspaceEntry = await page
      .waitForFunction(
        () => {
          const dialog = document.querySelector(
            '[role="dialog"][aria-label="设置"]',
          );
          const title = dialog?.querySelector("h1")?.textContent?.trim() ?? "";
          const text = dialog?.textContent ?? "";
          return title === "工作空间" && text.includes("当前空间")
            ? { title, text }
            : null;
        },
        { timeout: 10_000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null);
    checker.check(
      "管理工作空间打开工作空间-通用",
      workspaceEntry?.title === "工作空间" &&
        workspaceEntry.text.includes("名称、图标与简介"),
      workspaceEntry ? workspaceEntry.title : "未进入工作空间页",
    );
    await closeSettings();

    await openSettings();
    const openedLicense = await clickSettingsTab("许可证");
    const licensePage = await page
      .waitForFunction(
        () => {
          const dialog = document.querySelector(
            '[role="dialog"][aria-label="设置"]',
          );
          const text = dialog?.textContent ?? "";
          const hasActivate = [...(dialog?.querySelectorAll("button") ?? [])].some(
            (node) => node.textContent?.includes("激活许可证"),
          );
          return hasActivate && text.includes("实例 ID") && text.includes("拾光 PRO")
            ? { ok: true }
            : null;
        },
        { timeout: 10_000 },
      )
      .then(() => true)
      .catch(() => false);
    const openedActivate = licensePage
      ? await page.evaluate(() => {
          const dialog = document.querySelector(
            '[role="dialog"][aria-label="设置"]',
          );
          const button = [...(dialog?.querySelectorAll("button") ?? [])].find(
            (node) => node.textContent?.includes("激活许可证"),
          );
          button?.click();
          return Boolean(button);
        })
      : false;
    const licenseState = openedActivate
      ? await page
          .waitForFunction(
            () => {
              const modal = document.querySelector(
                '[role="dialog"][aria-label="激活 Pro 许可证"]',
              );
              const placeholder = modal
                ?.querySelector("textarea")
                ?.getAttribute("placeholder");
              return placeholder?.startsWith("SGL1.")
                ? { placeholder, help: modal?.textContent?.includes("如何获取许可证") }
                : null;
            },
            { timeout: 10_000 },
          )
          .then((handle) => handle.jsonValue())
          .catch(() => null)
      : null;
    checker.check(
      "管理员许可证页可打开激活弹窗并输入",
      openedLicense && Boolean(licenseState?.placeholder) && Boolean(licenseState?.help),
      licenseState?.placeholder ?? "未找到激活弹窗",
    );
    await page.evaluate(() => {
      const modal = document.querySelector(
        '[role="dialog"][aria-label="激活 Pro 许可证"]',
      );
      [...(modal?.querySelectorAll("button") ?? [])]
        .find((node) => node.textContent?.includes("取消"))
        ?.click();
    });
    await closeSettings();

    checker.check("无前端异常", errors.length === 0, errors.join(" | "));
    await browser.close();
  }
} finally {
  server.stop();
  await sleep(300);
  db.cleanup();
}
process.exit(checker.failed() ? 1 : 0);
