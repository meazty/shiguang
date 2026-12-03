// 以 PostgreSQL 线协议暴露一个 PGlite 实例，供 pg-run.mjs 使用。
// 注意：必须使用 Node 24（默认 shell 里的 Node 16 会导致导入失败）；
// 静态 import 在该包的 chunk 重导出上会报 "does not provide an export"，动态导入正常。
const pglite = await import("@electric-sql/pglite");
const socket = await import("@electric-sql/pglite-socket");
// Node 24 下首次读取该包的命名空间导出可能得到 undefined，预热一次后再取。
void socket.PGLiteSocketServer;
const PGlite = pglite.PGlite ?? pglite.default?.PGlite;
const PGliteSocketServer =
  socket.PGLiteSocketServer ?? socket.default?.PGliteSocketServer;

const dataDir = process.env.PG_DATA;
const port = Number(process.env.PG_PORT ?? 5432);
if (!dataDir) {
  console.error("缺少 PG_DATA");
  process.exit(1);
}

const db = await PGlite.create({ dataDir });
const server = new PGliteSocketServer({
  db,
  port,
  host: "127.0.0.1",
  maxConnections: 16,
});
await server.start();
console.log(`PGLITE_READY port=${port}`);

const shutdown = async () => {
  try {
    await server.stop();
    await db.close();
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
