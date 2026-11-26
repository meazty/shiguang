import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
const expires = Date.now() + 3_600_000;
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v1:${expires}`)
  .digest("hex");
const session = `sg_session=${expires}.${signature}`;
const base = "http://localhost:3210";

async function call(pathname, init = {}) {
  const response = await fetch(`${base}${pathname}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      cookie: session,
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { text };
  }
  return { response, data };
}

const created = await call("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "页面锁测试" }),
});
const pageId = created.data.page.id;
await call(`/api/pages/${pageId}/doc`, {
  method: "PUT",
  body: JSON.stringify({
    doc: [{ id: "block-1", type: "paragraph", content: "机密内容" }],
  }),
});
console.log("created", pageId);

const locked = await call(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "lock", password: "test1234", hint: "测试提示" }),
});
console.log("lock", locked.response.status, locked.data);

const html = await fetch(`${base}/p/${pageId}`, { headers: { cookie: session } });
const htmlText = await html.text();
console.log("locked page", html.status, {
  lockUi: htmlText.includes("这个页面已锁定"),
  contentHidden: !htmlText.includes("机密内容"),
});

const docBlocked = await call(`/api/pages/${pageId}/doc`);
console.log("doc blocked", docBlocked.response.status, docBlocked.data);

const wrong = await call(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "unlock", password: "wrong" }),
});
console.log("wrong unlock", wrong.response.status, wrong.data);

const unlocked = await call(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "unlock", password: "test1234" }),
});
const setCookie = unlocked.response.headers.get("set-cookie") ?? "";
const unlockCookie = setCookie.split(";")[0];
console.log("unlock", unlocked.response.status, {
  hasCookie: unlockCookie.startsWith("sg_page_"),
});

const docAllowed = await fetch(`${base}/api/pages/${pageId}/doc`, {
  headers: { cookie: `${session}; ${unlockCookie}` },
});
console.log("doc unlocked", docAllowed.status);

const removedWrong = await call(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "remove", password: "wrong" }),
});
console.log("remove wrong", removedWrong.response.status);
const removed = await call(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "remove", password: "test1234" }),
});
console.log("remove", removed.response.status, removed.data);

await call(`/api/pages/${pageId}`, { method: "DELETE" });
console.log("cleaned");
