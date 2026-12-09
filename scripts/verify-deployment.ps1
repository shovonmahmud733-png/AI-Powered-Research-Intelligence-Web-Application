param(
  [string]$CommitSha = "",
  [string]$Repo = "shovonmahmud733-png/AI-Powered-Research-Intelligence-Web-Application",
  [string]$ProductionUrl = "https://ai-powered-research-intelligence-we.vercel.app",
  [int]$TimeoutSeconds = 300,
  [int]$PollIntervalSeconds = 10
)

$ErrorActionPreference = "Stop"

if (-not $CommitSha) {
  $CommitSha = (git rev-parse HEAD).Trim()
}

$shortSha = $CommitSha.Substring(0, [Math]::Min(7, $CommitSha.Length))
$baseUrl = $ProductionUrl.TrimEnd('/')
Write-Output "[DEPLOY-VERIFY] Verifying live Vercel deployment for commit $shortSha ($CommitSha)..."

$ghHeaders = @{
  "User-Agent" = "research-platform-deploy-verifier"
  "Accept"     = "application/vnd.github+json"
}
if ($env:GITHUB_TOKEN) {
  $ghHeaders["Authorization"] = "Bearer $($env:GITHUB_TOKEN)"
}

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
$ghRateLimited = $false
$matched = $false
$deploymentUrl = $baseUrl

while ((Get-Date) -lt $deadline) {
  # 1. Primary (rate-limit-free) verification directly against Vercel runtime /api/platform/status
  try {
    $statusResp = Invoke-RestMethod -Uri "$baseUrl/api/platform/status" -TimeoutSec 15
    if ($statusResp -and $statusResp.deploymentCommit) {
      $liveSha = [string]$statusResp.deploymentCommit
      $liveShort = $liveSha.Substring(0, [Math]::Min(7, $liveSha.Length))
      Write-Output "[DEPLOY-VERIFY] Live /api/platform/status reports commit=$liveShort env=$($statusResp.deploymentEnv)"
      if ($liveSha -eq $CommitSha) {
        $matched = $true
        break
      }
    }
  } catch {
    Write-Output "[DEPLOY-VERIFY] Live status probe waiting: $($_.Exception.Message)"
  }

  # 2. Secondary signal: GitHub Deployments API (catches build failures early when not rate-limited)
  if (-not $ghRateLimited) {
    try {
      $deployments = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/deployments?sha=$CommitSha&per_page=5" -Headers $ghHeaders
      if ($deployments -and $deployments.Count -gt 0) {
        $prod = $deployments | Where-Object { $_.environment -eq "Production" } | Select-Object -First 1
        $dep = if ($prod) { $prod } else { $deployments[0] }
        $statuses = Invoke-RestMethod -Uri $dep.statuses_url -Headers $ghHeaders
        if ($statuses -and $statuses.Count -gt 0) {
          $latest = $statuses[0]
          if ($latest.environment_url) { $deploymentUrl = $latest.environment_url }
          Write-Output "[DEPLOY-VERIFY] GitHub Deployment id=$($dep.id) state=$($latest.state)"
          if ($latest.state -in @("failure", "error")) {
            Write-Output "[DEPLOY-VERIFY] Vercel deployment FAILED: $($latest.description)"
            Write-Output "DEPLOYMENT_STATUS=Failed"
            Write-Output "DEPLOYMENT_SHA=$CommitSha"
            Write-Output "DEPLOYMENT_URL=$deploymentUrl"
            exit 2
          }
        }
      }
    } catch {
      if ($_.Exception.Message -match "403") {
        $ghRateLimited = $true
        Write-Output "[DEPLOY-VERIFY] GitHub unauthenticated API rate-limited; continuing via direct Vercel runtime probe."
      }
    }
  }

  Start-Sleep -Seconds $PollIntervalSeconds
}

if (-not $matched) {
  Write-Output "[DEPLOY-VERIFY] Timed out waiting for commit $shortSha to go live on $baseUrl."
  Write-Output "DEPLOYMENT_STATUS=Pending"
  Write-Output "DEPLOYMENT_SHA=$CommitSha"
  Write-Output "LIVE_WEBSITE_URL=$baseUrl"
  exit 3
}

# Verify key routes return HTTP 200 on the newly deployed build
$allRoutesOk = $true
foreach ($route in @("/", "/landing", "/login", "/admin", "/api/platform/status")) {
  try {
    $r = Invoke-WebRequest -Uri "$baseUrl$route" -UseBasicParsing -TimeoutSec 20
    Write-Output "[DEPLOY-VERIFY] $route -> HTTP $($r.StatusCode)"
    if ($r.StatusCode -lt 200 -or $r.StatusCode -ge 400) {
      $allRoutesOk = $false
    }
  } catch {
    Write-Output "[DEPLOY-VERIFY] $route -> FAILED ($($_.Exception.Message))"
    $allRoutesOk = $false
  }
}

if ($allRoutesOk) {
  Write-Output "DEPLOYMENT_STATUS=Successful"
  Write-Output "DEPLOYMENT_SHA=$CommitSha"
  Write-Output "DEPLOYMENT_URL=$deploymentUrl"
  Write-Output "LIVE_WEBSITE_URL=$baseUrl"
  exit 0
} else {
  Write-Output "DEPLOYMENT_STATUS=Failed"
  Write-Output "DEPLOYMENT_SHA=$CommitSha"
  Write-Output "LIVE_WEBSITE_URL=$baseUrl"
  exit 4
}
