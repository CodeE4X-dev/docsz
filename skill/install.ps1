# Installs the Luau executor reference as a Claude Code skill.
#
#   irm https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/skill/install.ps1 | iex
#
# Pass -Project to install into .\.claude\skills instead of your home directory.

param([switch]$Project)

$ErrorActionPreference = "Stop"
$raw = "https://raw.githubusercontent.com/CodeE4X-dev/docsz/main"

if ($Project) {
    $dest = Join-Path (Get-Location) ".claude\skills\luau-executor"
} else {
    $dest = Join-Path $HOME ".claude\skills\luau-executor"
}

Write-Host "Installing luau-executor skill -> $dest"
New-Item -ItemType Directory -Force (Join-Path $dest "references") | Out-Null

Invoke-WebRequest -Uri "$raw/skill/SKILL.md" `
    -OutFile (Join-Path $dest "SKILL.md")
Invoke-WebRequest -Uri "$raw/luau-executor-api.md" `
    -OutFile (Join-Path $dest "references\REFERENCE.md")

$skillKb = [math]::Round((Get-Item (Join-Path $dest "SKILL.md")).Length / 1KB)
$refKb   = [math]::Round((Get-Item (Join-Path $dest "references\REFERENCE.md")).Length / 1KB)

Write-Host ""
Write-Host "Installed."
Write-Host ""
Write-Host "  $dest\SKILL.md                 $skillKb KB  loaded when the skill triggers"
Write-Host "  $dest\references\REFERENCE.md  $refKb KB  read on demand, not up front"
Write-Host ""
Write-Host "Restart Claude Code, then check it is registered with:"
Write-Host ""
Write-Host "  /skills"
Write-Host ""
Write-Host "It activates on its own whenever you work on Lua or Luau. To force it:"
Write-Host ""
Write-Host "  /luau-executor"
