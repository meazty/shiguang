const base = process.env.BASE_URL ?? "http://localhost:3210";
const pages = await (await fetch(`${base}/api/pages`)).json();
const page = pages.pages[0];

const create = await fetch(`${base}/api/pages/${page.id}/share`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    permission: "commenter",
    accessKey: "share123",
    expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
  }),
});
const share = (await create.json()).share;
console.log("share:", share);

console.log("anon share:", (await fetch(`${base}/s/${share.token}`)).status);
const anonHtml = await (await fetch(`${base}/s/${share.token}`)).text();
console.log("unlock prompt:", anonHtml.includes("需要密钥"));

const wrong = await fetch(`${base}/api/share/${share.token}/unlock`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ key: "nope" }),
});
console.log("wrong key:", wrong.status);

const unlock = await fetch(`${base}/api/share/${share.token}/unlock`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ key: "share123" }),
});
const cookie = unlock.headers.get("set-cookie")?.split(";")[0] ?? "";
console.log("unlock:", unlock.status, Boolean(cookie));

const pageHtml = await (
  await fetch(`${base}/s/${share.token}`, { headers: { cookie } })
).text();
console.log("unlocked page:", pageHtml.includes("需要密钥") === false);

const comment = await fetch(`${base}/api/share/${share.token}/comments`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie },
  body: JSON.stringify({ body: "来自访客的评论" }),
});
console.log("comment:", comment.status);
const comments = await (
  await fetch(`${base}/api/share/${share.token}/comments`, { headers: { cookie } })
).json();
console.log("comment count:", comments.comments?.length);

const expire = await fetch(`${base}/api/pages/${page.id}/share`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ permission: "commenter", expiresAt: new Date(Date.now() - 1000).toISOString() }),
});
console.log("expire update:", expire.status);
const expiredHtml = await (await fetch(`${base}/s/${share.token}`)).text();
console.log("expired page:", expiredHtml.includes("已过期"));

await fetch(`${base}/api/pages/${page.id}/share`, { method: "DELETE" });
console.log("revoked");
