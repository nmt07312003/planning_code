param([switch]$BackupOnly, [switch]$CheckOnly, [switch]$StartCheck)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
. (Join-Path $PSScriptRoot 'planner-installation.ps1')

if ($StartCheck) {
    # Used by BAT_DAU.cmd. Exit 3 when this is a freshly extracted folder while Life Planner
    # already runs from another folder: the data must be taken over by CAP_NHAT (with a backup),
    # not by starting a second, empty installation. Any doubt: exit 0 and start as before.
    if (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.env')) { exit 0 }
    try {
        $found = @(Read-PlannerCandidates)
        if ($found.Count -ne 1) { exit 0 }
        $oldRoot = Get-PlannerFolder $found[0]
        if (-not $oldRoot -or (Test-SamePlannerFolder $oldRoot $PSScriptRoot)) { exit 0 }
    } catch { exit 0 }
    Write-Host ''
    Write-Host 'Life Planner da duoc cai tren may nay (co du lieu) tu mot thu muc khac:' -ForegroundColor Yellow
    Write-Host "  $oldRoot"
    Write-Host 'Day la thu muc code moi. Hay dong cua so nay va bam CAP_NHAT.cmd trong thu muc nay' -ForegroundColor Yellow
    Write-Host 'de chuyen sang code moi ma van giu du lieu cu. Chua co gi bi thay doi.' -ForegroundColor Yellow
    Write-Host '(Life Planner is already installed from another folder. Run CAP_NHAT.cmd here instead. Nothing was changed.)'
    exit 3
}

function Read-Compose {
    param([string]$Project)
    $dockerArguments = @('compose')
    if ($Project) { $dockerArguments += @('-p',$Project) }
    $raw = & docker @dockerArguments config --format json
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read Docker Compose configuration.' }
    return ($raw | Out-String | ConvertFrom-Json)
}
function Invoke-Docker {
    param([string[]]$DockerArgs)
    & docker @DockerArgs
    if ($LASTEXITCODE -ne 0) { throw ('Docker command failed: ' + ($DockerArgs -join ' ')) }
}
function Assert-PlannerStorage {
    param($Config, [string]$ProjectName, [string]$DatabaseVolume, [string]$FilesVolume, [string]$PostgresImage, [string]$RedisVolume)
    if ($Config.name -ne $ProjectName) { throw 'Project name changed. Update stopped to protect existing data.' }
    $checks = @(
        @{ Service='postgres'; Target='/var/lib/postgresql/data'; Expected=$DatabaseVolume },
        @{ Service='api'; Target='/app/secrets'; Expected=$FilesVolume }
    )
    if ($RedisVolume) { $checks += @{ Service='redis'; Target='/data'; Expected=$RedisVolume } }
    foreach ($check in $checks) {
        $service = $Config.services.PSObject.Properties[$check.Service].Value
        $mount = @($service.volumes | Where-Object { $_.target -eq $check.Target })
        if ($mount.Count -ne 1 -or $mount[0].type -ne 'volume') { throw 'Expected an existing named data volume. Update stopped.' }
        $definition = $Config.volumes.PSObject.Properties[$mount[0].source].Value
        if ($definition.name -ne $check.Expected) { throw "Data volume changed for $($check.Service). Update stopped." }
    }
    if ($Config.services.postgres.image -ne $PostgresImage) { throw 'PostgreSQL image changed. This updater does not perform database-engine upgrades.' }
}
function Export-PlannerDatabase {
    param([string]$Path, [ValidateSet('opensunsama','investment')][string]$Database = 'opensunsama')
    # Copy raw stdout bytes. PowerShell 5 text redirection would corrupt a binary dump.
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = 'docker'
    $info.Arguments = "compose exec -T postgres pg_dump -Fc -U opensunsama -d $Database"
    $info.WorkingDirectory = $PSScriptRoot
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $info
    $stream = [IO.File]::Open($Path, [IO.FileMode]::CreateNew)
    try {
        [void]$process.Start()
        $errorTask = $process.StandardError.ReadToEndAsync()
        $process.StandardOutput.BaseStream.CopyTo($stream)
        $process.WaitForExit()
        $errorText = $errorTask.GetAwaiter().GetResult()
        if ($process.ExitCode -ne 0) { throw 'Database backup failed; update cancelled.' }
    } finally { $stream.Dispose(); $process.Dispose() }
    if ((Get-Item -LiteralPath $Path).Length -lt 5) { throw 'Database backup is empty; update cancelled.' }
    $verify = [IO.File]::OpenRead($Path)
    try { $magic = New-Object byte[] 5; [void]$verify.Read($magic,0,5) } finally { $verify.Dispose() }
    if ([Text.Encoding]::ASCII.GetString($magic) -ne 'PGDMP') { throw 'Database backup format check failed.' }
}

$oldApi = $null; $oldWeb = $null; $oldFinance = $null; $financeMount = $null; $stopped = $false
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install and open Docker Desktop first.' }
    & docker info --format '{{.ServerVersion}}' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Open Docker Desktop and wait until it is ready.' }
    $requested = Read-Compose
    $envPath = Join-Path $PSScriptRoot '.env'
    $explicitProject = [bool]$env:COMPOSE_PROJECT_NAME
    if (Test-Path -LiteralPath $envPath) {
        $explicitProject = $explicitProject -or ([IO.File]::ReadAllText($envPath) -match '(?m)^\s*COMPOSE_PROJECT_NAME\s*=')
    }
    $installation = Select-PlannerInstallation -Candidates @(Read-PlannerCandidates) -PreferredProject $requested.name -ExplicitProject $explicitProject
    $existingProject = $installation.Project
    $existingPostgresImage = $installation.PostgresImage
    $previousFolder = Get-PlannerFolder $installation
    $movedFolder = $previousFolder -and -not (Test-SamePlannerFolder $previousFolder $PSScriptRoot)
    if (-not $CheckOnly) {
        # New ZIP folder: bring over the old .env/override so the same password and keys are used.
        $copiedSettings = @(Import-PlannerLocalSettings -Root $PSScriptRoot -Installation $installation)
        if ($copiedSettings.Count) { Write-Host "Copied local settings from the previous folder ($previousFolder): $($copiedSettings -join ', ')" }
    }
    $original = Read-Compose -Project $existingProject
    Assert-PlannerStorage $original $existingProject $installation.DatabaseVolume $installation.FilesVolume $existingPostgresImage $installation.RedisVolume
    Assert-PlannerConnection $original $installation
    if ($CheckOnly) {
        [pscustomobject]@{Project=$existingProject;DatabaseVolume=$installation.DatabaseVolume;FilesVolume=$installation.FilesVolume;RedisVolume=$installation.RedisVolume;CheckOnly=$true} | ConvertTo-Json
        return
    }
    Save-PlannerProject -Root $PSScriptRoot -Project $existingProject
    $env:COMPOSE_PROJECT_NAME = $existingProject
    $oldApi = $installation.Api.Id
    $oldWeb = $installation.Web.Id
    $financeIds = @(& docker ps -aq --filter "label=com.docker.compose.project=$existingProject" --filter 'label=com.docker.compose.service=finance')
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect existing finance storage.' }
    if ($financeIds.Count -gt 1) { throw 'Multiple finance containers found. Update stopped to protect data.' }
    if ($financeIds.Count -eq 1 -and $financeIds[0]) {
        $oldFinance = $financeIds[0]
        $financeContainer = (& docker inspect $oldFinance | Out-String | ConvertFrom-Json)[0]
        $financeMount = @($financeContainer.Mounts | Where-Object Destination -eq '/app/data')
        if ($financeMount.Count -ne 1) { throw 'Cannot identify existing finance data mount.' }
        $financeMount = $financeMount[0]
    }
    Write-Host "Using existing Life Planner project: $existingProject"

    $backup = Join-Path $PSScriptRoot ('backups\' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
    [void](New-Item -ItemType Directory -Path $backup)
    $original | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath (Join-Path $backup 'compose-resolved.json') -Encoding UTF8
    foreach ($name in @('.env','docker-compose.yml','docker-compose.override.yml','compose.yaml','compose.override.yaml')) {
        if (Test-Path -LiteralPath (Join-Path $PSScriptRoot $name)) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $backup }
    }
    Invoke-Docker -DockerArgs @('compose','start','postgres','redis')
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        & docker compose exec -T postgres pg_isready -U opensunsama -d opensunsama 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw 'The existing database did not become ready. No update was started.' }
    $stopped = $true
    Invoke-Docker -DockerArgs @('compose','stop','web','api')
    if ($oldFinance) { Invoke-Docker -DockerArgs @('stop',$oldFinance) }
    Write-Host 'Backing up database, photos, attachments and login keys...'
    Export-PlannerDatabase (Join-Path $backup 'database.dump')
    # The investment module keeps its own database on the same PostgreSQL server.
    $investmentDatabase = (& docker compose exec -T postgres psql -U opensunsama -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'investment'" | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Cannot check the investment database; update cancelled.' }
    if ($investmentDatabase -eq '1') {
        Write-Host 'Backing up investment data...'
        Export-PlannerDatabase (Join-Path $backup 'investment.dump') 'investment'
    }
    [void](New-Item -ItemType Directory -Path (Join-Path $backup 'api-secrets'))
    Invoke-Docker -DockerArgs @('cp',"${oldApi}:/app/secrets/.",(Join-Path $backup 'api-secrets'))
    if ($oldFinance) {
        [void](New-Item -ItemType Directory -Path (Join-Path $backup 'finance-data'))
        Invoke-Docker -DockerArgs @('cp',"${oldFinance}:/app/data/.",(Join-Path $backup 'finance-data'))
    }
    'Backup complete' | Set-Content -LiteralPath (Join-Path $backup 'COMPLETE.txt')
    Write-Host "Backup saved locally: $backup"

    if (-not $BackupOnly) {
        if (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.git')) {
            if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'Install Git to download updates.' }
            $changes = & git status --porcelain
            if ($LASTEXITCODE -ne 0 -or $changes) { throw 'Local source files have changes. Resolve them before updating. No code was overwritten.' }
            & git pull --ff-only
            if ($LASTEXITCODE -ne 0) { throw 'Git pull failed. No new build was started.' }
        } else { Write-Host 'ZIP installation: building the code currently in this folder.' }
        $next = Read-Compose -Project $existingProject
        Assert-PlannerStorage $next $existingProject $installation.DatabaseVolume $installation.FilesVolume $existingPostgresImage $installation.RedisVolume
        Assert-PlannerConnection $next $installation
        if ($financeMount) {
            $nextMount = @($next.services.finance.volumes | Where-Object target -eq '/app/data')
            if ($nextMount.Count -ne 1 -or $nextMount[0].type -ne $financeMount.Type) { throw 'Finance storage changed; update stopped.' }
            if ($financeMount.Type -eq 'volume') {
                $definition = $next.volumes.PSObject.Properties[$nextMount[0].source].Value
                if ($definition.name -ne $financeMount.Name) { throw 'Finance volume changed; update stopped.' }
            } elseif ($financeMount.Type -eq 'bind') {
                if ($nextMount[0].source.Replace('\','/').TrimEnd('/') -ne $financeMount.Source.Replace('\','/').TrimEnd('/')) { throw 'Finance folder changed; update stopped.' }
            }
        }
        $buildServices = @('compose','build','api','web')
        if ($next.services.PSObject.Properties['finance']) { $buildServices += 'finance' }
        if ($next.services.PSObject.Properties['investment']) { $buildServices += 'investment' }
        Invoke-Docker -DockerArgs $buildServices
        Invoke-Docker -DockerArgs @('compose','up','-d','--no-build')
        $stopped = $false
        Write-Host 'Update completed. Open http://localhost:3000 and refresh the page.'
        Write-Host 'Cap nhat xong. Du lieu cu van giu nguyen.' -ForegroundColor Green
        if ($movedFolder) {
            Write-Host "Tu gio hay dung BAT_DAU.cmd / TAM_DUNG.cmd trong thu muc nay: $PSScriptRoot" -ForegroundColor Green
            Write-Host "Dung bam BAT_DAU.cmd trong thu muc cu ($previousFolder) nua: no se mo lai code cu."
            Write-Host 'Giu lai thu muc cu va backups. Thu muc cu co the van chua du lieu Thu chi dang duoc Docker su dung.' -ForegroundColor Yellow
            Write-Host 'Chi don code cu sau khi da kiem tra duong dan luu du lieu; khong xoa thu muc data.'
        }
        Start-Process 'http://localhost:3000'
    } else {
        Invoke-Docker -DockerArgs @('start',$oldApi,$oldWeb)
        if ($oldFinance) { Invoke-Docker -DockerArgs @('start',$oldFinance) }
        $stopped = $false
    }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($stopped -and $oldApi -and $oldWeb) {
        & docker start $oldApi $oldWeb | Out-Null
        if ($oldFinance) { & docker start $oldFinance | Out-Null }
        Write-Host 'Tried to resume the existing app. The backups folder has been kept.'
    }
    exit 1
}
