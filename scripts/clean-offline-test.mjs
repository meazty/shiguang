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
const rows = db
  .prepare("SELECT id, title FROM pages WHERE title = ?")
  .all("离线编辑测试");
for (const row of rows) {
  await fetch(`${base}/api/pages/${row.id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
console.log("removed", rows.length);
