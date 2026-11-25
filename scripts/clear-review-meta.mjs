import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const result = db
  .prepare("DELETE FROM meta WHERE key LIKE 'review_notified:%'")
  .run();
console.log("deleted", result.changes);
db.close();
