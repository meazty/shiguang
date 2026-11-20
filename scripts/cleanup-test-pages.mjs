import { DatabaseSync } from "node:sqlite";

const dbPath =
  process.env.SHIGUANG_DB ?? process.env.TINGYU_DB ?? process.env.LUMEN_DB ?? `${process.env.LOCALAPPDATA}\\Shiguang\\shiguang.db`;
const db = new DatabaseSync(dbPath);
db.prepare("DELETE FROM pages WHERE title IN ('块操作测试', 'UI 检查', '输入测试')").run();
console.log(db.prepare("SELECT title FROM pages").all().map((row) => row.title));
