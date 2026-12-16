# Helpers only: loading this file never starts/stops containers or changes files.
function Get-PlannerEnvironment {
    param($Container)
    $values = @{}
    foreach ($entry in @($Container.Config.Env)) {
        if ($entry -is [string] -and $entry.Contains('=')) {
            $pair = $entry -split '=', 2
            $values[$pair[0]] = $pair[1]
        }
    }
    return $values
}

function Test-PlannerApi {
    param($Container)
    $labels = $Container.Config.Labels
    $environment = Get-PlannerEnvironment $Container
    $files = @($Container.Mounts | Where-Object { $_.Destination -eq '/app/secrets' -and $_.Type -eq 'volume' })
    return ($labels.'com.docker.compose.service' -eq 'api' -and
        $labels.'com.docker.compose.oneoff' -ne 'True' -and
        $labels.'com.docker.compose.project' -match '^[a-z0-9][a-z0-9_-]*$' -and
        $environment.SINGLE_USER_MODE -eq 'true' -and $files.Count -eq 1)
}

function Get-PlannerCandidates {
    param([object[]]$Containers)
    $projects = @($Containers | Where-Object { Test-PlannerApi $_ } |
        ForEach-Object { $_.Config.Labels.'com.docker.compose.project' } | Select-Object -Unique)
    foreach ($project in $projects) {
        $services = @{}
        $valid = $true
        foreach ($service in @('api','web','postgres','redis')) {
            $matches = @($Containers | Where-Object {
                $_.Config.Labels.'com.docker.compose.project' -eq $project -and
                $_.Config.Labels.'com.docker.compose.service' -eq $service -and
                $_.Config.Labels.'com.docker.compose.oneoff' -ne 'True'
            })
            if ($matches.Count -ne 1) { $valid = $false; break }
            $services[$service] = $matches[0]
        }
        if (-not $valid) { continue }
        $database = @($services.postgres.Mounts | Where-Object { $_.Destination -eq '/var/lib/postgresql/data' -and $_.Type -eq 'volume' })
        $files = @($services.api.Mounts | Where-Object { $_.Destination -eq '/app/secrets' -and $_.Type -eq 'volume' })
        $redis = @($services.redis.Mounts | Where-Object { $_.Destination -eq '/data' -and $_.Type -eq 'volume' })
        $pgEnvironment = Get-PlannerEnvironment $services.postgres
        if ($database.Count -ne 1 -or $files.Count -ne 1 -or $redis.Count -ne 1 -or
            $pgEnvironment.POSTGRES_USER -ne 'opensunsama' -or $pgEnvironment.POSTGRES_DB -ne 'opensunsama') { continue }
        [pscustomobject]@{
            Project = $project
            Database = $services.postgres
            Api = $services.api
            Web = $services.web
            DatabaseVolume = $database[0].Name
            FilesVolume = $files[0].Name
            RedisVolume = $redis[0].Name
            PostgresImage = $services.postgres.Config.Image
        }
    }
}

function Read-PlannerCandidates {
    $apiIds = @(& docker ps -a --filter 'label=com.docker.compose.service=api' --format '{{.ID}}' |
        Where-Object { $_ -match '^[a-f0-9]{12,64}$' })
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect existing Docker installations.' }
    if (-not $apiIds.Count) { return }
    $apis = & docker inspect @apiIds | Out-String | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read existing API containers.' }
    $containers = @()
    $projects = @($apis | Where-Object { Test-PlannerApi $_ } |
        ForEach-Object { $_.Config.Labels.'com.docker.compose.project' } | Select-Object -Unique)
    foreach ($project in $projects) {
        $ids = @(& docker ps -a --filter "label=com.docker.compose.project=$project" --format '{{.ID}}' |
            Where-Object { $_ -match '^[a-f0-9]{12,64}$' })
        if ($LASTEXITCODE -ne 0) { throw 'Cannot list an existing planner project.' }
        if ($ids.Count) {
            $records = & docker inspect @ids | Out-String | ConvertFrom-Json
            if ($LASTEXITCODE -ne 0) { throw 'Cannot read an existing planner project.' }
            $containers += @($records)
        }
    }
    Get-PlannerCandidates -Containers $containers
}

function Select-PlannerInstallation {
    param([object[]]$Candidates, [string]$PreferredProject, [bool]$ExplicitProject)
    $matching = @($Candidates | Where-Object { $_.Project -eq $PreferredProject })
    if ($matching.Count -eq 1 -and ($Candidates.Count -eq 1 -or $ExplicitProject)) { return $matching[0] }
    if ($ExplicitProject) { throw 'The project explicitly configured in .env or COMPOSE_PROJECT_NAME was not found. Check that name; no data was changed.' }
    if ($Candidates.Count -eq 1) { return $Candidates[0] }
    if (-not $Candidates.Count) { throw 'No complete existing Life Planner installation was found, including stopped containers. Nothing was started. Use BAT_DAU.cmd only for a new installation.' }
    $names = ($Candidates | ForEach-Object { $_.Project }) -join ', '
    throw "Multiple planner installations found: $names. Set COMPOSE_PROJECT_NAME in .env to choose one; update stopped."
}

