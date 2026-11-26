import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const rows = db
  .prepare(
    "SELECT p.id, p.title FROM page_docs d JOIN pages p ON p.id = d.page_id WHERE d.doc LIKE ? LIMIT 5",
  )
  .all('%"type":"image"%');
console.log(rows);
