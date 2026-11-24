const base = process.env.BASE_URL ?? "http://localhost:3210";
const key = "test-key-123456";

const enable = await fetch(`${base}/api/auth`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ enabled: true, key }),
});
const cookie = enable.headers.get("set-cookie")?.split(";")[0] ?? "";
console.log("enable:", enable.status);

const pages = await (await fetch(`${base}/api/pages`, { headers: { cookie } })).json();
const page = pages.pages[0];

const share = await (
  await fetch(`${base}/api/pages/${page.id}/share`, {
    method: "POST",
    headers: { cookie },
  })
).json();
const token = share.share?.token;
console.log("share token:", token);

const publicShare = await fetch(`${base}/s/${token}`);
console.log("public share:", publicShare.status);
const anonApi = await fetch(`${base}/api/pages`);
console.log("anon api:", anonApi.status);

const list = await (
  await fetch(`${base}/api/shares`, { headers: { cookie } })
).json();
console.log("shares list:", list.shares?.length, list.shares?.[0]?.title);

const revoke = await fetch(`${base}/api/shares?token=${token}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("revoke:", revoke.status);

const disable = await fetch(`${base}/api/auth`, {
  method: "PUT",
  headers: { "content-type": "application/json", cookie },
  body: JSON.stringify({ enabled: false }),
});
console.log("disable:", disable.status);
