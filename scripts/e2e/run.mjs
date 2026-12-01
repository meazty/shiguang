import {
  installOwner,
  login,
  makeChecker,
  req,
  resolveChrome,
  startServer,
  tempDb,
} from "./harness.mjs";

const DEFAULT_USERNAME = "e2e";
const DEFAULT_PASSWORD = "E2e-pass-123";
const PORTS = [3310, 3320, 3330, 3377, 3410];

const flags = new Set(process.argv.slice(2));
const onlyApi = flags.has("--api");
const onlyUi = flags.has("--ui");
const doApi = onlyApi || (!onlyApi && !onlyUi);
const doUi = onlyUi || (!onlyApi && !onlyUi);

async function bootstrap() {
  const external = process.env.E2E_BASE_URL;
  if (external) {
    return { base: external, cleanup: () => {}, external: true };
  }
  const temp = tempDb();
  let lastError;
  for (const port of PORTS) {
    try {
      const server = await startServer({ dbPath: temp.dbPath, port });
      return {
        base: server.base,
        external: false,
        cleanup: () => {
          server.stop();
          temp.cleanup();
        },
      };
    } catch (error) {
      lastError = error;
    }
  }
  temp.cleanup();
  throw lastError;
}

async function apiSuite({ base, cookie, checker }) {
  console.log("\n── API 冒烟 ──");
  const anon = await req(base, "/api/pages");
  checker.check("未登录访问 API 返回 401", anon.status === 401, `status=${anon.status}`);

  const health = await req(base, "/api/health");
  checker.check(
    "/api/health 返回 200 且 ok",
    health.status === 200 && health.json()?.ok === true,
    `status=${health.status}`,
  );

  const loginPage = await req(base, "/login");
  checker.check("登录页可访问", loginPage.status === 200, `status=${loginPage.status}`);

  const rootAnon = await req(base, "/");
  checker.check(
    "未登录访问首页跳转登录",
    [307, 308].includes(rootAnon.status) &&
      (rootAnon.headers.get("location") || "").includes("/login"),
    `status=${rootAnon.status}`,
  );

  if (!cookie) {
    checker.skip("已登录 API 流程", "无会话 cookie");
    return null;
  }

  const auth = await req(base, "/api/auth", { headers: { cookie } });
  checker.check("会话有效", auth.status === 200 && auth.json()?.authenticated === true);

  const title = `E2E 冒烟 ${Date.now()}`;
  const created = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title }),
  });
  const pageId = created.json()?.page?.id;
  checker.check("创建页面", created.status === 201 && Boolean(pageId), `id=${pageId}`);
  if (!pageId) return null;

  const doc = [
    {
      id: "e2e-block",
      type: "paragraph",
      props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
      content: [{ type: "text", text: "e2e 正文", styles: {} }],
      children: [],
    },
  ];
  const save = await req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc }),
  });
  checker.check("保存文档", save.status === 200, `status=${save.status}`);

  const readDoc = await req(base, `/api/pages/${pageId}/doc`, { headers: { cookie } });
  checker.check("读取文档", readDoc.status === 200, `status=${readDoc.status}`);

  const search = await req(base, `/api/search?q=${encodeURIComponent(title)}`, {
    headers: { cookie },
  });
  checker.check(
    "搜索命中新页面",
    search.status === 200 && search.text.includes(title),
    `status=${search.status}`,
  );

  const share = await req(base, `/api/pages/${pageId}/share`, {
    method: "POST",
    headers: { cookie },
  });
  const token = share.json()?.share?.token;
  checker.check("创建分享", Boolean(token), token || `status=${share.status}`);
  if (token) {
    const shared = await req(base, `/s/${token}`);
    checker.check("分享页只读可访问", shared.status === 200, `status=${shared.status}`);
  }

  const versions = await req(base, `/api/pages/${pageId}/versions`, { headers: { cookie } });
  checker.check("历史版本列表", versions.status === 200, `status=${versions.status}`);

  const comment = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ body: "e2e 评论" }),
  });
  checker.check("新增评论", comment.status === 201, `status=${comment.status}`);

  const missing = await req(base, `/definitely-missing-${Date.now()}`, {
    headers: { cookie },
  });
  checker.check(
    "未知页面返回 404 页",
    missing.status === 404 && missing.text.includes("没有找到这个页面"),
    `status=${missing.status}`,
  );

  return pageId;
}

