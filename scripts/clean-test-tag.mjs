import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const rows = db
  .prepare("SELECT id, title, tags FROM pages WHERE tags LIKE ?")
  .all("%批量测试%");
console.log(rows);
const update = db.prepare("UPDATE pages SET tags = ? WHERE id = ?");
for (const row of rows) {
  const tags = JSON.parse(row.tags).filter((tag) => tag !== "批量测试");
  update.run(JSON.stringify(tags), row.id);
}
console.log("cleaned", rows.length);
