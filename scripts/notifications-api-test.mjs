const base = "http://localhost:3210";

const create = await fetch(`${base}/api/notifications`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ test: true }),
});
console.log("create:", create.status, await create.text());
const list = await (await fetch(`${base}/api/notifications`)).json();
console.log("list:", list.items.length, "unread:", list.unread);

const due = await (await fetch(`${base}/api/notifications/due`)).json();
console.log("due:", due.items.length);
const again = await (await fetch(`${base}/api/notifications/due`)).json();
console.log("due again:", again.items.length);

if (list.items[0]) {
  const id = list.items[0].id;
  const read = await fetch(`${base}/api/notifications/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "read" }),
  });
  console.log("read:", read.status);
  const after = await (await fetch(`${base}/api/notifications`)).json();
  console.log("unread after read:", after.unread);
  await fetch(`${base}/api/notifications/${id}`, { method: "DELETE" });
}
