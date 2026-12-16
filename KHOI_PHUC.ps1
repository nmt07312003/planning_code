param([string]$Backup, [switch]$Yes)
# Restore Lich, Thu chi and Dau tu data from a backups\<time> set made by CAP_NHAT.cmd / SAO_LUU.cmd.
# Order of safety: check everything first, take a fresh backup of the current data, restore each
# database into a temporary copy and only then swap it in. Nothing is deleted before that.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
. (Join-Path $PSScriptRoot 'planner-installation.ps1')

function Invoke-Docker {
    param([string[]]$DockerArgs)
    & docker @DockerArgs
    if ($LASTEXITCODE -ne 0) { throw ('Docker command failed: ' + ($DockerArgs -join ' ')) }
}
function Invoke-PlannerSql {
    # Fixed statements only (no user input), run on the maintenance database.
    param([string]$Sql)
    $output = & docker compose exec -T postgres psql -U opensunsama -d postgres -v ON_ERROR_STOP=1 -tAc $Sql
    if ($LASTEXITCODE -ne 0) { throw "Database command failed: $Sql" }
    return (($output | Out-String).Trim())
}
function Import-PlannerDump {
    # Copy the dump file into the database container and restore from there: no binary data
    # passes through PowerShell pipes or stdin.
    param([string]$Path, [ValidateSet('opensunsama_restore','investment_restore')][string]$Database)
    $inside = "/tmp/$Database.dump"
    Invoke-Docker -DockerArgs @('compose','cp',$Path,"postgres:$inside")
    try {
        Invoke-Docker -DockerArgs @('compose','exec','-T','postgres','pg_restore','-U','opensunsama','-d',$Database,'--exit-on-error',$inside)
    } finally {
        & docker compose exec -T postgres rm -f $inside | Out-Null
    }
}
function Restore-PlannerDatabase {
    param([string]$Path, [ValidateSet('opensunsama','investment')][string]$Name)
    $temp = "${Name}_restore"; $old = "${Name}_before_restore"
    [void](Invoke-PlannerSql "DROP DATABASE IF EXISTS $temp")
    [void](Invoke-PlannerSql "CREATE DATABASE $temp OWNER opensunsama")
    Import-PlannerDump -Path $Path -Database $temp
    [void](Invoke-PlannerSql "DROP DATABASE IF EXISTS $old")
    $exists = Invoke-PlannerSql "SELECT 1 FROM pg_database WHERE datname = '$Name'"
    if ($exists -eq '1') {
        [void](Invoke-PlannerSql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$Name' AND pid <> pg_backend_pid()")
        [void](Invoke-PlannerSql "ALTER DATABASE $Name RENAME TO $old")
    }
    [void](Invoke-PlannerSql "ALTER DATABASE $temp RENAME TO $Name")
    # The data replaced here is in the safety backup taken at the start.
    if ($exists -eq '1') { [void](Invoke-PlannerSql "DROP DATABASE $old") }
}
function Restore-PlannerFolder {
    # Replace a data folder inside its own volume/folder, run as that service's container user.
    param([string]$Service, [string]$Target, [string]$Source)
    Invoke-Docker -DockerArgs @('compose','run','--rm','--no-deps','-T','--entrypoint','sh','-v',"${Source}:/restore:ro",$Service,'-c',"find $Target -mindepth 1 -delete && cp -a /restore/. $Target/")
}

$appStopped = $false
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install and open Docker Desktop first.' }
    & docker info --format '{{.ServerVersion}}' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Open Docker Desktop and wait until it is ready.' }

    $found = @(Read-PlannerCandidates)
    if ($found.Count -ne 1) { throw 'Expected exactly one Life Planner installation (stopped is fine). Nothing was changed.' }
    $installation = $found[0]
    $folder = Get-PlannerFolder $installation
    if ($folder -and -not (Test-SamePlannerFolder $folder $PSScriptRoot)) {
        throw "Life Planner runs from another folder: $folder. Run KHOI_PHUC.cmd in that folder. Nothing was changed."
    }
    $env:COMPOSE_PROJECT_NAME = $installation.Project

    $set = Select-PlannerBackup -Root $PSScriptRoot -Name $Backup
    if (-not $set) { throw 'No complete backup (with COMPLETE.txt) found in the backups folder. Nothing was changed.' }
    if (-not $Backup -and -not $Yes) {
        $choices = @(Get-PlannerBackups -Root $PSScriptRoot | Select-Object -First 9)
        if ($choices.Count -gt 1) {
            Write-Host 'Cac bo sao luu (moi nhat o tren):'
            for ($i = 0; $i -lt $choices.Count; $i++) { Write-Host ("  {0}. {1}" -f ($i + 1), $choices[$i].Name) }
            $pick = Read-Host 'Enter = dung bo 1 (moi nhat), hoac go so cua bo khac'
            if ($pick -match '^[1-9]$' -and [int]$pick -le $choices.Count) { $set = $choices[[int]$pick - 1] }
            elseif ($pick) { Write-Host 'Lua chon khong hop le. Da huy, khong co gi thay doi.'; exit 0 }
        }
    }
    $hasInvestment = Test-Path -LiteralPath (Join-Path $set.FullName 'investment.dump') -PathType Leaf
    $hasSecrets = Test-Path -LiteralPath (Join-Path $set.FullName 'api-secrets') -PathType Container
    $hasFinance = Test-Path -LiteralPath (Join-Path $set.FullName 'finance-data') -PathType Container
    $config = (& docker compose config --format json | Out-String | ConvertFrom-Json)
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read Docker Compose configuration.' }
    $hasFinanceService = [bool]$config.services.PSObject.Properties['finance']
    $hasInvestmentService = [bool]$config.services.PSObject.Properties['investment']

    Write-Host ''
    Write-Host "Life Planner: $($installation.Project)"
    Write-Host "Bo sao luu se khoi phuc: $($set.Name)" -ForegroundColor Yellow
    Write-Host ('  Lich (database.dump): co')
    Write-Host ('  Anh, tep, khoa dang nhap (api-secrets): ' + $(if ($hasSecrets) { 'co' } else { 'khong co - giu nguyen' }))
    Write-Host ('  Thu chi (finance-data): ' + $(if ($hasFinance -and $hasFinanceService) { 'co' } else { 'khong co - giu nguyen' }))
    Write-Host ('  Dau tu (investment.dump): ' + $(if ($hasInvestment) { 'co' } else { 'khong co - giu nguyen' }))
    Write-Host 'Du lieu hien tai se bi thay bang du lieu luc sao luu. Truoc do se tu sao luu du lieu hien tai.' -ForegroundColor Yellow
    if (-not $Yes) {
        $answer = Read-Host 'Go chu Y roi Enter de khoi phuc (bat ky phim khac = huy)'
        if ($answer -notin @('Y','y')) { Write-Host 'Da huy. Khong co gi thay doi.'; exit 0 }
    }

    Write-Host 'Sao luu du lieu hien tai truoc khi khoi phuc...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'CAP_NHAT.ps1') -BackupOnly
    if ($LASTEXITCODE -ne 0) { throw 'Safety backup failed. Nothing was restored.' }
    $safety = Select-PlannerBackup -Root $PSScriptRoot
    if (-not $safety -or $safety.Name -eq $set.Name) { throw 'Safety backup not found. Nothing was restored.' }
    # Mark it so a later KHOI_PHUC does not offer this pre-restore copy as the newest backup.
    "Made automatically before restoring $($set.Name)." | Set-Content -LiteralPath (Join-Path $safety.FullName 'BEFORE_RESTORE.txt')

    $appServices = @('web','api')
    if ($hasFinanceService) { $appServices += 'finance' }
    if ($hasInvestmentService) { $appServices += 'investment' }
    $appStopped = $true
    Invoke-Docker -DockerArgs (@('compose','stop') + $appServices)
    Invoke-Docker -DockerArgs @('compose','up','-d','--no-build','postgres','redis')
    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        & docker compose exec -T postgres pg_isready -U opensunsama -d postgres 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw 'The database did not become ready. Nothing was restored.' }

    Write-Host 'Khoi phuc Lich...'
    Restore-PlannerDatabase -Path (Join-Path $set.FullName 'database.dump') -Name 'opensunsama'
    if ($hasInvestment) { Write-Host 'Khoi phuc Dau tu...'; Restore-PlannerDatabase -Path (Join-Path $set.FullName 'investment.dump') -Name 'investment' }
    if ($hasSecrets) { Write-Host 'Khoi phuc anh, tep va khoa dang nhap...'; Restore-PlannerFolder -Service 'api' -Target '/app/secrets' -Source (Join-Path $set.FullName 'api-secrets') }
    if ($hasFinance -and $hasFinanceService) { Write-Host 'Khoi phuc Thu chi...'; Restore-PlannerFolder -Service 'finance' -Target '/app/data' -Source (Join-Path $set.FullName 'finance-data') }

    Invoke-Docker -DockerArgs @('compose','up','-d','--no-build')
    $appStopped = $false
    Write-Host ''
    Write-Host "Khoi phuc xong tu bo sao luu $($set.Name)." -ForegroundColor Green
    Write-Host "Du lieu ngay truoc khi khoi phuc duoc giu o backups\$($safety.Name)."
    Write-Host 'Mo http://localhost:3000 va nhan Ctrl+F5.'
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($appStopped) {
        # Undo a half-finished swap (put the previous database back), then drop temporary copies.
        foreach ($name in @('opensunsama','investment')) {
            try {
                $live = Invoke-PlannerSql "SELECT 1 FROM pg_database WHERE datname = '$name'"
                $previous = Invoke-PlannerSql "SELECT 1 FROM pg_database WHERE datname = '${name}_before_restore'"
                if ($live -ne '1' -and $previous -eq '1') { [void](Invoke-PlannerSql "ALTER DATABASE ${name}_before_restore RENAME TO $name"); $live = '1' }
                if ($live -eq '1') { [void](Invoke-PlannerSql "DROP DATABASE IF EXISTS ${name}_restore") }
            } catch { Write-Host "Could not tidy up $name; the backups folder still has every copy." }
        }
        & docker compose up -d --no-build | Out-Null
        Write-Host 'Da thu mo lai app. Cac bo sao luu trong thu muc backups duoc giu nguyen.'
    }
    exit 1
}
