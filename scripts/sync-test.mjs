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
const status = await fetch(`${base}/api/sync/status`, { headers: { cookie } });
console.log("status", status.status, await status.json());
const run = await fetch(`${base}/api/sync/run`, {
  method: "POST",
  headers: { cookie },
});
console.log("run", run.status, await run.json());
const again = await fetch(`${base}/api/sync/run`, {
  method: "POST",
  headers: { cookie },
});
console.log("again", again.status, await again.json());
