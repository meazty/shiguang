import fs from "node:fs";
import path from "node:path";
import { makeChecker, installOwner, login, req, startServer, tempDb, resolveChrome, sleep } from "./harness.mjs";

fs.mkdirSync("shots", { recursive: true });
const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3296 });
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
    body: JSON.stringify({ title: "模板市场 UI" }),
  });
  checker.check("创建页面", pageRes.status === 201, `status=${pageRes.status}`);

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
    await page.goto(`${base}/market`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForFunction(
      () => document.body.innerText.includes("模板市场"),
      { timeout: 20_000 },
    );
    await page.waitForFunction(
      () => document.querySelectorAll("article").length >= 3,
      { timeout: 20_000 },
    );

    const baseText = await page.evaluate(() => document.body.innerText);
    checker.check(
      "市场页渲染模板包与安全边界",
      baseText.includes("项目启动包") &&
        baseText.includes("阅读沉淀包") &&
        baseText.includes("复盘包") &&
        baseText.includes("安全边界") &&
        baseText.includes("不执行第三方代码"),
    );
    checker.check(
      "市场页展示页面模板明细",
      baseText.includes("项目章程") && baseText.includes("书目卡片"),
    );
    checker.check(
      "未安装状态显示安装按钮",
      await page.evaluate(() =>
        [...document.querySelectorAll("article")].every((card) =>
          [...card.querySelectorAll("button")].some(
            (button) => button.textContent?.trim() === "安装",
          ),
        ),
      ),
    );
    await page.screenshot({ path: "shots/market.png" });

    const clickCardButton = (packName, label) =>
      page.evaluate(
        ({ packName, label }) => {
          const card = [...document.querySelectorAll("article")].find((item) =>
            item.innerText.includes(packName),
          );
          const button = card
            ? [...card.querySelectorAll("button")].find(
                (item) => item.textContent?.trim() === label,
              )
            : null;
          button?.click();
          return Boolean(button);
        },
        { packName, label },
      );

    const waitCardText = (packName, text) =>
      page
        .waitForFunction(
          ({ packName, text }) => {
            const card = [...document.querySelectorAll("article")].find((item) =>
              item.innerText.includes(packName),
            );
            return Boolean(card?.innerText.includes(text));
          },
          { timeout: 20_000 },
          { packName, text },
        )
        .then(() => true)
        .catch(() => false);

    const detailClicked = await page.evaluate(() => {
      const card = [...document.querySelectorAll("article")].find((item) =>
        item.innerText.includes("项目启动包"),
      );
      const link = card
        ? [...card.querySelectorAll("a")].find(
            (item) => item.textContent?.trim() === "详情",
          )
        : null;
      link?.click();
      return Boolean(link);
    });
    const detailVisible =
      detailClicked &&
      (await page
        .waitForFunction(
          () =>
            location.pathname === "/market/project-kickoff" &&
            document.body.innerText.includes("包含 3 个页面模板") &&
            document.body.innerText.includes("项目章程") &&
            document.body.innerText.includes("项目目标"),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false));
    checker.check("详情页展示模板包与页面大纲", detailVisible);
    if (detailVisible) {
      await page.screenshot({ path: "shots/market-detail.png" });
      await page.evaluate(() => {
        [...document.querySelectorAll("a")].find(
          (item) => item.textContent?.trim() === "返回模板市场",
        )?.click();
      });
      await page
        .waitForFunction(
          () =>
            location.pathname === "/market" &&
            document.querySelectorAll("article").length >= 3,
          { timeout: 20_000 },
        )
        .catch(() => undefined);
    }

    const searchBox = 'input[placeholder="搜索模板包、页面或标签"]';
    const clearSearch = () =>
      page.$eval(searchBox, (element) => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        )?.set;
        setter?.call(element, "");
        element.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await page.click(searchBox);
    await page.type(searchBox, "决策记录");
    checker.check(
      "搜索过滤模板包",
      await page
        .waitForFunction(
          () =>
            document.querySelectorAll("article").length === 1 &&
            document.body.innerText.includes("复盘包"),
          { timeout: 10_000 },
        )
        .then(() => true)
        .catch(() => false),
    );
    await clearSearch();
    await page
      .waitForFunction(() => document.querySelectorAll("article").length === 3, {
        timeout: 10_000,
      })
      .catch(() => undefined);

    const tagClicked = await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === "项目",
      );
      button?.click();
      return Boolean(button);
    });
    checker.check(
      "标签筛选模板包",
      tagClicked &&
        (await page
          .waitForFunction(() => {
            const cards = [...document.querySelectorAll("article")];
            return (
              cards.length === 1 &&
              cards[0].innerText.includes("项目启动包")
            );
          }, { timeout: 10_000 })
          .then(() => true)
          .catch(() => false)),
    );
    await page.evaluate(() => {
      [...document.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === "全部",
      )?.click();
    });
    await page
      .waitForFunction(() => document.querySelectorAll("article").length === 3, {
        timeout: 10_000,
      })
      .catch(() => undefined);

    checker.check(
      "点击安装",
      (await clickCardButton("项目启动包", "安装")) &&
        (await waitCardText("项目启动包", "已启用")),
    );    const installedTemplates = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "安装后模板写入数据库",
      (installedTemplates.json()?.templates ?? []).some(
        (template) => template.name === "项目章程",
      ),
    );
    checker.check(
      "卡片显示模板数量",
      await waitCardText("项目启动包", "提供 3 个模板"),
    );

    const milestone = (installedTemplates.json()?.templates ?? []).find(
      (template) => template.name === "里程碑计划",
    );
    const milestoneDelete = await req(
      base,
      `/api/templates/${milestone?.id ?? "missing"}`,
      { method: "DELETE", headers: { cookie } },
    );
    checker.check(
      "删除市场模板制造缺失",
      milestoneDelete.status === 200,
      `status=${milestoneDelete.status}`,
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    checker.check(
      "卡片提示模板缺失",
      await waitCardText("项目启动包", "模板缺失（2/3），可修复"),
    );
    checker.check(
      "点击修复恢复模板",
      (await clickCardButton("项目启动包", "修复")) &&
        (await waitCardText("项目启动包", "提供 3 个模板")),
    );

    const openPicker = await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === "新建页面",
      );
      button?.click();
      return Boolean(button);
    });
    const pickerVisible = openPicker
      ? await page
          .waitForFunction(
            () =>
              [...document.querySelectorAll('[role="dialog"]')].some(
                (dialog) =>
                  dialog.innerText.includes("选择模板") &&
                  dialog.innerText.includes("我的模板") &&
                  dialog.innerText.includes("项目章程"),
              ),
            { timeout: 20_000 },
          )
          .then(() => true)
          .catch(() => false)
      : false;
    checker.check("新建页面模板选择器出现已安装模板", pickerVisible);
    await page.screenshot({ path: "shots/market-templates-picker.png" });
    await page.keyboard.press("Escape");
    await page
      .waitForFunction(
        () =>
          ![...document.querySelectorAll('[role="dialog"]')].some((dialog) =>
            dialog.innerText.includes("选择模板"),
          ),
        { timeout: 10_000 },
      )
      .catch(() => undefined);

    checker.check(
      "点击停用",
      (await clickCardButton("项目启动包", "停用")) &&
        (await waitCardText("项目启动包", "已停用")),
    );
    const afterDisable = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "停用后模板入口消失",
      !(afterDisable.json()?.templates ?? []).some(
        (template) => template.name === "项目章程",
      ),
    );

    checker.check(
      "点击启用",
      (await clickCardButton("项目启动包", "启用")) &&
        (await waitCardText("项目启动包", "已启用")),
    );
    const afterEnable = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "启用后模板入口恢复",
      (afterEnable.json()?.templates ?? []).some(
        (template) => template.name === "项目章程",
      ),
    );

    const uninstallClicked = await clickCardButton("项目启动包", "卸载");
    const confirmVisible = uninstallClicked
      ? await page
          .waitForFunction(
            () =>
              [...document.querySelectorAll('[role="dialog"]')].some((dialog) =>
                dialog.innerText.includes("卸载模板包"),
              ),
            { timeout: 10_000 },
          )
          .then(() => true)
          .catch(() => false)
      : false;
    checker.check("卸载弹出确认", confirmVisible);
    if (confirmVisible) {
      await page.evaluate(() => {
        const dialog = [...document.querySelectorAll('[role="dialog"]')].find(
          (item) => item.innerText.includes("卸载模板包"),
        );
        const button = dialog
          ? [...dialog.querySelectorAll("button")].find(
              (item) => item.textContent?.trim() === "卸载",
            )
          : null;
        button?.click();
      });
    }
    checker.check(
      "确认卸载后恢复未安装",
      await page
        .waitForFunction(
          () =>
            [...document.querySelectorAll("article")].some(
              (card) =>
                card.innerText.includes("项目启动包") &&
                card.innerText.includes("包含 3 个页面模板") &&
                [...card.querySelectorAll("button")].some(
                  (button) => button.textContent?.trim() === "安装",
                ),
            ),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false),
    );
    const afterUninstall = await req(base, "/api/templates", {
      headers: { cookie },
    });
    const market = await req(base, "/api/market", { headers: { cookie } });
    checker.check(
      "卸载后模板与安装记录清理",
      !(afterUninstall.json()?.templates ?? []).some(
        (template) => template.name === "项目章程",
      ) &&
        (market.json()?.packs ?? []).every(
          (pack) => pack.id !== "project-kickoff" || pack.install === null,
        ),
    );

    const exportLinks = await page.$$('a[href^="/api/market/export"]');
    checker.check(
      "市场页提供导出入口",
      exportLinks.length === 4,
      `links=${exportLinks.length}`,
    );
    const packFile = path.join(process.cwd(), "shots", "e2e-market-pack.json");
    fs.writeFileSync(
      packFile,
      JSON.stringify({
        id: "e2e-ui-pack",
        name: "E2E 自定义包",
        version: "1.2.0",
        tags: ["界面"],
        pages: [
          {
            name: "界面模板",
            blocks: [
              {
                type: "paragraph",
                props: {},
                content: [{ type: "text", text: "导入内容", styles: {} }],
                children: [],
              },
            ],
          },
        ],
      }),
      "utf8",
    );
    const fileInput = await page.$('input[type="file"]');
    checker.check("市场页提供导入入口", Boolean(fileInput));
    if (fileInput) await fileInput.uploadFile(packFile);
    checker.check(
      "导入后卡片出现自定义标记",
      await page
        .waitForFunction(
          () =>
            [...document.querySelectorAll("article")].some(
              (card) =>
                card.innerText.includes("E2E 自定义包") &&
                card.innerText.includes("自定义") &&
                card.innerText.includes("v1.2.0"),
            ),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false),
    );
    fs.rmSync(packFile, { force: true });

    const overwriteFile = path.join(
      process.cwd(),
      "shots",
      "e2e-market-pack-overwrite.json",
    );
    fs.writeFileSync(
      overwriteFile,
      JSON.stringify({
        id: "e2e-ui-pack",
        name: "E2E 自定义包",
        version: "1.2.1",
        tags: ["界面"],
        pages: [
          {
            name: "界面模板",
            blocks: [
              {
                type: "paragraph",
                props: {},
                content: [{ type: "text", text: "覆盖导入内容", styles: {} }],
                children: [],
              },
            ],
          },
        ],
      }),
      "utf8",
    );
    const overwriteInput = await page.$('input[type="file"]');
    if (overwriteInput) await overwriteInput.uploadFile(overwriteFile);
    const overwriteConfirm = await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll('[role="dialog"]')].some((dialog) =>
            dialog.innerText.includes("覆盖已有模板包"),
          ),
        { timeout: 10_000 },
      )
      .then(() => true)
      .catch(() => false);
    checker.check("导入同 id 模板包触发覆盖确认", overwriteConfirm);
    if (overwriteConfirm) {
      await page.evaluate(() => {
        const dialog = [...document.querySelectorAll('[role="dialog"]')].find(
          (item) => item.innerText.includes("覆盖已有模板包"),
        );
        const button = dialog
          ? [...dialog.querySelectorAll("button")].find(
              (item) => item.textContent?.trim() === "覆盖导入",
            )
          : null;
        button?.click();
      });
    }
    checker.check(
      "确认后覆盖导入生效",
      await page
        .waitForFunction(
          () =>
            document.body.innerText.includes("已覆盖模板包「E2E 自定义包」") &&
            [...document.querySelectorAll("article")].some(
              (card) =>
                card.innerText.includes("E2E 自定义包") &&
                card.innerText.includes("v1.2.1"),
            ),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false),
    );
    fs.rmSync(overwriteFile, { force: true });

    const customDetailClick = await page.evaluate(() => {
      const card = [...document.querySelectorAll("article")].find((item) =>
        item.innerText.includes("E2E 自定义包"),
      );
      const link = card
        ? [...card.querySelectorAll("a")].find(
            (item) => item.textContent?.trim() === "详情",
          )
        : null;
      link?.click();
      return Boolean(link);
    });
    checker.check(
      "自定义包详情页可访问",
      customDetailClick &&
        (await page
          .waitForFunction(
            () =>
              location.pathname === "/market/e2e-ui-pack" &&
              document.body.innerText.includes("更新模板包") &&
              document.body.innerText.includes("v1.2.1"),
            { timeout: 20_000 },
          )
          .then(() => true)
          .catch(() => false)),
    );

    const updateFile = path.join(process.cwd(), "shots", "e2e-market-pack-v2.json");
    fs.writeFileSync(
      updateFile,
      JSON.stringify({
        id: "e2e-ui-pack",
        name: "E2E 自定义包",
        version: "1.3.0",
        tags: ["界面"],
        pages: [
          {
            name: "界面模板",
            blocks: [
              {
                type: "paragraph",
                props: {},
                content: [{ type: "text", text: "覆盖更新内容", styles: {} }],
                children: [],
              },
            ],
          },
        ],
      }),
      "utf8",
    );
    const updateInput = await page.$('input[type="file"]');
    checker.check("详情页提供覆盖更新入口", Boolean(updateInput));
    if (updateInput) await updateInput.uploadFile(updateFile);
    checker.check(
      "覆盖更新后版本生效",
      await page
        .waitForFunction(
          () =>
            document.body.innerText.includes("v1.3.0") &&
            document.body.innerText.includes("模板包已更新"),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false),
    );
    fs.rmSync(updateFile, { force: true });

    const removeClicked = await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === "删除",
      );
      button?.click();
      return Boolean(button);
    });
    const removeConfirm = removeClicked
      ? await page
          .waitForFunction(
            () =>
              [...document.querySelectorAll('[role="dialog"]')].some((dialog) =>
                dialog.innerText.includes("删除模板包"),
              ),
            { timeout: 10_000 },
          )
          .then(() => true)
          .catch(() => false)
      : false;
    checker.check("详情页删除自定义模板包弹出确认", removeConfirm);
    if (removeConfirm) {
      await page.evaluate(() => {
        const dialog = [...document.querySelectorAll('[role="dialog"]')].find(
          (item) => item.innerText.includes("删除模板包"),
        );
        const button = dialog
          ? [...dialog.querySelectorAll("button")].find(
              (item) => item.textContent?.trim() === "删除",
            )
          : null;
        button?.click();
      });
    }
    checker.check(
      "确认后自定义模板包移除",
      await page
        .waitForFunction(
          () =>
            location.pathname === "/market" &&
            ![...document.querySelectorAll("article")].some((card) =>
              card.innerText.includes("E2E 自定义包"),
            ),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false),
    );

    const tempPacks = [1, 2, 3, 4].map((index) => ({
      id: `e2e-page-pack-${index}`,
      name: `分页模板 ${index}`,
      version: "1.0.0",
      tags: ["分页"],
      pages: [
        {
          name: `分页页面 ${index}`,
          blocks: [
            {
              type: "paragraph",
              props: {},
              content: [{ type: "text", text: `分页内容 ${index}`, styles: {} }],
              children: [],
            },
          ],
        },
      ],
    }));
    let tempImportOk = true;
    for (const pack of tempPacks) {
      const imported = await req(base, "/api/market/packs", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ pack }),
      });
      if (imported.status !== 201) tempImportOk = false;
    }
    checker.check("分页测试数据导入", tempImportOk);
    await page.reload({ waitUntil: "domcontentloaded" });
    checker.check(
      "市场列表分页",
      (await page
        .waitForFunction(
          () =>
            document.querySelectorAll("article").length === 6 &&
            document.body.innerText.includes("第 1 / 2 页"),
          { timeout: 20_000 },
        )
        .then(() => true)
        .catch(() => false)) &&
        (await page.evaluate(() => {
          const button = [...document.querySelectorAll("button")].find(
            (item) => item.textContent?.trim() === "下一页",
          );
          button?.click();
          return Boolean(button);
        })) &&
        (await page
          .waitForFunction(
            () =>
              document.querySelectorAll("article").length === 1 &&
              document.body.innerText.includes("第 2 / 2 页"),
            { timeout: 10_000 },
          )
          .then(() => true)
          .catch(() => false)),
    );

    const installReview = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "reading-loop", action: "install" }),
    });
    checker.check("排序测试安装模板包", installReview.status === 201);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .waitForFunction(() => document.querySelectorAll("article").length === 6, {
        timeout: 20_000,
      })
      .catch(() => undefined);
    await page.select('select[aria-label="排序方式"]', "installed");
    checker.check(
      "已安装优先排序",
      await page
        .waitForFunction(
          () => {
            const first = document.querySelector("article");
            return Boolean(first?.innerText.includes("阅读沉淀包"));
          },
          { timeout: 10_000 },
        )
        .then(() => true)
        .catch(() => false),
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
