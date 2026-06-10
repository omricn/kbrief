# deploy.ps1 — KBrief Azure deployment
#
# Usage:
#   .\deploy.ps1              — build client + deploy
#   .\deploy.ps1 -SkipBuild   — skip npm build (use existing client/dist)
#
# Always excludes server/node_modules (platform-specific binaries).
# Azure Oryx will run npm install on the Linux container.

param([switch]$SkipBuild)

$ErrorActionPreference = 'Stop'
$Root     = $PSScriptRoot
$ZipPath  = "$Root\deploy.zip"
$AppName  = 'kbrief'
$RG       = 'kbrief'

# ── 1. Build client ───────────────────────────────────────────────────────────

if (-not $SkipBuild) {
  Write-Host '[1/3] Building React client...' -ForegroundColor Cyan
  Push-Location "$Root\client"
  try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'npm run build failed' }
  } finally {
    Pop-Location
  }
  Write-Host '      Done.' -ForegroundColor Green
} else {
  Write-Host '[1/3] Skipping client build (-SkipBuild).' -ForegroundColor Yellow
}

# ── 2. Create ZIP (no server/node_modules, no local .db files) ───────────────

Write-Host '[2/3] Creating deploy ZIP...' -ForegroundColor Cyan

[System.IO.File]::Delete($ZipPath)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($ZipPath, 'Create')

function Add-Entry($src, $entry) {
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $src, $entry) | Out-Null
}

# server/ — skip node_modules and any local SQLite database
Get-ChildItem "$Root\server" -Recurse -File |
  Where-Object {
    $_.FullName -notmatch '\\server\\node_modules\\' -and
    $_.Extension -notin @('.db', '.db-shm', '.db-wal')
  } |
  ForEach-Object {
    Add-Entry $_.FullName ($_.FullName.Substring($Root.Length + 1).Replace('\', '/'))
  }

# client/dist/
Get-ChildItem "$Root\client\dist" -Recurse -File | ForEach-Object {
  Add-Entry $_.FullName ($_.FullName.Substring($Root.Length + 1).Replace('\', '/'))
}

# root manifests
Add-Entry "$Root\package.json"      'package.json'
Add-Entry "$Root\package-lock.json" 'package-lock.json'

$zip.Dispose()

$sizeMB = [math]::Round((Get-Item $ZipPath).Length / 1MB, 2)
Write-Host "      ZIP: $sizeMB MB  (server/node_modules excluded)" -ForegroundColor Green

if ($sizeMB -gt 5) {
  Write-Host "WARNING: ZIP is $sizeMB MB — server/node_modules may have been included. Aborting." -ForegroundColor Red
  exit 1
}

# ── 3. Deploy ─────────────────────────────────────────────────────────────────

Write-Host "[3/3] Deploying to Azure ($AppName)..." -ForegroundColor Cyan
az webapp deploy --name $AppName --resource-group $RG --src-path $ZipPath --type zip

if ($LASTEXITCODE -eq 0) {
  Write-Host "`nDeployment successful. Visit https://kbrief.kramerav.com" -ForegroundColor Green
} else {
  Write-Host "`nDeployment failed — check az output above." -ForegroundColor Red
  exit 1
}
