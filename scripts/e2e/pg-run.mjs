// PostgreSQL 端到端冒烟：默认用 PGlite + pglite-socket 模拟真实 PG 连接；
// 设置 E2E_PG_URL 时直接连外部 PostgreSQL（由 pg-real-run.mjs 建临时库）。
// 两种模式都启动生产构建，走安装向导 → 重启 → 覆盖页面/搜索/备份/成员等路径。
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { makeChecker, req, login, sleep, ROOT } from "./harness.mjs";

const WEB_PORT = Number(process.env.E2E_PG_PORT ?? 3412);
const PG_PORT = Number(process.env.E2E_PG_SOCKET_PORT ?? 55432);
const USERNAME = "pg-e2e";
const PASSWORD = "Pg-e2e-pass-1";

const tempDir = mkdtempSync(path.join(tmpdir(), "shiguang-pg-e2e-"));
const dataDir = path.join(tempDir, "data");
const pgData = path.join(tempDir, "pglite");
const externalUrl = process.env.E2E_PG_URL?.trim() ?? "";
const databaseUrl =
  externalUrl || `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/postgres`;

function startPgServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(ROOT, "scripts", "e2e", "pg-socket.mjs")],
      {
        cwd: ROOT,
        env: { ...process.env, PG_DATA: pgData, PG_PORT: String(PG_PORT) },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let log = "";
    const onData = (chunk) => {
      log += chunk;
      if (log.includes("PGLITE_READY")) resolve({ child, stop: () => child.kill() });
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) =>
      reject(new Error(`PGlite 退出（${code}）\n${log.slice(-800)}`)),
    );
    setTimeout(() => reject(new Error(`PGlite 启动超时\n${log.slice(-800)}`)), 30_000);
  });
}

