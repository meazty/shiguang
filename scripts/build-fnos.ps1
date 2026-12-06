$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$project = Join-Path $root "fnos\shiguang"
$app = Join-Path $project "app"

if (-not (Test-Path "desktop\app\server.js")) {
  throw "请先执行 node scripts/prepare-desktop.mjs 或准备 desktop/app。"
}

foreach ($name in @("server.js", "package.json", ".next", "node_modules", "public", "db")) {
  $target = Join-Path $app $name
  if (Test-Path $target) { Remove-Item $target -Recurse -Force }
}

Copy-Item "desktop\app\server.js" $app
Copy-Item "desktop\app\package.json" $app
Copy-Item "desktop\app\.next" (Join-Path $app ".next") -Recurse
Copy-Item "desktop\app\node_modules" (Join-Path $app "node_modules") -Recurse
Copy-Item "desktop\app\public" (Join-Path $app "public") -Recurse
Copy-Item "desktop\app\db" (Join-Path $app "db") -Recurse -ErrorAction SilentlyContinue

# fnOS runs Linux; Windows-only sharp binaries are not needed by this app.
Remove-Item (Join-Path $app "node_modules\sharp") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $app "node_modules\@img") -Recurse -Force -ErrorAction SilentlyContinue

$fnpack = Join-Path $root "fnpack.exe"
if (-not (Test-Path $fnpack)) {
  Write-Host "未找到 fnpack.exe；可用正式 fnOS 工具链打包。"
  exit 0
}

Push-Location $project
try {
  & $fnpack build
} finally {
  Pop-Location
}
