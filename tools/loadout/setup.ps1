# Install or update the team loadout on Windows.
#
# Clones (or updates) https://github.com/omznc/loadout into $HOME\loadout,
# adds the Windows port from this repo (tools\loadout\windows), then runs
# its installer. Safe to run again: it only updates.
#
# Usage, from the repo root:
#   powershell -ExecutionPolicy Bypass -File tools\loadout\setup.ps1 [--force] [--extras] [--no-plugins] [--no-cccc]
$ErrorActionPreference = 'Stop'

$upstream = 'https://github.com/omznc/loadout.git'
$target = if ($env:LOADOUT_DIR) { $env:LOADOUT_DIR } else { Join-Path $HOME 'loadout' }
$port = Join-Path $PSScriptRoot 'windows'

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host 'git is not installed. Install Git for Windows:  winget install Git.Git'
  exit 1
}

if (Test-Path (Join-Path $target '.git')) {
  Write-Host "Updating loadout in $target"
  git -C $target pull --ff-only
  if ($LASTEXITCODE -ne 0) { Write-Host 'git pull failed. Fix the loadout folder, then run this again.'; exit 1 }
  git -C $target submodule update --init --depth 1
} elseif (Test-Path $target) {
  Write-Host "$target exists but is not a git clone. Move it away or set LOADOUT_DIR, then run this again."
  exit 1
} else {
  Write-Host "Cloning loadout into $target"
  git clone --recurse-submodules --shallow-submodules $upstream $target
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

# The Windows port lives in this repo until it is published upstream.
# Copy it over the clone.
$dest = Join-Path $target 'windows'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Path (Join-Path $port '*') -Destination $dest -Recurse -Force
# Keep `git pull` in the clone clean: the port is a local addition there.
$exclude = Join-Path $target '.git\info\exclude'
if (-not (Select-String -Path $exclude -Pattern '^/windows/$' -Quiet -ErrorAction SilentlyContinue)) {
  Add-Content -Path $exclude -Value '/windows/'
}

Write-Host 'Running the Windows installer'
& powershell -ExecutionPolicy Bypass -File (Join-Path $dest 'install.ps1') @args
exit $LASTEXITCODE
