import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  installOwner,
  login,
  makeChecker,
  req,
  resolveChrome,
  startServer,
  tempDb,
} from "./harness.mjs";
import { startS3 } from "./s3-server.mjs";
import { startWebdav } from "./webdav-server.mjs";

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
        dir: temp.dir,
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
  const anonShares = await req(base, "/api/shares");
  checker.check("未登录访问分享列表返回 401", anonShares.status === 401, `status=${anonShares.status}`);
  const anonIndex = await req(base, "/api/offline-index");
  checker.check("未登录访问离线索引返回 401", anonIndex.status === 401, `status=${anonIndex.status}`);
  const anonBackupHealth = await req(base, "/api/backups/health");
  checker.check(
    "未登录访问备份健康接口返回 401",
    anonBackupHealth.status === 401,
    `status=${anonBackupHealth.status}`,
  );

  const health = await req(base, "/api/health");
  checker.check(
    "/api/health 返回 200 且 ok",
    health.status === 200 && health.json()?.ok === true,
    `status=${health.status}`,
  );
  checker.check(
    "健康接口不向匿名暴露诊断字段",
    !("schema" in (health.json() ?? {})) && !("detail" in (health.json() ?? {})),
    health.text.slice(0, 80),
  );
  if (cookie) {
    const ownerHealth = await req(base, "/api/health", { headers: { cookie } });
    checker.check(
      "健康接口向 owner 返回诊断字段",
      Boolean(ownerHealth.json()?.schema) && Boolean(ownerHealth.json()?.detail),
      `status=${ownerHealth.status}`,
    );
    const backupHealth = await req(base, "/api/backups/health", {
      headers: { cookie },
    });
    checker.check(
      "备份健康接口对登录用户可用",
      backupHealth.status === 200 && backupHealth.json()?.ok === true,
      `status=${backupHealth.status}`,
    );
    const csrf = await req(base, "/api/inbox", {
      method: "POST",
      headers: {
        cookie,
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: JSON.stringify({ content: "csrf-probe" }),
    });
    checker.check("跨站写请求被拒绝", csrf.status === 403, `status=${csrf.status}`);
  }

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

  const seeded = await req(base, "/api/pages", { headers: { cookie } });
  const seededPages = seeded.json()?.pages ?? [];
  const manual = seededPages.filter((page) => page.title === "操作手册");
  const manualDoc = manual[0]
    ? await req(base, `/api/pages/${manual[0].id}/doc`, { headers: { cookie } })
    : null;
  checker.check(
    "首次进入自动生成操作手册且不重复",
    seeded.status === 200 &&
      manual.length === 1 &&
      JSON.stringify(manualDoc?.json()?.doc ?? []).includes("快捷键"),
    `status=${seeded.status} count=${manual.length}`,
  );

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
  const docUpdatedAt = readDoc.json()?.updatedAt;
  checker.check("读取文档返回版本号", Boolean(docUpdatedAt), String(docUpdatedAt));

  const stale = await req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc, baseUpdatedAt: "2000-01-01T00:00:00.000Z" }),
  });
  checker.check(
    "过期版本保存返回 409",
    stale.status === 409 && stale.json()?.conflict === true,
    `status=${stale.status}`,
  );

  const fresh = await req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc, baseUpdatedAt: docUpdatedAt }),
  });
  checker.check("匹配版本保存成功", fresh.status === 200, `status=${fresh.status}`);

  const reused = await req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc, baseUpdatedAt: docUpdatedAt }),
  });
  checker.check("重复使用版本号再次冲突", reused.status === 409, `status=${reused.status}`);

  const search = await req(base, `/api/search?q=${encodeURIComponent(title)}`, {
    headers: { cookie },
  });
  checker.check(
    "搜索命中新页面",
    search.status === 200 && search.text.includes(title),
    `status=${search.status}`,
  );

  const uploadForm = new FormData();
  uploadForm.append(
    "file",
    new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }),
    "e2e.png",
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
    const visitorRead = await fetch(base + uploadedBody.url);
    checker.check(
      "分享访客可读取附件（未登录）",
      visitorRead.status === 200 &&
        visitorRead.headers.get("content-type") === "image/png",
      `status=${visitorRead.status}`,
    );
  }

  const sceneFiles = [
    {
      name: "e2e-clip.mp4",
      type: "video/mp4",
      bytes: Buffer.from("00000018667479706d703432", "hex"),
      expect: "video/mp4",
    },
    {
      name: "e2e-doc.pdf",
      type: "application/pdf",
      bytes: Buffer.from("%PDF-1.4\n% e2e\n"),
      expect: "application/pdf",
    },
    {
      name: "e2e-page.html",
      type: "text/html",
      bytes: Buffer.from("<script>alert(1)</script>"),
      expect: "application/octet-stream",
    },
  ];
  for (const file of sceneFiles) {
    const form = new FormData();
    form.append(
      "file",
      new Blob([file.bytes], { type: file.type }),
      file.name,
    );
    const response = await fetch(base + "/api/upload", {
      method: "POST",
      headers: { cookie },
      body: form,
    });
    const body = await response.json().catch(() => null);
    const read =
      typeof body?.url === "string" ? await fetch(base + body.url) : null;
    const disposition = read?.headers.get("content-disposition") ?? "";
    checker.check(
      `分享访客可读取 ${file.type}`,
      response.status === 200 &&
        read?.status === 200 &&
        read.headers.get("content-type") === file.expect &&
        (file.expect !== "application/octet-stream" ||
          disposition.startsWith("attachment")),
      `upload=${response.status} read=${read?.status} type=${read?.headers.get("content-type")}`,
    );
  }
  const offline = await req(base, "/api/offline-index", { headers: { cookie } });
  checker.check(
    "离线索引包含页面正文",
    offline.status === 200 &&
      (offline.json()?.pages ?? []).some(
        (item) => item.id === pageId && String(item.text).includes("e2e 正文"),
      ),
    `status=${offline.status}`,
  );

  let childId = null;
  let siblingId = null;
  const share = await req(base, `/api/pages/${pageId}/share`, {
    method: "POST",
    headers: { cookie },
  });
  const token = share.json()?.share?.token;
  checker.check("创建分享", Boolean(token), token || `status=${share.status}`);
  if (token) {
    const shared = await req(base, `/s/${token}`);
    checker.check("分享页只读可访问", shared.status === 200, `status=${shared.status}`);
    checker.check(
      "分享页输出 OpenGraph 元数据",
      shared.status === 200 &&
        shared.text.includes('property="og:title"') &&
        shared.text.includes(title),
      `status=${shared.status}`,
    );

    const promoted = await req(base, `/api/pages/${pageId}/share`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ token, permission: "commenter" }),
    });
    checker.check(
      "更新链接为可评论",
      promoted.status === 201 &&
        promoted.json()?.share?.permission === "commenter",
      `status=${promoted.status}`,
    );
    const guestComment = await req(base, `/api/share/${token}/comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        body: "访客引用评论",
        blockId: "block-anchor",
        anchorText: "被选中的文字",
      }),
    });
    checker.check(
      "链接分享内嵌评论",
      guestComment.status === 200,
      `status=${guestComment.status}`,
    );
    const guestList = await req(base, `/api/share/${token}/comments`);
    const anchored = (guestList.json()?.comments ?? []).find(
      (item) => item.body === "访客引用评论",
    );
    checker.check(
      "链接评论保留引用锚点",
      anchored?.anchorText === "被选中的文字" &&
        anchored?.blockId === "block-anchor" &&
        !anchored?.authorName,
      JSON.stringify(anchored ?? null),
    );

    const keyed = await req(base, `/api/pages/${pageId}/share`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ accessKey: "e2e-key-123" }),
    });
    const keyToken = keyed.json()?.share?.token;
    checker.check(
      "创建带密钥的分享链接",
      keyed.status === 201 && Boolean(keyToken),
      `status=${keyed.status}`,
    );
    if (keyToken) {
      const locked = await req(base, `/s/${keyToken}`);
      checker.check(
        "未解锁的分享页要求密钥",
        locked.status === 200 && locked.text.includes("这篇分享需要密钥"),
        `status=${locked.status}`,
      );
      checker.check(
        "密钥分享未解锁不泄露标题",
        locked.status === 200 && !locked.text.includes(title),
        `status=${locked.status}`,
      );
      const wrongKey = await req(base, `/api/share/${keyToken}/unlock`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "bad-key" }),
      });
      checker.check(
        "错误密钥被拒绝",
        wrongKey.status === 401,
        `status=${wrongKey.status}`,
      );
      const unlock = await req(base, `/api/share/${keyToken}/unlock`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "e2e-key-123" }),
      });
      const sharePair = (unlock.headers.get("set-cookie") || "").split(";")[0];
      checker.check(
        "正确密钥解锁成功",
        unlock.status === 200 && Boolean(sharePair),
        `status=${unlock.status}`,
      );
      if (sharePair) {
        const unlocked = await req(base, `/s/${keyToken}`, {
          headers: { cookie: sharePair },
        });
        checker.check(
          "解锁后可阅读分享页",
          unlocked.status === 200 &&
            !unlocked.text.includes("这篇分享需要密钥"),
          `status=${unlocked.status}`,
        );
      }
      await req(base, `/api/pages/${pageId}/share?token=${keyToken}`, {
        method: "DELETE",
        headers: { cookie },
      });
    }

    const expired = await req(base, `/api/pages/${pageId}/share`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ expiresAt: "2000-01-01T00:00:00.000Z" }),
    });
    const expiredToken = expired.json()?.share?.token;
    checker.check(
      "创建已过期分享链接",
      expired.status === 201 && Boolean(expiredToken),
      `status=${expired.status}`,
    );
    if (expiredToken) {
      const expiredPage = await req(base, `/s/${expiredToken}`);
      checker.check(
        "过期链接显示失效提示",
        expiredPage.status === 200 &&
          expiredPage.text.includes("分享链接已过期"),
        `status=${expiredPage.status}`,
      );
      await req(base, `/api/pages/${pageId}/share?token=${expiredToken}`, {
        method: "DELETE",
        headers: { cookie },
      });
    }

    const child = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        title: `E2E 子页 ${Date.now()}`,
        parentId: pageId,
      }),
    });
    childId = child.json()?.page?.id ?? null;
    const sibling = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: `E2E 同级页 ${Date.now()}` }),
    });
    siblingId = sibling.json()?.page?.id ?? null;
    checker.check(
      "创建子页与同级页",
      child.status === 201 && sibling.status === 201,
      `child=${child.status} sibling=${sibling.status}`,
    );
    if (childId && siblingId) {
      const childViaLink = await req(base, `/s/${token}/p/${childId}`);
      checker.check(
        "链接分享可访问子页面",
        childViaLink.status === 200,
        `status=${childViaLink.status}`,
      );
      const siblingViaLink = await req(base, `/s/${token}/p/${siblingId}`);
      checker.check(
        "链接分享拒绝同级页面",
        siblingViaLink.status === 404,
        `status=${siblingViaLink.status}`,
      );
    }
  }

  const memberUsername = `member${Date.now().toString().slice(-6)}`;
  const memberPassword = "Member-pass-123";
  const memberCreated = await req(base, "/api/accounts", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: memberUsername, password: memberPassword }),
  });
  const memberId = memberCreated.json()?.account?.id;
  checker.check("创建成员账号", memberCreated.status === 201 && Boolean(memberId), `status=${memberCreated.status}`);

  const memberShare = await req(base, `/api/pages/${pageId}/member-shares`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: memberUsername }),
  });
  checker.check(
    "分享页面给成员",
    memberShare.status === 201 &&
      (memberShare.json()?.members ?? []).some((item) => item.username === memberUsername),
    `status=${memberShare.status}`,
  );

  const memberLogin = await login(base, memberUsername, memberPassword);
  if (memberLogin.ok) {
    const mine = await req(base, "/api/shared-with-me", {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "成员在与我分享看到页面",
      mine.status === 200 &&
        (mine.json()?.pages ?? []).some(
          (item) => item.pageId === pageId && item.role === "viewer",
        ),
      `status=${mine.status}`,
    );
    const memberRead = await req(base, `/shared/${pageId}`, {
      headers: { cookie: memberLogin.pair },
    });
    checker.check("成员只读访问分享页", memberRead.status === 200, `status=${memberRead.status}`);

    const secretTitle = `private-${Date.now()}`;
    const privatePage = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: secretTitle }),
    });
    const privateId = privatePage.json()?.page?.id;
    const idor = privateId
      ? await req(base, `/api/pages/${privateId}`, {
          headers: { cookie: memberLogin.pair },
        })
      : { status: 0 };
    checker.check(
      "成员无法按 ID 读取未分享页面",
      Boolean(privateId) && idor.status === 404,
      `status=${idor.status}`,
    );
    const memberPages = await req(base, "/api/pages", {
      headers: { cookie: memberLogin.pair },
    });
    const memberPageIds = new Set(
      (memberPages.json()?.pages ?? []).map((item) => item.id),
    );
    checker.check(
      "成员页面列表不包含他人空间页面",
      memberPages.status === 200 && Boolean(privateId) && !memberPageIds.has(privateId),
      `status=${memberPages.status} count=${memberPageIds.size}`,
    );
    const semantic = await req(
      base,
      `/api/search/semantic?q=${encodeURIComponent(secretTitle)}`,
      { headers: { cookie: memberLogin.pair } },
    );
    const leaked = (semantic.json()?.pages ?? []).some(
      (item) => item.id === privateId,
    );
    checker.check(
      "语义搜索不返回其他账号页面",
      semantic.status === 200 && !leaked,
      `status=${semantic.status}`,
    );

    const ownerNote = await req(base, "/api/inbox", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ content: `owner-note-${Date.now()}` }),
    });
    const memberNote = await req(base, "/api/inbox", {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ content: `member-note-${Date.now()}` }),
    });
    const ownerInboxList = await req(base, "/api/inbox", { headers: { cookie } });
    const memberInboxList = await req(base, "/api/inbox", {
      headers: { cookie: memberLogin.pair },
    });
    const ownerIds = new Set((ownerInboxList.json()?.items ?? []).map((item) => item.id));
    const memberIds = new Set((memberInboxList.json()?.items ?? []).map((item) => item.id));
    checker.check(
      "收件箱按账号隔离",
      ownerNote.status === 201 &&
        memberNote.status === 201 &&
        !memberIds.has(ownerNote.json()?.item?.id) &&
        !ownerIds.has(memberNote.json()?.item?.id),
      `owner=${ownerInboxList.status} member=${memberInboxList.status}`,
    );

    const identityHijack = await req(base, "/api/app-identity", {
      method: "PUT",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ name: "hijacked" }),
    });
    checker.check(
      "普通成员不能修改全局站点标识",
      identityHijack.status === 403,
      `status=${identityHijack.status}`,
    );

    const permissionEscalation = await req(
      base,
      `/api/pages/${pageId}/permissions`,
      {
        method: "POST",
        headers: { cookie: memberLogin.pair, "content-type": "application/json" },
        body: JSON.stringify({ accountId: memberId, role: "manager" }),
      },
    );
    checker.check(
      "只读成员不能授予页面管理权限",
      permissionEscalation.status === 403,
      `status=${permissionEscalation.status}`,
    );
    if (childId && siblingId) {
      const childMine = await req(base, `/shared/${childId}`, {
        headers: { cookie: memberLogin.pair },
      });
      const siblingMine = await req(base, `/shared/${siblingId}`, {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "成员分享覆盖子页面",
        childMine.status === 200 && siblingMine.status === 404,
        `child=${childMine.status} sibling=${siblingMine.status}`,
      );
    }
    const viewerComment = await req(base, `/api/pages/${pageId}/comments`, {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ body: "只读成员不该能评论" }),
    });
    checker.check("只读成员不能评论", viewerComment.status === 403, `status=${viewerComment.status}`);

    const writeDoc = (who, text) =>
      req(base, `/api/pages/${pageId}/doc`, {
        method: "PUT",
        headers: { cookie: who, "content-type": "application/json" },
        body: JSON.stringify({
          doc: [
            {
              id: "read-only-write",
              type: "paragraph",
              props: { textAlignment: "left" },
              content: [{ type: "text", text, styles: {} }],
              children: [],
            },
          ],
        }),
      });
    const viewerWrite = await writeDoc(memberLogin.pair, "只读成员不该能写入");
    checker.check("查看者无法写入正文", viewerWrite.status === 403, `status=${viewerWrite.status}`);

    const viewerTodo = await req(base, "/api/review/todos", {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ pageId, blockId: "todo-guard" }),
    });
    checker.check("查看者不能完成他人页面待办", viewerTodo.status === 403, `status=${viewerTodo.status}`);

    // 知识图谱：保存页面链接、返回边、可见性隔离
    const graphSource = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: `图谱源页 ${Date.now()}` }),
    });
    const graphTarget = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: `图谱目标页 ${Date.now()}` }),
    });
    const graphSourceId = graphSource.json()?.page?.id;
    const graphTargetId = graphTarget.json()?.page?.id;
    const graphTargetTitle = graphTarget.json()?.page?.title ?? "";
    const graphSaved = await req(base, `/api/pages/${graphSourceId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [
          {
            id: "graph-link",
            type: "paragraph",
            props: { textAlignment: "left" },
            content: [
              {
                type: "pageLink",
                props: { pageId: graphTargetId, title: graphTargetTitle },
              },
              { type: "text", text: ` [[${graphTargetTitle}]]`, styles: {} },
            ],
            children: [],
          },
        ],
      }),
    });
    checker.check(
      "保存含页面链接的文档",
      Boolean(graphSourceId) && Boolean(graphTargetId) && graphSaved.status === 200,
      `source=${graphSource.status} target=${graphTarget.status} save=${graphSaved.status}`,
    );
    const ownerGraph = await req(base, "/api/graph", { headers: { cookie } });
    const ownerGraphNodes = ownerGraph.json()?.nodes ?? [];
    const ownerGraphEdges = ownerGraph.json()?.edges ?? [];
    checker.check(
      "图谱返回页面链接关系",
      ownerGraph.status === 200 &&
        ownerGraphNodes.some((node) => node.id === graphSourceId) &&
        ownerGraphNodes.some((node) => node.id === graphTargetId) &&
        ownerGraphEdges.some(
          (edge) => edge.source === graphSourceId && edge.target === graphTargetId,
        ) &&
        (ownerGraph.json()?.stats?.links ?? 0) >= 1,
      `status=${ownerGraph.status} nodes=${ownerGraphNodes.length} edges=${ownerGraphEdges.length}`,
    );
    const memberGraph = await req(base, "/api/graph", {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "成员图谱不含未加入空间的页面",
      memberGraph.status === 200 &&
        !(memberGraph.json()?.nodes ?? []).some(
          (node) => node.id === graphSourceId || node.id === graphTargetId,
        ),
      `status=${memberGraph.status} nodes=${(memberGraph.json()?.nodes ?? []).length}`,
    );
    const anonymousGraph = await req(base, "/api/graph");
    checker.check("匿名访问图谱返回 401", anonymousGraph.status === 401, `status=${anonymousGraph.status}`);

    // 模板市场：声明式模板包安装 → 模板入口 → 停用/启用 → 卸载。
    const ownerMarket = await req(base, "/api/market", { headers: { cookie } });
    const marketPacks = ownerMarket.json()?.packs ?? [];
    checker.check(
      "市场返回模板包目录",
      ownerMarket.status === 200 &&
        ownerMarket.json()?.canManage === true &&
        marketPacks.length >= 3 &&
        marketPacks.every(
          (pack) =>
            Array.isArray(pack.pages) &&
            pack.pages.length >= 2 &&
            pack.pages.every((page) => Array.isArray(page.outline)),
        ),
      `status=${ownerMarket.status} packs=${marketPacks.length}`,
    );
    const anonymousMarket = await req(base, "/api/market");
    checker.check("匿名访问市场返回 401", anonymousMarket.status === 401, `status=${anonymousMarket.status}`);
    const memberMarket = await req(base, "/api/market", {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "成员可浏览市场但没有管理权限",
      memberMarket.status === 200 && memberMarket.json()?.canManage === false,
      `status=${memberMarket.status}`,
    );
    const anonymousPack = await req(base, "/api/market/project-kickoff");
    checker.check(
      "匿名读取模板包详情返回 401",
      anonymousPack.status === 401,
      `status=${anonymousPack.status}`,
    );
    const missingPack = await req(base, "/api/market/not-a-pack", {
      headers: { cookie },
    });
    checker.check(
      "读取不存在的模板包返回 404",
      missingPack.status === 404,
      `status=${missingPack.status}`,
    );
    const ownerPack = await req(base, "/api/market/project-kickoff", {
      headers: { cookie },
    });
    checker.check(
      "读取模板包详情包含页面大纲",
      ownerPack.status === 200 &&
        ownerPack.json()?.canManage === true &&
        ownerPack.json()?.pack?.id === "project-kickoff" &&
        (ownerPack.json()?.pack?.pages ?? []).every((page) =>
          Array.isArray(page.outline),
        ),
      `status=${ownerPack.status}`,
    );
    const memberPack = await req(base, "/api/market/project-kickoff", {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "成员可读取模板包详情但无管理权限",
      memberPack.status === 200 && memberPack.json()?.canManage === false,
      `status=${memberPack.status}`,
    );
    const memberInstall = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff" }),
    });
    checker.check("成员不能安装模板包", memberInstall.status === 403, `status=${memberInstall.status}`);
    const marketInstall = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff" }),
    });
    checker.check(
      "管理员安装模板包",
      marketInstall.status === 201 &&
        marketInstall.json()?.install?.status === "enabled" &&
        marketInstall.json()?.install?.templateCount === 3,
      `status=${marketInstall.status} count=${marketInstall.json()?.install?.templateCount}`,
    );
    const templatesAfterInstall = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "安装后模板出现在我的模板",
      templatesAfterInstall.status === 200 &&
        (templatesAfterInstall.json()?.templates ?? []).some(
          (template) => template.name === "项目章程",
        ),
      `status=${templatesAfterInstall.status}`,
    );
    const marketTemplate = (templatesAfterInstall.json()?.templates ?? []).find(
      (template) => template.name === "项目章程",
    );
    const anonymousTemplates = await req(base, "/api/templates");
    checker.check(
      "匿名读取模板返回 401",
      anonymousTemplates.status === 401,
      `status=${anonymousTemplates.status}`,
    );
    const workspaceList = await req(base, "/api/workspaces", {
      headers: { cookie },
    });
    const workspaceId = workspaceList.json()?.workspaces?.[0]?.id;
    const ownerTemplateSaved = await req(base, "/api/templates", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        name: "权限测试模板",
        description: "P0 模板权限",
        title: "权限测试模板",
        doc: "[]",
        workspaceId,
      }),
    });
    const ownerTemplateId = ownerTemplateSaved.json()?.template?.id;
    checker.check(
      "管理员在指定工作空间保存模板",
      ownerTemplateSaved.status === 201 &&
        Boolean(ownerTemplateId) &&
        ownerTemplateSaved.json()?.template?.workspaceId === workspaceId,
      `status=${ownerTemplateSaved.status} ws=${workspaceId}`,
    );
    const ownerTemplateList = await req(
      base,
      `/api/templates?workspaceId=${encodeURIComponent(String(workspaceId))}`,
      { headers: { cookie } },
    );
    checker.check(
      "模板按工作空间返回且管理员可删除",
      ownerTemplateList.status === 200 &&
        (ownerTemplateList.json()?.templates ?? []).some(
          (template) =>
            template.id === ownerTemplateId && template.canDelete === true,
        ),
      `status=${ownerTemplateList.status}`,
    );
    const memberTemplates = await req(base, "/api/templates", {
      headers: { cookie: memberLogin.pair },
    });
    const memberTemplateRows = memberTemplates.json()?.templates ?? [];
    const memberMarketTemplate = memberTemplateRows.find(
      (template) => template.name === "项目章程",
    );
    checker.check(
      "成员看不到其他工作空间模板且不能删市场模板",
      memberTemplates.status === 200 &&
        Boolean(memberMarketTemplate) &&
        memberMarketTemplate.canDelete === false &&
        !memberTemplateRows.some((template) => template.id === ownerTemplateId),
      `status=${memberTemplates.status} count=${memberTemplateRows.length}`,
    );
    const memberDeleteMarket = await req(
      base,
      `/api/templates/${marketTemplate?.id ?? "missing"}`,
      { method: "DELETE", headers: { cookie: memberLogin.pair } },
    );
    checker.check(
      "成员删除市场模板返回 403",
      memberDeleteMarket.status === 403,
      `status=${memberDeleteMarket.status}`,
    );
    const memberDeleteOwner = await req(
      base,
      `/api/templates/${ownerTemplateId ?? "missing"}`,
      { method: "DELETE", headers: { cookie: memberLogin.pair } },
    );
    checker.check(
      "成员删除他人模板返回 403",
      memberDeleteOwner.status === 403,
      `status=${memberDeleteOwner.status}`,
    );
    const foreignWorkspace = await req(base, "/api/workspaces", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ name: "模板隔离空间" }),
    });
    const foreignWorkspaceId = foreignWorkspace.json()?.workspace?.id;
    const memberTemplateCreate = await req(base, "/api/templates", {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({
        name: "成员模板",
        doc: "[]",
        workspaceId: foreignWorkspaceId,
      }),
    });
    checker.check(
      "成员不能向未加入的工作空间保存模板",
      foreignWorkspace.status === 201 &&
        Boolean(foreignWorkspaceId) &&
        memberTemplateCreate.status === 403,
      `ws=${foreignWorkspace.status} create=${memberTemplateCreate.status}`,
    );
    const ownerTemplateDelete = await req(
      base,
      `/api/templates/${ownerTemplateId ?? "missing"}`,
      { method: "DELETE", headers: { cookie } },
    );
    checker.check(
      "管理员删除自己工作空间的模板",
      ownerTemplateDelete.status === 200,
      `status=${ownerTemplateDelete.status}`,
    );

    checker.check(
      "安装记录包含模板包版本",
      marketInstall.json()?.install?.version === "1.0.0",
      `version=${marketInstall.json()?.install?.version}`,
    );
    const marketUpgradeLatest = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff", action: "upgrade" }),
    });
    checker.check(
      "已是最新版本时升级返回 409",
      marketUpgradeLatest.status === 409,
      `status=${marketUpgradeLatest.status}`,
    );
    const marketBadAction = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff", action: "bogus" }),
    });
    checker.check(
      "不支持的操作返回 400",
      marketBadAction.status === 400,
      `status=${marketBadAction.status}`,
    );
    const templatesBeforeRepair = await req(base, "/api/templates", {
      headers: { cookie },
    });
    const milestoneTemplate = (templatesBeforeRepair.json()?.templates ?? []).find(
      (template) => template.name === "里程碑计划",
    );
    const milestoneDelete = await req(
      base,
      `/api/templates/${milestoneTemplate?.id ?? "missing"}`,
      { method: "DELETE", headers: { cookie } },
    );
    const marketAfterDelete = await req(base, "/api/market", {
      headers: { cookie },
    });
    const kickoffAfterDelete = (marketAfterDelete.json()?.packs ?? []).find(
      (pack) => pack.id === "project-kickoff",
    );
    checker.check(
      "删除市场模板后安装记录显示缺失",
      milestoneDelete.status === 200 &&
        kickoffAfterDelete?.install?.templateCount === 2,
      `delete=${milestoneDelete.status} count=${kickoffAfterDelete?.install?.templateCount}`,
    );
    const marketRepair = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff", action: "repair" }),
    });
    const templatesAfterRepair = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "修复后模板恢复完整",
      marketRepair.status === 201 &&
        marketRepair.json()?.install?.templateCount === 3 &&
        marketRepair.json()?.install?.version === "1.0.0" &&
        (templatesAfterRepair.json()?.templates ?? []).some(
          (template) => template.name === "里程碑计划",
        ),
      `status=${marketRepair.status} count=${marketRepair.json()?.install?.templateCount}`,
    );

    const marketReinstall = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff" }),
    });
    checker.check("重复安装返回 409", marketReinstall.status === 409, `status=${marketReinstall.status}`);
    const marketDisabled = await req(base, "/api/market/project-kickoff/status", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    });
    const templatesAfterDisable = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "停用后移除模板入口",
      marketDisabled.status === 200 &&
        marketDisabled.json()?.install?.status === "disabled" &&
        !(templatesAfterDisable.json()?.templates ?? []).some(
          (template) => template.name === "项目章程",
        ),
      `status=${marketDisabled.status}`,
    );
    const marketEnabled = await req(base, "/api/market/project-kickoff/status", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const templatesAfterEnable = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "启用后恢复模板入口",
      marketEnabled.status === 200 &&
        marketEnabled.json()?.install?.status === "enabled" &&
        marketEnabled.json()?.install?.templateCount === 3 &&
        (templatesAfterEnable.json()?.templates ?? []).some(
          (template) => template.name === "项目章程",
        ),
      `status=${marketEnabled.status}`,
    );
    const marketUninstall = await req(base, "/api/market/project-kickoff", {
      method: "DELETE",
      headers: { cookie },
    });
    const marketAfterUninstall = await req(base, "/api/market", {
      headers: { cookie },
    });
    const templatesAfterUninstall = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "卸载后清理安装记录与模板",
      marketUninstall.status === 200 &&
        (marketAfterUninstall.json()?.packs ?? []).every(
          (pack) => pack.id !== "project-kickoff" || pack.install === null,
        ) &&
        !(templatesAfterUninstall.json()?.templates ?? []).some(
          (template) => template.name === "项目章程",
        ),
      `status=${marketUninstall.status}`,
    );
    const memberUninstall = await req(base, "/api/market/project-kickoff", {
      method: "DELETE",
      headers: { cookie: memberLogin.pair },
    });
    checker.check("成员不能卸载模板包", memberUninstall.status === 403, `status=${memberUninstall.status}`);
    const marketRepairGone = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "project-kickoff", action: "repair" }),
    });
    checker.check(
      "修复未安装的模板包返回 404",
      marketRepairGone.status === 404,
      `status=${marketRepairGone.status}`,
    );

    const exported = await req(
      base,
      "/api/market/export?packId=project-kickoff",
      { headers: { cookie } },
    );
    checker.check(
      "导出内置模板包",
      exported.status === 200 &&
        exported.json()?.format === "shiguang-template-market" &&
        exported.json()?.packs?.[0]?.id === "project-kickoff" &&
        (exported.json()?.packs?.[0]?.pages ?? []).length === 3,
      `status=${exported.status} packs=${(exported.json()?.packs ?? []).length}`,
    );
    const anonymousExport = await req(
      base,
      "/api/market/export?packId=project-kickoff",
    );
    checker.check(
      "匿名导出模板包返回 401",
      anonymousExport.status === 401,
      `status=${anonymousExport.status}`,
    );
    const memberExport = await req(
      base,
      "/api/market/export?packId=project-kickoff",
      { headers: { cookie: memberLogin.pair } },
    );
    checker.check(
      "成员导出模板包返回 403",
      memberExport.status === 403,
      `status=${memberExport.status}`,
    );

    const customPack = {
      id: "e2e-custom",
      name: "E2E 模板包",
      version: "2.1.0",
      description: "导入导出测试",
      tags: ["测试"],
      pages: [
        {
          name: "自定义首页",
          title: "自定义首页",
          icon: "🧪",
          description: "导入测试",
          blocks: [
            {
              type: "paragraph",
              props: {},
              content: [{ type: "text", text: "自定义内容", styles: {} }],
              children: [],
            },
          ],
        },
      ],
    };
    const customImport = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ pack: customPack }),
    });
    checker.check(
      "导入自定义模板包",
      customImport.status === 201 && customImport.json()?.pack?.id === "e2e-custom",
      `status=${customImport.status}`,
    );
    const memberImport = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ pack: { ...customPack, id: "e2e-member" } }),
    });
    checker.check(
      "成员不能导入模板包",
      memberImport.status === 403,
      `status=${memberImport.status}`,
    );
    const badImport = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ pack: { id: "Bad ID", name: "x", pages: [] } }),
    });
    checker.check(
      "非法模板包返回 400",
      badImport.status === 400,
      `status=${badImport.status}`,
    );
    const builtinImport = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ pack: { ...customPack, id: "project-kickoff" } }),
    });
    checker.check(
      "与内置 id 冲突返回 409",
      builtinImport.status === 409,
      `status=${builtinImport.status}`,
    );
    const marketWithCustom = await req(base, "/api/market", {
      headers: { cookie },
    });
    const customView = (marketWithCustom.json()?.packs ?? []).find(
      (pack) => pack.id === "e2e-custom",
    );
    checker.check(
      "市场目录包含自定义模板包",
      marketWithCustom.status === 200 &&
        customView?.custom === true &&
        customView?.version === "2.1.0",
      `status=${marketWithCustom.status} custom=${customView?.custom}`,
    );
    const customExport = await req(
      base,
      "/api/market/export?packId=e2e-custom",
      { headers: { cookie } },
    );
    checker.check(
      "导出自定义模板包保留页面内容",
      customExport.status === 200 &&
        customExport.json()?.packs?.[0]?.pages?.[0]?.name === "自定义首页",
      `status=${customExport.status}`,
    );
    const customInstall = await req(base, "/api/market/install", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ packId: "e2e-custom" }),
    });
    const customTemplates = await req(base, "/api/templates", {
      headers: { cookie },
    });
    checker.check(
      "安装自定义模板包",
      customInstall.status === 201 &&
        customInstall.json()?.install?.templateCount === 1 &&
        (customTemplates.json()?.templates ?? []).some(
          (template) => template.name === "自定义首页",
        ),
      `status=${customInstall.status} count=${customInstall.json()?.install?.templateCount}`,
    );
    const removeInstalled = await req(base, "/api/market/packs/e2e-custom", {
      method: "DELETE",
      headers: { cookie },
    });
    checker.check(
      "已安装的自定义模板包不能删除",
      removeInstalled.status === 409,
      `status=${removeInstalled.status}`,
    );
    await req(base, "/api/market/e2e-custom", {
      method: "DELETE",
      headers: { cookie },
    });
    const removeCustom = await req(base, "/api/market/packs/e2e-custom", {
      method: "DELETE",
      headers: { cookie },
    });
    const marketAfterRemove = await req(base, "/api/market", {
      headers: { cookie },
    });
    checker.check(
      "卸载后可删除自定义模板包",
      removeCustom.status === 200 &&
        (marketAfterRemove.json()?.packs ?? []).every(
          (pack) => pack.id !== "e2e-custom",
        ),
      `status=${removeCustom.status}`,
    );
    const removeBuiltin = await req(base, "/api/market/packs/project-kickoff", {
      method: "DELETE",
      headers: { cookie },
    });
    checker.check(
      "内置模板包不可删除",
      removeBuiltin.status === 409,
      `status=${removeBuiltin.status}`,
    );
    const bundlePacks = ["a", "b"].map((suffix) => ({
      id: `e2e-bundle-${suffix}`,
      name: `E2E 合集 ${suffix}`,
      version: "1.0.0",
      tags: ["合集"],
      pages: [
        {
          name: `合集页面 ${suffix}`,
          blocks: [
            {
              type: "paragraph",
              props: {},
              content: [{ type: "text", text: "合集内容", styles: {} }],
              children: [],
            },
          ],
        },
      ],
    }));
    const bundle = {
      format: "shiguang-template-market",
      version: 1,
      exportedAt: new Date().toISOString(),
      packs: bundlePacks,
    };
    const bundleImport = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(bundle),
    });
    checker.check(
      "导入模板包合集",
      bundleImport.status === 201 &&
        bundleImport.json()?.packs?.length === 2 &&
        (bundleImport.json()?.overwritten ?? []).length === 0,
      `status=${bundleImport.status} packs=${bundleImport.json()?.packs?.length}`,
    );
    const bundleAgain = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(bundle),
    });
    checker.check(
      "重复导入合集返回覆盖记录",
      bundleAgain.status === 201 &&
        ["e2e-bundle-a", "e2e-bundle-b"].every((id) =>
          (bundleAgain.json()?.overwritten ?? []).includes(id),
        ),
      `status=${bundleAgain.status} overwritten=${(bundleAgain.json()?.overwritten ?? []).join(",")}`,
    );
    const bundleBadVersion = await req(base, "/api/market/packs", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ ...bundle, version: 99 }),
    });
    checker.check(
      "不支持的合集版本返回 400",
      bundleBadVersion.status === 400,
      `status=${bundleBadVersion.status}`,
    );
    const exportAll = await req(base, "/api/market/export", {
      headers: { cookie },
    });
    const exportAllIds = (exportAll.json()?.packs ?? []).map((pack) => pack.id);
    checker.check(
      "导出全部模板包",
      exportAll.status === 200 &&
        exportAll.json()?.format === "shiguang-template-market" &&
        exportAllIds.includes("project-kickoff") &&
        exportAllIds.includes("e2e-bundle-a") &&
        exportAllIds.includes("e2e-bundle-b"),
      `status=${exportAll.status} packs=${exportAllIds.length}`,
    );
    const concurrentInstalls = await Promise.all(
      [0, 1, 2, 3].map(() =>
        req(base, "/api/market/install", {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ packId: "project-kickoff" }),
        }),
      ),
    );
    const concurrentStatuses = concurrentInstalls.map((item) => item.status);
    const concurrentTemplates = await req(base, "/api/templates", {
      headers: { cookie },
    });
    const concurrentMarket = await req(base, "/api/market", {
      headers: { cookie },
    });
    const concurrentInstall = (concurrentMarket.json()?.packs ?? []).find(
      (pack) => pack.id === "project-kickoff",
    )?.install;
    checker.check(
      "并发安装只成功一次且不重复建模板",
      concurrentStatuses.filter((status) => status === 201).length === 1 &&
        concurrentStatuses.filter((status) => status === 409).length === 3 &&
        (concurrentTemplates.json()?.templates ?? []).filter(
          (template) => template.name === "项目章程",
        ).length === 1 &&
        concurrentInstall?.templateCount === 3,
      `statuses=${concurrentStatuses.sort().join(",")} count=${concurrentInstall?.templateCount}`,
    );
    const concurrentCleanup = await req(base, "/api/market/project-kickoff", {
      method: "DELETE",
      headers: { cookie },
    });
    checker.check(
      "并发测试后清理安装记录",
      concurrentCleanup.status === 200,
      `status=${concurrentCleanup.status}`,
    );

    const offPage = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: `离线资源归属 ${Date.now()}` }),
    });
    const offPageId = offPage.json()?.page?.id;
    await req(base, `/api/pages/${offPageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [
          {
            id: "offline-owner-block",
            type: "paragraph",
            props: { textAlignment: "left" },
            content: [{ type: "text", text: "离线图 offline-asset://offline-e2e", styles: {} }],
            children: [],
          },
        ],
      }),
    });
    const finalizeBody = JSON.stringify({
      from: "offline-asset://offline-e2e",
      to: "/api/files/offline-e2e.txt",
    });
    const memberFinalize = await req(base, "/api/offline-assets/finalize", {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: finalizeBody,
    });
    checker.check(
      "成员不能替换无权页面的离线资源",
      memberFinalize.status === 200 && memberFinalize.json()?.count === 0,
      `status=${memberFinalize.status} count=${memberFinalize.json()?.count}`,
    );
    const ownerFinalize = await req(base, "/api/offline-assets/finalize", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: finalizeBody,
    });
    const offDoc = await req(base, `/api/pages/${offPageId}/doc`, {
      headers: { cookie },
    });
    checker.check(
      "所有者替换离线资源生效",
      ownerFinalize.status === 200 &&
        ownerFinalize.json()?.count >= 1 &&
        offDoc.text.includes("/api/files/offline-e2e.txt"),
      `status=${ownerFinalize.status} count=${ownerFinalize.json()?.count}`,
    );

    const upgraded = await req(base, `/api/pages/${pageId}/member-shares`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ username: memberUsername, role: "commenter" }),
    });
    checker.check(
      "把成员权限改为可评论",
      upgraded.status === 201 &&
        (upgraded.json()?.members ?? []).some(
          (item) => item.username === memberUsername && item.role === "commenter",
        ),
      `status=${upgraded.status}`,
    );

    const commenterWrite = await writeDoc(memberLogin.pair, "可评论成员不该能改正文");
    checker.check("评论者不能改正文", commenterWrite.status === 403, `status=${commenterWrite.status}`);

    const commenterComment = await req(base, `/api/pages/${pageId}/comments`, {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({
        body: "可评论成员的评论",
        blockId: "block-1",
        anchorText: "引用段落",
      }),
    });
    checker.check("可评论成员能发表评论", commenterComment.status === 201, `status=${commenterComment.status}`);
    const commenterList = await req(base, `/api/pages/${pageId}/comments`, {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "可评论成员能读取评论",
      commenterList.status === 200 &&
        commenterList.text.includes("可评论成员的评论"),
      `status=${commenterList.status}`,
    );
    const authoredComment = (commenterList.json()?.comments ?? []).find(
      (item) => item.body === "可评论成员的评论",
    );
    checker.check(
      "评论记录作者与引用",
      authoredComment?.authorUsername === memberUsername &&
        Boolean(authoredComment?.authorName) &&
        authoredComment?.anchorText === "引用段落" &&
        authoredComment?.blockId === "block-1",
      JSON.stringify(authoredComment ?? null),
    );
    const commenterPage = await req(base, `/shared/${pageId}`, {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "可评论分享页显示评论区",
      commenterPage.status === 200 && commenterPage.text.includes("写下你的评论"),
      `status=${commenterPage.status}`,
    );

    // 文件下载权限：分享页不下发被禁文件的真实地址，服务端仍拦截直连。
    const uploadOne = async (filename, content) => {
      const form = new FormData();
      form.append("file", new Blob([content], { type: "text/plain" }), filename);
      const res = await fetch(base + "/api/upload", {
        method: "POST",
        headers: { cookie },
        body: form,
      });
      return res.ok ? (await res.json()).url : null;
    };
    const secretUrl = await uploadOne("机密.txt", "机密内容");
    const publicUrl = await uploadOne("公开.txt", "公开内容");
    checker.check(
      "上传下载权限测试附件",
      Boolean(secretUrl && publicUrl),
      "",
    );
    if (secretUrl && publicUrl) {
      const permPage = await req(base, "/api/pages", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: "下载权限 e2e" }),
      });
      const permPageId = permPage.json()?.page?.id;
      const permDoc = await req(base, `/api/pages/${permPageId}/doc`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          doc: [
            {
              id: "perm-secret",
              type: "file",
              props: { url: secretUrl, caption: "", name: "机密.txt" },
              children: [],
            },
            {
              id: "perm-public",
              type: "file",
              props: { url: publicUrl, caption: "", name: "公开.txt" },
              children: [],
            },
          ],
        }),
      });
      checker.check("保存文件块文档", permDoc.status === 200, `status=${permDoc.status}`);
      const permDeny = await req(base, "/api/files/permissions", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          url: secretUrl,
          pageId: permPageId,
          allowDownload: false,
        }),
      });
      checker.check(
        "禁止下载附件",
        permDeny.status === 200 && permDeny.json()?.allowDownload === false,
        `status=${permDeny.status}`,
      );
      const permShare = await req(base, `/api/pages/${permPageId}/share`, {
        method: "POST",
        headers: { cookie },
      });
      const permToken = permShare.json()?.share?.token;
      const permHtml = await req(base, `/s/${permToken}`);
      checker.check(
        "分享页不含被禁文件真实地址",
        permHtml.status === 200 &&
          !permHtml.text.includes(secretUrl) &&
          permHtml.text.includes("#denied-file"),
        `status=${permHtml.status}`,
      );
      checker.check(
        "分享页保留允许文件地址",
        permHtml.text.includes(publicUrl),
        "",
      );
      const anonSecret = await req(base, secretUrl);
      checker.check("匿名直连被禁文件 403", anonSecret.status === 403, `status=${anonSecret.status}`);
      const anonPublic = await req(base, publicUrl);
      checker.check("匿名直连允许文件 200", anonPublic.status === 200, `status=${anonPublic.status}`);
      const ownerSecret = await req(base, secretUrl, { headers: { cookie } });
      checker.check("上传者仍可下载", ownerSecret.status === 200, `status=${ownerSecret.status}`);
      const ownerPermDoc = await req(base, `/api/pages/${permPageId}/doc`, {
        headers: { cookie },
      });
      checker.check(
        "编辑器文档保留真实地址",
        ownerPermDoc.text.includes(secretUrl),
        "",
      );
      const memberSecretDenied = await req(base, secretUrl, {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "非页面成员直连被禁文件 403",
        memberSecretDenied.status === 403,
        `status=${memberSecretDenied.status}`,
      );
      const memberShareHtml = await req(base, `/s/${permToken}`, {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "非页面成员分享页仍为占位",
        memberShareHtml.status === 200 &&
          !memberShareHtml.text.includes(secretUrl) &&
          memberShareHtml.text.includes("#denied-file"),
        `status=${memberShareHtml.status}`,
      );
      const grantMember = await req(
        base,
        `/api/pages/${permPageId}/member-shares`,
        {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ username: memberUsername }),
        },
      );
      checker.check(
        "把下载权限页分享给成员",
        grantMember.status === 201,
        `status=${grantMember.status}`,
      );
      const memberSecretAllowed = await req(base, secretUrl, {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "页面成员可下载被禁文件",
        memberSecretAllowed.status === 200,
        `status=${memberSecretAllowed.status}`,
      );
      const memberShareAllowed = await req(base, `/s/${permToken}`, {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "页面成员分享页保留真实地址",
        memberShareAllowed.status === 200 &&
          memberShareAllowed.text.includes(secretUrl),
        `status=${memberShareAllowed.status}`,
      );
    }

    // 评论 @提及与通知中心
    const targetUsername = `target${Date.now().toString().slice(-6)}`;
    const targetPassword = "Target-pass-123";
    const targetCreated = await req(base, "/api/accounts", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        username: targetUsername,
        password: targetPassword,
      }),
    });
    const outsiderUsername = `outsider${Date.now().toString().slice(-6)}`;
    await req(base, "/api/accounts", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        username: outsiderUsername,
        password: "Outsider-pass-123",
      }),
    });
    const targetLogin = await login(base, targetUsername, targetPassword);
    const outsiderLogin = await login(base, outsiderUsername, "Outsider-pass-123");
    checker.check(
      "创建被提及成员",
      targetCreated.status === 201 && targetLogin.ok && outsiderLogin.ok,
      `status=${targetCreated.status}`,
    );
    const notifPage = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: "评论通知 e2e" }),
    });
    const notifPageId = notifPage.json()?.page?.id;
    for (const username of [memberUsername, targetUsername]) {
      await req(base, `/api/pages/${notifPageId}/member-shares`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ username, role: "commenter" }),
      });
    }
    const mentionList = await req(
      base,
      `/api/pages/${notifPageId}/comments/mentions?q=tar`,
      { headers: { cookie: memberLogin.pair } },
    );
    checker.check(
      "提及候选返回成员",
      mentionList.status === 200 &&
        (mentionList.json()?.users ?? []).some(
          (user) => user.username === targetUsername,
        ),
      `status=${mentionList.status}`,
    );
    const firstComment = await req(base, `/api/pages/${notifPageId}/comments`, {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ body: `@${targetUsername} 请看一下` }),
    });
    const firstCommentId = firstComment.json()?.comment?.id;
    checker.check(
      "成员发表带提及的评论",
      firstComment.status === 201 && Boolean(firstCommentId),
      `status=${firstComment.status}`,
    );
    if (targetLogin.ok) {
      const inbox = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      const items = inbox.json()?.items ?? [];
      checker.check(
        "被提及成员收到一次通知",
        inbox.status === 200 &&
          inbox.json()?.unread === 1 &&
          items.length === 1 &&
          items[0]?.kind === "mention" &&
          items[0]?.pageId === notifPageId &&
          items[0]?.commentId === firstCommentId,
        `status=${inbox.status} unread=${inbox.json()?.unread}`,
      );
      const firstNotificationId = items[0]?.id;
      await req(base, `/api/pages/${notifPageId}/comments`, {
        method: "POST",
        headers: { cookie: memberLogin.pair, "content-type": "application/json" },
        body: JSON.stringify({
          body: `@${targetUsername} @${targetUsername} 重复提及`,
        }),
      });
      const afterRepeat = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      checker.check(
        "重复提及只通知一次",
        afterRepeat.json()?.unread === 2,
        `unread=${afterRepeat.json()?.unread}`,
      );
      await req(base, `/api/pages/${notifPageId}/comments`, {
        method: "POST",
        headers: { cookie: targetLogin.pair, "content-type": "application/json" },
        body: JSON.stringify({ body: `@${targetUsername} 提到自己` }),
      });
      const afterSelf = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      checker.check(
        "自己提及自己不发通知",
        afterSelf.json()?.unread === 2,
        `unread=${afterSelf.json()?.unread}`,
      );
      await req(base, `/api/pages/${notifPageId}/comments`, {
        method: "POST",
        headers: { cookie: memberLogin.pair, "content-type": "application/json" },
        body: JSON.stringify({ body: `@${outsiderUsername} 无权限成员` }),
      });
      const outsiderInbox = await req(base, "/api/comment-notifications", {
        headers: { cookie: outsiderLogin.pair },
      });
      checker.check(
        "无页面权限的提及不产生通知",
        outsiderInbox.status === 200 &&
          (outsiderInbox.json()?.items ?? []).length === 0,
        `status=${outsiderInbox.status}`,
      );
      const afterReply = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      checker.check(
        "页面协作者收到回复通知",
        afterReply.json()?.unread === 3,
        `unread=${afterReply.json()?.unread}`,
      );
      const markOne = await req(
        base,
        `/api/comment-notifications/${firstNotificationId}`,
        {
          method: "PATCH",
          headers: {
            cookie: targetLogin.pair,
            "content-type": "application/json",
          },
          body: JSON.stringify({ read: true }),
        },
      );
      const afterMark = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      checker.check(
        "通知可单条标记已读",
        markOne.status === 200 && afterMark.json()?.unread === 2,
        `status=${markOne.status} unread=${afterMark.json()?.unread}`,
      );
      await req(base, "/api/comment-notifications", {
        method: "PATCH",
        headers: {
          cookie: targetLogin.pair,
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "read-all" }),
      });
      const afterAll = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      checker.check(
        "通知可全部标记已读",
        afterAll.json()?.unread === 0,
        `unread=${afterAll.json()?.unread}`,
      );
      const notifShare = await req(base, `/api/pages/${notifPageId}/share`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ permission: "commenter" }),
      });
      const notifToken = notifShare.json()?.share?.token;
      const guestMention = await req(base, `/api/share/${notifToken}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: `@${targetUsername} 匿名提及` }),
      });
      const afterGuest = await req(base, "/api/comment-notifications", {
        headers: { cookie: targetLogin.pair },
      });
      checker.check(
        "匿名分享评论的提及同样通知",
        guestMention.status === 200 &&
          afterGuest.json()?.unread === 1 &&
          (afterGuest.json()?.items ?? [])[0]?.kind === "mention",
        `status=${guestMention.status} unread=${afterGuest.json()?.unread}`,
      );

      let rateLimited = 0;
      for (let index = 0; index < 10; index += 1) {
        const spam = await req(base, `/api/share/${notifToken}/comments`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ body: `匿名刷屏 ${index}` }),
        });
        if (spam.status === 429) rateLimited += 1;
      }
      checker.check(
        "匿名分享评论触发限流",
        rateLimited > 0,
        `429=${rateLimited}`,
      );
    }
    const ownerInbox = await req(base, "/api/comment-notifications", {
      headers: { cookie },
    });
    checker.check(
      "页面所有者收到回复通知",
      ownerInbox.status === 200 &&
        (ownerInbox.json()?.items ?? []).some(
          (item) => item.kind === "reply" && item.pageId === notifPageId,
        ),
      `status=${ownerInbox.status}`,
    );

    // 页面在线状态（presence）
    const memberPing = await req(base, `/api/pages/${pageId}/presence`, {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ editing: true }),
    });
    checker.check(
      "页面心跳记录在线成员",
      memberPing.status === 200 &&
        (memberPing.json()?.viewers ?? []).some(
          (viewer) =>
            viewer.username === memberUsername && viewer.editing === true,
        ),
      `status=${memberPing.status}`,
    );
    const ownerPing = await req(base, `/api/pages/${pageId}/presence`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ editing: false }),
    });
    checker.check(
      "同一页面显示多位在线成员",
      ownerPing.status === 200 &&
        (ownerPing.json()?.viewers ?? []).length === 2 &&
        (ownerPing.json()?.viewers ?? []).some(
          (viewer) => viewer.username === memberUsername && viewer.editing,
        ),
      `status=${ownerPing.status} n=${(ownerPing.json()?.viewers ?? []).length}`,
    );
    const memberCursor = await req(base, `/api/pages/${pageId}/presence`, {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({
        editing: true,
        cursor: { blockId: "cursor-block", offset: 2, end: 6 },
      }),
    });
    checker.check(
      "在线成员光标可同步",
      memberCursor.status === 200 &&
        (memberCursor.json()?.viewers ?? []).some(
          (viewer) =>
            viewer.username === memberUsername &&
            viewer.cursor?.blockId === "cursor-block" &&
            viewer.cursor?.offset === 2 &&
            viewer.cursor?.end === 6,
        ),
      `status=${memberCursor.status}`,
    );
    const ownerSeesCursor = await req(base, `/api/pages/${pageId}/presence`, {
      headers: { cookie },
    });
    checker.check(
      "其他成员读取到同一光标位置",
      ownerSeesCursor.status === 200 &&
        (ownerSeesCursor.json()?.viewers ?? []).some(
          (viewer) =>
            viewer.username === memberUsername &&
            viewer.cursor?.blockId === "cursor-block",
        ),
      `status=${ownerSeesCursor.status}`,
    );
    const memberClearCursor = await req(
      base,
      `/api/pages/${pageId}/presence`,
      {
        method: "POST",
        headers: {
          cookie: memberLogin.pair,
          "content-type": "application/json",
        },
        body: JSON.stringify({ editing: true, cursor: null }),
      },
    );
    checker.check(
      "光标清除后不再显示",
      memberClearCursor.status === 200 &&
        (memberClearCursor.json()?.viewers ?? []).some(
          (viewer) =>
            viewer.username === memberUsername && viewer.cursor === null,
        ),
      `status=${memberClearCursor.status}`,
    );
    const outsiderPresence = await req(
      base,
      `/api/pages/${pageId}/presence`,
      {
        method: "POST",
        headers: {
          cookie: outsiderLogin.pair,
          "content-type": "application/json",
        },
        body: JSON.stringify({ editing: false }),
      },
    );
    checker.check(
      "无页面权限看不到在线状态",
      outsiderPresence.status === 404,
      `status=${outsiderPresence.status}`,
    );
    const memberLeave = await req(base, `/api/pages/${pageId}/presence`, {
      method: "DELETE",
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "离开后移除在线状态",
      memberLeave.status === 200 &&
        (memberLeave.json()?.viewers ?? []).length === 1 &&
        !(memberLeave.json()?.viewers ?? []).some(
          (viewer) => viewer.username === memberUsername,
        ),
      `status=${memberLeave.status}`,
    );

    // 块级三方合并：基于同一基线，双方改不同段落应自动合并
    const mergePage = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: "冲突合并 e2e" }),
    });
    const mergePageId = mergePage.json()?.page?.id;
    const mergeBlock = (id, text) => ({
      id,
      type: "paragraph",
      props: {},
      content: [{ type: "text", text, styles: {} }],
      children: [],
    });
    const mergeText = (doc) =>
      (Array.isArray(doc) ? doc : [])
        .map((block) =>
          ((block?.content ?? [])).map((node) => node?.text ?? "").join(""),
        )
        .join("|");
    const seedDoc = [mergeBlock("m1", "第一段"), mergeBlock("m2", "第二段")];
    const seedSave = await req(base, `/api/pages/${mergePageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ doc: seedDoc }),
    });
    const seedAt = seedSave.json()?.savedAt;
    await req(base, `/api/pages/${mergePageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [mergeBlock("m1", "第一段"), mergeBlock("m2", "第二段-远端")],
        baseUpdatedAt: seedAt,
      }),
    });
    const mergeSave = await req(base, `/api/pages/${mergePageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [mergeBlock("m1", "第一段-本地"), mergeBlock("m2", "第二段")],
        baseDoc: seedDoc,
        baseUpdatedAt: seedAt,
        merge: true,
      }),
    });
    const mergedDoc = mergeSave.json()?.doc;
    checker.check(
      "分块合并保留双方修改",
      mergeSave.status === 200 &&
        mergeSave.json()?.merged === true &&
        mergeSave.json()?.conflicts === 0 &&
        mergeText(mergedDoc).includes("第一段-本地") &&
        mergeText(mergedDoc).includes("第二段-远端"),
      `status=${mergeSave.status} doc=${mergeText(mergedDoc)}`,
    );
    const persisted = await req(base, `/api/pages/${mergePageId}/doc`, {
      headers: { cookie },
    });
    let persistedDoc = [];
    try {
      persistedDoc = JSON.parse(persisted.json()?.doc ?? "[]");
    } catch {
      persistedDoc = [];
    }
    checker.check(
      "合并结果已落库",
      mergeText(persistedDoc).includes("第一段-本地") &&
        mergeText(persistedDoc).includes("第二段-远端"),
      `doc=${mergeText(persistedDoc)}`,
    );
    const mergedAt = mergeSave.json()?.savedAt;
    await req(base, `/api/pages/${mergePageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [mergeBlock("m1", "他人版本"), mergeBlock("m2", "第二段-远端")],
        baseUpdatedAt: mergedAt,
      }),
    });
    const clashSave = await req(base, `/api/pages/${mergePageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [mergeBlock("m1", "我的版本"), mergeBlock("m2", "第二段-远端")],
        baseDoc: mergedDoc,
        baseUpdatedAt: mergedAt,
        merge: true,
      }),
    });
    checker.check(
      "同段冲突保留本地版本",
      clashSave.status === 200 &&
        (clashSave.json()?.conflicts ?? 0) >= 1 &&
        mergeText(clashSave.json()?.doc).includes("我的版本"),
      `status=${clashSave.status} conflicts=${clashSave.json()?.conflicts}`,
    );
    const versionList = await req(
      base,
      `/api/pages/${mergePageId}/versions`,
      { headers: { cookie } },
    );
    const latestVersionId = (versionList.json()?.versions ?? [])[0]?.id;
    const latestVersion = latestVersionId
      ? await req(
          base,
          `/api/pages/${mergePageId}/versions/${latestVersionId}`,
          { headers: { cookie } },
        )
      : null;
    let versionDoc = [];
    try {
      versionDoc = JSON.parse(latestVersion?.json()?.doc ?? "[]");
    } catch {
      versionDoc = [];
    }
    checker.check(
      "冲突前的服务端版本可回溯",
      Boolean(latestVersionId) && mergeText(versionDoc).includes("他人版本"),
      `version=${latestVersionId}`,
    );

    const memberWrite = await req(base, `/api/pages/${pageId}/member-shares`, {
      method: "POST",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ username: memberUsername }),
    });
    checker.check("成员不能管理分享", memberWrite.status === 403, `status=${memberWrite.status}`);

    const asEditor = await req(base, `/api/pages/${pageId}/member-shares`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ username: memberUsername, role: "editor" }),
    });
    checker.check(
      "把成员权限改为可编辑",
      asEditor.status === 201 &&
        (asEditor.json()?.members ?? []).some(
          (item) => item.username === memberUsername && item.role === "editor",
        ),
      `status=${asEditor.status}`,
    );

    const editorWrite = await req(base, `/api/pages/${pageId}/doc`, {
      method: "PUT",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "可编辑成员写入" }],
            },
          ],
        },
      }),
    });
    checker.check("可编辑成员能保存文档", editorWrite.status === 200, `status=${editorWrite.status}`);

    const editorShared = await req(base, `/shared/${pageId}`, {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "可编辑分享页跳转到编辑器",
      editorShared.status === 307 &&
        (editorShared.headers.get("location") ?? "").includes(`/p/${pageId}`),
      `status=${editorShared.status} location=${editorShared.headers.get("location")}`,
    );

    // P6-1：空间角色、页面级权限覆盖与继承、审计
    const permWs = await req(base, "/api/workspaces", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ name: `权限验证空间 ${Date.now()}` }),
    });
    const permWsId = permWs.json()?.workspace?.id;
    checker.check("创建权限验证空间", permWs.status === 201 && Boolean(permWsId), `status=${permWs.status}`);
    const permMember = await req(base, `/api/workspaces/${permWsId}/members`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ username: memberUsername, role: "editor" }),
    });
    checker.check(
      "成员以编辑角色加入空间",
      (permMember.status === 200 || permMember.status === 201) &&
        (permMember.json()?.member?.role ?? "") === "editor",
      `status=${permMember.status}`,
    );
    const permParent = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: "权限覆盖父页", workspaceId: permWsId }),
    });
    const permParentId = permParent.json()?.page?.id;
    const permChild = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        title: "权限覆盖子页",
        parentId: permParentId,
        workspaceId: permWsId,
      }),
    });
    const permChildId = permChild.json()?.page?.id;
    checker.check(
      "创建覆盖验证页面",
      Boolean(permParentId) && Boolean(permChildId),
      `parent=${permParent.status} child=${permChild.status}`,
    );
    const saveDocAs = (target, who, text) =>
      req(base, `/api/pages/${target}/doc`, {
        method: "PUT",
        headers: { cookie: who, "content-type": "application/json" },
        body: JSON.stringify({
          doc: [
            {
              id: `perm-${target}`,
              type: "paragraph",
              props: { textAlignment: "left" },
              content: [{ type: "text", text, styles: {} }],
              children: [],
            },
          ],
        }),
      });
    const inheritWrite = await saveDocAs(permChildId, memberLogin.pair, "空间编辑角色可写子页");
    checker.check(
      "空间编辑角色继承可写子页",
      inheritWrite.status === 200,
      `status=${inheritWrite.status}`,
    );
    const overrideSet = await req(base, `/api/pages/${permParentId}/permissions`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ accountId: memberId, role: "viewer" }),
    });
    checker.check(
      "父页设置查看权限覆盖",
      overrideSet.status === 200 &&
        (overrideSet.json()?.overrides ?? []).some(
          (item) => item.accountId === memberId && item.role === "viewer",
        ),
      `status=${overrideSet.status}`,
    );
    const parentDenied = await saveDocAs(permParentId, memberLogin.pair, "覆盖后父页不可写");
    const childDenied = await saveDocAs(permChildId, memberLogin.pair, "覆盖后子页不可写");
    checker.check(
      "页面覆盖降级后不可写正文",
      parentDenied.status === 403 && childDenied.status === 403,
      `parent=${parentDenied.status} child=${childDenied.status}`,
    );
    const permAnonymous = await req(base, `/api/pages/${permParentId}/permissions`);
    checker.check(
      "匿名读取页面权限被拒绝",
      permAnonymous.status === 401,
      `status=${permAnonymous.status}`,
    );
    const overrideCleared = await req(
      base,
      `/api/pages/${permParentId}/permissions?accountId=${encodeURIComponent(memberId ?? "")}`,
      { method: "DELETE", headers: { cookie } },
    );
    const childRestored = await saveDocAs(permChildId, memberLogin.pair, "移除覆盖后恢复空间编辑");
    checker.check(
      "移除覆盖后恢复空间角色",
      overrideCleared.status === 200 &&
        (overrideCleared.json()?.overrides ?? []).length === 0 &&
        childRestored.status === 200,
      `status=${overrideCleared.status} child=${childRestored.status}`,
    );
    const anonMembers = await req(
      base,
      "/api/workspaces/00000000-0000-0000-0000-000000000000/members",
    );
    checker.check("匿名读取空间成员返回 401", anonMembers.status === 401, `status=${anonMembers.status}`);
    const editorMembers = await req(base, `/api/workspaces/${permWsId}/members`, {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "非管理员读取空间成员返回 403",
      editorMembers.status === 403,
      `status=${editorMembers.status}`,
    );
    const activeBefore = await req(base, "/api/workspaces/active", { headers: { cookie } });
    const beforeId = activeBefore.json()?.workspaceId;
    const foreignWs = await req(base, "/api/workspaces", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ name: `未加入空间 ${Date.now()}` }),
    });
    const foreignId = foreignWs.json()?.workspace?.id;
    const memberSwitchForeign = await req(base, "/api/workspaces/active", {
      method: "PUT",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: foreignId }),
    });
    checker.check(
      "成员不能切换到未加入的空间",
      memberSwitchForeign.status === 403,
      `status=${memberSwitchForeign.status}`,
    );
    const memberSwitchOwn = await req(base, "/api/workspaces/active", {
      method: "PUT",
      headers: { cookie: memberLogin.pair, "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: permWsId }),
    });
    const restoreActive = await req(base, "/api/workspaces/active", {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: beforeId }),
    });
    checker.check(
      "成员可切换已加入的空间",
      memberSwitchOwn.status === 200 && restoreActive.status === 200,
      `switch=${memberSwitchOwn.status} restore=${restoreActive.status}`,
    );
    const memberAudit = await req(base, "/api/audit", { headers: { cookie: memberLogin.pair } });
    checker.check("成员读取审计返回 403", memberAudit.status === 403, `status=${memberAudit.status}`);
    const memberAuditPage = await req(base, "/audit", {
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "审计独立页已下线",
      memberAuditPage.status === 404,
      `status=${memberAuditPage.status}`,
    );
    const audit = await req(base, "/api/audit?limit=100", { headers: { cookie } });
    const auditEvents = audit.json()?.events ?? [];
    const auditActions = new Set(auditEvents.map((event) => event.action));
    checker.check(
      "成员与权限操作写入审计",
      audit.status === 200 &&
        auditActions.has("member.add") &&
        auditActions.has("page.share.member") &&
        auditActions.has("page.permission.set") &&
        auditActions.has("page.permission.remove"),
      [...auditActions].join(","),
    );
    checker.check(
      "审计记录操作者",
      auditEvents.some(
        (event) => event.action === "page.permission.set" && event.actor === "e2e",
      ),
      `actors=${[...new Set(auditEvents.map((event) => event.actor))].join(",")}`,
    );

    const auditTitle = `审计改名前 ${Date.now()}`;
    const auditRenamed = `审计改名后 ${Date.now()}`;
    const auditPage = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: auditTitle }),
    });
    const auditPageId = auditPage.json()?.page?.id;
    const auditDoc = [
      {
        id: "audit-paragraph",
        type: "paragraph",
        props: { textAlignment: "left" },
        content: [{ type: "text", text: "审计正文", styles: {} }],
        children: [],
      },
    ];
    const auditSave1 = await req(base, `/api/pages/${auditPageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ doc: auditDoc }),
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const auditSave2 = await req(base, `/api/pages/${auditPageId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ doc: auditDoc }),
    });
    const auditRename = await req(base, `/api/pages/${auditPageId}`, {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: auditRenamed }),
    });
    const auditAfter = await req(base, "/api/audit?limit=200", { headers: { cookie } });
    const auditAfterEvents = auditAfter.json()?.events ?? [];
    const auditPageEvents = auditAfterEvents.filter(
      (event) => event.target === auditPageId,
    );
    const auditCreates = auditPageEvents.filter((event) => event.action === "page.create");
    checker.check(
      "审计记录建页",
      auditPage.status === 201 && auditCreates.length === 1,
      `status=${auditPage.status} creates=${auditCreates.length}`,
    );
    const auditSaves = auditPageEvents.filter((event) => event.action === "page.save");
    checker.check(
      "连续保存合并为一条审计",
      auditSave1.status === 200 && auditSave2.status === 200 && auditSaves.length === 1,
      `save1=${auditSave1.status} save2=${auditSave2.status} rows=${auditSaves.length}`,
    );
    const auditSave = auditSaves[0];
    checker.check(
      "审计保存展示页面标题与操作者",
      Boolean(auditSave) &&
        auditSave.pageTitle === auditRenamed &&
        auditSave.actor === "e2e",
      JSON.stringify(auditSave ?? null),
    );
    const auditRenameEvent = auditPageEvents.find(
      (event) => event.action === "page.rename",
    );
    checker.check(
      "审计记录重命名前后标题",
      auditRename.status === 200 &&
        Boolean(auditRenameEvent) &&
        String(auditRenameEvent.detail).includes(auditTitle) &&
        String(auditRenameEvent.detail).includes(auditRenamed),
      `status=${auditRename.status} detail=${auditRenameEvent?.detail ?? ""}`,
    );
    const auditPage1 = await req(base, "/api/audit?limit=2&offset=0", { headers: { cookie } });
    const auditPage2 = await req(base, "/api/audit?limit=2&offset=2", { headers: { cookie } });
    const auditPage1Body = auditPage1.json();
    const auditPage2Body = auditPage2.json();
    const page1Events = auditPage1Body?.events ?? [];
    const page2Events = auditPage2Body?.events ?? [];
    checker.check(
      "审计分页返回总数与不重复区间",
      auditPage1.status === 200 &&
        page1Events.length === 2 &&
        page1Events.length < Number(auditPage1Body?.total) &&
        Number(auditPage1Body?.matched) === Number(auditPage1Body?.total) &&
        page2Events.length >= 1 &&
        !page2Events.some((event) =>
          page1Events.some((first) => first.id === event.id),
        ),
      `limit=${page1Events.length} total=${auditPage1Body?.total} page2=${page2Events.length}`,
    );
    const auditMembers = await req(base, "/api/audit?group=member&limit=50", {
      headers: { cookie },
    });
    const auditMemberEvents = auditMembers.json()?.events ?? [];
    checker.check(
      "审计按分类服务端过滤",
      auditMembers.status === 200 &&
        auditMemberEvents.length > 0 &&
        auditMemberEvents.every((event) => event.action.startsWith("member.")) &&
        Number(auditMembers.json()?.matched) === auditMemberEvents.length,
      `count=${auditMemberEvents.length} matched=${auditMembers.json()?.matched}`,
    );
    const memberAuditDelete = await req(base, "/api/audit", {
      method: "DELETE",
      headers: { cookie: memberLogin.pair },
    });
    checker.check(
      "成员不能清空审计",
      memberAuditDelete.status === 403,
      `status=${memberAuditDelete.status}`,
    );
  } else {
    checker.skip("成员分享读取流程", `登录失败 status=${memberLogin.status}`);
  }

  const memberRemoved = await req(
    base,
    `/api/pages/${pageId}/member-shares?accountId=${encodeURIComponent(memberId ?? "")}`,
    { method: "DELETE", headers: { cookie } },
  );
  checker.check(
    "移除成员分享",
    memberRemoved.status === 200 && (memberRemoved.json()?.members ?? []).length === 0,
    `status=${memberRemoved.status}`,
  );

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

  const scratch = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title: `E2E 软删除 ${Date.now()}` }),
  });
  const scratchId = scratch.json()?.page?.id;
  const table = await req(base, "/api/databases", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ pageId: scratchId, title: "e2e 表" }),
  });
  const databaseId = table.json()?.database?.id;
  if (scratchId && databaseId) {
    const withTable = [
      ...doc,
      {
        id: "e2e-db-block",
        type: "database",
        props: { databaseId },
        content: undefined,
        children: [],
      },
    ];
    await req(base, `/api/pages/${scratchId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ doc: withTable, force: true }),
    });
    await req(base, `/api/pages/${scratchId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ doc, force: true }),
    });
    const still = await req(base, `/api/databases/${databaseId}`, {
      headers: { cookie },
    });
    checker.check(
      "移除表格块后软删除、数据仍可读取",
      still.status === 200 && still.json()?.database?.id === databaseId,
      `status=${still.status}`,
    );
    const viewId = still.json()?.database?.views?.[0]?.id ?? null;
    if (viewId) {
      const patched = await req(
        base,
        `/api/databases/${databaseId}/views/${viewId}`,
        {
          method: "PATCH",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ config: { search: "e2e 检索" } }),
        },
      );
      const reread = await req(base, `/api/databases/${databaseId}`, {
        headers: { cookie },
      });
      const saved = (reread.json()?.database?.views ?? []).find(
        (view) => view.id === viewId,
      )?.config?.search;
      checker.check(
        "视图配置保存",
        patched.status === 200 && saved === "e2e 检索",
        `status=${patched.status} search=${saved}`,
      );
    } else {
      checker.check("视图配置保存", false, "缺少视图");
    }
    const gallery = await req(base, `/api/databases/${databaseId}/views`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ type: "gallery" }),
    });
    const galleryId = gallery.json()?.view?.id;
    checker.check(
      "新增画廊视图",
      gallery.status === 201 &&
        gallery.json()?.view?.type === "gallery" &&
        gallery.json()?.view?.name === "画廊",
      `status=${gallery.status} type=${gallery.json()?.view?.type}`,
    );
    const listView = await req(base, `/api/databases/${databaseId}/views`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ type: "list" }),
    });
    const listViewId = listView.json()?.view?.id;
    checker.check(
      "新增列表视图",
      listView.status === 201 &&
        listView.json()?.view?.type === "list" &&
        listView.json()?.view?.name === "列表",
      `status=${listView.status} type=${listView.json()?.view?.type}`,
    );
    if (galleryId && listViewId) {
      const viewConfig = {
        groupProp: "prop-group-e2e",
        dateProp: "prop-date-e2e",
      };
      const patchGallery = await req(
        base,
        `/api/databases/${databaseId}/views/${galleryId}`,
        {
          method: "PATCH",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ config: viewConfig }),
        },
      );
      const rereadViews = await req(base, `/api/databases/${databaseId}`, {
        headers: { cookie },
      });
      const savedView = (rereadViews.json()?.database?.views ?? []).find(
        (view) => view.id === galleryId,
      );
      checker.check(
        "视图级分组/日期配置保存",
        patchGallery.status === 200 &&
          savedView?.config?.groupProp === viewConfig.groupProp &&
          savedView?.config?.dateProp === viewConfig.dateProp,
        `status=${patchGallery.status} group=${savedView?.config?.groupProp} date=${savedView?.config?.dateProp}`,
      );
    } else {
      checker.check("视图级分组/日期配置保存", false, "缺少画廊或列表视图");
    }
  } else {
    checker.check("软删除夹具创建", false, `page=${scratchId} db=${databaseId}`);
  }

  const siblings = [];
  for (const suffix of ["A", "B", "C"]) {
    const made = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: `E2E 排序 ${suffix} ${Date.now()}` }),
    });
    siblings.push(made.json()?.page?.id);
  }
  if (siblings.every(Boolean)) {
    const moved = await req(base, `/api/pages/${siblings[2]}/move`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ parentId: null, beforeId: siblings[0] }),
    });
    const movedPage = moved.json()?.page;
    checker.check(
      "拖拽排序后位置为 8 位格式",
      moved.status === 200 && /^\d{8}$/.test(String(movedPage?.position)),
      `status=${moved.status} position=${movedPage?.position}`,
    );
    const listAfter = await req(base, "/api/pages", { headers: { cookie } });
    const order = (listAfter.json()?.pages ?? []).map((item) => item.id);
    checker.check(
      "拖拽排序生效",
      order.indexOf(siblings[2]) >= 0 &&
        order.indexOf(siblings[2]) < order.indexOf(siblings[0]),
      `c=${order.indexOf(siblings[2])} a=${order.indexOf(siblings[0])}`,
    );
  } else {
    checker.check("排序夹具创建", false, siblings.join(","));
  }

  console.log("\n── 云端备份（S3 / WebDAV）──");
  if (process.env.E2E_BASE_URL) {
    checker.skip("云端备份（S3 / WebDAV）", "外部实例不修改备份配置");
  } else {
    const s3 = await startS3();
    try {
      const storage = await req(base, "/api/storage", {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          mode: "s3",
          s3: {
            endpoint: s3.url,
            region: "us-east-1",
            bucket: "files",
            accessKey: "e2e-ak",
            secretKey: "e2e-sk",
            prefix: "shiguang/",
          },
        }),
      });
      checker.check(
        "S3 存储配置保存",
        storage.status === 200 && storage.json()?.ready === true,
        `status=${storage.status}`,
      );

      const probe = await req(base, "/api/storage", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ target: "files" }),
      });
      checker.check(
        "S3 连接测试",
        probe.status === 200 &&
          (probe.json()?.buckets ?? []).includes("files"),
        `status=${probe.status} ${probe.json()?.error ?? ""}`,
      );

      const s3Empty = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      checker.check(
        "S3 云端初始为空",
        s3Empty.status === 200 &&
          s3Empty.json()?.provider === "s3" &&
          (s3Empty.json()?.items ?? []).length === 0,
        `status=${s3Empty.status}`,
      );

      const s3Upload = await req(base, "/api/backups/remote", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "upload" }),
      });
      const s3Body = s3Upload.json();
      const s3Key = typeof s3Body?.key === "string" ? s3Body.key : "";
      checker.check(
        "上传 S3 云端备份",
        s3Upload.status === 200 &&
          /^backups\/shiguang-\d{4}-\d{2}-\d{2}\.db$/.test(s3Key) &&
          s3Body?.provider === "s3",
        `status=${s3Upload.status} key=${s3Key}`,
      );
      checker.check(
        "S3 服务器收到快照",
        s3.count() === 1 && s3.keys()[0] === s3Key,
        s3.keys().join(","),
      );

      const s3Listed = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      const s3Items = s3Listed.json()?.items ?? [];
      checker.check(
        "S3 云端列表包含快照",
        s3Listed.status === 200 &&
          s3Items.length === 1 &&
          s3Items[0]?.name === s3Key.split("/").pop() &&
          Number(s3Items[0]?.size) > 0,
        `status=${s3Listed.status} items=${s3Items.length}`,
      );

      const s3Marker = await req(base, "/api/pages", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: `E2E S3 标记 ${Date.now()}` }),
      });
      const s3MarkerId = s3Marker.json()?.page?.id;
      const s3Restored = await req(base, "/api/backups/remote", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "restore", key: s3Key }),
      });
      const s3MarkerGone = await req(base, `/api/pages/${s3MarkerId}`, {
        headers: { cookie },
      });
      const s3Anchor = await req(base, `/api/pages/${pageId}`, {
        headers: { cookie },
      });
      checker.check(
        "从 S3 恢复快照",
        s3Marker.status === 201 &&
          s3Restored.status === 200 &&
          s3MarkerGone.status === 404 &&
          s3Anchor.status === 200,
        `restore=${s3Restored.status} marker=${s3MarkerGone.status} anchor=${s3Anchor.status}`,
      );

      const s3Removed = await req(base, "/api/backups/remote", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", key: s3Key }),
      });
      const s3After = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      checker.check(
        "删除 S3 云端备份",
        s3Removed.status === 200 &&
          (s3After.json()?.items ?? []).length === 0 &&
          s3.count() === 0,
        `status=${s3Removed.status} s3=${s3.count()}`,
      );
    } finally {
      await s3.close();
    }

    const backToLocal = await req(base, "/api/storage", {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ mode: "local" }),
    });
    checker.check(
      "恢复本地存储模式",
      backToLocal.status === 200 && backToLocal.json()?.ready === false,
      `status=${backToLocal.status}`,
    );

    const memberS3 = await startS3();
    try {
      const memberUsername = `s3member${Date.now().toString().slice(-6)}`;
      const memberPassword = "Member-pass-123";
      const memberCreated = await req(base, "/api/accounts", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          username: memberUsername,
          password: memberPassword,
        }),
      });
      const memberId = memberCreated.json()?.account?.id;
      const memberLogin = await login(base, memberUsername, memberPassword);
      checker.check(
        "成员存储测试账号就绪",
        memberCreated.status === 201 && Boolean(memberId) && memberLogin.ok,
        `status=${memberCreated.status}`,
      );

      const memberSaved = await req(base, "/api/storage", {
        method: "PUT",
        headers: { cookie: memberLogin.pair, "content-type": "application/json" },
        body: JSON.stringify({
          mode: "s3",
          s3: {
            endpoint: memberS3.url,
            region: "us-east-1",
            bucket: "files",
            accessKey: "member-ak",
            secretKey: "member-sk",
            prefix: "m/",
          },
        }),
      });
      checker.check(
        "成员独立 S3 配置保存",
        memberSaved.status === 200 && memberSaved.json()?.ready === true,
        `status=${memberSaved.status}`,
      );

      const memberConfig = await req(base, "/api/storage", {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "成员读取自己的 S3 配置",
        memberConfig.status === 200 &&
          memberConfig.json()?.mode === "s3" &&
          memberConfig.json()?.s3?.prefix === "m/",
        `mode=${memberConfig.json()?.mode} prefix=${memberConfig.json()?.s3?.prefix}`,
      );

      const foreignKey = "accounts/other-account/m/uploads/foreign.png";
      await fetch(`${memberS3.url}/files/${foreignKey}`, {
        method: "PUT",
        headers: {
          authorization: "AWS4-HMAC-SHA256 e2e",
          "content-type": "image/png",
        },
        body: Buffer.from("foreign"),
      });

      const memberForm = new FormData();
      memberForm.append(
        "file",
        new Blob([Buffer.from("89504e470d0a1a0a", "hex")], {
          type: "image/png",
        }),
        "member.png",
      );
      const memberUpload = await fetch(base + "/api/upload", {
        method: "POST",
        headers: { cookie: memberLogin.pair },
        body: memberForm,
      });
      const memberUploadBody = await memberUpload.json().catch(() => null);
      const memberUrl =
        typeof memberUploadBody?.url === "string" ? memberUploadBody.url : "";
      const memberKey =
        typeof memberUploadBody?.key === "string" ? memberUploadBody.key : "";
      checker.check(
        "成员 S3 上传使用自己的前缀",
        memberUpload.status === 200 &&
          memberKey.startsWith(`accounts/${memberId}/m/uploads/`),
        `status=${memberUpload.status} key=${memberKey}`,
      );

      const memberRead = await req(base, memberUrl, {
        headers: { cookie: memberLogin.pair },
      });
      checker.check(
        "成员回读自己的 S3 附件",
        memberRead.status === 200 &&
          memberRead.headers.get("content-type") === "image/png",
        `status=${memberRead.status}`,
      );

      const memberList = await req(base, "/api/attachments", {
        headers: { cookie: memberLogin.pair },
      });
      const memberItems = memberList.json()?.items ?? [];
      checker.check(
        "成员附件列表只含自己的对象",
        memberList.status === 200 &&
          memberList.json()?.source === "s3" &&
          memberItems.some((item) => item.key === memberKey) &&
          memberItems.every((item) =>
            item.key.startsWith(`accounts/${memberId}/`),
          ),
        `status=${memberList.status} keys=${memberItems.map((item) => item.key).join(",")}`,
      );

      const memberDeleteForeign = await req(
        base,
        `/api/attachments?key=${encodeURIComponent(foreignKey)}`,
        { method: "DELETE", headers: { cookie: memberLogin.pair } },
      );
      checker.check(
        "成员不能删除他人 S3 对象",
        memberDeleteForeign.status === 404,
        `status=${memberDeleteForeign.status}`,
      );

      const memberDeleteOwn = await req(
        base,
        `/api/attachments?key=${encodeURIComponent(memberKey)}`,
        { method: "DELETE", headers: { cookie: memberLogin.pair } },
      );
      checker.check(
        "成员删除自己的 S3 对象",
        memberDeleteOwn.status === 200 && !memberS3.keys().includes(memberKey),
        `status=${memberDeleteOwn.status} keys=${memberS3.keys().join(",")}`,
      );

      const memberBackLocal = await req(base, "/api/storage", {
        method: "PUT",
        headers: { cookie: memberLogin.pair, "content-type": "application/json" },
        body: JSON.stringify({ mode: "local" }),
      });
      checker.check(
        "成员恢复本地存储模式",
        memberBackLocal.status === 200 &&
          memberBackLocal.json()?.ready === false,
        `status=${memberBackLocal.status}`,
      );
    } finally {
      await memberS3.close();
    }

    const dav = await startWebdav({ username: "e2e", password: "e2e-dav" });
    try {
      const saved = await req(base, "/api/backups/webdav", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          action: "save",
          url: dav.url,
          username: "e2e",
          password: "e2e-dav",
        }),
      });
      checker.check(
        "WebDAV 配置保存",
        saved.status === 200 && saved.json()?.configured === true,
        `status=${saved.status}`,
      );

      const view = await req(base, "/api/backups/webdav", { headers: { cookie } });
      checker.check(
        "WebDAV 配置回读",
        view.status === 200 &&
          view.json()?.configured === true &&
          view.json()?.hasPassword === true,
        `status=${view.status}`,
      );

      const wrong = await req(base, "/api/backups/webdav", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          action: "test",
          url: dav.url,
          username: "e2e",
          password: "wrong-pass",
        }),
      });
      checker.check(
        "WebDAV 错误密码拒绝连接",
        wrong.status === 502 &&
          String(wrong.json()?.error ?? "").includes("账号或密码"),
        `status=${wrong.status}`,
      );

      const tested = await req(base, "/api/backups/webdav", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          action: "test",
          url: dav.url,
          username: "e2e",
          password: "e2e-dav",
        }),
      });
      checker.check(
        "WebDAV 连接测试通过",
        tested.status === 200 && tested.json()?.ok === true,
        `status=${tested.status}`,
      );

      const emptyList = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      checker.check(
        "云端备份初始为空",
        emptyList.status === 200 &&
          emptyList.json()?.provider === "webdav" &&
          (emptyList.json()?.items ?? []).length === 0,
        `status=${emptyList.status}`,
      );

      const upload = await req(base, "/api/backups/remote", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "upload" }),
      });
      const uploaded = upload.json();
      const remoteKey = typeof uploaded?.key === "string" ? uploaded.key : "";
      checker.check(
        "上传云端备份",
        upload.status === 200 &&
          /^backups\/shiguang-\d{4}-\d{2}-\d{2}\.db$/.test(remoteKey) &&
          uploaded?.provider === "webdav",
        `status=${upload.status} key=${remoteKey}`,
      );
      checker.check(
        "WebDAV 服务器收到快照",
        dav.count() === 1 && dav.keys()[0]?.endsWith(`/${remoteKey}`),
        dav.keys().join(","),
      );

      const listed = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      const listedItems = listed.json()?.items ?? [];
      checker.check(
        "云端备份列表包含快照",
        listed.status === 200 &&
          listedItems.length === 1 &&
          listedItems[0]?.name === remoteKey.split("/").pop() &&
          Number(listedItems[0]?.size) > 0,
        `status=${listed.status} items=${listedItems.length}`,
      );

      const marker = await req(base, "/api/pages", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: `E2E 恢复标记 ${Date.now()}` }),
      });
      const markerId = marker.json()?.page?.id;
      checker.check(
        "恢复前置标记页",
        marker.status === 201 && Boolean(markerId),
        `status=${marker.status}`,
      );

      const restored = await req(base, "/api/backups/remote", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "restore", key: remoteKey }),
      });
      checker.check(
        "从 WebDAV 恢复快照",
        restored.status === 200 && restored.json()?.ok === true,
        `status=${restored.status}`,
      );

      const restoreAudit = await req(base, "/api/audit?limit=20", { headers: { cookie } });
      const restoreEvents = restoreAudit.json()?.events ?? [];
      checker.check(
        "恢复备份写入审计",
        restoreAudit.status === 200 &&
          restoreEvents.some(
            (event) =>
              event.action === "backup.restore" &&
              String(event.detail).includes(remoteKey),
          ),
        `actions=${restoreEvents.map((event) => event.action).join(",")}`,
      );

      const markerGone = await req(base, `/api/pages/${markerId}`, {
        headers: { cookie },
      });
      const anchorStill = await req(base, `/api/pages/${pageId}`, {
        headers: { cookie },
      });
      checker.check(
        "恢复后回到快照状态",
        markerId !== pageId &&
          markerGone.status === 404 &&
          anchorStill.status === 200,
        `marker=${markerGone.status} anchor=${anchorStill.status}`,
      );

      const removed = await req(base, "/api/backups/remote", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", key: remoteKey }),
      });
      const afterDelete = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      checker.check(
        "删除云端备份",
        removed.status === 200 &&
          (afterDelete.json()?.items ?? []).length === 0 &&
          dav.count() === 0,
        `status=${removed.status} dav=${dav.count()}`,
      );

      const cleared = await req(base, "/api/backups/webdav", {
        method: "DELETE",
        headers: { cookie },
      });
      const afterClear = await req(base, "/api/backups/remote", {
        headers: { cookie },
      });
      checker.check(
        "停用 WebDAV 配置",
        cleared.status === 200 &&
          afterClear.json()?.configured === false &&
          dav.count() === 0,
        `status=${cleared.status} configured=${afterClear.json()?.configured}`,
      );
    } finally {
      await dav.close();
    }
  }

  console.log("\n── 审计清空 ──");
  const auditClear = await req(base, "/api/audit", {
    method: "DELETE",
    headers: { cookie },
  });
  const auditClearBody = auditClear.json();
  const auditAfterClear = await req(base, "/api/audit?limit=10", { headers: { cookie } });
  const afterClearEvents = auditAfterClear.json()?.events ?? [];
  checker.check(
    "清空审计前导出快照",
    auditClear.status === 200 &&
      auditClearBody?.ok === true &&
      Number(auditClearBody?.deleted) >= 1 &&
      /^audit-.+\.json$/.test(String(auditClearBody?.snapshot ?? "")),
    `status=${auditClear.status} deleted=${auditClearBody?.deleted} snapshot=${auditClearBody?.snapshot}`,
  );
  checker.check(
    "清空后只保留清空记录",
    auditAfterClear.status === 200 &&
      afterClearEvents.length === 1 &&
      afterClearEvents[0].action === "audit.clear" &&
      String(afterClearEvents[0].detail).includes(".json"),
    `events=${afterClearEvents.map((event) => event.action).join(",")}`,
  );

  return pageId;
}

function dailyTarget(response) {
  if (response.status === 307 || response.status === 302) {
    const location = response.headers.get("location") ?? "";
    const match = location.match(/\/p\/([0-9a-f-]{36})/);
    return match?.[1] ?? null;
  }
  return response.text.match(/\/p\/([0-9a-f-]{36})/)?.[1] ?? null;
}

async function memberDailySuite({ base, cookie, checker }) {
  console.log("\n── 成员每日笔记 ──");
  const username = "e2e-member";
  const password = "E2e-pass-123";
  const created = await req(base, "/api/accounts", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username, password, displayName: "成员" }),
  });
  checker.check(
    "创建成员账号",
    created.status === 201 || created.status === 409,
    `status=${created.status}`,
  );
  const ws = await req(base, "/api/workspaces", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ name: "成员空间" }),
  });
  const workspaceId = ws.json()?.workspace?.id ?? null;
  checker.check("创建成员空间", Boolean(workspaceId), `status=${ws.status}`);
  if (!workspaceId) return;

  const joined = await req(base, `/api/workspaces/${workspaceId}/members`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ username, role: "manager" }),
  });
  checker.check(
    "成员加入空间",
    joined.status === 200 || joined.status === 201,
    `status=${joined.status}`,
  );

  const session = await login(base, username, password);
  checker.check("成员登录", session.ok, `status=${session.status}`);
  if (!session.ok) return;
  const memberCookie = session.pair;

  const daily = await req(base, "/daily", { headers: { cookie: memberCookie } });
  const memberPage = dailyTarget(daily);
  checker.check("成员访问 /daily 得到每日笔记", Boolean(memberPage), `status=${daily.status}`);

  const again = await req(base, "/daily", { headers: { cookie: memberCookie } });
  checker.check("成员重复访问 /daily 复用同一页面", dailyTarget(again) === memberPage);

  if (!memberPage) return;
  const doc = await req(base, `/api/pages/${memberPage}/doc`, {
    headers: { cookie: memberCookie },
  });
  checker.check("成员可读取自己的每日笔记", doc.status === 200, `status=${doc.status}`);

  const list = await req(base, "/api/pages", { headers: { cookie: memberCookie } });
  const visible = (list.json()?.pages ?? []).some((item) => item.id === memberPage);
  checker.check("每日笔记出现在成员的页面列表", visible);

  const sync = await req(base, "/api/sync/status", {
    headers: { cookie: memberCookie },
  });
  checker.check(
    "成员同步状态接口不报错",
    sync.status === 200 && sync.json()?.configured === false,
    `status=${sync.status}`,
  );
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

    if (cookie) {
      const settingsButton = await page.$('button[aria-label="设置"]');
      if (settingsButton) {
        await settingsButton.click();
        const dialogOpen = await page
          .waitForSelector('[role="dialog"][aria-label="设置"]', { timeout: 10_000 })
          .then(() => true)
          .catch(() => false);
        const focusInside =
          dialogOpen &&
          (await page.evaluate(() => {
            const dialog = document.querySelector(
              '[role="dialog"][aria-label="设置"]',
            );
            return Boolean(dialog && dialog.contains(document.activeElement));
          }));
        checker.check("设置弹窗初始焦点在面板内", focusInside);
        await page.keyboard.press("Escape");
        const closed = await page
          .waitForFunction(
            () => !document.querySelector('[role="dialog"][aria-label="设置"]'),
            { timeout: 5_000 },
          )
          .then(() => true)
          .catch(() => false);
        const focusRestored =
          closed &&
          (await page.evaluate(
            () => document.activeElement?.getAttribute("aria-label") === "设置",
          ));
        checker.check(
          "Esc 关闭设置并归还焦点",
          focusRestored,
          `closed=${closed} focus=${focusRestored}`,
        );
      }
    }

    if (pageId) {
      await page.goto(`${base}/p/${pageId}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await page
        .waitForSelector('[contenteditable="true"]', { timeout: 15_000 })
        .catch(() => null);
      checker.check("页面编辑器挂载", Boolean(await page.$('[contenteditable="true"]')));

      if (cookie) {
        const before = await req(base, `/api/pages/${pageId}/doc`, {
          headers: { cookie },
        });
        const beforeDoc = before.json()?.doc;
        const beforeAt = before.json()?.updatedAt;
        if (beforeDoc && beforeAt) {
          const bump = await req(base, `/api/pages/${pageId}/doc`, {
            method: "PUT",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({
              doc: JSON.parse(beforeDoc),
              baseUpdatedAt: beforeAt,
            }),
          });
          checker.check("模拟其他端保存", bump.status === 200, `status=${bump.status}`);
          const editorBox = await page.$('[contenteditable="true"]');
          if (editorBox) {
            await editorBox.click();
            await page.keyboard.type("冲突测试文本");
            const bannerShown = await page
              .waitForFunction(
                () => document.body.innerText.includes("已在其他位置被修改"),
                { timeout: 10_000 },
              )
              .then(() => true)
              .catch(() => false);
            checker.check("异地修改触发冲突提示", bannerShown);
            if (bannerShown) {
              const clicked = await page.evaluate(() => {
                const button = Array.from(
                  document.querySelectorAll("button"),
                ).find((item) => item.textContent?.trim() === "保留我的版本");
                if (!button) return false;
                button.click();
                return true;
              });
              const bannerGone = clicked
                ? await page
                    .waitForFunction(
                      () => !document.body.innerText.includes("已在其他位置被修改"),
                      { timeout: 10_000 },
                    )
                    .then(() => true)
                    .catch(() => false)
                : false;
              checker.check("保留我的版本后冲突消除", bannerGone);
            }
          }
        }
      }

      if (cookie) {
        let blockSaves = true;
        let blockedSaves = 0;
        const intercept = (request) => {
          if (
            blockSaves &&
            request.method() === "PUT" &&
            request.url().includes(`/api/pages/${pageId}/doc`)
          ) {
            blockedSaves += 1;
            void request.abort();
            return;
          }
          void request.continue();
        };
        await page.setRequestInterception(true);
        page.on("request", intercept);
        const retryBox = await page.$('[contenteditable="true"]');
        if (retryBox) {
          await retryBox.click();
          await page.keyboard.press("End");
          await page.keyboard.type("断网重试文本");
          const offlineShown = await page
            .waitForFunction(
              () => document.body.innerText.includes("待同步"),
              { timeout: 10_000 },
            )
            .then(() => true)
            .catch(() => false);
          checker.check(
            "保存失败进入待同步",
            offlineShown,
            `blocked=${blockedSaves}`,
          );
          blockSaves = false;
          const retried = await page
            .waitForFunction(
              () => document.body.innerText.includes("已保存"),
              { timeout: 15_000 },
            )
            .then(() => true)
            .catch(() => false);
          checker.check("网络恢复后自动重试保存", retried);

          blockSaves = true;
          const beforeRoundTwo = blockedSaves;
          await page.keyboard.type("续写");
          let secondBlocked = false;
          for (let attempt = 0; attempt < 40; attempt += 1) {
            if (blockedSaves > beforeRoundTwo) {
              secondBlocked = true;
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          blockSaves = false;
          const replayed = await page
            .waitForFunction(
              () => document.body.innerText.includes("已保存"),
              { timeout: 15_000 },
            )
            .then(() => true)
            .catch(() => false);
          checker.check("断网期间后续编辑自动补存", secondBlocked && replayed);
          let afterDoc = "";
          for (let attempt = 0; attempt < 20; attempt += 1) {
            afterDoc = String(
              (
                await req(base, `/api/pages/${pageId}/doc`, {
                  headers: { cookie },
                })
              ).json()?.doc ?? "",
            );
            if (afterDoc.includes("断网重试文本") && afterDoc.includes("续写")) {
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
          checker.check(
            "连续编辑一并落库",
            afterDoc.includes("断网重试文本") && afterDoc.includes("续写"),
          );
        }
        page.off("request", intercept);
        await page.setRequestInterception(false);
      }

      if (cookie) {
        let spuriousSync = false;
        for (let attempt = 0; attempt < 14; attempt += 1) {
          const seen = await page.evaluate(() =>
            document.body.innerText.includes("已同步远端最新内容"),
          );
          if (seen) {
            spuriousSync = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        checker.check("保存后不会误触发远端同步", !spuriousSync);
        const current = await req(base, `/api/pages/${pageId}/doc`, {
          headers: { cookie },
        });
        const currentDoc = current.json()?.doc;
        const currentAt = current.json()?.updatedAt;
        if (currentDoc && currentAt) {
          const external = await req(base, `/api/pages/${pageId}/doc`, {
            method: "PUT",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({
              doc: [
                ...JSON.parse(currentDoc),
                {
                  id: "sync-block",
                  type: "paragraph",
                  props: {},
                  content: [
                    { type: "text", text: "外部端新增同步段落", styles: {} },
                  ],
                  children: [],
                },
              ],
              baseUpdatedAt: currentAt,
            }),
          });
          checker.check(
            "外部端写入新版本",
            external.status === 200,
            `status=${external.status}`,
          );
          const synced = await page
            .waitForFunction(
              () =>
                (document.querySelector(".ProseMirror")?.innerText ?? "").includes(
                  "外部端新增同步段落",
                ),
              { timeout: 12_000 },
            )
            .then(() => true)
            .catch(() => false);
          checker.check("远端更新自动同步到编辑器", synced);
          const conflictPopup = await page.evaluate(() =>
            document.body.innerText.includes("已在其他位置被修改"),
          );
          checker.check("自动同步不弹冲突提示", !conflictPopup);
        }
      }
    }

    const openSelect = async (aria) => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const trigger = await page.$(`button[aria-label="${aria}"]`);
        if (!trigger) continue;
        await trigger.click();
        const opened = await page
          .waitForSelector(".lm-popover", { timeout: 5_000 })
          .then(() => true)
          .catch(() => false);
        if (opened) return true;
      }
      return false;
    };

    const pickSelectOption = async (aria, text) => {
      if (!(await openSelect(aria))) return false;
      const ready = await page
        .waitForFunction(
          (label) =>
            Array.from(document.querySelectorAll(".lm-popover button")).some(
              (item) => item.textContent?.trim() === label,
            ),
          { timeout: 5_000 },
          text,
        )
        .then(() => true)
        .catch(() => false);
      if (!ready) return false;
      const clicked = await page.evaluate((label) => {
        const option = Array.from(
          document.querySelectorAll(".lm-popover button"),
        ).find((item) => item.textContent?.trim() === label);
        option?.click();
        return Boolean(option);
      }, text);
      if (!clicked) return false;
      const closed = await page
        .waitForFunction(() => !document.querySelector(".lm-popover"), {
          timeout: 5_000,
        })
        .then(() => true)
        .catch(() => false);
      return closed;
    };

    if (pageId) {
      await page.goto(`${base}/p/${pageId}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      const shareTrigger = await page
        .waitForSelector('button[title="分享"]', { timeout: 15_000 })
        .catch(() => null);
      if (shareTrigger) {
        // 先清空历史链接，保证对话框内只有本次创建的唯一卡片，下拉选择与回显指向同一链接
        if (cookie) {
          const listed = await req(base, `/api/pages/${pageId}/share`, {
            headers: { cookie },
          });
          for (const item of listed.json()?.shares ?? []) {
            await req(
              base,
              `/api/pages/${pageId}/share?token=${encodeURIComponent(item.token)}`,
              { method: "DELETE", headers: { cookie } },
            );
          }
        }
        let dialogOpen = false;
        for (let attempt = 0; attempt < 5 && !dialogOpen; attempt += 1) {
          await shareTrigger.click().catch(() => null);
          dialogOpen = await page
            .waitForFunction(
              () => document.body.innerText.includes("谁可以访问"),
              { timeout: 4_000 },
            )
            .then(() => true)
            .catch(() => false);
        }
        // 打开弹窗后分享面板仍可能在校验/拉取链接列表，等“创建链接”真正可点击
        const createReady = dialogOpen
          ? await page
              .waitForFunction(
                () => {
                  const button = Array.from(
                    document.querySelectorAll("button"),
                  ).find((item) => item.textContent?.trim() === "创建链接");
                  return Boolean(button) && !button.disabled;
                },
                { timeout: 10_000 },
              )
              .then(() => true)
              .catch(() => false)
          : false;
        const created = createReady
          ? await page
              .evaluate(() => {
                const button = Array.from(
                  document.querySelectorAll("button"),
                ).find((item) => item.textContent?.trim() === "创建链接");
                if (!button || button.disabled) return false;
                button.click();
                return true;
              })
              .catch(() => false)
          : false;
        const cardReady = created
          ? await page
              .waitForSelector('button[aria-label="链接访问权限"]', {
                timeout: 10_000,
              })
              .then(() => true)
              .catch(() => false)
          : false;
        checker.check("分享对话框创建链接", cardReady);
        checker.check("分享权限下拉选择", await pickSelectOption("链接访问权限", "可评论"));
        await page
          .waitForFunction(
            () =>
              document
                .querySelector('button[aria-label="链接访问权限"]')
                ?.textContent?.includes("可评论"),
            { timeout: 8_000 },
          )
          .catch(() => null);
        checker.check("分享有效期下拉选择", await pickSelectOption("链接有效期", "7 天"));
        await page
          .waitForFunction(
            () =>
              document
                .querySelector('button[aria-label="链接有效期"]')
                ?.textContent?.includes("7 天"),
            { timeout: 8_000 },
          )
          .catch(() => null);
        const shareLabels = await page.evaluate(() =>
          ["链接访问权限", "链接有效期"]
            .map(
              (label) =>
                document.querySelector(`button[aria-label="${label}"]`)?.textContent ?? "",
            )
            .join("|"),
        );
        checker.check(
          "分享下拉回显选中值",
          shareLabels.includes("可评论") && shareLabels.includes("7 天"),
          shareLabels,
        );

        await page
          .waitForFunction(
            () =>
              document.querySelector('button[aria-label="链接访问权限"]')?.disabled ===
              false,
            { timeout: 8_000 },
          )
          .catch(() => null);
        const permTrigger = await page.$('button[aria-label="链接访问权限"]');
        let keyboardOk = false;
        if (permTrigger) {
          await permTrigger.focus();
          await page.keyboard.press("ArrowDown");
          await page.waitForSelector('[role="listbox"]', { timeout: 5_000 }).catch(() => null);
          await page
            .waitForFunction(
              () => Boolean(document.activeElement?.hasAttribute("data-select-option")),
              { timeout: 5_000 },
            )
            .catch(() => null);
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          keyboardOk = await page
            .waitForFunction(
              () =>
                document
                  .querySelector('button[aria-label="链接访问权限"]')
                  ?.textContent?.includes("只读"),
              { timeout: 8_000 },
            )
            .then(() => true)
            .catch(() => false);
        }
        checker.check("分享下拉键盘操作", keyboardOk);
        await page.keyboard.press("Escape");
      } else {
        checker.skip("分享下拉冒烟", "未找到分享入口");
      }
    }

    const settingsTrigger = await page
      .waitForSelector('button[aria-label="设置"]', { timeout: 10_000 })
      .catch(() => null);
    if (settingsTrigger) {
      await settingsTrigger.click().catch(() => null);
      await page
        .waitForSelector('button[aria-label="关闭设置"]', { timeout: 10_000 })
        .catch(() => null);
      await page.setViewport({ width: 420, height: 900 });
      await new Promise((resolve) => setTimeout(resolve, 400));
      checker.check("窄屏设置分类下拉选择", await pickSelectOption("设置分类", "数据 · 备份与迁移"));
      const retention = await page
        .waitForSelector('button[aria-label="本地备份保留份数"]', { timeout: 10_000 })
        .catch(() => null);
      checker.check("备份保留份数下拉渲染", Boolean(retention));
      const cloudDisabled = await page.evaluate(
        () => document.querySelector('button[aria-label="云端备份保留份数"]')?.disabled === true,
      );
      checker.check("云端保留份数按状态禁用", cloudDisabled);
      await page.keyboard.press("Escape");
      await page.setViewport({ width: 1366, height: 900 });
    } else {
      checker.skip("设置下拉冒烟", "未找到设置入口");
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


const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(value) {
  let bits = 0;
  let acc = 0;
  const bytes = [];
  for (const char of value.replace(/[^A-Z2-7]/gi, "").toUpperCase()) {
    const index = BASE32.indexOf(char);
    if (index < 0) continue;
    acc = (acc << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((acc >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function totpCode(secret, counter) {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto
    .createHmac("sha1", base32Decode(secret))
    .update(buffer)
    .digest();
  const offset = digest[digest.length - 1] & 0xf;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

async function loginWithCode(base, username, password, code) {
  const res = await fetch(base + "/api/auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password, code }),
  });
  const text = await res.text();
  const pair = (res.headers.get("set-cookie") || "").split(";")[0] || "";
  return { status: res.status, text, pair, ok: res.status === 200 && Boolean(pair) };
}

async function totpSuite({ base, username, password, cookie, checker }) {
  console.log("\n── 两步验证 ──");
  const start = await req(base, "/api/account/totp", {
    method: "POST",
    headers: { cookie },
  });
  const secret = start.json()?.secret;
  checker.check(
    "生成 TOTP 密钥",
    start.status === 200 && Boolean(secret),
    `status=${start.status}`,
  );
  if (!secret) return;

  try {
    const step = Math.floor(Date.now() / 30_000);
    const enable = await req(base, "/api/account/totp", {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ code: totpCode(secret, step) }),
    });
    checker.check(
      "启用两步验证并生成恢复码",
      enable.status === 200 && (enable.json()?.recoveryCodes ?? []).length > 0,
      `status=${enable.status}`,
    );

    const replay = await loginWithCode(base, username, password, totpCode(secret, step));
    checker.check("同一验证码不能重复登录", replay.status === 401, `status=${replay.status}`);

    const fresh = await loginWithCode(
      base,
      username,
      password,
      totpCode(secret, step + 1),
    );
    checker.check("下一步验证码可登录", fresh.ok, `status=${fresh.status}`);
  } finally {
    const disable = await req(base, "/api/account/totp", {
      method: "DELETE",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    checker.check("关闭两步验证", disable.status === 200, `status=${disable.status}`);
  }

  const relogin = await login(base, username, password);
  checker.check("关闭后密码可直接登录", relogin.ok, `status=${relogin.status}`);
}

async function proxyTrustSuite({ username, password, checker }) {
  console.log("\n── 代理信任 ──");
  const temp = tempDb();
  let server = null;
  try {
    for (const port of [3510, 3520, 3530, 3540]) {
      try {
        server = await startServer({
          dbPath: temp.dbPath,
          port,
          extraEnv: { SHIGUANG_TRUST_PROXY: "1" },
        });
        break;
      } catch (error) {
        if (port === 3540) throw error;
      }
    }
    const base = server.base;
    const install = await installOwner(base, {
      username,
      password,
      displayName: "代理信任",
    });
    checker.check("代理信任实例初始化", install.status === 200, `status=${install.status}`);

    const fail = (headers) =>
      req(base, "/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ username, password: "wrong-password" }),
      });

    const spoofed = { "x-forwarded-for": "6.6.6.6, 198.51.100.7" };
    const firsts = [];
    for (let index = 0; index < 5; index += 1) {
      firsts.push(await fail(spoofed));
    }
    checker.check(
      "伪造首跳不影响限流（前 5 次 401）",
      firsts.every((result) => result.status === 401),
      `statuses=${firsts.map((result) => result.status).join(",")}`,
    );
    const sixth = await fail(spoofed);
    checker.check("同一末跳达到阈值返回 429", sixth.status === 429, `status=${sixth.status}`);
    const other = await fail({ "x-forwarded-for": "203.0.113.9" });
    checker.check("其他末跳不受影响", other.status === 401, `status=${other.status}`);
    const realIp = await fail({
      "x-real-ip": "198.51.100.7",
      "x-forwarded-for": "203.0.113.9",
    });
    checker.check("X-Real-IP 优先于转发链", realIp.status === 429, `status=${realIp.status}`);
  } finally {
    server?.stop();
    temp.cleanup();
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

      const configPath = path.join(env.dir, "install.json");
      const savedConfig = fs.readFileSync(configPath);
      fs.rmSync(configPath);
      try {
        const hijack = await req(base, "/api/setup/install", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            provider: "sqlite",
            username: "hijack",
            password: "Hijack-pass-123",
          }),
        });
        checker.check(
          "install.json 丢失时安装接口拒绝重置 owner",
          hijack.status === 409,
          `status=${hijack.status}`,
        );
        const setupAfter = await req(base, "/api/setup/status");
        checker.check(
          "install.json 丢失时不重新进入安装向导",
          setupAfter.json()?.needsSetup === false,
          `status=${setupAfter.status}`,
        );
        const relogin = await login(base, username, password);
        checker.check("安装接口拒绝后原 owner 密码仍有效", relogin.ok, `status=${relogin.status}`);
      } finally {
        fs.writeFileSync(configPath, savedConfig, { mode: 0o600 });
      }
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
    if (!env.external && cookie) {
      await memberDailySuite({ base, cookie, checker });
    }
    if (!env.external && cookie && password) {
      await totpSuite({ base, username, password, cookie, checker });
      await proxyTrustSuite({ username, password, checker });
    }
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
