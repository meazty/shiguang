import { DatabaseSync } from "node:sqlite";
import {
  installOwner,
  login,
  makeChecker,
  req,
  sleep,
  startServer,
  tempDb,
} from "./harness.mjs";

const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3298 });
const { base } = server;

const textDoc = (text) => [
  {
    id: "gap-block",
    type: "paragraph",
    props: { textAlignment: "left" },
    content: [{ type: "text", text, styles: {} }],
    children: [],
  },
];

let cookie = "";

const createPage = async (title, extra = {}) =>
  req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title, ...extra }),
  });

const saveDoc = async (pageId, text, who = cookie) =>
  req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie: who, "content-type": "application/json" },
    body: JSON.stringify({ doc: textDoc(text) }),
  });

const getDoc = async (pageId, who = cookie) =>
  req(base, `/api/pages/${pageId}/doc`, { headers: { cookie: who } });

const docText = (response) => JSON.stringify(response.json()?.doc ?? "");

const listPages = async (who = cookie) =>
  (await req(base, "/api/pages", { headers: { cookie: who } })).json()?.pages ?? [];

const rawGet = async (routePath, who = cookie) => {
  const response = await fetch(base + routePath, {
    headers: who ? { cookie: who } : {},
  });
  return {
    status: response.status,
    headers: response.headers,
    buffer: Buffer.from(await response.arrayBuffer()),
  };
};

