import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
for (const tokenizer of ["trigram", "unicode61"]) {
  try {
    db.exec(`DROP TABLE IF EXISTS t`);
    db.exec(`CREATE VIRTUAL TABLE t USING fts5(x, tokenize='${tokenizer}')`);
    console.log(tokenizer, "ok");
  } catch (error) {
    console.log(tokenizer, error.message);
  }
}
