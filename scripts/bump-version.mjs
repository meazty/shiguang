import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const input = (process.argv[2] ?? "").trim().replace(/^v/i, "");
if (!/^\d+\.\d+\.\d+$/.test(input)) {
  console.error("用法: node scripts/bump-version.mjs <x.y.z>");
  process.exit(1);
}

function replaceOnce(relative, pattern, replacement) {
  const file = path.join(root, relative);
  const text = fs.readFileSync(file, "utf8");
  const next = text.replace(pattern, replacement);
  if (next === text) {
    throw new Error(`${relative}: 未找到版本字段，请检查格式`);
  }
  fs.writeFileSync(file, next);
}

replaceOnce("package.json", /("version"\s*:\s*")[^"]+(")/, `$1${input}$2`);
replaceOnce("src/lib/app-meta.ts", /(APP_VERSION\s*=\s*")[^"]+(")/, `$1${input}$2`);
replaceOnce("fnos/shiguang/manifest", /^version\s*=.*$/m, `version               = ${input}`);
replaceOnce(
  "desktop-tauri/src-tauri/tauri.conf.json",
  /("version"\s*:\s*")[^"]+(")/,
  `$1${input}$2`,
);

console.log(`版本已同步为 ${input}：`);
for (const file of [
  "package.json",
  "src/lib/app-meta.ts",
  "fnos/shiguang/manifest",
  "desktop-tauri/src-tauri/tauri.conf.json",
]) {
  console.log(`  - ${file}`);
}
console.log(
  `\n下一步：补充 fnos/shiguang/manifest 的 changelog，提交后执行\n  git tag v${input} && git push <release-remote> v${input}   # 本仓库为 github`,
);
