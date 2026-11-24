const base = process.env.BASE_URL ?? "http://localhost:3210";
const key = "test-key-123456";

const status0 = await (await fetch(`${base}/api/auth`)).json();
console.log("initial auth:", status0);

const enable = await fetch(`${base}/api/auth`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ enabled: true, key }),
});
const cookie = enable.headers.get("set-cookie")?.split(";")[0] ?? "";
console.log("enable:", enable.status, Boolean(cookie), (await enable.text()).slice(0, 80));

const anonPage = await fetch(`${base}/`, { redirect: "manual" });
console.log("anon /:", anonPage.status, anonPage.headers.get("location"));
const anonApi = await fetch(`${base}/api/pages`);
console.log("anon api:", anonApi.status);

const login = await fetch(`${base}/api/auth`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ key }),
});
const loginCookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
console.log("login:", login.status, Boolean(loginCookie));

const page = await fetch(`${base}/`, {
  headers: { cookie: loginCookie },
  redirect: "manual",
});
console.log("auth /:", page.status);

const api = await fetch(`${base}/api/pages`, {
  headers: { cookie: loginCookie },
});
console.log("auth api:", api.status);

const loginPage = await fetch(`${base}/login`);
console.log("login page:", loginPage.status);

/* login page should be reachable without cookie */
const wrong = await fetch(`${base}/api/auth`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ key: "wrong-key" }),
});
console.log("wrong key:", wrong.status);

/* disable with session */
const disable = await fetch(`${base}/api/auth`, {
  method: "PUT",
  headers: { "content-type": "application/json", cookie: loginCookie },
  body: JSON.stringify({ enabled: false }),
});
console.log("disable:", disable.status);
const after = await fetch(`${base}/`);
console.log("after disable /:", after.status);
