import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
  { readOnly: true },
);
const row = db.prepare("SELECT value FROM meta WHERE key = 'ai_config'").get();
db.close();
const config = JSON.parse(row.value);
const response = await fetch(
  `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`,
  {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: "user", content: "ping" }],
      max_tokens: 512,
    }),
  },
);
const text = await response.text();
console.log("status", response.status);
console.log("body", text.slice(0, 2000));
