const base = process.env.BASE_URL ?? "http://localhost:3210";

const initial = await (await fetch(`${base}/api/workspaces`)).json();
console.log("initial:", initial.activeId, initial.workspaces.map((w) => w.name));
const current = initial.workspaces[0];

const created = await (
  await fetch(`${base}/api/workspaces`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "临时校验空间" }),
  })
).json();
const temp = created.workspace;

const setActive = await fetch(`${base}/api/workspaces/active`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ workspaceId: temp.id }),
});
console.log("set active temp:", setActive.status);

const deleteCurrent = await fetch(
  `${base}/api/workspaces/${current.id}?confirm=delete`,
  { method: "DELETE" },
);
console.log("delete current:", deleteCurrent.status, await deleteCurrent.text());

await fetch(`${base}/api/workspaces/active`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ workspaceId: current.id }),
});

const deleteTemp = await fetch(
  `${base}/api/workspaces/${temp.id}?confirm=delete`,
  { method: "DELETE" },
);
console.log("delete temp:", deleteTemp.status, await deleteTemp.text());

const after = await (await fetch(`${base}/api/workspaces`)).json();
console.log("after:", after.activeId, after.workspaces.map((w) => w.name));

const attachments = await (await fetch(`${base}/api/attachments`)).json();
console.log(
  "attachments:",
  attachments.items?.length,
  attachments.items?.filter((item) => item.kind === "mp4").map((item) => item.name),
);
