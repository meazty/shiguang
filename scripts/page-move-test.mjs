const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();

async function create(title) {
  return (
    await (
      await fetch(`${base}/api/pages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, workspaceId: workspaces.activeId }),
      })
    ).json()
  ).page;
}

const a = await create("拖拽测试A");
const b = await create("拖拽测试B");
const c = await create("拖拽测试C");

async function move(id, body) {
  const response = await fetch(`${base}/api/pages/${id}/move`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

const order = async () =>
  (await (await fetch(`${base}/api/pages`)).json()).pages
    .filter((page) => page.title.startsWith("拖拽测试"))
    .map((page) => `${page.title}:${page.parentId ? "child" : "root"}`);

console.log("initial:", await order());
console.log("move C before A:", await move(c.id, { parentId: null, beforeId: a.id }));
console.log("after:", await order());
console.log("move A inside B:", await move(a.id, { parentId: b.id }));
console.log("nested:", await order());
console.log("cycle B under A:", (await move(b.id, { parentId: a.id })).status);

for (const page of [a, b, c]) {
  await fetch(`${base}/api/pages/${page.id}`, { method: "DELETE" });
}
