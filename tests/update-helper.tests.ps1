$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $repoRoot 'planner-installation.ps1')
$tokens = $null; $parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $repoRoot 'CAP_NHAT.ps1'), [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count) { throw ($parseErrors | Out-String) }
$storageFunction = $ast.Find({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Assert-PlannerStorage' }, $true)
. ([scriptblock]::Create($storageFunction.Extent.Text))
$script:checks = 0
function Assert-True { param([bool]$Value, [string]$Message) if (-not $Value) { throw $Message }; $script:checks++ }
function Assert-Rejected { param([scriptblock]$Action) try { & $Action } catch { $script:checks++; return }; throw 'Unsafe operation was accepted.' }
function New-InstallationRecords {
    param([string]$Project)
    foreach ($service in @('api','web','postgres','redis')) {
        $environment = @()
        $mounts = @()
        switch ($service) {
            api { $environment=@('SINGLE_USER_MODE=true','DATABASE_URL=postgresql://opensunsama:test-password@postgres:5432/opensunsama'); $mounts=@(@{Destination='/app/secrets';Type='volume';Name="${Project}_api_secrets"}) }
            postgres { $environment=@('POSTGRES_USER=opensunsama','POSTGRES_DB=opensunsama','POSTGRES_PASSWORD=test-password'); $mounts=@(@{Destination='/var/lib/postgresql/data';Type='volume';Name="${Project}_postgres_data"}) }
            redis { $mounts=@(@{Destination='/data';Type='volume';Name="${Project}_redis_data"}) }
        }
        [pscustomobject]@{
            Id=[Guid]::NewGuid().ToString('N')
            State=[pscustomobject]@{Running=$false}
            Config=[pscustomobject]@{Image=$(if($service -eq 'postgres'){'postgres:16-alpine'}else{'planner:local'});Env=$environment;Labels=@{'com.docker.compose.project'=$Project;'com.docker.compose.service'=$service;'com.docker.compose.oneoff'='False'}}
            Mounts=$mounts
        }
    }
}
function New-ComposeConfig {
    param([string]$Project)
    ('{"name":"PROJECT","services":{"postgres":{"image":"postgres:16-alpine","environment":{"POSTGRES_USER":"opensunsama","POSTGRES_DB":"opensunsama","POSTGRES_PASSWORD":"test-password"},"volumes":[{"type":"volume","source":"postgres_data","target":"/var/lib/postgresql/data"}]},"api":{"environment":{"DATABASE_URL":"postgresql://opensunsama:test-password@postgres:5432/opensunsama"},"volumes":[{"type":"volume","source":"api_secrets","target":"/app/secrets"}]},"redis":{"volumes":[{"type":"volume","source":"redis_data","target":"/data"}]}},"volumes":{"postgres_data":{"name":"PROJECT_postgres_data"},"api_secrets":{"name":"PROJECT_api_secrets"},"redis_data":{"name":"PROJECT_redis_data"}}}'.Replace('PROJECT',$Project) | ConvertFrom-Json)
}
$records = @(New-InstallationRecords 'open-sunsama')
$candidates = @(Get-PlannerCandidates $records)
Assert-True ($candidates.Count -eq 1) 'Stopped installations must be detected.'
$selected = Select-PlannerInstallation $candidates 'life-planner-friend' $false
Assert-True ($selected.Project -eq 'open-sunsama') 'A new ZIP folder must resolve the original project.'
$others = @(Get-PlannerCandidates @(New-InstallationRecords 'life-planner-friend'))
$multiple = @($candidates) + @($others)
Assert-True ((Select-PlannerInstallation $multiple 'life-planner-friend' $true).Project -eq 'life-planner-friend') 'An explicitly selected existing project must take precedence.'
Assert-Rejected { Select-PlannerInstallation $multiple 'life-planner-friend' $false }
Assert-Rejected { Select-PlannerInstallation $multiple 'unknown' $false }
Assert-Rejected { Select-PlannerInstallation $candidates 'missing-explicit' $true }
Assert-Rejected { Select-PlannerInstallation @() 'unknown' $false }
Assert-True (@(Get-PlannerCandidates @($records | Where-Object { $_.Config.Labels.'com.docker.compose.service' -ne 'redis' })).Count -eq 0) 'Incomplete installations must be excluded.'
Assert-True (@(Get-PlannerCandidates @($records + @($records[0]))).Count -eq 0) 'Replicas/duplicate services must not be selected.'
$unrelated = @(New-InstallationRecords 'unrelated'); $unrelated[0].Config.Env=@('SINGLE_USER_MODE=false')
Assert-True (@(Get-PlannerCandidates $unrelated).Count -eq 0) 'Unrelated API projects must be excluded.'
$config = New-ComposeConfig 'open-sunsama'
Assert-PlannerStorage $config $selected.Project $selected.DatabaseVolume $selected.FilesVolume $selected.PostgresImage $selected.RedisVolume
Assert-PlannerConnection $config $selected
foreach ($case in 1..5) {
    $bad = New-ComposeConfig 'open-sunsama'
    switch ($case) {
        1 { $bad.name='other' }
        2 { $bad.volumes.postgres_data.name='empty_database' }
        3 { $bad.volumes.api_secrets.name='other_files' }
        4 { $bad.services.postgres.image='postgres:17-alpine' }
        5 { $bad.volumes.redis_data.name='other_redis' }
    }
    Assert-Rejected { Assert-PlannerStorage $bad $selected.Project $selected.DatabaseVolume $selected.FilesVolume $selected.PostgresImage $selected.RedisVolume }
}
$bad = New-ComposeConfig 'open-sunsama'; $bad.services.postgres.environment.POSTGRES_PASSWORD='different'
Assert-Rejected { Assert-PlannerConnection $bad $selected }
$bad = New-ComposeConfig 'open-sunsama'; $bad.services.api.environment.DATABASE_URL='postgresql://other/database'
Assert-Rejected { Assert-PlannerConnection $bad $selected }
$testRoot = Join-Path ([IO.Path]::GetTempPath()) ('planner-env-test-' + [Guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $testRoot)
try {
    $envFile = Join-Path $testRoot '.env'
    $originalText = "# local settings`r`nPOSTGRES_PASSWORD='local-test-value'"
    [IO.File]::WriteAllText($envFile,$originalText,[Text.UTF8Encoding]::new($false))
    Save-PlannerProject $testRoot 'open-sunsama'
    $saved = [IO.File]::ReadAllText($envFile)
    Assert-True ($saved.StartsWith($originalText)) 'Existing settings must be preserved.'
    Assert-True ($saved.Contains('COMPOSE_PROJECT_NAME=open-sunsama')) 'The detected project must persist for BAT_DAU/TAM_DUNG.'
    Save-PlannerProject $testRoot 'open-sunsama'
    Assert-True ([IO.File]::ReadAllText($envFile) -eq $saved) 'Saving twice must not duplicate project settings.'
} finally {
    # Only remove the exact test file and its now-empty, verified temporary directory.
    if ([IO.Path]::GetFullPath($testRoot).StartsWith([IO.Path]::GetFullPath([IO.Path]::GetTempPath())) -and (Split-Path -Leaf $testRoot) -like 'planner-env-test-*') {
        Remove-Item -LiteralPath (Join-Path $testRoot '.env') -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $testRoot
    } else { throw 'Unsafe test cleanup path.' }
}

# A ZIP extracted to a new folder takes over .env/override from the folder the install runs from.
$moveRoot = Join-Path ([IO.Path]::GetTempPath()) ('planner-env-test-' + [Guid]::NewGuid().ToString('N'))
$oldFolder = Join-Path $moveRoot 'old'; $newFolder = Join-Path $moveRoot 'new'
[void](New-Item -ItemType Directory -Path $oldFolder); [void](New-Item -ItemType Directory -Path $newFolder)
try {
    [IO.File]::WriteAllText((Join-Path $oldFolder '.env'),"POSTGRES_PASSWORD=old-secret`r`n",[Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText((Join-Path $oldFolder 'docker-compose.override.yml'),"services: {}`r`n",[Text.UTF8Encoding]::new($false))
    $moved = [pscustomobject]@{Api=[pscustomobject]@{Config=[pscustomobject]@{Labels=[pscustomobject]@{'com.docker.compose.project.working_dir'=$oldFolder}}}}
    Assert-True ((Get-PlannerFolder $moved) -eq $oldFolder) 'The previous folder must be read from the container labels.'
    Assert-True (Test-SamePlannerFolder ($oldFolder.ToUpper() + '\') $oldFolder) 'Folder comparison must ignore case and a trailing slash.'
    Assert-True (-not (Test-SamePlannerFolder $oldFolder $newFolder)) 'Different folders must not compare equal.'
    $copied = @(Import-PlannerLocalSettings $newFolder $moved)
    Assert-True (($copied -join ',') -eq '.env,docker-compose.override.yml') 'Old .env and override must be copied to a new folder.'
    Assert-True ([IO.File]::ReadAllText((Join-Path $newFolder '.env')) -eq "POSTGRES_PASSWORD=old-secret`r`n") 'Copied settings must be identical.'
    [IO.File]::WriteAllText((Join-Path $newFolder '.env'),"POSTGRES_PASSWORD=kept`r`n",[Text.UTF8Encoding]::new($false))
    Assert-True (@(Import-PlannerLocalSettings $newFolder $moved).Count -eq 0) 'Existing files must not be overwritten.'
    Assert-True ([IO.File]::ReadAllText((Join-Path $newFolder '.env')) -eq "POSTGRES_PASSWORD=kept`r`n") 'Existing .env must stay unchanged.'
    Assert-True (@(Import-PlannerLocalSettings $oldFolder $moved).Count -eq 0) 'The same folder must copy nothing.'
    $gone = [pscustomobject]@{Api=[pscustomobject]@{Config=[pscustomobject]@{Labels=[pscustomobject]@{'com.docker.compose.project.working_dir'=(Join-Path $moveRoot 'deleted')}}}}
    Assert-True (@(Import-PlannerLocalSettings $newFolder $gone).Count -eq 0) 'A deleted old folder must copy nothing.'
    Assert-True ($null -eq (Get-PlannerFolder ([pscustomobject]@{Api=[pscustomobject]@{Config=[pscustomobject]@{Labels=[pscustomobject]@{}}}}))) 'A missing label must give no folder.'
} finally {
    if ([IO.Path]::GetFullPath($moveRoot).StartsWith([IO.Path]::GetFullPath([IO.Path]::GetTempPath())) -and (Split-Path -Leaf $moveRoot) -like 'planner-env-test-*') {
        Remove-Item -LiteralPath $moveRoot -Recurse
    } else { throw 'Unsafe test cleanup path.' }
}

# KHOI_PHUC picks complete backup sets only, newest first, skipping automatic pre-restore copies.
$restoreParse = $null
[void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $repoRoot 'KHOI_PHUC.ps1'), [ref]$tokens, [ref]$restoreParse)
Assert-True (-not $restoreParse.Count) 'KHOI_PHUC.ps1 must parse.'
$backupRoot = Join-Path ([IO.Path]::GetTempPath()) ('planner-env-test-' + [Guid]::NewGuid().ToString('N'))
try {
    Assert-True ($null -eq (Select-PlannerBackup $backupRoot)) 'No backups folder must give no backup.'
    foreach ($set in @(
        @{Name='20261201-080000-000'; Files=@('COMPLETE.txt','database.dump')},
        @{Name='20261205-080000-000'; Files=@('COMPLETE.txt','database.dump','investment.dump')},
        @{Name='20261206-080000-000'; Files=@('database.dump')},
        @{Name='20261207-080000-000'; Files=@('COMPLETE.txt')},
        @{Name='20261208-080000-000'; Files=@('COMPLETE.txt','database.dump','BEFORE_RESTORE.txt')})) {
        $dir = Join-Path (Join-Path $backupRoot 'backups') $set.Name
        [void](New-Item -ItemType Directory -Path $dir -Force)
        foreach ($file in $set.Files) { [IO.File]::WriteAllText((Join-Path $dir $file), 'x') }
    }
    Assert-True ((Select-PlannerBackup $backupRoot).Name -eq '20261205-080000-000') 'The newest complete, normal backup must be chosen.'
    Assert-True (((Get-PlannerBackups $backupRoot) | ForEach-Object Name) -join ',' -eq '20261205-080000-000,20261201-080000-000') 'Incomplete and pre-restore sets must be hidden.'
    Assert-True ((Select-PlannerBackup $backupRoot '20261208-080000-000').Name -eq '20261208-080000-000') 'A pre-restore copy must be selectable by name (undo).'
    Assert-True ($null -eq (Select-PlannerBackup $backupRoot '20261206-080000-000')) 'An incomplete set must never be selected.'
} finally {
    if ([IO.Path]::GetFullPath($backupRoot).StartsWith([IO.Path]::GetFullPath([IO.Path]::GetTempPath())) -and (Split-Path -Leaf $backupRoot) -like 'planner-env-test-*') {
        if (Test-Path -LiteralPath $backupRoot) { Remove-Item -LiteralPath $backupRoot -Recurse }
    } else { throw 'Unsafe test cleanup path.' }
}

# Mock every Docker call; executing CheckOnly must never build/start/stop anything.
$global:plannerMockRecords = $records
$global:plannerDockerCalls = @()
function docker {
    $global:LASTEXITCODE = 0
    $arguments = @($args)
    $text = $arguments -join ' '
    $global:plannerDockerCalls += $text
    if ($text -like 'info *') { return 'test-version' }
    if ($text -like 'compose *config --format json') {
        $project = 'life-planner-friend'
        $index = [Array]::IndexOf($arguments,'-p')
        if ($index -ge 0) { $project=$arguments[$index+1] }
        return (New-ComposeConfig $project | ConvertTo-Json -Depth 20)
    }
    if ($text -like 'ps -a --filter label=com.docker.compose.service=api *') { return $global:plannerMockRecords[0].Id }
    if ($text -like 'ps -a --filter label=com.docker.compose.project=open-sunsama *') { return ($global:plannerMockRecords | ForEach-Object { $_.Id }) }
    if ($arguments[0] -eq 'inspect') {
        $wanted = @($arguments | Select-Object -Skip 1)
        return (ConvertTo-Json -InputObject @($global:plannerMockRecords | Where-Object { $_.Id -in $wanted }) -Depth 20)
    }
    throw "Unexpected/mutating Docker command in CheckOnly: $text"
}
$envBefore = Test-Path -LiteralPath (Join-Path $repoRoot '.env')
if ($envBefore) { throw 'Run this test from a clean checkout without .env.' }
$previousProject = $env:COMPOSE_PROJECT_NAME
try {
    $env:COMPOSE_PROJECT_NAME = $null
    $result = & (Join-Path $repoRoot 'CAP_NHAT.ps1') -CheckOnly | Out-String | ConvertFrom-Json
} finally { $env:COMPOSE_PROJECT_NAME = $previousProject }
Assert-True ($result.Project -eq 'open-sunsama' -and $result.CheckOnly) 'CheckOnly must resolve the legacy project.'
Assert-True (-not (Test-Path -LiteralPath (Join-Path $repoRoot '.env'))) 'CheckOnly must not write .env.'
# BAT_DAU guard: block only when the single existing install runs from another folder.
$apiLabels = $global:plannerMockRecords[0].Config.Labels
& (Join-Path $repoRoot 'CAP_NHAT.ps1') -StartCheck | Out-Null
Assert-True ($LASTEXITCODE -eq 0) 'StartCheck must allow starting when the old folder is unknown.'
$apiLabels['com.docker.compose.project.working_dir'] = $repoRoot
& (Join-Path $repoRoot 'CAP_NHAT.ps1') -StartCheck | Out-Null
Assert-True ($LASTEXITCODE -eq 0) 'StartCheck must allow starting from the same folder.'
$apiLabels['com.docker.compose.project.working_dir'] = 'C:\Old Planner Folder'
& (Join-Path $repoRoot 'CAP_NHAT.ps1') -StartCheck 6>$null | Out-Null
Assert-True ($LASTEXITCODE -eq 3) 'StartCheck must stop BAT_DAU in a new folder while data lives elsewhere.'
Assert-True (-not (Test-Path -LiteralPath (Join-Path $repoRoot '.env'))) 'StartCheck must not write .env.'
Assert-True (-not ($global:plannerDockerCalls | Where-Object { $_ -match '^(compose (up|build|start|stop|exec)|start|stop|cp)' })) 'StartCheck/CheckOnly must not change containers.'
$apiLabels.Remove('com.docker.compose.project.working_dir')
Write-Output "$script:checks checks passed; Docker was mocked, no containers or user data changed."
