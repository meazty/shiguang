import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = "http://localhost:3210";
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const dbPath = path.join(os.homedir(), "AppData", "Local", "Shiguang", "shiguang.db");
function clearAttempts() {
  const db = new DatabaseSync(dbPath);
  db.prepare("DELETE FROM auth_attempts").run();
  db.prepare("DELETE FROM auth_account_attempts").run();
  db.close();
}

async function login(body) {
  return fetch(`${base}/api/auth`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(input) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of input.replace(/[^A-Z2-7]/gi, "").toUpperCase()) {
    const index = A.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function totp(secret) {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 30000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac("sha1", key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 15;
  const binary =
    ((digest[offset] & 127) << 24) |
    ((digest[offset + 1] & 255) << 16) |
    ((digest[offset + 2] & 255) << 8) |
    (digest[offset + 3] & 255);
  return String(binary % 1000000).padStart(6, "0");
}

clearAttempts();
const adminLogin = await login({ username: "admin", password: "shiguang123" });
const adminCookie = adminLogin.headers.get("set-cookie")?.split(";")[0] ?? "";
check("admin 登录", adminLogin.status === 200, String(adminLogin.status));
if (!adminCookie) {
  console.log("无法继续：admin 登录失败");
  process.exit(1);
}

const bad = await login({ username: "admin", password: "wrong-password" });
check("错误密码 401", bad.status === 401, String(bad.status));
clearAttempts();

const name = `reg${Date.now().toString().slice(-6)}`;
const created = await fetch(`${base}/api/accounts`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: adminCookie },
  body: JSON.stringify({ username: name, password: "oldpass123" }),
});
const account = (await created.json()).account;
check("创建成员", created.status === 201, String(created.status));

const memberLogin = await login({ username: name, password: "oldpass123" });
let memberCookie = memberLogin.headers.get("set-cookie")?.split(";")[0] ?? "";
check("成员登录", memberLogin.status === 200, String(memberLogin.status));
check(
  "成员访问账号列表 403",
  (await fetch(`${base}/api/accounts`, { headers: { cookie: memberCookie } })).status === 403,
);
check(
  "成员访问审计 403",
  (await fetch(`${base}/api/accounts/events`, { headers: { cookie: memberCookie } })).status === 403,
);

const reset = await fetch(`${base}/api/accounts/${account.id}/reset-password`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: adminCookie },
  body: JSON.stringify({ password: "newpass123" }),
});
check("管理员重置密码", reset.status === 200, String(reset.status));
check(
  "旧密码失效",
  (await login({ username: name, password: "oldpass123" })).status === 401,
);
const newLogin = await login({ username: name, password: "newpass123" });
memberCookie = newLogin.headers.get("set-cookie")?.split(";")[0] ?? "";
check("新密码登录", newLogin.status === 200, String(newLogin.status));

const forced = await fetch(`${base}/api/accounts/${account.id}/sessions`, {
  method: "DELETE",
  headers: { cookie: adminCookie },
});
const afterForced = await fetch(`${base}/api/auth`, {
  headers: { cookie: memberCookie },
}).then((response) => response.json());
check("强制下线", forced.status === 200 && afterForced.authenticated === false);

const memberAgain = await login({ username: name, password: "newpass123" });
memberCookie = memberAgain.headers.get("set-cookie")?.split(";")[0] ?? "";
const setup = await fetch(`${base}/api/account/totp`, {
  method: "POST",
  headers: { cookie: memberCookie },
}).then((response) => response.json());
const code = totp(setup.secret);
const enable = await fetch(`${base}/api/account/totp`, {
  method: "PUT",
  headers: { "content-type": "application/json", cookie: memberCookie },
  body: JSON.stringify({ code }),
});
check("TOTP 启用", enable.status === 200, String(enable.status));
const noCode = await login({ username: name, password: "newpass123" });
const noCodeBody = await noCode.json();
check("无验证码要求 TOTP", noCodeBody.totpRequired === true, String(noCode.status));
const withCode = await login({
  username: name,
  password: "newpass123",
  code: totp(setup.secret),
});
check("带验证码登录", withCode.status === 200, String(withCode.status));
const badCode = await login({
  username: name,
  password: "newpass123",
  code: "000000",
});
check("错误验证码 401", badCode.status === 401, String(badCode.status));
clearAttempts();

