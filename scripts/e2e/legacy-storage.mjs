import fs from "node:fs/promises";
import path from "node:path";
import {
  installOwner,
  login,
  makeChecker,
  req,
  sleep,
  startServer,
  tempDb,
} from "./harness.mjs";

const checker = makeChecker();
const db = tempDb();
const port = 3296;
let server;

const AUTO_FILE = "legacy-auto.png";
const MANUAL_FILE = "legacy-manual.png";
const png = (marker) =>
  Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    Buffer.from(marker),
  ]);

try {
  server = await startServer({ dbPath: db.dbPath, port });
  const base = server.base;

  const install = await installOwner(base, {
    username: "e2e",
    password: "E2e-pass-123",
    displayName: "E2E Owner",
  });
  const ownerId = install.json()?.accountId;
  checker.check(
    "安装管理员",
    install.status === 200 && Boolean(ownerId),
    `status=${install.status} owner=${ownerId}`,
  );
  const auth = await login(base, "e2e", "E2e-pass-123");
  checker.check("登录", auth.ok, `status=${auth.status}`);
  const headers = { cookie: auth.pair, "content-type": "application/json" };

  const snapshot = await req(base, "/api/backups", {
    method: "POST",
    headers,
    body: JSON.stringify({ force: true }),
  });
  const snapshotName = snapshot.json()?.backups?.[0]?.name;
  checker.check("创建管理员快照", snapshot.status === 200 && Boolean(snapshotName));

  const rootUploads = path.join(db.dir, "uploads");
  const ownerUploads = path.join(rootUploads, "accounts", ownerId);
  const rootBackups = path.join(db.dir, "backups");
  await fs.mkdir(rootUploads, { recursive: true });
  await fs.writeFile(path.join(rootUploads, AUTO_FILE), png("auto"));
  await fs.copyFile(
    path.join(rootBackups, "admin", snapshotName),
    path.join(rootBackups, "shiguang-2020-01-01.db"),
  );
  checker.check(
    "播种旧版附件与备份",
    Boolean(ownerId) && Boolean(snapshotName),
    `${AUTO_FILE} + shiguang-2020-01-01.db`,
  );

  server.stop();
  await sleep(1200);
  server = await startServer({ dbPath: db.dbPath, port });

  let report = null;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await req(server.base, "/api/storage/legacy-migration", {
      headers: { cookie: auth.pair },
    });
    report = response.json();
    if (
      response.status === 200 &&
      report?.uploads?.pending === 0 &&
      report?.backups?.pending === 0
    ) {
      break;
    }
    await sleep(250);
  }
  checker.check(
    "重启后自动迁移完成",
    Boolean(report) &&
      report.uploads.pending === 0 &&
      report.backups.pending === 0 &&
      report.errors.length === 0,
    JSON.stringify(report),
  );

  const rootNames = await fs.readdir(rootUploads);
  const index = JSON.parse(
    await fs.readFile(path.join(db.dir, "legacy-uploads.json"), "utf8"),
  );
  checker.check(
    "旧附件移入管理员目录并写索引",
    !rootNames.includes("legacy-uploads.json") &&
      index.uploads?.[AUTO_FILE] === ownerId &&
      (await fs.stat(path.join(ownerUploads, AUTO_FILE))).size ===
        png("auto").length,
    `root=${rootNames.join(",")}`,
  );

  await fs.writeFile(
    path.join(rootUploads, "legacy-index.json"),
    JSON.stringify({ uploads: { [AUTO_FILE]: ownerId } }),
  );
  const oldIndex = await fetch(`${server.base}/api/files/legacy-index.json`);
  const newIndex = await fetch(`${server.base}/api/files/legacy-uploads.json`);
  checker.check(
    "迁移索引不可通过附件路由读取",
    oldIndex.status === 404 && newIndex.status === 404,
    `old=${oldIndex.status} new=${newIndex.status}`,
  );

  const anon = await fetch(`${server.base}/api/files/${AUTO_FILE}`);
  const anonBody = Buffer.from(await anon.arrayBuffer());
  checker.check(
    "无 account 参数的旧附件仍可读取",
    anon.status === 200 && anonBody.equals(png("auto")),
    `status=${anon.status} bytes=${anonBody.length}`,
  );

  const attachments = await req(server.base, "/api/attachments", {
    headers: { cookie: auth.pair },
  });
  checker.check(
    "管理员附件列表包含旧附件",
    attachments.status === 200 &&
      (attachments.json()?.items ?? []).some(
        (item) => item.name === AUTO_FILE,
      ),
    `items=${(attachments.json()?.items ?? []).map((item) => item.name).join(",")}`,
  );

  const backups = await req(server.base, "/api/backups", {
    headers: { cookie: auth.pair },
  });
  const backupNames = (backups.json()?.backups ?? []).map((item) => item.name);
  const backupDir = String(backups.json()?.dir ?? "").replaceAll("\\", "/");
  const rootBackupNames = (await fs.readdir(rootBackups)).filter(
    (name) => name !== "admin",
  );
  checker.check(
    "旧备份移入 backups/admin",
    backups.status === 200 &&
      backupNames.includes("shiguang-2020-01-01.db") &&
      backupDir.endsWith("backups/admin") &&
      rootBackupNames.length === 0,
    `dir=${backupDir} names=${backupNames.join(",")} root=${rootBackupNames.join(",")}`,
  );

  await fs.writeFile(path.join(rootUploads, MANUAL_FILE), png("manual"));
  const pending = await req(server.base, "/api/storage/legacy-migration", {
    headers: { cookie: auth.pair },
  });
  checker.check(
    "手动检查报告待迁移附件",
    pending.json()?.uploads?.pending === 1,
    JSON.stringify(pending.json()?.uploads),
  );
  const manual = await req(server.base, "/api/storage/legacy-migration", {
    method: "POST",
    headers: { cookie: auth.pair },
  });
  checker.check(
    "管理员手动迁移成功",
    manual.status === 200 &&
      manual.json()?.uploads?.migrated === 1 &&
      manual.json()?.changed === true,
    JSON.stringify(manual.json()?.uploads),
  );
  const manualFile = await fetch(`${server.base}/api/files/${MANUAL_FILE}`);
  checker.check(
    "手动迁移后的附件可读",
    manualFile.status === 200 &&
      Buffer.from(await manualFile.arrayBuffer()).equals(png("manual")),
    `status=${manualFile.status}`,
  );
  const again = await req(server.base, "/api/storage/legacy-migration", {
    method: "POST",
    headers: { cookie: auth.pair },
  });
  checker.check(
    "重复迁移幂等",
    again.status === 200 &&
      again.json()?.uploads?.migrated === 0 &&
      again.json()?.backups?.migrated === 0 &&
      again.json()?.changed === false,
    JSON.stringify(again.json()?.uploads),
  );

  await fs.writeFile(
    path.join(rootBackups, "shiguang-2020-01-01.db"),
    Buffer.from("different snapshot"),
  );
  const conflict = await req(server.base, "/api/storage/legacy-migration", {
    method: "POST",
    headers: { cookie: auth.pair },
  });
  const conflictFiles = await fs.readdir(
    path.join(rootBackups, "admin", "legacy-conflicts"),
  );
  checker.check(
    "同名备份冲突保留副本",
    conflict.status === 200 &&
      conflict.json()?.backups?.conflicts === 1 &&
      conflictFiles.some((name) => name.endsWith("shiguang-2020-01-01.db")),
    `conflicts=${conflict.json()?.backups?.conflicts} files=${conflictFiles.join(",")}`,
  );
} finally {
  server?.stop();
  await sleep(400);
  db.cleanup();
}

checker.summary();
process.exit(checker.failed() ? 1 : 0);
