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

const upload = await fetch(`${base}/api/backups/remote`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ action: "upload" }),
});
const uploaded = await upload.json();
console.log("upload", upload.status, uploaded);
const list = await fetch(`${base}/api/backups/remote`, {
  headers: { cookie },
});
const listed = await list.json();
console.log("list", list.status, listed);
if (uploaded.key) {
  const deleted = await fetch(`${base}/api/backups/remote`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ action: "delete", key: uploaded.key }),
  });
  console.log("delete", deleted.status, await deleted.json());
}