try {
  const install = await installOwner(base, {
    username: "gap",
    password: "Gap-owner-123",
    displayName: "Gap Owner",
  });
  checker.check(
    "安装管理员",
    install.status === 200,
    `status=${install.status}`,
  );
  const auth = await login(base, "gap", "Gap-owner-123");
  checker.check("登录", auth.ok, `status=${auth.status}`);
  cookie = auth.pair;

  console.log("\n── 页面生命周期 ──");
  const lifecycle = await createPage("生命周期页");
  const lifecycleId = lifecycle.json()?.page?.id;
  const lifecycleSave = await saveDoc(lifecycleId, "生命周期第一版");
  checker.check(
    "创建并保存生命周期页",
    lifecycle.status === 201 && lifecycleSave.status === 200,
    `page=${lifecycle.status} save=${lifecycleSave.status}`,
  );

  const duplicated = await req(base, `/api/pages/${lifecycleId}/duplicate`, {
    method: "POST",
    headers: { cookie },
  });
  const duplicatedId = duplicated.json()?.page?.id;
  const duplicatedDoc = duplicatedId ? await getDoc(duplicatedId) : null;
  checker.check(
    "复制页面保留正文",
    duplicated.status === 200 &&
      Boolean(duplicatedId) &&
      duplicatedId !== lifecycleId &&
      docText(duplicatedDoc).includes("生命周期第一版"),
    `status=${duplicated.status} id=${duplicatedId ?? "-"}`,
  );

  const archived = await req(base, `/api/pages/${lifecycleId}`, {
    method: "PATCH",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ archived: true }),
  });
  const archivedList = await req(base, "/api/pages?archived=1", {
    headers: { cookie },
  });
  const inTrash = (archivedList.json()?.pages ?? []).some(
    (page) => page.id === lifecycleId,
  );
  const restored = await req(base, `/api/pages/${lifecycleId}`, {
    method: "PATCH",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ archived: false }),
  });
  const restoredPage = await req(base, `/api/pages/${lifecycleId}`, {
    headers: { cookie },
  });
  checker.check(
    "归档进入回收站并可恢复",
    archived.status === 200 &&
      inTrash &&
      restored.status === 200 &&
      !restoredPage.json()?.page?.archivedAt,
    `archive=${archived.status} restore=${restored.status}`,
  );

  const bulkA = await createPage("批量页 A");
  const bulkB = await createPage("批量页 B");
  const bulkAId = bulkA.json()?.page?.id;
  const bulkBId = bulkB.json()?.page?.id;
  const tagged = await req(base, "/api/pages/bulk", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ids: [bulkAId, bulkBId], action: "tag", tag: "gap" }),
  });
  const moved = await req(base, "/api/pages/bulk", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ids: [bulkBId], action: "move", parentId: bulkAId }),
  });
  const pagesAfterBulk = await listPages();
  const taggedA = pagesAfterBulk.find((page) => page.id === bulkAId);
  const movedB = pagesAfterBulk.find((page) => page.id === bulkBId);
  checker.check(
    "批量打标签与移动父子",
    tagged.status === 200 &&
      tagged.json()?.count === 2 &&
      taggedA?.tags?.includes("gap") &&
      moved.status === 200 &&
      movedB?.parentId === bulkAId,
    `tag=${tagged.status} move=${moved.status} parent=${movedB?.parentId ?? "-"}`,
  );

  const emptyPage = await createPage("空白清理页");
  const emptyPageId = emptyPage.json()?.page?.id;
  const cleanupList = await req(base, "/api/pages/cleanup", {
    headers: { cookie },
  });
  const cleanupIds = (cleanupList.json()?.pages ?? []).map((page) => page.id);
  const cleanupRun = await req(base, "/api/pages/cleanup", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ids: [emptyPageId] }),
  });
  const emptyAfter = await req(base, `/api/pages/${emptyPageId}`, {
    headers: { cookie },
  });
  checker.check(
    "空白页面可检测并归档",
    cleanupList.status === 200 &&
      cleanupIds.includes(emptyPageId) &&
      cleanupRun.status === 200 &&
      cleanupRun.json()?.archived >= 1 &&
      Boolean(emptyAfter.json()?.page?.archivedAt),
    `listed=${cleanupIds.includes(emptyPageId)} archived=${cleanupRun.json()?.archived}`,
  );

  const trashPage = await createPage("彻底删除页");
  const trashPageId = trashPage.json()?.page?.id;
  await req(base, `/api/pages/${trashPageId}`, {
    method: "PATCH",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ archived: true }),
  });
  const emptied = await req(base, "/api/pages/trash", {
    method: "DELETE",
    headers: { cookie },
  });
  const purged = await req(base, `/api/pages/${trashPageId}`, {
    headers: { cookie },
  });
  checker.check(
    "清空回收站彻底删除",
    emptied.status === 200 &&
      emptied.json()?.purged >= 1 &&
      purged.status === 404,
    `purged=${emptied.json()?.purged} status=${purged.status}`,
  );

  const lockPage = await createPage("锁定页");
  const lockPageId = lockPage.json()?.page?.id;
  await saveDoc(lockPageId, "锁定前正文");
  const locked = await req(base, `/api/pages/${lockPageId}/lock`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "lock", password: "gap-lock-1", hint: "测试" }),
  });
  const recoveryCode = locked.json()?.recoveryCode;
  const lockedRead = await getDoc(lockPageId);
  const lockedWrite = await saveDoc(lockPageId, "锁定后不该写入");
  const badUnlock = await req(base, `/api/pages/${lockPageId}/lock`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "unlock", password: "wrong-pass" }),
  });
  const removedLock = await req(base, `/api/pages/${lockPageId}/lock`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "remove", password: "gap-lock-1" }),
  });
  const writeAfterUnlock = await saveDoc(lockPageId, "解锁后可写");
  checker.check(
    "页面锁阻止读写且可密码解除",
    locked.status === 200 &&
      Boolean(recoveryCode) &&
      lockedRead.status === 423 &&
      lockedWrite.status === 423 &&
      badUnlock.status === 401 &&
      removedLock.status === 200 &&
      writeAfterUnlock.status === 200,
    `read=${lockedRead.status} write=${lockedWrite.status} unlock=${badUnlock.status}`,
  );

  const relocked = await req(base, `/api/pages/${lockPageId}/lock`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "lock", password: "gap-lock-2" }),
  });
  const secondRecoveryCode = relocked.json()?.recoveryCode;
  const badRecover = await req(base, `/api/pages/${lockPageId}/lock`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "recover", code: "0000-0000" }),
  });
  const recovery = await req(base, `/api/pages/${lockPageId}/lock`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "recover", code: secondRecoveryCode }),
  });
  checker.check(
    "恢复码可解锁页面",
    badRecover.status === 401 && recovery.status === 200,
    `bad=${badRecover.status} ok=${recovery.status}`,
  );

  const versionPage = await createPage("版本页");
  const versionPageId = versionPage.json()?.page?.id;
  await saveDoc(versionPageId, "版本一正文");
  const madeVersion = await req(base, `/api/pages/${versionPageId}/versions`, {
    method: "POST",
    headers: { cookie },
  });
  await saveDoc(versionPageId, "版本二正文");
  const versionList = await req(base, `/api/pages/${versionPageId}/versions`, {
    headers: { cookie },
  });
  const versionId = versionList.json()?.versions?.[0]?.id;
  const versionRestore = versionId
    ? await req(
        base,
        `/api/pages/${versionPageId}/versions/${versionId}/restore`,
        { method: "POST", headers: { cookie } },
      )
    : null;
  const restoredDoc = await getDoc(versionPageId);
  checker.check(
    "历史版本可恢复",
    madeVersion.status === 201 &&
      Boolean(versionId) &&
      versionRestore?.status === 200 &&
      docText(restoredDoc).includes("版本一正文"),
    `version=${madeVersion.status} restore=${versionRestore?.status}`,
  );

  const prune = await req(base, "/api/versions/prune", {
    method: "POST",
    headers: { cookie },
  });
  checker.check(
    "管理员可清理历史版本",
    prune.status === 200 && typeof prune.json()?.deleted === "number",
    `status=${prune.status} deleted=${prune.json()?.deleted}`,
  );

  console.log("\n── 导出与导入 ──");
  const anonymousExport = await rawGet("/api/export/full", "");
  checker.check(
    "匿名导出全部被拒绝",
    anonymousExport.status === 401,
    `status=${anonymousExport.status}`,
  );

  const fullExport = await rawGet("/api/export/full");
  const zipMagic =
    fullExport.buffer.length > 4 &&
    fullExport.buffer[0] === 0x50 &&
    fullExport.buffer[1] === 0x4b;
  checker.check(
    "导出全部返回 ZIP",
    fullExport.status === 200 && zipMagic && fullExport.buffer.length > 1000,
    `status=${fullExport.status} bytes=${fullExport.buffer.length}`,
  );

  const importForm = new FormData();
  importForm.append(
    "file",
    new Blob([fullExport.buffer], { type: "application/zip" }),
    "export.zip",
  );
  const imported = await req(base, "/api/export/import", {
    method: "POST",
    headers: { cookie },
    body: importForm,
  });
  checker.check(
    "整包导出可重新导入",
    imported.status === 200 && Number(imported.json()?.imported ?? 0) >= 1,
    `status=${imported.status} imported=${imported.json()?.imported}`,
  );

  const badForm = new FormData();
  badForm.append("file", new Blob(["not a zip"]), "bad.txt");
  const badImport = await req(base, "/api/export/import", {
    method: "POST",
    headers: { cookie },
    body: badForm,
  });
  checker.check(
    "非 ZIP 导入被拒绝",
    badImport.status === 400,
    `status=${badImport.status}`,
  );

  const selected = await req(base, "/api/export/selected", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ids: [lifecycleId] }),
  });
  checker.check(
    "选中页面导出返回 ZIP",
    selected.status === 200 &&
      selected.headers.get("content-type") === "application/zip",
    `status=${selected.status}`,
  );

  console.log("\n── 收集箱、搜索与同步 ──");
  const inboxAdd = await req(base, "/api/inbox", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ content: "gap 收集一条" }),
  });
  const inboxId = inboxAdd.json()?.item?.id;
  const inboxListed = await req(base, "/api/inbox", { headers: { cookie } });
  const inboxPresent = (inboxListed.json()?.items ?? []).some(
    (item) => item.id === inboxId,
  );
  await req(base, `/api/inbox/${inboxId}`, {
    method: "DELETE",
    headers: { cookie },
  });
  const inboxAfter = await req(base, "/api/inbox", { headers: { cookie } });
  checker.check(
    "收集箱写入、列出与删除",
    inboxAdd.status === 201 &&
      inboxPresent &&
      !(inboxAfter.json()?.items ?? []).some((item) => item.id === inboxId),
    `status=${inboxAdd.status} present=${inboxPresent}`,
  );

  const searchTitle = await req(
    base,
    `/api/search?q=${encodeURIComponent("生命周期页")}`,
    { headers: { cookie } },
  );
  const searchTag = await req(base, "/api/search?tag=gap", {
    headers: { cookie },
  });
  checker.check(
    "搜索支持关键字与标签",
    searchTitle.status === 200 &&
      (searchTitle.json()?.pages ?? []).some(
        (page) => page.id === lifecycleId,
      ) &&
      (searchTag.json()?.pages ?? []).some((page) => page.id === bulkAId),
    `q=${searchTitle.json()?.pages?.length ?? 0} tag=${searchTag.json()?.pages?.length ?? 0}`,
  );

  const badToggle = await req(base, "/api/tasks/toggle", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ pageId: lifecycleId, blockId: "missing", checked: true }),
  });
  checker.check(
    "待办切换校验不存在的块",
    badToggle.status === 404,
    `status=${badToggle.status}`,
  );

  const galleryMissing = await req(base, "/api/gallery/usage", {
    headers: { cookie },
  });
  checker.check(
    "图库引用查询缺少 key 返回 400",
    galleryMissing.status === 400,
    `status=${galleryMissing.status}`,
  );

  const syncStatus = await req(base, "/api/sync/status", { headers: { cookie } });
  const syncRun = await req(base, "/api/sync/run", {
    method: "POST",
    headers: { cookie },
  });
  checker.check(
    "同步未配置时安静返回 off 并拒绝执行",
    syncStatus.status === 200 &&
      syncStatus.json()?.configured === false &&
      syncRun.status === 400,
    `status=${syncStatus.json()?.configured} run=${syncRun.status}`,
  );

  console.log("\n── 管理端点补充 ──");
  const events = await req(base, "/api/accounts/events", {
    headers: { cookie },
  });
  const progress = await req(base, "/api/sync/progress", {
    headers: { cookie },
  });
  const cancelSync = await req(base, "/api/sync/cancel", {
    method: "POST",
    headers: { cookie },
  });
  checker.check(
    "账号事件与同步进度可读取",
    events.status === 200 &&
      Array.isArray(events.json()?.events) &&
      progress.status === 200 &&
      cancelSync.status === 200,
    `events=${events.json()?.events?.length} progress=${progress.status} cancel=${cancelSync.status}`,
  );

  const gallery = await req(base, "/api/gallery", { headers: { cookie } });
  const thumb = await rawGet("/api/gallery/thumb/missing/image.png");
  checker.check(
    "图库未配置时优雅降级且缩略图 404",
    gallery.status === 200 &&
      gallery.json()?.ready === false &&
      (gallery.json()?.items ?? []).length === 0 &&
      [403, 404].includes(thumb.status),
    `gallery=${gallery.status}/${gallery.json()?.ready} thumb=${thumb.status}`,
  );

  const usageMissing = await req(base, "/api/attachments/usage", {
    headers: { cookie },
  });
  const usageUnknown = await req(base, "/api/attachments/usage?key=missing-file.png", {
    headers: { cookie },
  });
  checker.check(
    "附件用量查询校验标识并返回空引用",
    usageMissing.status === 400 &&
      usageUnknown.status === 200 &&
      usageUnknown.json()?.total === 0,
    `missing=${usageMissing.status} unknown=${usageUnknown.status} body=${usageUnknown.text.slice(0, 120)}`,
  );

  const orphanForm = new FormData();
  orphanForm.append(
    "file",
    new Blob([Buffer.from("89504e470d0a1a0a", "hex")], {
      type: "image/png",
    }),
    "gap-orphan.png",
  );
  const orphanUpload = await fetch(base + "/api/upload", {
    method: "POST",
    headers: { cookie },
    body: orphanForm,
  });
  const orphanUrl = (await orphanUpload.json().catch(() => null))?.url;
  const orphanName = orphanUrl
    ? new URL(orphanUrl, base).pathname.split("/").pop() ?? ""
    : "";
  const orphansBefore = await req(base, "/api/attachments/orphans", {
    headers: { cookie },
  });
  const orphanListed = (orphansBefore.json()?.items ?? []).some(
    (item) => item.name === orphanName,
  );
  const orphanClean = await req(base, "/api/attachments/orphans", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ keys: [orphanName] }),
  });
  const orphansAfter = await req(base, "/api/attachments/orphans", {
    headers: { cookie },
  });
  checker.check(
    "未引用附件可发现并清理",
    orphanUpload.status === 200 &&
      orphanListed &&
      orphanClean.status === 200 &&
      orphanClean.json()?.deleted === 1 &&
      !(orphansAfter.json()?.items ?? []).some(
        (item) => item.name === orphanName,
      ),
    `upload=${orphanUpload.status} url=${orphanUrl} listed=${orphanListed} deleted=${orphanClean.json()?.deleted} names=${(orphansBefore.json()?.items ?? []).map((item) => item.name).slice(0, 5).join(",")}`,
  );

  console.log("\n── 未配置外部能力时的降级 ──");
  const aiConfig = await req(base, "/api/ai/config", { headers: { cookie } });
  const aiStatuses = {};
  for (const [name, path, body] of [
    ["ask", "/api/ai/ask", { question: "ping" }],
    ["test", "/api/ai/test", {}],
    ["models", "/api/ai/models", {}],
    ["questions", "/api/ai/questions", { pageId: lifecycleId }],
    ["review", "/api/ai/review", {}],
    ["tags", "/api/ai/tags", { text: "拾光测试内容" }],
    ["weekly", "/api/ai/weekly", {}],
    ["inbox", "/api/ai/inbox", {}],
    ["action", "/api/ai/action", { action: "unknown" }],
  ]) {
    const response = await req(base, path, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    aiStatuses[name] = response.status;
  }
  checker.check(
    "AI 未配置时全部优雅拒绝",
    aiConfig.status === 200 &&
      aiConfig.json()?.config?.enabled === false &&
      Object.values(aiStatuses).every((status) => status === 400),
    JSON.stringify(aiStatuses),
  );

  const migrateGet = await req(base, "/api/database/migrate", {
    headers: { cookie },
  });
  const migratePost = await req(base, "/api/database/migrate", {
    method: "POST",
    headers: { cookie },
  });
  const restoreInvalid = await req(base, "/api/databases/restore", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  checker.check(
    "SQLite 下数据库迁移与恢复拒绝非法请求",
    migrateGet.status === 400 &&
      migratePost.status === 400 &&
      restoreInvalid.status === 400,
    `migrate=${migrateGet.status}/${migratePost.status} restore=${restoreInvalid.status}`,
  );

  const bogusShareDb = await rawGet("/api/share/bogus-token/databases/bogus-db");
  const missingGallery = await rawGet("/api/files/gallery/missing-image.png");
  checker.check(
    "伪造分享数据库与缺失图库对象返回 404",
    bogusShareDb.status === 404 && missingGallery.status === 404,
    `share=${bogusShareDb.status} gallery=${missingGallery.status}`,
  );

  console.log("\n── 成员权限负向 ──");
  const workspaces = await req(base, "/api/workspaces", { headers: { cookie } });
  const ownerDefaultWorkspaceId = workspaces.json()?.activeId;

  const memberUsername = `gapmember${Date.now().toString().slice(-6)}`;
  const memberPassword = "Gap-member-123";
  const memberCreate = await req(base, "/api/accounts", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      username: memberUsername,
      password: memberPassword,
      displayName: "Gap Member",
    }),
  });
  const memberId = memberCreate.json()?.account?.id;
  checker.check(
    "创建成员账号",
    memberCreate.status === 201 && Boolean(memberId),
    `status=${memberCreate.status}`,
  );

  const memberSpace = await req(base, "/api/workspaces", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ name: `Gap 成员空间 ${Date.now()}` }),
  });
  const memberSpaceId = memberSpace.json()?.workspace?.id;
  const addMember = await req(base, `/api/workspaces/${memberSpaceId}/members`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: memberUsername, role: "editor" }),
  });
  const memberRowId = addMember.json()?.member?.id;
  const memberLogin = await login(base, memberUsername, memberPassword);
  const memberCookie = memberLogin.pair;
  checker.check(
    "成员以编辑角色加入空间",
    memberSpace.status === 201 &&
      addMember.status === 201 &&
      memberLogin.ok,
    `space=${memberSpace.status} member=${addMember.status} login=${memberLogin.status}`,
  );

  const memberPatchWorkspace = await req(
    base,
    `/api/workspaces/${ownerDefaultWorkspaceId}`,
    {
      method: "PATCH",
      headers: { cookie: memberCookie, "content-type": "application/json" },
      body: JSON.stringify({ name: "成员不该改" }),
    },
  );
  const memberDeleteWorkspace = await req(
    base,
    `/api/workspaces/${ownerDefaultWorkspaceId}?confirm=delete`,
    { method: "DELETE", headers: { cookie: memberCookie } },
  );
  checker.check(
    "成员不能修改或删除未加入的空间",
    memberPatchWorkspace.status === 404 && memberDeleteWorkspace.status === 404,
    `patch=${memberPatchWorkspace.status} delete=${memberDeleteWorkspace.status}`,
  );

  const forbidden = {};
  for (const [name, path, method] of [
    ["备份列表", "/api/backups", "GET"],
    ["版本清理", "/api/versions/prune", "POST"],
    ["同步执行", "/api/sync/run", "POST"],
    ["账号列表", "/api/accounts", "GET"],
    ["安装配置", "/api/setup/config", "POST"],
    ["审计读取", "/api/audit", "GET"],
  ]) {
    const response = await req(base, path, { method, headers: { cookie: memberCookie } });
    forbidden[name] = response.status;
  }
  checker.check(
    "成员访问管理端点全部 403",
    Object.values(forbidden).every((status) => status === 403),
    JSON.stringify(forbidden),
  );

  const ownerSecret = await createPage("Owner Gap Secret");
  const ownerSecretId = ownerSecret.json()?.page?.id;
  const ownerShare = await req(base, `/api/pages/${ownerSecretId}/share`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  const ownerShareToken = ownerShare.json()?.share?.token;
  const memberShares = await req(base, "/api/shares", {
    headers: { cookie: memberCookie },
  });
  const memberSeesOwnerShare = (memberShares.json()?.shares ?? []).some(
    (share) => share.token === ownerShareToken,
  );
  const memberDeleteOwnerShare = await req(
    base,
    `/api/pages/${ownerSecretId}/share?token=${ownerShareToken}`,
    { method: "DELETE", headers: { cookie: memberCookie } },
  );
  checker.check(
    "成员看不到也删不掉他人分享",
    ownerShare.status === 201 &&
      !memberSeesOwnerShare &&
      memberDeleteOwnerShare.status === 403,
    `token=${Boolean(ownerShareToken)} visible=${memberSeesOwnerShare} delete=${memberDeleteOwnerShare.status}`,
  );

  const memberPage = await createPage("Member Gap Page", {
    workspaceId: memberSpaceId,
  });
  const memberPageId = memberPage.json()?.page?.id;
  const memberOwnShare = await req(base, `/api/pages/${memberPageId}/share`, {
    method: "POST",
    headers: { cookie: memberCookie, "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  const memberSharesAfter = await req(base, "/api/shares", {
    headers: { cookie: memberCookie },
  });
  checker.check(
    "成员可管理自己页面上的分享",
    memberPage.status === 201 &&
      memberOwnShare.status === 201 &&
      (memberSharesAfter.json()?.shares ?? []).some(
        (share) => share.pageId === memberPageId,
      ),
    `page=${memberPage.status} share=${memberOwnShare.status}`,
  );

  const offline = await req(base, "/api/offline-index", {
    headers: { cookie: memberCookie },
  });
  const offlineText = JSON.stringify(offline.json() ?? {});
  checker.check(
    "离线索引只包含成员可见页面",
    offline.status === 200 &&
      offlineText.includes("Member Gap Page") &&
      !offlineText.includes("Owner Gap Secret"),
    `status=${offline.status} leak=${offlineText.includes("Owner Gap Secret")}`,
  );

  const memberSearch = await req(
    base,
    `/api/search?q=${encodeURIComponent("Owner Gap Secret")}`,
    { headers: { cookie: memberCookie } },
  );
  checker.check(
    "成员搜索不到他人空间页面",
    memberSearch.status === 200 &&
      (memberSearch.json()?.pages ?? []).length === 0,
    `hits=${memberSearch.json()?.pages?.length ?? 0}`,
  );

  const memberWriteOwnerDoc = await saveDoc(
    ownerSecretId,
    "成员越权写入",
    memberCookie,
  );
  const memberDuplicate = await req(
    base,
    `/api/pages/${ownerSecretId}/duplicate`,
    { method: "POST", headers: { cookie: memberCookie } },
  );
  checker.check(
    "成员不能写入或复制他人页面",
    memberWriteOwnerDoc.status === 403 &&
      (memberDuplicate.status === 403 || memberDuplicate.status === 404),
    `write=${memberWriteOwnerDoc.status} duplicate=${memberDuplicate.status}`,
  );

  const mentionCandidates = await req(
    base,
    `/api/pages/${ownerSecretId}/comments/mentions?q=${encodeURIComponent(memberUsername.slice(0, 8))}`,
    { headers: { cookie } },
  );
  const shareCandidates = await req(
    base,
    `/api/pages/${ownerSecretId}/member-shares/search?q=${encodeURIComponent(memberUsername.slice(0, 8))}`,
    { headers: { cookie } },
  );
  const mentionHasMember = (mentionCandidates.json()?.users ?? []).some(
    (user) => user.username === memberUsername,
  );
  const shareHasMember = (shareCandidates.json()?.users ?? []).some(
    (user) => user.username === memberUsername,
  );
  checker.check(
    "成员候选在提及与分享搜索中出现",
    mentionCandidates.status === 200 &&
      shareCandidates.status === 200 &&
      mentionHasMember &&
      shareHasMember,
    `mention=${mentionHasMember} share=${shareHasMember}`,
  );

  const demote = await req(
    base,
    `/api/workspaces/${memberSpaceId}/members/${memberRowId}`,
    {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ role: "viewer" }),
    },
  );
  const removeMember = await req(
    base,
    `/api/workspaces/${memberSpaceId}/members/${memberRowId}`,
    { method: "DELETE", headers: { cookie } },
  );
  const membersAfter = await req(
    base,
    `/api/workspaces/${memberSpaceId}/members`,
    { headers: { cookie } },
  );
  const memberSpaces = await req(base, "/api/workspaces", {
    headers: { cookie: memberCookie },
  });
  const spaceGone =
    !(memberSpaces.json()?.workspaces ?? []).some(
      (space) => space.id === memberSpaceId,
    );
  checker.check(
    "管理员可调整角色并移除成员",
    demote.status === 200 &&
      demote.json()?.member?.role === "viewer" &&
      removeMember.status === 200 &&
      !(membersAfter.json()?.members ?? []).some(
        (member) => member.id === memberRowId,
      ) &&
      spaceGone,
    `demote=${demote.json()?.member?.role} remove=${removeMember.status} gone=${spaceGone}`,
  );

  const deletionBefore = await req(base, "/api/account/deletion", {
    headers: { cookie: memberCookie },
  });
  const deletionRequest = await req(base, "/api/account/deletion", {
    method: "POST",
    headers: { cookie: memberCookie },
  });
  const deletionAfter = await req(base, "/api/account/deletion", {
    headers: { cookie: memberCookie },
  });
  const deletionCancel = await req(base, "/api/account/deletion", {
    method: "DELETE",
    headers: { cookie: memberCookie },
  });
  const deletionFinal = await req(base, "/api/account/deletion", {
    headers: { cookie: memberCookie },
  });
  const ownerDeletion = await req(base, "/api/account/deletion", {
    method: "POST",
    headers: { cookie },
  });
  checker.check(
    "成员可申请并撤销注销，管理员不可注销",
    deletionBefore.json()?.deletion === null &&
      deletionRequest.status === 200 &&
      Boolean(deletionRequest.json()?.deletion?.deleteAt) &&
      Boolean(deletionAfter.json()?.deletion?.requestedAt) &&
      deletionCancel.status === 200 &&
      deletionFinal.json()?.deletion === null &&
      ownerDeletion.status === 400,
    `request=${deletionRequest.status} owner=${ownerDeletion.status}`,
  );

  console.log("\n── 账户、会话与访问密钥 ──");
  const sessions = await req(base, "/api/auth/sessions", {
    headers: { cookie },
  });
  const revokeOthers = await req(base, "/api/auth/sessions", {
    method: "DELETE",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ others: true }),
  });
  checker.check(
    "登录设备可列出并登出其他设备",
    sessions.status === 200 &&
      Array.isArray(sessions.json()?.sessions) &&
      sessions.json().sessions.length >= 1 &&
      revokeOthers.status === 200,
    `sessions=${sessions.json()?.sessions?.length} revoked=${revokeOthers.json()?.count}`,
  );

  const keyEmpty = await req(base, "/api/account/access-key", {
    headers: { cookie },
  });
  const keyCreate = await req(base, "/api/account/access-key", {
    method: "POST",
    headers: { cookie },
  });
  const accessKey = keyCreate.json()?.accessKey?.key;
  const keySet = await req(base, "/api/account/access-key", {
    headers: { cookie },
  });
  const keyRevoke = await req(base, "/api/account/access-key", {
    method: "DELETE",
    headers: { cookie },
  });
  const keyAfter = await req(base, "/api/account/access-key", {
    headers: { cookie },
  });
  checker.check(
    "访问密钥可创建、查询与吊销",
    keyEmpty.json()?.key === null &&
      keyCreate.status === 200 &&
      typeof accessKey === "string" &&
      accessKey.startsWith("sg_") &&
      Boolean(keySet.json()?.key?.hint) &&
      keyRevoke.status === 200 &&
      keyAfter.json()?.key === null,
    `create=${keyCreate.status} revoke=${keyRevoke.status}`,
  );

  const resetMember = await req(
    base,
    `/api/accounts/${memberId}/reset-password`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ password: "Gap-member-456" }),
    },
  );
  const staleSession = await req(base, "/api/inbox", {
    headers: { cookie: memberCookie },
  });
  const oldMemberLogin = await login(base, memberUsername, memberPassword);
  const newMemberLogin = await login(base, memberUsername, "Gap-member-456");
  checker.check(
    "重置成员密码会失效旧会话与旧密码",
    resetMember.status === 200 &&
      staleSession.status === 401 &&
      !oldMemberLogin.ok &&
      newMemberLogin.ok,
    `reset=${resetMember.status} stale=${staleSession.status} old=${oldMemberLogin.status} new=${newMemberLogin.status}`,
  );

  const revokeMemberSessions = await req(
    base,
    `/api/accounts/${memberId}/sessions`,
    { method: "DELETE", headers: { cookie } },
  );
  checker.check(
    "管理员可强制登出成员会话",
    revokeMemberSessions.status === 200,
    `status=${revokeMemberSessions.status}`,
  );

  const ownerAccounts = await req(base, "/api/accounts", {
    headers: { cookie },
  });
  const ownerId = (ownerAccounts.json()?.accounts ?? []).find(
    (account) => account.username === "gap",
  )?.id;
  const resetOwnerRejected = await req(
    base,
    `/api/accounts/${ownerId}/reset-password`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ password: "Whatever-123" }),
    },
  );
  checker.check(
    "管理员不能通过重置接口改自己密码",
    resetOwnerRejected.status === 400,
    `status=${resetOwnerRejected.status}`,
  );

  const badUsername = await req(base, "/api/account/username", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: "x" }),
  });
  const rename = await req(base, "/api/account/username", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: "gapowner" }),
  });
  const renameAgain = await req(base, "/api/account/username", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: "gapowner2" }),
  });
  const oldNameLogin = await login(base, "gap", "Gap-owner-123");
  const newNameLogin = await login(base, "gapowner", "Gap-owner-123");
  checker.check(
    "登录名可修改且每月限一次",
    badUsername.status === 400 &&
      rename.status === 200 &&
      renameAgain.status === 429 &&
      !oldNameLogin.ok &&
      newNameLogin.ok,
    `rename=${rename.status} again=${renameAgain.status} new=${newNameLogin.status}`,
  );

  const badPassword = await req(base, "/api/account/password", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      currentPassword: "wrong-current",
      newPassword: "Gap-owner-456",
    }),
  });
  const changePassword = await req(base, "/api/account/password", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      currentPassword: "Gap-owner-123",
      newPassword: "Gap-owner-456",
    }),
  });
  const oldPasswordLogin = await login(base, "gapowner", "Gap-owner-123");
  const finalLogin = await login(base, "gapowner", "Gap-owner-456");
  cookie = finalLogin.pair;
  checker.check(
    "修改密码后旧密码失效",
    badPassword.status === 400 &&
      changePassword.status === 200 &&
      !oldPasswordLogin.ok &&
      finalLogin.ok,
    `wrong=${badPassword.status} change=${changePassword.status} old=${oldPasswordLogin.status}`,
  );

  console.log("\n── 本地备份与恢复 ──");
  const retentionBefore = await req(base, "/api/backups/retention", {
    headers: { cookie },
  });
  const retentionSet = await req(base, "/api/backups/retention", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ local: 5, remote: 3 }),
  });
  const retentionAfter = await req(base, "/api/backups/retention", {
    headers: { cookie },
  });
  checker.check(
    "备份保留份数可读写",
    retentionBefore.status === 200 &&
      retentionSet.status === 200 &&
      retentionAfter.json()?.retention?.local === 5 &&
      retentionAfter.json()?.retention?.remote === 3,
    `local=${retentionAfter.json()?.retention?.local} remote=${retentionAfter.json()?.retention?.remote}`,
  );

  const marker = await createPage("备份标记页");
  const markerId = marker.json()?.page?.id;
  const snapshot = await req(base, "/api/backups", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ force: true }),
  });
  const snapshotName = snapshot.json()?.backups?.[0]?.name;
  await req(base, "/api/pages/bulk", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ids: [markerId], action: "delete" }),
  });
  const markerGone = await req(base, `/api/pages/${markerId}`, {
    headers: { cookie },
  });
  const restoreLocal = await req(base, "/api/backups/restore", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ name: snapshotName }),
  });
  const markerBack = await req(base, `/api/pages/${markerId}`, {
    headers: { cookie },
  });
  checker.check(
    "本地快照可恢复删除的页面",
    snapshot.status === 200 &&
      Boolean(snapshotName) &&
      markerGone.status === 404 &&
      restoreLocal.status === 200 &&
      markerBack.status === 200,
    `snapshot=${snapshot.status} restore=${restoreLocal.status} back=${markerBack.status}`,
  );

  const shortPassword = await rawGet(
    "/api/backups/encrypted?password=abc",
  );
  const encrypted = await rawGet(
    "/api/backups/encrypted?password=gap-secret-1",
  );
  checker.check(
    "加密备份需要至少 6 位密码",
    shortPassword.status === 400 &&
      encrypted.status === 200 &&
      encrypted.buffer.length > 1000,
    `short=${shortPassword.status} ok=${encrypted.status} bytes=${encrypted.buffer.length}`,
  );

  const wrongForm = new FormData();
  wrongForm.append(
    "file",
    new Blob([encrypted.buffer], { type: "application/octet-stream" }),
    "backup.sgb",
  );
  wrongForm.append("password", "wrong-secret");
  const wrongRestore = await req(base, "/api/backups/encrypted", {
    method: "POST",
    headers: { cookie },
    body: wrongForm,
  });
  const rightForm = new FormData();
  rightForm.append(
    "file",
    new Blob([encrypted.buffer], { type: "application/octet-stream" }),
    "backup.sgb",
  );
  rightForm.append("password", "gap-secret-1");
  const rightRestore = await req(base, "/api/backups/encrypted", {
    method: "POST",
    headers: { cookie },
    body: rightForm,
  });
  checker.check(
    "加密备份错误密码拒绝、正确密码可恢复",
    wrongRestore.status === 400 && rightRestore.status === 200,
    `wrong=${wrongRestore.status} right=${rightRestore.status}`,
  );

  const memberLoginFinal = await login(base, memberUsername, "Gap-member-456");
  const memberBackups = await req(base, "/api/backups", {
    headers: { cookie: memberLoginFinal.pair },
  });
  const memberRestore = await req(base, "/api/backups/restore", {
    method: "POST",
    headers: { cookie: memberLoginFinal.pair, "content-type": "application/json" },
    body: JSON.stringify({ name: snapshotName }),
  });
  checker.check(
    "成员不能查看或执行本地恢复",
    memberBackups.status === 403 && memberRestore.status === 403,
    `list=${memberBackups.status} restore=${memberRestore.status}`,
  );

  console.log("\n── 会话密钥自动修复 ──");
  const raw = new DatabaseSync(db.dbPath);
  const authRow = raw.prepare("SELECT value FROM meta WHERE key = 'auth'").get();
  const authConfig = authRow ? JSON.parse(authRow.value) : {};
  authConfig.enabled = true;
  authConfig.secret = "";
  raw
    .prepare(
      "INSERT INTO meta (key, value) VALUES ('auth', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(JSON.stringify(authConfig));
  raw.close();

  const healed = await login(base, "gapowner", "Gap-owner-456");
  const healedAuth = await req(base, "/api/auth", {
    headers: { cookie: healed.pair },
  });
  const healedHome = await req(base, "/", { headers: { cookie: healed.pair } });
  checker.check(
    "缺少会话密钥时登录自动补齐并可进入",
    healed.ok &&
      healedAuth.json()?.authenticated === true &&
      healedHome.status === 200,
    `login=${healed.status} auth=${healedAuth.json()?.authenticated} home=${healedHome.status}`,
  );
} finally {
  checker.summary();
  server.stop();
  await sleep(300);
  db.cleanup();
}
process.exit(checker.failed() ? 1 : 0);
