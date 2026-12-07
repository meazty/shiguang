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

function startMockSource() {
  const state = { payload: {}, status: 200, hits: 0 };
  const server = http.createServer((request, response) => {
    state.hits += 1;
    response.writeHead(state.status, { "content-type": "application/json" });
    response.end(
      typeof state.payload === "string" ? state.payload : JSON.stringify(state.payload),
    );
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}/latest.json`,
        state,
        close() {
          return new Promise((done) => server.close(done));
        },
      });
    });
  });
}

const checker = makeChecker();
const db = tempDb();
const source = await startMockSource();
const server = await startServer({
  dbPath: db.dbPath,
  port: 3294,
  extraEnv: { SHIGUANG_UPDATE_URL: source.url },
});
const { base } = server;
try {
  const install = await installOwner(base, {
    username: "updateowner",
    password: "Update-owner-123",
    displayName: "更新管理员",
  });
  checker.check("安装管理员", install.status === 200, `status=${install.status}`);
  const auth = await login(base, "updateowner", "Update-owner-123");
  checker.check("管理员登录", auth.ok, `status=${auth.status}`);
  const headers = { cookie: auth.pair };

  const anonymous = await req(base, "/api/app/update");
  checker.check("更新接口要求登录", anonymous.status === 401, `status=${anonymous.status}`);

  source.state.payload = {
    version: "1.0.1",
    url: "https://example.com/shiguang_1.0.1.fpk",
    notes: "修复若干问题",
    publishedAt: "2026-12-07",
  };
  const first = await req(base, "/api/app/update", { headers });
  const firstBody = first.json() ?? {};
  checker.check(
    "发现新版本并返回下载地址",
    first.status === 200 &&
      firstBody.hasUpdate === true &&
      firstBody.latestVersion === "1.0.1" &&
      firstBody.url === "https://example.com/shiguang_1.0.1.fpk" &&
      firstBody.source === "remote",
    `status=${first.status} latest=${firstBody.latestVersion} source=${firstBody.source}`,
  );
  checker.check("首个请求命中更新源", source.state.hits === 1, `hits=${source.state.hits}`);

  const cached = await req(base, "/api/app/update", { headers });
  checker.check(
    "十分钟内复用缓存",
    cached.status === 200 &&
      cached.json()?.source === "cache" &&
      source.state.hits === 1,
    `source=${cached.json()?.source} hits=${source.state.hits}`,
  );

  const forced = await req(base, "/api/app/update?force=1", { headers });
  checker.check(
    "force=1 跳过缓存",
    forced.status === 200 &&
      forced.json()?.source === "remote" &&
      source.state.hits === 2,
    `source=${forced.json()?.source} hits=${source.state.hits}`,
  );

  source.state.payload = { version: "1.0.0", url: "https://example.com/same.fpk" };
  const same = await req(base, "/api/app/update?force=1", { headers });
  checker.check(
    "同版本不提示更新",
    same.status === 200 && same.json()?.hasUpdate === false,
    `hasUpdate=${same.json()?.hasUpdate}`,
  );

  source.state.payload = { version: "2.0.0" };
  const noUrl = await req(base, "/api/app/update?force=1", { headers });
  checker.check(
    "可更新但没有下载地址",
    noUrl.status === 200 &&
      noUrl.json()?.hasUpdate === true &&
      noUrl.json()?.url === null,
    `hasUpdate=${noUrl.json()?.hasUpdate} url=${noUrl.json()?.url}`,
  );

  source.state.status = 500;
  const upstreamError = await req(base, "/api/app/update?force=1", { headers });
  checker.check(
    "更新源异常时降级",
    upstreamError.status === 200 &&
      upstreamError.json()?.hasUpdate === false &&
      /HTTP 500/.test(upstreamError.json()?.error ?? ""),
    `error=${upstreamError.json()?.error ?? ""}`,
  );

  source.state.status = 200;
  source.state.payload = "not-json";
  const invalid = await req(base, "/api/app/update?force=1", { headers });
  checker.check(
    "非法响应格式降级",
    invalid.status === 200 &&
      invalid.json()?.hasUpdate === false &&
      /格式不正确/.test(invalid.json()?.error ?? ""),
    `error=${invalid.json()?.error ?? ""}`,
  );
} finally {
  server.stop();
  await source.close();
  await sleep(300);
  db.cleanup();
}

process.exit(checker.summary() > 0 ? 1 : 0);
