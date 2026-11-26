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
const created = [];
for (const content of [
  "周五前整理接口文档",
  "记得预约牙医",
  "读完《设计中的设计》第三章",
]) {
  const response = await fetch(`${base}/api/inbox`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ content }),
  });
  const data = await response.json();
  created.push(data.item.id);
}
const result = await fetch(`${base}/api/ai/inbox`, {
  method: "POST",
  headers: { cookie },
});
console.log(result.status, await result.json());
for (const id of created) {
  await fetch(`${base}/api/inbox/${id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
console.log("cleaned");