async function uiSuite({ base, cookie, checker, pageId }) {
  console.log("\n── UI 冒烟 ──");
  const chrome = resolveChrome();
  if (!chrome) {
    checker.skip("浏览器 UI 冒烟", "未找到 Chrome，可用 CHROME_PATH 指定");
    return;
  }
  const puppeteer = (await import("puppeteer-core")).default;
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 900 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const loginResponse = await page.goto(`${base}/login`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    const hasLoginForm = await page
      .waitForSelector("input", { timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    checker.check(
      "登录页渲染表单",
      hasLoginForm,
      `status=${loginResponse?.status()}`,
    );

    if (cookie) {
      const host = new URL(base).hostname;
      const value = cookie.slice(cookie.indexOf("=") + 1);
      await page.setCookie({ name: "sg_session", value, domain: host, path: "/" });
    }

    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForSelector("aside, nav", { timeout: 15_000 }).catch(() => null);
    checker.check("首页渲染应用外壳", Boolean(await page.$("aside, nav")));

    if (pageId) {
      await page.goto(`${base}/p/${pageId}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await page
        .waitForSelector('[contenteditable="true"]', { timeout: 15_000 })
        .catch(() => null);
      checker.check("页面编辑器挂载", Boolean(await page.$('[contenteditable="true"]')));
    }

    await page.goto(`${base}/definitely-missing-${Date.now()}`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    const bodyText = await page.evaluate(() => document.body.innerText);
    checker.check("404 页文案渲染", bodyText.includes("没有找到这个页面"));

    checker.check("无严重前端报错", errors.length === 0, errors.slice(0, 2).join(" | "));
  } catch (error) {
    checker.check("UI 冒烟执行", false, error.message.slice(0, 160));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

async function main() {
  const checker = makeChecker();
  const username = process.env.E2E_USERNAME ?? DEFAULT_USERNAME;
  const password = process.env.E2E_PASSWORD ?? (process.env.E2E_USERNAME ? "" : DEFAULT_PASSWORD);
  let env;
  let exitCode = 0;

  try {
    env = await bootstrap();
    const base = env.base;
    console.log(`实例: ${base}${env.external ? "（外部）" : "（临时数据库）"}`);

    if (!env.external) {
      const installed = await installOwner(base, {
        username,
        password,
        displayName: "E2E",
      });
      if (installed.status !== 200) {
        throw new Error(`初始化 owner 失败: ${installed.status} ${installed.text.slice(0, 200)}`);
      }
      const status = await req(base, "/api/setup/status");
      checker.check("自举实例安装完成", status.json()?.needsSetup === false, `status=${status.status}`);
    }

    let cookie = "";
    if (username && password) {
      const session = await login(base, username, password);
      if (session.ok) {
        cookie = session.pair;
      } else if (!env.external) {
        throw new Error(`登录失败: ${session.status} ${session.text.slice(0, 200)}`);
      } else {
        checker.skip("登录", "凭据无效，已跳过已登录流程");
      }
    } else {
      checker.skip("登录", "未提供 E2E_USERNAME / E2E_PASSWORD");
    }

    let pageId = null;
    if (doApi) pageId = await apiSuite({ base, cookie, checker });
    if (doUi) {
      if (!pageId && cookie) {
        const created = await req(base, "/api/pages", {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ title: `E2E UI ${Date.now()}` }),
        });
        pageId = created.json()?.page?.id ?? null;
      }
      await uiSuite({ base, cookie, checker, pageId });
    }
  } catch (error) {
    console.error(`\nE2E 运行失败: ${error.message}`);
    exitCode = 1;
  } finally {
    env?.cleanup();
  }

  if (checker.summary() > 0) exitCode = 1;
  process.exit(exitCode);
}

main();
