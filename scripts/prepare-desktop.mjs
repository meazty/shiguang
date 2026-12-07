import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const desktop = path.join(root, "desktop");
const app = path.join(desktop, "app");
const runtime = path.join(desktop, "runtime");

function copy(source, target) {
  fs.cpSync(source, target, { recursive: true, force: true });
}

function reset(target) {
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
}

const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("缺少 .next/standalone/server.js，请先运行 next build。");
  process.exit(1);
}

reset(app);
copy(standalone, app);

copy(path.join(root, ".next", "static"), path.join(app, ".next", "static"));
copy(path.join(root, "public"), path.join(app, "public"));
copy(path.join(root, "db", "postgres"), path.join(app, "db", "postgres"));

// pnpm keeps @swc/helpers outside the traced standalone tree; Next still requires it.
const swcStore = path.join(root, "node_modules", ".pnpm");
const swcDir = fs.existsSync(swcStore)
  ? fs.readdirSync(swcStore).find((name) => name.startsWith("@swc+helpers@"))
  : undefined;
if (swcDir) {
  copy(
    path.join(swcStore, swcDir, "node_modules", "@swc", "helpers"),
    path.join(app, "node_modules", "@swc", "helpers"),
  );
}

// pnpm's isolated linker leaves packages in .pnpm but omits top-level links.
// Flatten them into node_modules so the app is relocatable.
const appStore = path.join(app, "node_modules", ".pnpm");
if (fs.existsSync(appStore)) {
  for (const entry of fs.readdirSync(appStore)) {
    const modules = path.join(appStore, entry, "node_modules");
    if (!fs.existsSync(modules) || !fs.statSync(modules).isDirectory()) continue;
    for (const name of fs.readdirSync(modules)) {
      const source = path.join(modules, name);
      if (name.startsWith("@")) {
        for (const child of fs.readdirSync(source)) {
          const target = path.join(app, "node_modules", name, child);
          if (!fs.existsSync(target)) copy(path.join(source, child), target);
        }
      } else {
        const target = path.join(app, "node_modules", name);
        if (!fs.existsSync(target)) copy(source, target);
      }
    }
  }
  // 顶层仍是符号链接的包（next/pg/react 等）指向 .pnpm；删掉 .pnpm 后会悬空，
  // 先解引用成真实目录，保证 app 可脱离仓库运行。
  for (const name of fs.readdirSync(path.join(app, "node_modules"))) {
    const entry = path.join(app, "node_modules", name);
    if (!fs.lstatSync(entry).isSymbolicLink()) continue;
    const real = fs.realpathSync(entry);
    fs.unlinkSync(entry);
    copy(real, entry);
  }
  fs.rmSync(appStore, { recursive: true, force: true });
}

for (const extra of ["shots", "dev-backups", "src", "scripts"]) {
  fs.rmSync(path.join(app, extra), { recursive: true, force: true });
}

for (const entry of fs.readdirSync(app)) {
  if (["server.js", "package.json", ".next", "node_modules", "public", "db"].includes(entry)) {
    continue;
  }
  fs.rmSync(path.join(app, entry), { recursive: true, force: true });
}

// Next writes .next/node_modules/<pkg>-<hash> as symlinks to the build-time
// pnpm store. Those targets are absolute on CI and vanish on the target host,
// and fnOS refuses to unpack archives containing symlinks. Replace every link
// with a real copy so the tree is relocatable.
function materializeSymlinks(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) {
      let real;
      try {
        real = fs.realpathSync(full);
      } catch {
        fs.rmSync(full, { force: true });
        continue;
      }
      const isDir = fs.statSync(real).isDirectory();
      fs.rmSync(full, { force: true });
      fs.cpSync(real, full, {
        recursive: isDir,
        force: true,
        dereference: true,
      });
      continue;
    }
    if (stat.isDirectory()) materializeSymlinks(full);
  }
}

function findSymlink(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (fs.lstatSync(full).isSymbolicLink()) return full;
    if (fs.lstatSync(full).isDirectory()) {
      const nested = findSymlink(full);
      if (nested) return nested;
    }
  }
  return null;
}

materializeSymlinks(app);
const leftover = findSymlink(app);
if (leftover) {
  console.error(`构建产物仍包含符号链接：${leftover}`);
  process.exit(1);
}

fs.mkdirSync(runtime, { recursive: true });
const node = process.execPath;
if (process.platform === "win32" && /node\.exe$/i.test(node)) {
  fs.copyFileSync(node, path.join(runtime, "node.exe"));
} else {
  console.warn("当前 Node 不是 Windows node.exe，跳过内置 Node 运行时。");
}

console.log("桌面资源已准备：");
console.log(`  app:     ${app}`);
console.log(`  runtime: ${runtime}`);
