param(
  [Parameter(Mandatory = $true)][string]$Key,
  [Parameter(Mandatory = $true)][string]$Cert
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$fnpack = Join-Path $root "fnpack.exe"
$project = Join-Path $root "fnos\shiguang"

if (-not (Test-Path $fnpack)) {
  throw "找不到 fnpack.exe：$fnpack"
}
if (-not (Test-Path $Key)) {
  throw "找不到开发者私钥：$Key"
}
if (-not (Test-Path $Cert)) {
  throw "找不到开发者证书：$Cert"
}

& $fnpack cert import -key (Resolve-Path $Key) -crt (Resolve-Path $Cert)
if ($LASTEXITCODE -ne 0) {
  throw "证书导入失败，退出码 $LASTEXITCODE"
}

& $fnpack cert status
if ($LASTEXITCODE -ne 0) {
  throw "证书状态检查失败，退出码 $LASTEXITCODE"
}

Push-Location $project
try {
  & $fnpack build
  if ($LASTEXITCODE -ne 0) {
    throw "fnpack build 失败，退出码 $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

Get-ChildItem $project -Filter "*.fpk" | Sort-Object LastWriteTime -Descending |
  Select-Object -First 1 FullName, Length, LastWriteTime
