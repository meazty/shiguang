param([string]$NodePath = $env:SHIGUANG_NODE)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$node = if ($NodePath) { $NodePath } else { (Get-Command node -ErrorAction Stop).Source }
$nodeVersion = (& $node -v)
if ([int]($nodeVersion.TrimStart("v").Split(".")[0]) -lt 20) {
  throw "需要 Node.js >= 20，当前：$nodeVersion。可通过 SHIGUANG_NODE 指定 node.exe。"
}
$dotnetCmd = Get-Command dotnet -ErrorAction SilentlyContinue
$dotnet = if ($dotnetCmd) { $dotnetCmd.Source } else { $null }
if (-not $dotnet) {
  $dotnet = "C:\Program Files\dotnet\dotnet.exe"
}
if (-not (Test-Path $dotnet)) {
  throw "找不到 dotnet，请安装 .NET 8 SDK。"
}

$iscc = @(
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
  "C:\Program Files\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) {
  throw "找不到 Inno Setup 6，请先安装：winget install JRSoftware.InnoSetup"
}

Get-Process Shiguang -ErrorAction SilentlyContinue | Stop-Process -Force
Get-CimInstance Win32_Process |
  Where-Object { $_.Name -eq "node.exe" -and $_.CommandLine -like "*desktop*server.js*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

$env:NEXT_TELEMETRY_DISABLED = "1"
$env:CIRCLE_NODE_TOTAL = "4"
Remove-Item ".next" -Recurse -Force -ErrorAction SilentlyContinue
& $node "node_modules/next/dist/bin/next" build --webpack
if ($LASTEXITCODE -ne 0) { throw "next build 失败" }

& $node "scripts/prepare-desktop.mjs"
if ($LASTEXITCODE -ne 0) { throw "准备桌面资源失败" }

& $dotnet build "desktop/Shiguang/Shiguang.csproj" -c Release
if ($LASTEXITCODE -ne 0) { throw "构建桌面外壳失败" }

$dist = Join-Path $root "dist\Shiguang"
if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item -ItemType Directory -Path $dist -Force | Out-Null

Copy-Item "desktop\Shiguang\bin\Release\net48\*" $dist -Recurse -Force
Remove-Item (Join-Path $dist "Shiguang.pdb") -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $dist "Microsoft.Web.WebView2.Wpf.dll") -Force -ErrorAction SilentlyContinue
Copy-Item "desktop\app" (Join-Path $dist "app") -Recurse -Force
Copy-Item "desktop\runtime" (Join-Path $dist "runtime") -Recurse -Force

& $iscc "desktop\installer.iss"
if ($LASTEXITCODE -ne 0) { throw "Inno Setup 编译失败" }

$setup = Join-Path $root "dist\installer\Shiguang-Setup-0.1.0.exe"
Write-Host ""
Write-Host "安装包：$setup"
Write-Host ("大小：{0:N1} MB" -f ((Get-Item $setup).Length / 1MB))
