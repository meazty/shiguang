const base = process.env.BASE_URL ?? "http://localhost:3210";

async function create(name) {
  return (
    await (
      await fetch(`${base}/api/workspaces`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      })
    ).json()
  ).workspace;
}

const initial = await (await fetch(`${base}/api/workspaces`)).json();
const current = initial.workspaces[0];
const a = await create("临时空间A");
const b = await create("临时空间B");
console.log("created", a.id, b.id);

await fetch(`${base}/api/workspaces/active`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ workspaceId: a.id }),
});

let res = await fetch(`${base}/api/workspaces/${a.id}?confirm=delete`, {
  method: "DELETE",
});
console.log("delete active temp:", res.status, await res.text());

res = await fetch(`${base}/api/workspaces/${b.id}?confirm=delete`, {
  method: "DELETE",
});
console.log("delete non-active temp:", res.status, await res.text());

await fetch(`${base}/api/workspaces/active`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ workspaceId: current.id }),
});
res = await fetch(`${base}/api/workspaces/${a.id}?confirm=delete`, {
  method: "DELETE",
});
console.log("delete temp after switch:", res.status, await res.text());

res = await fetch(`${base}/api/workspaces/${current.id}?confirm=delete`, {
  method: "DELETE",
});
console.log("delete default:", res.status, await res.text());

const after = await (await fetch(`${base}/api/workspaces`)).json();
console.log("after:", after.activeId, after.workspaces.map((w) => w.name));
const pages = await (await fetch(`${base}/api/pages`)).json();
console.log("pages:", pages.pages.length);
const attachments = await (await fetch(`${base}/api/attachments`)).json();
console.log("videos:", attachments.items?.filter((i) => i.kind === "mp4").length);
