const base = process.env.BASE_URL ?? "http://localhost:3210";

const workspaces = (await (await fetch(`${base}/api/workspaces`)).json()).workspaces;
const current = workspaces[0];
const created = await (
  await fetch(`${base}/api/workspaces`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "临时删除空间" }),
  })
).json();
const temp = created.workspace;
const page = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "待删除页面", workspaceId: temp.id }),
  })
).json();
console.log("created:", temp.id, page.page.id);

const currentDelete = await fetch(
  `${base}/api/workspaces/${current.id}?activeId=${current.id}`,
  { method: "DELETE" },
);
console.log("delete current:", currentDelete.status, await currentDelete.text());

const deleteTemp = await fetch(
  `${base}/api/workspaces/${temp.id}?activeId=${current.id}`,
  { method: "DELETE" },
);
console.log("delete temp:", deleteTemp.status, await deleteTemp.text());

const afterPages = await (
  await fetch(`${base}/api/pages?workspaceId=${temp.id}`)
).json();
const afterWorkspaces = (await (await fetch(`${base}/api/workspaces`)).json())
  .workspaces;
console.log("pages left:", afterPages.pages.length, "workspaces left:", afterWorkspaces.length);

const onlyDelete = await fetch(
  `${base}/api/workspaces/${current.id}?activeId=other`,
  { method: "DELETE" },
);
console.log("delete last:", onlyDelete.status, await onlyDelete.text());
