# Optional developer check. Never invoked by the app, Docker or CAP_NHAT.cmd.
param([string]$Impeccable = (Join-Path $HOME '.agents/skills/impeccable/scripts/impeccable.cmd'))

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Impeccable -PathType Leaf)) {
  throw 'Install the Impeccable skill or pass -Impeccable with the path to its launcher.'
}
$launcher = (Resolve-Path -LiteralPath $Impeccable).Path
Push-Location (Join-Path $PSScriptRoot '../apps/investment')
try {
  & $launcher detect --json --changed
  if ($LASTEXITCODE -ne 0) { throw "Impeccable exited with code $LASTEXITCODE" }
} finally {
  Pop-Location
}
