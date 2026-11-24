import fs from "node:fs/promises";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await fs.readFile("package.json");
const form = new FormData();
form.append("file", new Blob([data], { type: "application/json" }), "package.json");
const s3 = await (await fetch(`${base}/api/upload`, { method: "POST", body: form })).json();
console.log("s3 upload:", s3);
const head = await fetch(`${base}${s3.url}`);
console.log("s3 fetch:", head.status, head.headers.get("content-type"));

await fetch(`${base}/api/storage`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    mode: "local",
    s3: { endpoint: "https://rustfs.vado.top:3000", region: "us-east-1", bucket: "images", accessKey: "fsadmin", secretKey: "__keep__", prefix: "shiguang/" },
  }),
});
const localForm = new FormData();
localForm.append("file", new Blob([data], { type: "application/json" }), "package.json");
const local = await (await fetch(`${base}/api/upload`, { method: "POST", body: localForm })).json();
console.log("local upload:", local);

await fetch(`${base}/api/storage`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    mode: "s3",
    s3: { endpoint: "https://rustfs.vado.top:3000", region: "us-east-1", bucket: "images", accessKey: "fsadmin", secretKey: "__keep__", prefix: "shiguang/" },
  }),
});
console.log("restored s3");
