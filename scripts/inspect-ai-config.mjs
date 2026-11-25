import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
  { readOnly: true },
);
const row = db.prepare("SELECT value FROM meta WHERE key = 'ai_config'").get();
if (!row) {
  console.log("no config");
} else {
  const config = JSON.parse(row.value);
  console.log({
    enabled: config.enabled,
    baseUrl: config.baseUrl,
    model: config.model,
    keyLength: (config.apiKey ?? "").length,
    keyPrefix: (config.apiKey ?? "").slice(0, 6),
  });
}
db.close();
