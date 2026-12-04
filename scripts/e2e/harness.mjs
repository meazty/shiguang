import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir, platform } from "node:os";
import path from "node:path";

export const ROOT = process.cwd();

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Minimal PASS/FAIL/SKIP collector shared by every suite. */
export function makeChecker() {
  const results = [];
  return {
    check(name, ok, detail = "") {
      const passed = Boolean(ok);
      results.push({ name, ok: passed });
      console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
      return passed;
    },
    skip(name, reason = "") {
      console.log(`SKIP  ${name}${reason ? `  — ${reason}` : ""}`);
    },
    failed() {
      return results.filter((r) => !r.ok).length;
    },
    summary() {
      const failed = results.filter((r) => !r.ok).length;
      console.log(
        `\n${results.length - failed}/${results.length} passed${failed ? `, ${failed} failed` : ""}`,
      );
      return failed;
    },
  };
}

export async function req(base, routePath, init = {}) {
  const res = await fetch(base + routePath, { redirect: "manual", ...init });
  const text = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    text,
    json() {
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    },
  };
}

function cookieValue(pair) {
  const index = pair.indexOf("=");
  return index >= 0 ? pair.slice(index + 1) : "";
}

export async function login(base, username, password) {
  const res = await fetch(base + "/api/auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const text = await res.text();
  const pair = (res.headers.get("set-cookie") || "").split(";")[0] || "";
  return { ok: res.status === 200 && Boolean(pair), status: res.status, pair, value: cookieValue(pair), text };
}

export function resolveChrome() {
  const configured = process.env.CHROME_PATH;
  if (configured && existsSync(configured)) return configured;
  const candidates =
    platform() === "win32"
      ? [
          "C:/Program Files/Google/Chrome/Application/chrome.exe",
          "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
          "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        ]
      : platform() === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          ]
        : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (platform() === "win32") {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    /* best effort */
  }
}

/** Boot an isolated `next start` against a throwaway database. */
export async function startServer({ dbPath, port, extraEnv = {} }) {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  if (!existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    throw new Error(
      "未找到 .next 构建产物：请先运行 `pnpm build`，或用 E2E_BASE_URL 指向已运行的实例。",
    );
  }
  const env = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    SHIGUANG_DB: dbPath,
    PORT: String(port),
    ...extraEnv,
  };
  delete env.DATABASE_URL;

  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (chunk) => {
    log += chunk;
  });
  child.stderr.on("data", (chunk) => {
    log += chunk;
  });

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`服务启动失败（退出码 ${child.exitCode}）\n${log.slice(-1500)}`);
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(base + "/api/health", { signal: controller.signal });
      clearTimeout(timer);
      if (res.status) return { base, child, stop: () => stopServer(child) };
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  stopServer(child);
  throw new Error(`服务启动超时\n${log.slice(-1500)}`);
}

export function tempDb() {
  const dir = mkdtempSync(path.join(tmpdir(), "shiguang-e2e-"));
  return {
    dir,
    dbPath: path.join(dir, "shiguang.db"),
    cleanup() {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        /* best effort */
      }
    },
  };
}

export async function installOwner(base, { username, password, displayName }) {
  return req(base, "/api/setup/install", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "sqlite", username, password, displayName }),
  });
}
