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
for (const title of ["离线附件测试"]) {
  const rows = db.prepare("SELECT id FROM pages WHERE title = ?").all(title);
  for (const row of rows) {
    await fetch(`http://localhost:3210/api/pages/${row.id}`, {
      method: "DELETE",
      headers: { cookie },
    });
  }
  console.log(title, rows.length);
}
