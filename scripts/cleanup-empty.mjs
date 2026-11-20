import { DatabaseSync } from "node:sqlite";

const dbPath =
  process.env.SHIGUANG_DB ?? process.env.TINGYU_DB ?? process.env.LUMEN_DB ?? `${process.env.LOCALAPPDATA}\\Shiguang\\shiguang.db`;
const db = new DatabaseSync(dbPath);

const empty = db
  .prepare("SELECT id, title FROM pages WHERE trim(title) = ''")
  .all();
console.log("empty pages:", empty.length);
for (const page of empty) {
  db.prepare("DELETE FROM pages WHERE id = ?").run(page.id);
}
console.log("remaining:", db.prepare("SELECT title FROM pages").all());
