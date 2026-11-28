# Install loadout on Windows. Finds a real Python 3, then runs windows/install.py.
# Usage: powershell -ExecutionPolicy Bypass -File windows\install.ps1 [--force] [--extras] [--no-plugins] [--no-cccc]
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot 'install.py'

function Test-Python($exe, $pre) {
  try {
    $out = & $exe @pre -c "import sys; print(sys.version_info[0] * 100 + sys.version_info[1]); print(sys.executable)" 2>$null
    if ($LASTEXITCODE -eq 0 -and $out -and [int]$out[0] -ge 308 -and $out[1] -notmatch 'WindowsApps') { return $true }
  } catch {}
  return $false
}

$candidates = @(@{exe = 'py'; pre = @('-3')}, @{exe = 'python'; pre = @()}, @{exe = 'python3'; pre = @()})
$found = $candidates | Where-Object { (Get-Command $_.exe -ErrorAction SilentlyContinue) -and (Test-Python $_.exe $_.pre) } | Select-Object -First 1

if (-not $found) {
  Write-Host 'Python 3.8+ is not installed (the Microsoft Store alias does not count).'
  Write-Host 'Install it with:  winget install Python.Python.3.13'
  Write-Host 'Then open a new terminal and run this script again.'
  exit 1
}

& $found.exe @($found.pre) $installer @args
exit $LASTEXITCODE
