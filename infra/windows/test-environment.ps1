# Exercises every management command against the real local services. Development data is kept; one marker row is added and removed.
# Usage: test-environment.ps1            (takes one to two minutes)
$ErrorActionPreference = 'Stop'
$Script = Join-Path $PSScriptRoot 'fesgheli.ps1'
$Root = if ($env:FESGHELI_DEV_ROOT) { $env:FESGHELI_DEV_ROOT } else { 'D:\fesgheli-dev' }
$Ports = Get-Content (Join-Path $Root 'config\ports.json') -Raw | ConvertFrom-Json
$bad = 0
function Check($name, $good) { if (-not $good) { $script:bad++ }; Write-Host ('{0} {1}' -f $(if ($good) { 'PASS' } else { 'FAIL' }), $name) }
function Run { $o = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Script @args 2>&1 | Out-String; $script:code = $LASTEXITCODE; $o }
function Http($path) { try { [int](Invoke-WebRequest "http://127.0.0.1:$($Ports.api)$path" -UseBasicParsing -TimeoutSec 6).StatusCode } catch { if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 } } }
function Until([scriptblock]$t, $sec) { $w = [Diagnostics.Stopwatch]::StartNew(); while ($w.Elapsed.TotalSeconds -lt $sec) { if (& $t) { return $true }; Start-Sleep -Milliseconds 300 }; $false }
function Sql($db, $sql) {
  $env:PGPASSWORD = ([IO.File]::ReadAllLines((Join-Path $Root 'config\admin.env')) | Where-Object { $_ -like 'PG_ADMIN_PASSWORD=*' }).Split('=')[1]
  try { ($sql | & (Join-Path $Root 'postgres\bin\psql.exe') -X -q -A -t -h 127.0.0.1 -p $Ports.postgres -U fes_admin -d $db | Out-String).Trim() } finally { Remove-Item Env:PGPASSWORD }
}
# Other PostgreSQL servers on this PC must look the same before and after.
function Others { (Get-CimInstance Win32_Process -Filter "Name='postgres.exe'" | Where-Object { $_.ExecutablePath -and -not ($_.ExecutablePath -replace '/', '\').StartsWith($Root, 'OrdinalIgnoreCase') -and $_.CommandLine -match ' -D ' } | ForEach-Object { "$($_.ProcessId)@$($_.CreationDate.Ticks)" }) -join ',' }
$others = Others

Run start -Only infra | Out-Null; Run start -Only api | Out-Null; Run start -Only worker | Out-Null
Check 'the worker starts and registers' ($code -eq 0)
Check 'start' ($code -eq 0 -and (Http '/health/ready') -eq 200)
Check 'start again is harmless' ((Run start -Only api) -match 'already running' -and $code -eq 0)
$h = Run health -Only infra; Check 'health of the infrastructure' ($code -eq 0)
Check 'status names the running services' (([regex]::Matches((Run status), ' running ')).Count -ge 3)

# failure and recovery while the API keeps running
Run stop -Only postgres | Out-Null
Check 'database down: live, but not ready' ((Http '/health/live') -eq 200 -and (Http '/health/ready') -eq 503)
Run health -Only infra | Out-Null; Check 'health reports the fault' ($code -ne 0)
Run start -Only postgres | Out-Null
Check 'database back: ready again without a restart' (Until { (Http '/health/ready') -eq 200 } 15)
Run stop -Only redis | Out-Null
Check 'redis down: not ready, other routes still answer' ((Http '/health/ready') -eq 503 -and (Http '/api/v1/meta') -eq 200)
Run start -Only redis | Out-Null
Check 'redis back: ready again without a restart' (Until { (Http '/health/ready') -eq 200 } 15)

# data survives
Sql 'fesgheli_dev' "INSERT INTO store_settings(key,value) VALUES ('selftest.marker','1') ON CONFLICT (key) DO UPDATE SET value='1'" | Out-Null
$env:FESGHELI_SELFTEST_ENV = Join-Path $Root 'config\api.dev.env'
$node = (Get-Command node.exe).Source; $api = (Resolve-Path (Join-Path $PSScriptRoot '..\..\apps\api')).Path
$redis = { param($js) Push-Location $api; try { (& $node "--env-file=$($env:FESGHELI_SELFTEST_ENV)" -e "const{Redis}=require('ioredis');(async()=>{const r=new Redis(process.env.REDIS_URL);console.log(await ($js)(r));r.disconnect()})()" | Out-String).Trim() } finally { Pop-Location } }
& $redis "r=>r.set('fes:selftest','kept','EX',600)" | Out-Null
Run restart | Out-Null
Check 'restart of everything' ($code -eq 0 -and (Http '/health/ready') -eq 200)
Check 'database row survives a restart' ((Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
Check 'redis key survives a restart, with its expiry' ((& $redis "async r=>(await r.get('fes:selftest'))+','+((await r.ttl('fes:selftest'))>0)") -eq 'kept,true')
$pgpid = [int]([IO.File]::ReadAllLines((Join-Path $Root 'postgres\data\postmaster.pid'))[0])
if (((Get-Process -Id $pgpid).Path -replace '/', '\').StartsWith($Root, 'OrdinalIgnoreCase')) {
  Stop-Process -Id $pgpid -Force; Until { -not (Get-Process -Id $pgpid -ErrorAction SilentlyContinue) } 10 | Out-Null; Start-Sleep 2
  Run start -Only postgres | Out-Null
  Check 'committed data survives a crash of PostgreSQL' ((Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
}

# backup and restore
Run backup | Out-Null; Check 'backup' ($code -eq 0)
$dump = Get-ChildItem (Join-Path $Root 'backups') -Filter 'dev-*.dump' | Sort-Object Name | Select-Object -Last 1
Sql 'fesgheli_dev' "UPDATE store_settings SET value='2' WHERE key='selftest.marker'" | Out-Null
Run restore | Out-Null
Check 'restore into a separate database' ($code -eq 0 -and (Sql 'fesgheli_restore_check' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
Check 'that restore did not touch development' ((Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '2')
$shape = "SELECT md5(string_agg(x, '|' ORDER BY x)) FROM (SELECT conrelid::regclass || pg_get_constraintdef(oid) x FROM pg_constraint WHERE connamespace='public'::regnamespace UNION ALL SELECT indexdef FROM pg_indexes WHERE schemaname='public' UNION ALL SELECT tgrelid::regclass || pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal UNION ALL SELECT relname || relowner::regrole || coalesce(relacl, acldefault(CASE relkind WHEN 'S' THEN 's'::""char"" ELSE 'r'::""char"" END, relowner))::text FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','S')) t"
Check 'constraints, indexes, triggers, owners and grants are identical' ((Sql 'fesgheli_dev' $shape) -eq (Sql 'fesgheli_restore_check' $shape))
$copy = Join-Path $Root 'tmp\damaged.dump'; $b = [IO.File]::ReadAllBytes($dump.FullName); $b[200] = $b[200] -bxor 255; [IO.File]::WriteAllBytes($copy, $b); Copy-Item "$($dump.FullName).sha256" "$copy.sha256"
Check 'a damaged backup is refused' ((Run restore -File $copy) -match 'checksum' -and $code -ne 0); Remove-Item $copy, "$copy.sha256"
Check 'replacing development while the API runs is refused' ((Run restore -File $dump.FullName -IntoDev) -match 'stop the API and the worker' -and $code -ne 0)
Run stop -Only api | Out-Null; Run stop -Only worker | Out-Null
Run restore -File $dump.FullName -IntoDev | Out-Null
Check 'restore into development' ($code -eq 0 -and (Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
Run start -Only api | Out-Null
Check 'the API works on the restored database' ($code -eq 0 -and (Http '/health/ready') -eq 200)
$olds = (Sql 'postgres' "SELECT datname FROM pg_database WHERE datname LIKE 'fesgheli\_dev\_before\_%'") -split "`r?`n" | Where-Object { $_ -match '^fesgheli_dev_before_\d{14}$' }
Check 'the replaced database was kept' (@($olds).Count -ge 1)

# process ownership
Run stop -Only api | Out-Null
$stranger = Start-Process $node -ArgumentList "-e `"require('net').createServer().listen($($Ports.api),'127.0.0.1');setTimeout(()=>process.exit(),60000)`"" -WindowStyle Hidden -PassThru
Until { [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $Ports.api } 10 | Out-Null
Check 'a port used by another program: refused' ((Run start -Only api) -match 'not ours' -and $code -ne 0)
[IO.File]::WriteAllText((Join-Path $Root 'logs\api.pid'), "$($stranger.Id)")
Run stop -Only api | Out-Null
Check 'a stale pid file never stops another program' (-not $stranger.HasExited)
Stop-Process -Id $stranger.Id; Remove-Item (Join-Path $Root 'logs\api.pid') -ErrorAction SilentlyContinue

# leave things as they were
Sql 'fesgheli_dev' "DELETE FROM store_settings WHERE key='selftest.marker'" | Out-Null
foreach ($d in $olds) { Sql 'postgres' "DROP DATABASE $d" | Out-Null }
Sql 'postgres' 'DROP DATABASE IF EXISTS fesgheli_restore_check' | Out-Null
& $redis "r=>r.del('fes:selftest')" | Out-Null
Check 'other PostgreSQL servers on this PC were not affected' ((Others) -eq $others)
Write-Host "$bad failed"; if ($bad) { exit 1 }
