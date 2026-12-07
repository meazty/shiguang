import http from "node:http";
import {
  makeChecker,
  installOwner,
  login,
  req,
  sleep,
  startServer,
  tempDb,
} from "./harness.mjs";

function json(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
}

/** Minimal OpenAI-compatible endpoint with a scriptable failure queue. */
function startMockAI() {
  const state = {
    queue: [],
    chatRequests: [],
    usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
  };
  const server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const body = raw ? JSON.parse(raw) : null;
    if (request.url.endsWith("/models")) {
      json(response, 200, { data: [{ id: "mock-small" }, { id: "mock-large" }] });
      return;
    }
    if (request.url.endsWith("/chat/completions")) {
      state.chatRequests.push({
        authorization: request.headers.authorization ?? "",
        body,
      });
      const next = state.queue.shift();
      if (next) {
        json(response, next, { error: { message: `mock status ${next}` } });
        return;
      }
      json(response, 200, {
        choices: [{ finish_reason: "stop", message: { content: "OK" } }],
        usage: state.usage,
      });
      return;
    }
    json(response, 404, { error: { message: "not found" } });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        base: `http://127.0.0.1:${port}/v1`,
        state,
        failNext(status) {
          state.queue.push(status);
        },
        close() {
          return new Promise((done) => server.close(done));
        },
      });
    });
  });
}

const checker = makeChecker();
const db = tempDb();
const mock = await startMockAI();
const server = await startServer({ dbPath: db.dbPath, port: 3296 });
const { base } = server;
try {
  const install = await installOwner(base, {
    username: "aiowner",
    password: "Ai-owner-123",
    displayName: "AI 管理员",
  });
  checker.check("安装管理员", install.status === 200, `status=${install.status}`);
  const auth = await login(base, "aiowner", "Ai-owner-123");
  checker.check("管理员登录", auth.ok, `status=${auth.status}`);
  const headers = { cookie: auth.pair, "content-type": "application/json" };

  const initial = await req(base, "/api/ai/config", { headers: { cookie: auth.pair } });
  checker.check(
    "默认 AI 未启用且无密钥",
    initial.status === 200 &&
      initial.json()?.config?.enabled === false &&
      initial.json()?.config?.hasKey === false,
    `status=${initial.status}`,
  );

  const saved = await req(base, "/api/ai/config", {
    method: "PUT",
    headers,
    body: JSON.stringify({
      enabled: true,
      baseUrl: mock.base,
      model: "mock-small",
      apiKey: "",
    }),
  });
  checker.check(
    "保存免密钥本地模型配置",
    saved.status === 200 &&
      saved.json()?.config?.enabled === true &&
      saved.json()?.config?.hasKey === false &&
      saved.json()?.config?.baseUrl === mock.base,
    `status=${saved.status}`,
  );

  const models = await req(base, "/api/ai/models", {
    method: "POST",
    headers,
    body: JSON.stringify({ baseUrl: mock.base }),
  });
  checker.check(
    "获取模型列表",
    models.status === 200 && models.json()?.models?.includes("mock-small"),
    `status=${models.status}`,
  );

  const test1 = await req(base, "/api/ai/test", { method: "POST", headers });
  checker.check(
    "连接测试成功",
    test1.status === 200 && test1.json()?.ok === true,
    `status=${test1.status} error=${test1.json()?.error ?? ""}`,
  );
  checker.check(
    "本地模型未发送 Authorization",
    mock.state.chatRequests[0]?.authorization === "",
    `auth=${mock.state.chatRequests[0]?.authorization ?? "missing"}`,
  );

  mock.failNext(500);
  const before = mock.state.chatRequests.length;
  const test2 = await req(base, "/api/ai/test", { method: "POST", headers });
  const retried = mock.state.chatRequests.length - before;
  checker.check(
    "500 自动重试后成功",
    test2.status === 200 && retried === 2,
    `status=${test2.status} requests=${retried}`,
  );

  const usage = await req(base, "/api/ai/usage", { headers: { cookie: auth.pair } });
  const usageJson = usage.json() ?? {};
  checker.check(
    "用量按账号累计",
    usage.status === 200 &&
      usageJson.today?.calls >= 2 &&
      usageJson.today?.promptTokens === 22 &&
      usageJson.today?.completionTokens === 14,
    `calls=${usageJson.today?.calls} prompt=${usageJson.today?.promptTokens}`,
  );

  mock.failNext(401);
  const beforeUnauthorized = mock.state.chatRequests.length;
  const unauthorized = await req(base, "/api/ai/test", { method: "POST", headers });
  const unauthorizedAttempts = mock.state.chatRequests.length - beforeUnauthorized;
  checker.check(
    "401 提示 API Key 且不重试",
    unauthorized.status === 400 &&
      /API Key/.test(unauthorized.json()?.error ?? "") &&
      unauthorizedAttempts === 1,
    `status=${unauthorized.status} requests=${unauthorizedAttempts}`,
  );

  await req(base, "/api/ai/config", {
    method: "PUT",
    headers,
    body: JSON.stringify({ baseUrl: "http://127.0.0.1:1/v1" }),
  });
  const offline = await req(base, "/api/ai/test", { method: "POST", headers });
  checker.check(
    "连接失败时给出网络提示",
    offline.status === 400 &&
      /无法连接/.test(offline.json()?.error ?? "") &&
      /重试/.test(offline.json()?.error ?? ""),
    `status=${offline.status} error=${offline.json()?.error ?? ""}`,
  );

  await req(base, "/api/ai/config", {
    method: "PUT",
    headers,
    body: JSON.stringify({ baseUrl: "ftp://example.com/v1" }),
  });
  const invalid = await req(base, "/api/ai/test", { method: "POST", headers });
  checker.check(
    "非 HTTP(S) 地址被拒绝",
    invalid.status === 400 &&
      /HTTP\/HTTPS/.test(invalid.json()?.error ?? ""),
    `status=${invalid.status}`,
  );

  const anonymous = await req(base, "/api/ai/usage");
  checker.check(
    "用量接口要求登录",
    anonymous.status === 401,
    `status=${anonymous.status}`,
  );

  const member = await req(base, "/api/accounts", {
    method: "POST",
    headers,
    body: JSON.stringify({
      username: "aimember",
      password: "Ai-member-123",
      displayName: "AI 成员",
    }),
  });
  const memberAuth = await login(base, "aimember", "Ai-member-123");
  const memberUsage = await req(base, "/api/ai/usage", {
    headers: { cookie: memberAuth.pair },
  });
  const memberConfig = await req(base, "/api/ai/config", {
    headers: { cookie: memberAuth.pair },
  });
  checker.check(
    "成员用量与配置相互隔离",
    member.status === 201 &&
      memberUsage.status === 200 &&
      memberUsage.json()?.today?.calls === 0 &&
      memberConfig.status === 200 &&
      memberConfig.json()?.config?.enabled === false,
    `account=${member.status} calls=${memberUsage.json()?.today?.calls}`,
  );
} finally {
  server.stop();
  await mock.close();
  await sleep(300);
  db.cleanup();
}

process.exit(checker.summary() > 0 ? 1 : 0);
