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
Write-Output "[DEPLOY-VERIFY] Tracking Vercel deployment for commit $shortSha ($CommitSha)..."

$headers = @{
  "User-Agent" = "research-platform-deploy-verifier"
  "Accept"     = "application/vnd.github+json"
}
if ($env:GITHUB_TOKEN) {
  $headers["Authorization"] = "Bearer $($env:GITHUB_TOKEN)"
}

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
$matchedDeployment = $null
$finalState = "pending"
$deploymentUrl = ""

while ((Get-Date) -lt $deadline) {
  try {
    $deployments = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/deployments?sha=$CommitSha&per_page=10" -Headers $headers
    if ($deployments -and $deployments.Count -gt 0) {
      # Prefer Production environment if present
      $prod = $deployments | Where-Object { $_.environment -eq "Production" } | Select-Object -First 1
      $matchedDeployment = if ($prod) { $prod } else { $deployments[0] }

      $statuses = Invoke-RestMethod -Uri $matchedDeployment.statuses_url -Headers $headers
      if ($statuses -and $statuses.Count -gt 0) {
        $latest = $statuses[0]
        $finalState = $latest.state
        if ($latest.environment_url) { $deploymentUrl = $latest.environment_url }
        elseif ($latest.target_url) { $deploymentUrl = $latest.target_url }

        Write-Output "[DEPLOY-VERIFY] Deployment id=$($matchedDeployment.id) env=$($matchedDeployment.environment) state=$finalState url=$deploymentUrl"

        if ($finalState -eq "success") {
          break
        }
        if ($finalState -in @("failure", "error")) {
          Write-Output "[DEPLOY-VERIFY] Deployment FAILED: $($latest.description)"
          Write-Output "DEPLOYMENT_STATUS=Failed"
          Write-Output "DEPLOYMENT_SHA=$CommitSha"
          Write-Output "DEPLOYMENT_URL=$deploymentUrl"
          exit 2
        }
      } else {
        Write-Output "[DEPLOY-VERIFY] Deployment $($matchedDeployment.id) created; waiting for Vercel build status..."
      }
    } else {
      Write-Output "[DEPLOY-VERIFY] Waiting for Vercel to register deployment for $shortSha..."
    }
  } catch {
    Write-Output "[DEPLOY-VERIFY] Poll warning: $($_.Exception.Message)"
  }

  Start-Sleep -Seconds $PollIntervalSeconds
}

if ($finalState -ne "success") {
  Write-Output "[DEPLOY-VERIFY] Timed out waiting for deployment completion (last state: $finalState)."
  Write-Output "DEPLOYMENT_STATUS=Pending"
  Write-Output "DEPLOYMENT_SHA=$CommitSha"
  Write-Output "DEPLOYMENT_URL=$deploymentUrl"
  exit 3
}

# Verify HTTP reachability of live URLs
$verifiedUrl = $ProductionUrl
$httpOk = $false
$statusCode = 0

foreach ($candidate in @($ProductionUrl, $deploymentUrl)) {
  if (-not $candidate) { continue }
  try {
    $resp = Invoke-WebRequest -Uri $candidate -UseBasicParsing -TimeoutSec 20
    $statusCode = $resp.StatusCode
    if ($statusCode -ge 200 -and $statusCode -lt 400) {
      $verifiedUrl = $candidate
      $httpOk = $true
      Write-Output "[DEPLOY-VERIFY] HTTP $statusCode verified on $candidate"
      break
    }
  } catch {
    Write-Output "[DEPLOY-VERIFY] HTTP check warning on ${candidate}: $($_.Exception.Message)"
  }
}

# Also probe /api/platform/status on the verified URL
$apiOk = $false
if ($httpOk) {
  try {
    $apiResp = Invoke-WebRequest -Uri "$($verifiedUrl.TrimEnd('/'))/api/platform/status" -UseBasicParsing -TimeoutSec 20
    if ($apiResp.StatusCode -eq 200) {
      $apiOk = $true
      Write-Output "[DEPLOY-VERIFY] Live API health (/api/platform/status) -> HTTP 200"
    }
  } catch {
    Write-Output "[DEPLOY-VERIFY] Live API probe warning: $($_.Exception.Message)"
  }
}

if ($httpOk) {
  Write-Output "DEPLOYMENT_STATUS=Successful"
  Write-Output "DEPLOYMENT_SHA=$CommitSha"
  Write-Output "DEPLOYMENT_URL=$deploymentUrl"
  Write-Output "LIVE_WEBSITE_URL=$verifiedUrl"
  Write-Output "LIVE_API_OK=$apiOk"
  exit 0
} else {
  Write-Output "DEPLOYMENT_STATUS=Failed"
  Write-Output "DEPLOYMENT_SHA=$CommitSha"
  Write-Output "DEPLOYMENT_URL=$deploymentUrl"
  exit 4
}
