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
const cookie = `sg_session=${expires}.${signature}`;
const base = "http://localhost:3210";
async function api(pathname, init = {}) {
  const response = await fetch(`${base}${pathname}`, {
    ...init,
    headers: { "Content-Type": "application/json", cookie },
  });
  return response;
}

const parentResponse = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "导出父页面" }),
});
const parent = (await parentResponse.json()).page;
await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "导出子页面", parentId: parent.id }),
});
const response = await api("/api/export/selected", {
  method: "POST",
  body: JSON.stringify({ ids: [parent.id] }),
});
const buffer = Buffer.from(await response.arrayBuffer());
console.log({
  status: response.status,
  contentType: response.headers.get("content-type"),
  disposition: response.headers.get("content-disposition"),
  bytes: buffer.length,
  zip: buffer.subarray(0, 2).toString() === "PK",
});
await api(`/api/pages/${parent.id}`, { method: "DELETE" });
console.log("cleaned");
