param(
  [string]$Message = "",
  [switch]$SkipBuild,
  [switch]$SkipDeployVerify
)

$ErrorActionPreference = "Stop"

function Invoke-Checked([string]$Label, [scriptblock]$Cmd) {
  $global:LASTEXITCODE = 0
  & $Cmd
  if ($LASTEXITCODE -ne 0) {
    throw "Step failed ($Label) with exit code $LASTEXITCODE. Aborting commit/push."
  }
}

Write-Output "=== [1/6] Checking Git branch & remote sync ==="
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne "main") {
  throw "Refusing to auto-sync: current branch is '$branch' (expected 'main')."
}

Invoke-Checked "git fetch origin" { git fetch origin }
$counts = (git rev-list --left-right --count origin/main...HEAD).Trim() -split "\s+"
$behind = [int]$counts[0]
if ($behind -gt 0) {
  throw "Local 'main' is $behind commit(s) behind origin/main. Pull/rebase safely and resolve any conflicts before pushing."
}

$dirty = (git status --porcelain)
if (-not $dirty) {
  Write-Output "Working tree is clean. Nothing new to commit."
  $sha = (git rev-parse HEAD).Trim()
  if (-not $SkipDeployVerify) {
    Invoke-Checked "verify-deployment" { & "$PSScriptRoot\verify-deployment.ps1" -CommitSha $sha }
  }
  exit 0
}

Write-Output "=== [2/6] Running TypeScript & Automated Test Suite ==="
Invoke-Checked "npx tsc --noEmit" { npx tsc --noEmit }
Invoke-Checked "npm test" { npm test }

if (-not $SkipBuild) {
  Write-Output "=== [3/6] Running Production Build ==="
  Invoke-Checked "npm run build" { npm run build }
}

Write-Output "=== [4/6] Staging safe files & running Secret Guard ==="
Invoke-Checked "git add -A" { git add -A }
# Ensure sensitive or local DB files are never staged even if force-added
git reset -- .env .env.* data/*.sqlite data/*.sqlite-wal data/*.sqlite-shm 2>$null | Out-Null
$global:LASTEXITCODE = 0
Invoke-Checked "secret-guard" { node "$PSScriptRoot\secret-guard.mjs" }

$stagedCheck = (git diff --cached --name-only)
if (-not $stagedCheck) {
  Write-Output "No staged changes remain after filtering sensitive files."
  exit 0
}

if (-not $Message) {
  $changedCount = ($stagedCheck | Measure-Object).Count
  $Message = "chore: sync verified updates ($changedCount files)"
}

Write-Output "=== [5/6] Committing & Pushing to origin/main ==="
Invoke-Checked "git commit" { git commit -m $Message }
Invoke-Checked "git push origin main" { git push origin main }
$sha = (git rev-parse HEAD).Trim()
Write-Output "PUSHED_COMMIT=$sha"

if (-not $SkipDeployVerify) {
  Write-Output "=== [6/6] Verifying Live Vercel Deployment ==="
  Invoke-Checked "verify-deployment" { & "$PSScriptRoot\verify-deployment.ps1" -CommitSha $sha }
}