function startWeb() {
  return new Promise((resolve, reject) => {
    const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
    if (!existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
      reject(new Error("未找到构建产物，请先 pnpm build"));
      return;
    }
    const child = spawn(process.execPath, [nextBin, "start", "-p", String(WEB_PORT)], {
      cwd: ROOT,
      env: {
        ...process.env,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        SHIGUANG_DB: path.join(dataDir, "shiguang.db"),
        DATABASE_URL: databaseUrl,
        SHIGUANG_DB_PROVIDER: "postgres",
        SHIGUANG_PG_ENABLE: "1",
        PORT: String(WEB_PORT),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let log = "";
    child.stdout.on("data", (chunk) => (log += chunk));
    child.stderr.on("data", (chunk) => (log += chunk));
    const base = `http://127.0.0.1:${WEB_PORT}`;
    const deadline = Date.now() + 90_000;
    const poll = async () => {
      if (child.exitCode !== null) {
        reject(new Error(`服务启动失败（${child.exitCode}）\n${log.slice(-1500)}`));
        return;
      }
      try {
        const res = await fetch(base + "/api/health");
        if (res.status) {
          resolve({ base, stop: () => child.kill() });
          return;
        }
      } catch {
        /* not ready */
      }
      if (Date.now() > deadline) {
        child.kill();
        reject(new Error(`服务启动超时\n${log.slice(-1500)}`));
        return;
      }
      await sleep(400);
      await poll();
    };
    void poll();
  });
}

async function stopWeb(server) {
  if (!server) return;
  server.stop();
  await sleep(800);
}

function docWith(text, extra = []) {
  return [
    {
      id: "pg-block",
      type: "paragraph",
      props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
      content: [{ type: "text", text, styles: {} }],
      children: [],
    },
    ...extra,
  ];
}

async function main() {
  const checker = makeChecker();
  let pg = null;
  let web = null;
  let cookie = "";
  try {
    if (!externalUrl) pg = await startPgServer();
    web = await startWeb();
    let base = web.base;

    const status0 = await req(base, "/api/database/status", { headers: { cookie: "" } });
    checker.check(
      "初始数据库状态可用",
      // 未安装时 proxy 会把请求 307 重定向到 /setup，属于预期行为。
      status0.status === 200 || status0.status === 307 || status0.status === 401,
      `status=${status0.status}`,
    );

    const installed = await req(base, "/api/setup/install", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider: "postgres",
        databaseUrl,
        username: USERNAME,
        password: PASSWORD,
        displayName: "PG E2E",
      }),
    });
    checker.check(
      "安装向导写入 PostgreSQL",
      installed.status === 200 && installed.json()?.restartRequired === true,
      `status=${installed.status} ${installed.text.slice(0, 120)}`,
    );

    await stopWeb(web);
    web = await startWeb();
    base = web.base;

    const setupStatus = await req(base, "/api/setup/status");
    checker.check("重启后无需再安装", setupStatus.json()?.needsSetup === false);

    const auth = await login(base, USERNAME, PASSWORD);
    checker.check("PG 账号可登录", auth.ok, `status=${auth.status}`);
    if (!auth.ok) throw new Error("登录失败，后续用例中断");
    cookie = auth.pair;
    const headers = { cookie, "content-type": "application/json" };

    console.log("\n── 数据库与健康 ──");
    const dbStatus = await req(base, "/api/database/status", { headers: { cookie } });
    checker.check(
      "运行时为 postgres",
      dbStatus.status === 200 && dbStatus.json()?.runtime === "postgres",
      `body=${dbStatus.text.slice(0, 160)}`,
    );
    const health = await req(base, "/api/backups/health", { headers: { cookie } });
    checker.check(
      "备份健康检查走 PG 分支",
      health.status === 200 && health.json()?.integrity === "postgres",
      `body=${health.text.slice(0, 160)}`,
    );
    checker.check(
      "迁移状态已初始化",
      dbStatus.status === 200 && dbStatus.json()?.health?.ok === true,
    );
    const fileBackup = await req(base, "/api/backups", {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });
    checker.check("PG 下拒绝文件备份", fileBackup.status === 400, `status=${fileBackup.status}`);

    console.log("\n── 页面 / 搜索 / 链接 ──");
    const token = `pgsearch${Date.now()}`;
    const createdA = await req(base, "/api/pages", {
      method: "POST",
      headers,
      body: JSON.stringify({ title: `PG 页面 A backlink-${token}` }),
    });
    const pageA = createdA.json()?.page?.id;
    const createdB = await req(base, "/api/pages", {
      method: "POST",
      headers,
      body: JSON.stringify({ title: `PG 页面 B ${token}` }),
    });
    const pageB = createdB.json()?.page?.id;
    checker.check("创建页面", createdA.status === 201 && Boolean(pageA) && Boolean(pageB));

    const linkedDoc = docWith(`PgLang 正文 ${token}`, [
      {
        id: "pg-link",
        type: "pageLink",
        props: { pageId: pageB },
        content: undefined,
        children: [],
      },
    ]);
    const save = await req(base, `/api/pages/${pageA}/doc`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ doc: linkedDoc }),
    });
    checker.check("保存文档", save.status === 200, `status=${save.status}`);

    const pgAudit = await req(base, "/api/audit?limit=50", { headers: { cookie } });
    const pgAuditEvents = pgAudit.json()?.events ?? [];
    const pgSaveEvent = pgAuditEvents.find(
      (event) => event.action === "page.save" && event.target === pageA,
    );
    checker.check(
      "PG 审计解析页面标题与操作者",
      pgAudit.status === 200 &&
        Boolean(pgSaveEvent) &&
        String(pgSaveEvent.pageTitle ?? "").includes("PG 页面 A") &&
        pgSaveEvent.actor === USERNAME,
      JSON.stringify(pgSaveEvent ?? null),
    );

    const read = await req(base, `/api/pages/${pageA}/doc`, { headers: { cookie } });
    const updatedAt = read.json()?.updatedAt;
    checker.check("读取文档带版本号", read.status === 200 && Boolean(updatedAt));

    const stale = await req(base, `/api/pages/${pageA}/doc`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ doc: linkedDoc, baseUpdatedAt: "2000-01-01T00:00:00.000Z" }),
    });
    checker.check("过期版本返回 409", stale.status === 409, `status=${stale.status}`);

    const search = await req(base, `/api/search?q=${token}`, { headers: { cookie } });
    const hits = search.json()?.pages ?? [];
    const hit = hits.find((item) => item.id === pageA);
    checker.check(
      "全文检索命中标题与正文",
      search.status === 200 && Boolean(hit),
      `hits=${hits.length}`,
    );
    checker.check(
      "检索结果带 snippet/blockId",
      Boolean(hit?.snippet) && hit?.blockId === "pg-block",
      `snippet=${Boolean(hit?.snippet)} block=${hit?.blockId}`,
    );

    const linkedPage = await req(base, `/p/${pageB}`, { headers: { cookie } });
    checker.check(
      "保存后反向链接已建立",
      linkedPage.status === 200 && linkedPage.text.includes(`backlink-${token}`),
      `status=${linkedPage.status}`,
    );

    const tags = await req(base, `/api/pages/${pageA}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ tags: ["pg-tag"] }),
    });
    checker.check(
      "标签写入 jsonb",
      tags.status === 200 && tags.json()?.page?.tags?.includes("pg-tag"),
    );
    const tagSearch = await req(base, `/api/search?q=${encodeURIComponent("pg-tag")}`, {
      headers: { cookie },
    });
    checker.check(
      "标签过滤可检索",
      tagSearch.status === 200 && tagSearch.text.includes(token),
      `status=${tagSearch.status}`,
    );

    const versions = await req(base, `/api/pages/${pageA}/versions`, {
      headers: { cookie },
    });
    checker.check(
      "历史版本可用",
      versions.status === 200 && (versions.json()?.versions ?? []).length > 0,
    );

    const comment = await req(base, `/api/pages/${pageA}/comments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: "PG 评论" }),
    });
    checker.check("新增评论", comment.status === 201, `status=${comment.status}`);
    const commentList = await req(base, `/api/pages/${pageA}/comments`, {
      headers: { cookie },
    });
    checker.check(
      "评论列表读取",
      commentList.status === 200 &&
        (commentList.json()?.comments ?? []).some((item) => item.body === "PG 评论"),
    );

    const share = await req(base, `/api/pages/${pageA}/share`, {
      method: "POST",
      headers,
    });
    const shareToken = share.json()?.share?.token;
    checker.check("创建分享", Boolean(shareToken), `status=${share.status}`);
    if (shareToken) {
      const shared = await req(base, `/s/${shareToken}`);
      checker.check("分享页可访问", shared.status === 200, `status=${shared.status}`);
    }

    const siblings = [];
    for (const suffix of ["A", "B", "C"]) {
      const made = await req(base, "/api/pages", {
        method: "POST",
        headers,
        body: JSON.stringify({ title: `PG 排序 ${suffix} ${Date.now()}` }),
      });
      siblings.push(made.json()?.page?.id);
    }
    const moved = await req(base, `/api/pages/${siblings[2]}/move`, {
      method: "POST",
      headers,
      body: JSON.stringify({ parentId: null, beforeId: siblings[0] }),
    });
    checker.check(
      "拖拽排序写入 8 位 position",
      moved.status === 200 && /^\d{8}$/.test(String(moved.json()?.page?.position ?? "")),
      `status=${moved.status} position=${moved.json()?.page?.position}`,
    );

    const archived = await req(base, `/api/pages/${siblings[1]}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ archived: true }),
    });
    const trash = await req(base, "/api/pages?archived=1", { headers: { cookie } });
    checker.check(
      "回收站列出归档页面",
      archived.status === 200 &&
        (trash.json()?.pages ?? []).some((item) => item.id === siblings[1]),
      `status=${trash.status}`,
    );

    const daily = await req(base, "/daily", { headers: { cookie } });
    checker.check("每日笔记页面可生成", daily.status === 200 || daily.status === 307);

    console.log("\n── 数据表格 ──");
    const table = await req(base, "/api/databases", {
      method: "POST",
      headers,
      body: JSON.stringify({ pageId: pageA, title: "PG 表" }),
    });
    const databaseId = table.json()?.database?.id;
    checker.check("创建数据表格", table.status === 201 && Boolean(databaseId));
    const rowRes = await req(base, `/api/databases/${databaseId}/rows`, {
      method: "POST",
      headers,
      body: JSON.stringify({ values: { title: "PG 行" } }),
    });
    checker.check("新增数据行（jsonb）", rowRes.status === 201, `status=${rowRes.status}`);
    const viewId = table.json()?.database?.views?.[0]?.id;
    const viewPatch = await req(base, `/api/databases/${databaseId}/views/${viewId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ config: { search: "pg 视图" } }),
    });
    const reread = await req(base, `/api/databases/${databaseId}`, {
      headers: { cookie },
    });
    const savedView = (reread.json()?.database?.views ?? []).find(
      (view) => view.id === viewId,
    );
    checker.check(
      "视图配置持久化（jsonb）",
      viewPatch.status === 200 && savedView?.config?.search === "pg 视图",
      `status=${viewPatch.status}`,
    );

    console.log("\n── 外围能力 ──");
    const tagsApi = await req(base, "/api/tags", { headers: { cookie } });
    checker.check(
      "标签统计",
      tagsApi.status === 200 && (tagsApi.json()?.tags ?? []).some((t) => t.tag === "pg-tag"),
    );
    const tasksApi = await req(base, "/api/tasks", { headers: { cookie } });
    checker.check("任务接口", tasksApi.status === 200, `status=${tasksApi.status}`);
    const reviewApi = await req(base, "/api/review/due", {
      method: "POST",
      headers,
      // 时间设为当天已过：走 buildReviewAsync + meta upsert 的完整 PG 路径。
      body: JSON.stringify({ enabled: true, time: "00:00" }),
    });
    checker.check(
      "复习提醒生成",
      reviewApi.status === 200 && reviewApi.json()?.created === true,
      `status=${reviewApi.status} ${reviewApi.text.slice(0, 120)}`,
    );

    const inboxAdd = await req(base, "/api/inbox", {
      method: "POST",
      headers,
      body: JSON.stringify({ content: "PG 收集箱" }),
    });
    const inboxId = inboxAdd.json()?.item?.id;
    checker.check("收集箱写入", inboxAdd.status === 201, `status=${inboxAdd.status}`);
    const inboxList = await req(base, "/api/inbox", { headers: { cookie } });
    checker.check(
      "收集箱读取",
      (inboxList.json()?.items ?? []).some((item) => item.id === inboxId),
    );

    const reminder = await req(base, "/api/notifications", {
      method: "POST",
      headers,
      body: JSON.stringify({ pageId: pageA, dueAt: new Date(Date.now() + 3_600_000).toISOString(), body: "PG 提醒" }),
    });
    const notificationId = reminder.json()?.notification?.id;
    checker.check("创建提醒", reminder.status === 201, `status=${reminder.status}`);
    const due = await req(base, "/api/notifications/due", { headers: { cookie } });
    checker.check("提醒列表可读取", due.status === 200, `status=${due.status}`);
    const readNotify = await req(base, `/api/notifications/${notificationId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ action: "read" }),
    });
    checker.check(
      "提醒标记已读",
      readNotify.status === 200 && Boolean(readNotify.json()?.notification?.readAt),
      `status=${readNotify.status}`,
    );

    const storage = await req(base, "/api/storage", { headers: { cookie } });
    checker.check(
      "存储配置读取",
      storage.status === 200 && storage.json()?.mode === "local",
      `status=${storage.status}`,
    );
    const galleryUsage = await req(base, "/api/gallery/usage?key=missing.png", {
      headers: { cookie },
    });
    checker.check(
      "图库用量接口（本地模式）不失联",
      galleryUsage.status === 404 || galleryUsage.status === 200,
      `status=${galleryUsage.status}`,
    );
    const uploadForm = new FormData();
    uploadForm.append(
      "file",
      new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }),
      "pg-e2e.png",
    );
    const uploaded = await fetch(base + "/api/upload", {
      method: "POST",
      headers: { cookie },
      body: uploadForm,
    });
    const uploadedBody = await uploaded.json().catch(() => null);
    checker.check(
      "本地附件上传",
      uploaded.status === 200 && typeof uploadedBody?.url === "string",
      `status=${uploaded.status}`,
    );
    if (uploadedBody?.url) {
      const readBack = await req(base, uploadedBody.url, { headers: { cookie } });
      checker.check(
        "附件回读",
        readBack.status === 200 &&
          readBack.headers.get("content-type") === "image/png",
        `status=${readBack.status}`,
      );
    }
    const offline = await req(base, "/api/offline-index", { headers: { cookie } });
    checker.check(
      "离线索引生成",
      offline.status === 200 &&
        (offline.json()?.pages ?? []).some(
          (item) => item.id === pageA && String(item.text).includes(token),
        ),
      `status=${offline.status}`,
    );
    const syncStatus = await req(base, "/api/sync/status", { headers: { cookie } });
    checker.check(
      "同步状态接口",
      syncStatus.status === 200 && syncStatus.json()?.configured === false,
      `status=${syncStatus.status}`,
    );

    console.log("\n── 成员与权限 ──");
    const memberName = "pg-member";
    const memberPass = "Pg-member-1";
    const member = await req(base, "/api/accounts", {
      method: "POST",
      headers,
      body: JSON.stringify({ username: memberName, password: memberPass, displayName: "PG 成员" }),
    });
    checker.check(
      "创建成员账号",
      member.status === 201 || member.status === 409,
      `status=${member.status}`,
    );
    const workspace = await req(base, "/api/workspaces", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "PG 成员空间" }),
    });
    const workspaceId = workspace.json()?.workspace?.id;
    checker.check("创建成员空间", Boolean(workspaceId), `status=${workspace.status}`);
    const joined = await req(base, `/api/workspaces/${workspaceId}/members`, {
      method: "POST",
      headers,
      body: JSON.stringify({ username: memberName, role: "manager" }),
    });
    checker.check(
      "成员加入空间",
      joined.status === 200 || joined.status === 201,
      `status=${joined.status}`,
    );
    const memberSession = await login(base, memberName, memberPass);
    checker.check("成员登录", memberSession.ok, `status=${memberSession.status}`);
    if (memberSession.ok) {
      const memberHeaders = { cookie: memberSession.pair };
      const forbidden = await req(base, `/api/pages/${pageA}/doc`, {
        headers: memberHeaders,
      });
      checker.check(
        "成员无法读取他人页面",
        forbidden.status === 403 || forbidden.status === 404,
        `status=${forbidden.status}`,
      );
      const memberPages = await req(base, "/api/pages", {
        headers: memberHeaders,
      });
      const memberPageIds = new Set(
        (memberPages.json()?.pages ?? []).map((item) => item.id),
      );
      checker.check(
        "成员页面列表不含未加入空间",
        memberPages.status === 200 && !memberPageIds.has(pageA),
        `status=${memberPages.status} count=${memberPageIds.size}`,
      );
      const memberDaily = await req(base, "/daily", { headers: memberHeaders });
      checker.check(
        "成员每日笔记可用",
        memberDaily.status === 200 || memberDaily.status === 307,
        `status=${memberDaily.status}`,
      );
    }

    const regName = "pg-applicant";
    const regPass = "Pg-applicant-1";
    const apply = await req(base, "/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: regName, password: regPass, displayName: "PG 申请人" }),
    });
    checker.check(
      "注册申请写入",
      apply.status === 200 || apply.status === 201,
      `status=${apply.status} ${apply.text.slice(0, 120)}`,
    );
    const pending = await req(base, "/api/accounts/requests", { headers: { cookie } });
    const requestId = (pending.json()?.requests ?? []).find(
      (item) => item.username === regName,
    )?.id;
    checker.check(
      "待审申请可列出",
      Boolean(requestId),
      `status=${pending.status}`,
    );
    // 审批会写 reviewed_at / reviewed_by，旧 PG 库缺这两列时这里会 400。
    const approve = await req(base, "/api/accounts/requests", {
      method: "POST",
      headers,
      body: JSON.stringify({ id: requestId, action: "approve" }),
    });
    checker.check(
      "审批通过（写 reviewed 列）",
      approve.status === 200 && approve.json()?.ok === true,
      `status=${approve.status} ${approve.text.slice(0, 120)}`,
    );
    const approvedLogin = await login(base, regName, regPass);
    checker.check("审批通过后可登录", approvedLogin.ok, `status=${approvedLogin.status}`);

    console.log("\n── 模板市场 ──");
    const pgMarketInstall = await req(base, "/api/market/install", {
      method: "POST",
      headers,
      body: JSON.stringify({ packId: "reading-loop" }),
    });
    checker.check(
      "PG 安装模板包（jsonb）",
      pgMarketInstall.status === 201 &&
        pgMarketInstall.json()?.install?.status === "enabled" &&
        pgMarketInstall.json()?.install?.templateCount === 3,
      `status=${pgMarketInstall.status} count=${pgMarketInstall.json()?.install?.templateCount}`,
    );
    const pgTemplates = await req(base, "/api/templates", { headers: { cookie } });
    checker.check(
      "PG 模板入口已创建",
      pgTemplates.status === 200 &&
        (pgTemplates.json()?.templates ?? []).some(
          (template) => template.name === "书目卡片",
        ),
      `status=${pgTemplates.status}`,
    );
    const pgCustomImport = await req(base, "/api/market/packs", {
      method: "POST",
      headers,
      body: JSON.stringify({
        pack: {
          id: "pg-custom",
          name: "PG 自定义包",
          version: "1.0.0",
          tags: ["pg"],
          pages: [{ name: "PG 模板页", blocks: [] }],
        },
      }),
    });
    checker.check(
      "PG 导入自定义模板包（jsonb）",
      pgCustomImport.status === 201,
      `status=${pgCustomImport.status} ${pgCustomImport.text.slice(0, 120)}`,
    );
    const pgCustomExport = await req(base, "/api/market/export?packId=pg-custom", {
      headers: { cookie },
    });
    checker.check(
      "PG 导出自定义模板包",
      pgCustomExport.status === 200 &&
        pgCustomExport.json()?.packs?.[0]?.name === "PG 自定义包",
      `status=${pgCustomExport.status}`,
    );
    const pgCustomInstall = await req(base, "/api/market/install", {
      method: "POST",
      headers,
      body: JSON.stringify({ packId: "pg-custom" }),
    });
    checker.check(
      "PG 安装自定义模板包",
      pgCustomInstall.status === 201 &&
        pgCustomInstall.json()?.install?.templateCount === 1,
      `status=${pgCustomInstall.status} count=${pgCustomInstall.json()?.install?.templateCount}`,
    );

    console.log("\n── JSON 备份导出 / 恢复 ──");
    const exported = await req(base, "/api/backups/export", { headers: { cookie } });
    checker.check(
      "导出 PG JSON",
      exported.status === 200 &&
        exported.text.includes("shiguang-postgres-json") &&
        exported.text.includes('"market_installs"') &&
        exported.text.includes('"market_packs"') &&
        exported.text.includes("pg-custom") &&
        exported.text.includes("reading-loop"),
      `status=${exported.status} bytes=${exported.text.length}`,
    );
    const marker = await req(base, "/api/pages", {
      method: "POST",
      headers,
      body: JSON.stringify({ title: `PG 恢复标记 ${Date.now()}` }),
    });
    const markerId = marker.json()?.page?.id;
    const form = new FormData();
    form.append("file", new Blob([exported.text], { type: "application/json" }), "dump.json");
    const restored = await fetch(base + "/api/backups/restore-pg", {
      method: "POST",
      headers: { cookie },
      body: form,
    });
    const restoredBody = await restored.text();
    checker.check(
      "恢复 PG JSON",
      restored.status === 200 && restoredBody.includes('"ok":true'),
      `status=${restored.status} ${restoredBody.slice(0, 160)}`,
    );
    const relogin = await login(base, USERNAME, PASSWORD);
    checker.check("恢复后仍可登录", relogin.ok, `status=${relogin.status}`);
    if (relogin.ok) {
      const survivor = await req(base, `/api/pages/${pageA}`, { headers: { cookie: relogin.pair } });
      checker.check(
        "恢复后原页面存在",
        survivor.status === 200 && survivor.json()?.page?.id === pageA,
        `status=${survivor.status}`,
      );
      checker.check(
        "恢复后标记页被回滚",
        markerId
          ? (await req(base, `/api/pages/${markerId}`, { headers: { cookie: relogin.pair } })).status === 404
          : true,
      );
      const searchAfter = await req(base, `/api/search?q=${token}`, {
        headers: { cookie: relogin.pair },
      });
      checker.check(
        "恢复后搜索索引可用",
        searchAfter.status === 200 && searchAfter.text.includes(token),
        `status=${searchAfter.status}`,
      );
      const restoreAudit = await req(base, "/api/audit?limit=20", {
        headers: { cookie: relogin.pair },
      });
      const restoreEvents = restoreAudit.json()?.events ?? [];
      checker.check(
        "PG 恢复备份写入审计",
        restoreAudit.status === 200 &&
          restoreEvents.some(
            (event) =>
              event.action === "backup.restore" &&
              String(event.detail).includes("dump.json"),
          ),
        `actions=${restoreEvents.map((event) => event.action).join(",")}`,
      );
      const marketAfter = await req(base, "/api/market", {
        headers: { cookie: relogin.pair },
      });
      const readingPack = (marketAfter.json()?.packs ?? []).find(
        (pack) => pack.id === "reading-loop",
      );
      const templatesAfter = await req(base, "/api/templates", {
        headers: { cookie: relogin.pair },
      });
      checker.check(
        "恢复后模板包安装状态与模板保留",
        readingPack?.install?.status === "enabled" &&
          readingPack?.install?.templateCount === 3 &&
          (templatesAfter.json()?.templates ?? []).some(
            (template) => template.name === "书目卡片",
          ),
        `status=${marketAfter.status} count=${readingPack?.install?.templateCount}`,
      );
      const customPackAfter = (marketAfter.json()?.packs ?? []).find(
        (pack) => pack.id === "pg-custom",
      );
      checker.check(
        "恢复后自定义模板包与安装保留",
        customPackAfter?.custom === true &&
          customPackAfter?.install?.status === "enabled" &&
          customPackAfter?.install?.templateCount === 1,
        `custom=${customPackAfter?.custom} count=${customPackAfter?.install?.templateCount}`,
      );
      const pgClear = await req(base, "/api/audit", {
        method: "DELETE",
        headers: { cookie: relogin.pair },
      });
      const pgClearBody = pgClear.json();
      const pgAfterClear = await req(base, "/api/audit?limit=5", {
        headers: { cookie: relogin.pair },
      });
      const pgAfterEvents = pgAfterClear.json()?.events ?? [];
      checker.check(
        "PG 清空审计保留清空记录",
        pgClear.status === 200 &&
          Number(pgClearBody?.deleted) >= 1 &&
          pgAfterEvents.length === 1 &&
          pgAfterEvents[0].action === "audit.clear",
        `status=${pgClear.status} deleted=${pgClearBody?.deleted} events=${pgAfterEvents.map((event) => event.action).join(",")}`,
      );
    }
  } catch (error) {
    console.error(`\nPG E2E 失败: ${error.stack || error.message}`);
    checker.check("PG E2E 执行", false, error.message.slice(0, 200));
  } finally {
    await stopWeb(web);
    pg?.stop();
    await sleep(300);
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* best effort */
    }
  }
  process.exit(checker.summary() > 0 ? 1 : 0);
}

main();
