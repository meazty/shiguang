#!/usr/bin/env bash
# Linux（GitHub Actions）下的 fnOS fpk 打包，等价于 scripts/build-fnos.ps1 + 手工 tar 流程。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT="$ROOT/fnos/shiguang"
APP="$PROJECT/app"
SOURCE="$ROOT/desktop/app"

if [ ! -f "$SOURCE/server.js" ]; then
  echo "缺少 desktop/app/server.js：请先运行 pnpm build 与 node scripts/prepare-desktop.mjs" >&2
  exit 1
fi

VERSION="$(sed -n 's/^version[[:space:]]*=[[:space:]]*//p' "$PROJECT/manifest" | head -n1 | tr -d '[:space:]')"
if [ -z "$VERSION" ]; then
  echo "fnos/shiguang/manifest 缺少 version" >&2
  exit 1
fi

for name in server.js package.json .next node_modules public db; do
  rm -rf "${APP:?}/$name"
done
cp "$SOURCE/server.js" "$SOURCE/package.json" "$APP/"
cp -R "$SOURCE/.next" "$SOURCE/node_modules" "$SOURCE/public" "$APP/"
if [ -d "$SOURCE/db" ]; then
  cp -R "$SOURCE/db" "$APP/"
fi

# 与 Windows 打包保持一致：去掉带平台二进制的 sharp 入口。
rm -rf "$APP/node_modules/sharp" "$APP/node_modules/@img"

cd "$PROJECT"
tar -I 'gzip -9' -cf app.tgz \
  -C app .next db node_modules package.json public server.js ui

if grep -q '^l' < <(tar -tvzf app.tgz); then
  echo "app.tgz 含符号链接，fnOS 会拒绝解压；请先运行 node scripts/prepare-desktop.mjs" >&2
  exit 1
fi

CHECKSUM="$(md5sum app.tgz | awk '{print $1}')"
node -e "
const fs = require('node:fs');
const file = 'manifest';
const checksum = process.argv[1];
const text = fs.readFileSync(file, 'utf8');
if (!/^checksum/m.test(text)) throw new Error('manifest 缺少 checksum');
fs.writeFileSync(file, text.replace(/^checksum.*$/m, 'checksum             = ' + checksum));
" "$CHECKSUM"

mkdir -p "$ROOT/dist/fnos"
tar -I 'gzip -9' -cf "$ROOT/dist/fnos/shiguang_${VERSION}.fpk" \
  manifest ICON.PNG ICON_256.PNG app.tgz cmd config ui

cd "$ROOT/dist/fnos"
sha256sum "shiguang_${VERSION}.fpk" > SHA256SUMS

echo "打包完成：dist/fnos/shiguang_${VERSION}.fpk"
echo "checksum = ${CHECKSUM}"
cat SHA256SUMS