clearAttempts();
let lastLimitStatus = 0;
for (let i = 0; i < 11; i += 1) {
  const db = new DatabaseSync(dbPath);
  db.prepare("DELETE FROM auth_attempts").run();
  db.close();
  lastLimitStatus = (await login({ username: "ghost_limit_user", password: "wrongpass" })).status;
}
check("按账号限流 429", lastLimitStatus === 429, String(lastLimitStatus));
clearAttempts();

const disabled = await fetch(`${base}/api/accounts/${account.id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json", cookie: adminCookie },
  body: JSON.stringify({ disabled: true }),
});
check("禁用成员", disabled.status === 200, String(disabled.status));
check(
  "禁用后登录 401",
  (await login({ username: name, password: "newpass123", code: totp(setup.secret) })).status === 401,
);
await fetch(`${base}/api/accounts/${account.id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json", cookie: adminCookie },
  body: JSON.stringify({ disabled: false }),
});
const enabled = await login({ username: name, password: "newpass123", code: totp(setup.secret) });
check("启用后登录", enabled.status === 200, String(enabled.status));
memberCookie = enabled.headers.get("set-cookie")?.split(";")[0] ?? "";

const workspaceId = (
  await fetch(`${base}/api/workspaces/active`, { headers: { cookie: adminCookie } }).then((r) => r.json())
).workspaceId;
const addMember = await fetch(`${base}/api/workspaces/${workspaceId}/members`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: adminCookie },
  body: JSON.stringify({ username: name, role: "viewer" }),
});
const added = await addMember.json();
check("添加共享成员", addMember.status === 201, String(addMember.status));
const shared = await fetch(`${base}/api/pages`, { headers: { cookie: memberCookie } }).then((r) => r.json());
check("成员看到共享页面", shared.pages.length > 0, String(shared.pages.length));
await fetch(`${base}/api/workspaces/${workspaceId}/members/${added.member.id}`, {
  method: "DELETE",
  headers: { cookie: adminCookie },
});

const page = await fetch(`${base}/api/pages`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: memberCookie },
  body: JSON.stringify({ title: "" }),
}).then((r) => r.json());
await fetch(`${base}/api/pages/cleanup`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: memberCookie },
  body: "{}",
});
const trash = await fetch(`${base}/api/pages?archived=1`, {
  headers: { cookie: memberCookie },
}).then((r) => r.json());
check("成员回收站可见", trash.pages.some((item) => item.id === page.page.id), String(trash.pages.length));
await fetch(`${base}/api/pages/${page.page.id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json", cookie: memberCookie },
  body: JSON.stringify({ archived: false }),
});
const restored = await fetch(`${base}/api/pages?archived=1`, {
  headers: { cookie: memberCookie },
}).then((r) => r.json());
check("回收站恢复", !restored.pages.some((item) => item.id === page.page.id));

const encrypted = await fetch(`${base}/api/backups/encrypted?password=regression123`, {
  headers: { cookie: adminCookie },
});
const encryptedBytes = Buffer.from(await encrypted.arrayBuffer());
check("加密导出 200", encrypted.status === 200, String(encrypted.status));
check("加密文件头 SGB1", encryptedBytes.subarray(0, 4).toString() === "SGB1");
check(
  "加密导出无密码 400",
  (await fetch(`${base}/api/backups/encrypted`, { headers: { cookie: adminCookie } })).status === 400,
);

const salt = encryptedBytes.subarray(4, 20);
const iv = encryptedBytes.subarray(20, 32);
const tag = encryptedBytes.subarray(32, 48);
const ciphertext = encryptedBytes.subarray(48);
const key = crypto.scryptSync("regression123", salt, 32, {
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
});
const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
decipher.setAuthTag(tag);
const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
check(
  "加密快照可解密为 SQLite",
  plain.subarray(0, 15).toString() === "SQLite format 3",
);

check(
  "迁移接口未登录 401",
  (await fetch(`${base}/api/database/migrate`)).status === 401,
);
check(
  "SQLite 迁移接口 400",
  (await fetch(`${base}/api/database/migrate`, { headers: { cookie: adminCookie } })).status === 400,
);

check(
  "首页加载",
  (await fetch(`${base}/`, { headers: { cookie: adminCookie } })).status === 200,
);
const loginPage = await fetch(`${base}/login`);
check(
  "登录页加载",
  loginPage.status === 200 && (await loginPage.text()).includes("拾光"),
);

await fetch(`${base}/api/accounts/${account.id}`, {
  method: "DELETE",
  headers: { cookie: adminCookie },
});
clearAttempts();
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
