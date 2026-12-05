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

mkdirSync("shots", { recursive: true });
const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3298 });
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
  const headers = { cookie, "content-type": "application/json" };

  const workspaces = await req(base, "/api/workspaces", { headers: { cookie } });
  const workspaceId = workspaces.json()?.activeId;

  const memberName = "visualmember";
  const member = await req(base, "/api/accounts", {
    method: "POST",
    headers,
    body: JSON.stringify({
      username: memberName,
      password: "Visual-member-123",
      displayName: "视觉成员",
    }),
  });
  const addMember = await req(base, `/api/workspaces/${workspaceId}/members`, {
    method: "POST",
    headers,
    body: JSON.stringify({ username: memberName, role: "editor" }),
  });
  checker.check(
    "预置成员",
    member.status === 201 && addMember.status === 201,
    `account=${member.status} member=${addMember.status}`,
  );

  const trashTitle = "回收站示例";
  const trashPage = await req(base, "/api/pages", {
    method: "POST",
    headers,
    body: JSON.stringify({ title: trashTitle }),
  });
  const trashId = trashPage.json()?.page?.id;
  const archived = await req(base, `/api/pages/${trashId}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ archived: true }),
  });
  checker.check(
    "预置回收站页面",
    trashPage.status === 201 && archived.status === 200,
    `page=${trashPage.status} archive=${archived.status}`,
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

    // 1. 登录页两种模式（未登录状态）
    await page.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('input[placeholder="用户名"]', { timeout: 20_000 });
    await page.screenshot({ path: "shots/ui-login-account.png" });
    const accountMode = await page.evaluate(() => ({
      username: Boolean(document.querySelector('input[placeholder="用户名"]')),
      password: Boolean(document.querySelector('input[placeholder="密码"]')),
      key: Boolean(
        document.querySelector('input[placeholder="访问密钥（实例或个人）"]'),
      ),
    }));
    await page.click('button::-p-text(使用访问密钥登录)');
    await page.waitForSelector('input[placeholder="访问密钥（实例或个人）"]', {
      timeout: 10_000,
    });
    await page.screenshot({ path: "shots/ui-login-key.png" });
    const keyMode = await page.evaluate(() => ({
      key: Boolean(
        document.querySelector('input[placeholder="访问密钥（实例或个人）"]'),
      ),
      username: Boolean(document.querySelector('input[placeholder="用户名"]')),
    }));
    await page.click('button::-p-text(使用用户名与密码登录)');
    await page.waitForSelector('input[placeholder="用户名"]', { timeout: 10_000 });
    const backToAccount = await page.evaluate(() =>
      Boolean(document.querySelector('input[placeholder="用户名"]')),
    );
    checker.check(
      "登录页两种模式可切换",
      accountMode.username &&
        accountMode.password &&
        !accountMode.key &&
        keyMode.key &&
        !keyMode.username &&
        backToAccount,
      JSON.stringify({ accountMode, keyMode, backToAccount }),
    );

    // 2. 设置内各区块
    await page.setCookie({
      name: "sg_session",
      value: cookie.slice(cookie.indexOf("=") + 1),
      domain: new URL(base).hostname,
      path: "/",
    });
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForSelector('button[aria-label="设置"]', { timeout: 20_000 });

    const openSettings = async () => {
      const selector = '[role="dialog"][aria-label="设置"]';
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
    const clickTab = async (label) => {
      const clicked = await page.evaluate((name) => {
        const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
        const button = [...(dialog?.querySelectorAll("nav button") ?? [])].find(
          (node) => node.textContent?.trim() === name,
        );
        if (!button) return false;
        button.click();
        return true;
      }, label);
      await sleep(400);
      return clicked;
    };
    const dialogText = () =>
      page.evaluate(
        () =>
          document.querySelector('[role="dialog"][aria-label="设置"]')?.textContent ??
          "",
      );

    await openSettings();

    await clickTab("账户");
    await page.waitForFunction(
      () =>
        document
          .querySelector('[role="dialog"][aria-label="设置"]')
          ?.textContent?.includes("账号安全") ?? false,
      { timeout: 10_000 },
    );
    const accountText = await dialogText();
    await page.screenshot({ path: "shots/ui-settings-account.png" });
    checker.check(
      "账户区块内容完整",
      accountText.includes("显示名称") &&
        accountText.includes("账号安全") &&
        accountText.includes("登录设备") &&
        accountText.includes("登录账号") &&
        accountText.includes("页面锁"),
      accountText.slice(0, 100).replace(/\s+/g, " "),
    );

    await clickTab("通用");
    await page.waitForFunction(
      (name) =>
        document
          .querySelector('[role="dialog"][aria-label="设置"]')
          ?.textContent?.includes(name) ?? false,
      { timeout: 15_000 },
      "视觉成员",
    );
    const workspaceText = await dialogText();
    await page.screenshot({ path: "shots/ui-settings-workspace.png" });
    checker.check(
      "工作空间成员 UI 正常",
      workspaceText.includes("成员与角色") &&
        workspaceText.includes("视觉成员") &&
        workspaceText.includes("编辑"),
      workspaceText.slice(0, 120).replace(/\s+/g, " "),
    );

    await clickTab("页面回收");
    await page.waitForFunction(
      (title) =>
        document
          .querySelector('[role="dialog"][aria-label="设置"]')
          ?.textContent?.includes(title) ?? false,
      { timeout: 15_000 },
      trashTitle,
    );
    const trashText = await dialogText();
    await page.screenshot({ path: "shots/ui-settings-trash.png" });
    checker.check(
      "回收站 UI 正常",
      trashText.includes(trashTitle) &&
        trashText.includes("恢复") &&
        trashText.includes("回收站"),
      trashText.slice(0, 120).replace(/\s+/g, " "),
    );

    await clickTab("备份与迁移");
    await page.waitForFunction(
      () => {
        const text =
          document.querySelector('[role="dialog"][aria-label="设置"]')
            ?.textContent ?? "";
        return text.includes("整包迁移") && text.includes("旧版附件与备份");
      },
      { timeout: 10_000 },
    );
    const backupText = await dialogText();
    const legacyMigration = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
      const button = [...(dialog?.querySelectorAll("button") ?? [])].find(
        (item) => item.textContent?.includes("立即迁移"),
      );
      return {
        exists: Boolean(button),
        disabled: button?.disabled ?? null,
        height: button ? getComputedStyle(button).height : null,
      };
    });
    await page.screenshot({ path: "shots/ui-settings-backup.png" });
    checker.check(
      "备份设置 UI 正常",
      backupText.includes("备份与恢复") &&
        backupText.includes("整包迁移") &&
        backupText.includes("数据文件") &&
        backupText.includes("旧数据迁移"),
      backupText.slice(0, 120).replace(/\s+/g, " "),
    );
    checker.check(
      "旧数据迁移面板可用且无待迁移时禁用",
      legacyMigration.exists &&
        legacyMigration.disabled === true &&
        legacyMigration.height === "32px",
      JSON.stringify(legacyMigration),
    );

    await clickTab("关于拾光");
    await page.waitForFunction(
      () =>
        document
          .querySelector('[role="dialog"][aria-label="设置"]')
          ?.textContent?.includes("技术栈") ?? false,
      { timeout: 10_000 },
    );
    const aboutText = await dialogText();
    await page.screenshot({ path: "shots/ui-settings-about.png" });
    checker.check(
      "关于页含快捷键与技术栈",
      aboutText.includes("快捷键") &&
        aboutText.includes("Ctrl/⌘ K") &&
        aboutText.includes("Ctrl/⌘ Shift F") &&
        aboutText.includes("Next.js 16") &&
        aboutText.includes("Tailwind CSS 4") &&
        aboutText.includes("操作手册"),
      aboutText.slice(0, 120).replace(/\s+/g, " "),
    );

    await clickTab("通知");
    await page.waitForFunction(
      () => {
        const text =
          document.querySelector('[role="dialog"][aria-label="设置"]')
            ?.textContent ?? "";
        return text.includes("邮件摘要") && text.includes("邮件服务（管理员）");
      },
      { timeout: 10_000 },
    );
    const mailText = await dialogText();
    const mailControls = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
      const email = dialog?.querySelector('input[placeholder="you@example.com"]');
      const testButton = [...(dialog?.querySelectorAll("button") ?? [])].find(
        (item) => item.textContent?.trim() === "发送测试邮件",
      );
      return {
        emailHeight: email ? getComputedStyle(email).height : null,
        testHeight: testButton ? getComputedStyle(testButton).height : null,
      };
    });
    await page.screenshot({ path: "shots/ui-settings-notifications.png" });
    checker.check(
      "邮件通知设置 UI 正常",
      mailText.includes("接收邮箱") &&
        mailText.includes("邮件提醒") &&
        mailText.includes("服务器地址") &&
        mailText.includes("发送测试邮件") &&
        mailControls.emailHeight === "32px" &&
        mailControls.testHeight === "32px",
      JSON.stringify(mailControls),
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