function Save-PlannerProject {
    param([string]$Root, [string]$Project)
    if ($Project -notmatch '^[a-z0-9][a-z0-9_-]*$') { throw 'Invalid planner project name.' }
    $path = Join-Path $Root '.env'
    $text = if (Test-Path -LiteralPath $path) { [IO.File]::ReadAllText($path) } else { '' }
    # Preserve user settings and credentials byte for byte; only append the name if absent.
    if ($text -notmatch '(?m)^\s*COMPOSE_PROJECT_NAME\s*=') {
        $prefix = if ($text.Length -and -not $text.EndsWith("`n")) { "`r`n" } else { '' }
        [IO.File]::AppendAllText($path, ($prefix + "COMPOSE_PROJECT_NAME=$Project`r`n"), [Text.UTF8Encoding]::new($false))
    }
}

function Get-PlannerFolder {
    # The folder the existing installation was last started from (Compose records it on every container).
    param($Installation)
    $folder = $Installation.Api.Config.Labels.'com.docker.compose.project.working_dir'
    if ($folder -is [string] -and $folder.Trim()) { return $folder.Trim() }
    return $null
}

function Test-SamePlannerFolder {
    param([string]$First, [string]$Second)
    if (-not $First -or -not $Second) { return $false }
    $normalize = { param($path) [IO.Path]::GetFullPath($path).TrimEnd('\','/') }
    return ((& $normalize $First) -ieq (& $normalize $Second))
}

function Import-PlannerLocalSettings {
    # A ZIP extracted to a new folder has no .env/override yet. Copy them from the folder the
    # existing installation runs from, so the same database password and keys are used.
    # Files that already exist here are never overwritten.
    param([string]$Root, $Installation)
    $oldRoot = Get-PlannerFolder $Installation
    if (-not $oldRoot -or (Test-SamePlannerFolder $oldRoot $Root) -or -not (Test-Path -LiteralPath $oldRoot -PathType Container)) { return @() }
    $copied = @()
    foreach ($name in @('.env','docker-compose.override.yml','compose.override.yaml')) {
        $source = Join-Path $oldRoot $name
        $target = Join-Path $Root $name
        if ((Test-Path -LiteralPath $source -PathType Leaf) -and -not (Test-Path -LiteralPath $target)) {
            Copy-Item -LiteralPath $source -Destination $target
            $copied += $name
        }
    }
    return $copied
}

function Get-PlannerBackups {
    # Complete backup sets (COMPLETE.txt + database.dump) under <Root>\backups, newest first.
    # Copies taken automatically right before a restore are left out unless -IncludeSafety.
    param([string]$Root, [switch]$IncludeSafety)
    $folder = Join-Path $Root 'backups'
    if (-not (Test-Path -LiteralPath $folder -PathType Container)) { return @() }
    return @(Get-ChildItem -LiteralPath $folder -Directory | Where-Object {
        (Test-Path -LiteralPath (Join-Path $_.FullName 'COMPLETE.txt') -PathType Leaf) -and
        (Test-Path -LiteralPath (Join-Path $_.FullName 'database.dump') -PathType Leaf) -and
        ($IncludeSafety -or -not (Test-Path -LiteralPath (Join-Path $_.FullName 'BEFORE_RESTORE.txt')))
    } | Sort-Object Name -Descending)
}

function Select-PlannerBackup {
    # The newest normal backup set, or the named one (a pre-restore copy can be named explicitly).
    param([string]$Root, [string]$Name)
    if ($Name) { return @(Get-PlannerBackups -Root $Root -IncludeSafety | Where-Object { $_.Name -eq $Name -or $_.FullName -eq $Name })[0] }
    return @(Get-PlannerBackups -Root $Root)[0]
}

function Assert-PlannerConnection {
    param($Config, $Installation)
    $pgEnvironment = Get-PlannerEnvironment $Installation.Database
    foreach ($name in @('POSTGRES_USER','POSTGRES_DB','POSTGRES_PASSWORD')) {
        if ($Config.services.postgres.environment.$name -cne $pgEnvironment[$name]) {
            throw 'Database settings differ from the existing installation. Keep the old .env and docker-compose.yml before updating.'
        }
    }
    $apiEnvironment = Get-PlannerEnvironment $Installation.Api
    if ($Config.services.api.environment.DATABASE_URL -cne $apiEnvironment.DATABASE_URL) {
        throw 'The database connection changed. Restore the old local configuration before updating.'
    }
    foreach ($name in @('JWT_SECRET','CALENDAR_ENCRYPTION_KEY')) {
        if ($apiEnvironment[$name] -and $Config.services.api.environment.$name -cne $apiEnvironment[$name]) {
            throw 'An existing login/encryption key is missing or changed. Restore the old .env before updating.'
        }
    }
}
