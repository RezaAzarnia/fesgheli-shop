# Exercises every management command in an environment of its own: own folder, PostgreSQL cluster, Garnet, ports, passwords and backups.
# The development environment is only read: its programs are copied, and its files are compared before and after.
# Usage: test-environment.ps1 [-ApiTests] [-Frontend]   self-test, or the test suites, in a new environment (two to four minutes)
#        test-environment.ps1 -List                     runs that were left behind: failed (kept as evidence) or killed
#        test-environment.ps1 -Remove <run id>          removes exactly one of them
param([switch]$ApiTests, [switch]$Frontend, [switch]$List, [string]$Remove, [switch]$FailOnPurpose)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'run-scope.ps1')
$Script = Join-Path $PSScriptRoot 'fesgheli.ps1'
$Dev = if ($env:FESGHELI_DEV_ROOT) { $env:FESGHELI_DEV_ROOT } else { 'D:\fesgheli-dev' }
$Base = Join-Path $Dev 'selftest'
function Complete-Turn { if ($script:turn) { $script:turn.ReleaseMutex(); $script:turn.Dispose(); $script:turn = $null } }   # an open window would keep it after "exit"
trap { Complete-Turn; break }
if ($List) {
  if (Test-Path $Base) { Get-ChildItem -LiteralPath $Base -Directory | ForEach-Object { try { $s = Resolve-RunScope $Base $_.Name; '{0}  {1}' -f $s.Id, $(if (Test-RunAlive $s) { 'running' } else { 'left behind' }) } catch { "$($_.Exception.Message)" } } }
  exit 0
}
if ($PSBoundParameters.ContainsKey('Remove')) {   # also when it is empty: a mistake must not start a full run
  $s = Resolve-RunScope $Base $Remove; if (Test-RunAlive $s) { throw "refused: run $Remove is still going" }
  $env:FESGHELI_DEV_ROOT = $s.Path; & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Script stop
  Remove-RunScope $Base $Remove; Write-Host "removed $Remove"; exit 0
}
if (-not (Test-Path $Base)) { New-Item -ItemType Directory $Base | Out-Null }
# One run at a time on this PC. They do not touch each other's data, but share the processor: measured at 100 % load, the API needed 19.6 s
# to start instead of 2 and the limit of 25 s was sometimes passed. A longer limit would only hide it. Released at the end, or by Windows if this window is closed.
$turn = New-Object Threading.Mutex($false, 'Global\fesgheli-test-environment')
try { if (-not $turn.WaitOne(0)) { Write-Host 'another run is going on: waiting for its end'; $turn.WaitOne() | Out-Null } } catch [Threading.AbandonedMutexException] { }
$Scope = New-RunScope $Base; $Root = $Scope.Path
Write-Host "run $($Scope.Id)"
$bad = 0
function Check($name, $good) { Write-Host ('{0} {1}' -f $(if ($good) { 'PASS' } else { 'FAIL' }), $name); if (-not $good) { $script:bad++; Write-Host "     last command: $script:last (all of them: commands.log)" } }
# Every command leaves its time, exit code and answer in the evidence of the run: a failed check without its reason cannot be explained later.
function Run {
  $ErrorActionPreference = 'Continue'; $w = [Diagnostics.Stopwatch]::StartNew(); $at = Get-Date
  $o = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Script @args 2>&1 | Out-String; $script:code = $LASTEXITCODE
  Write-Command $at $w "$args" $o
  $o
}
function Write-Command($at, $w, $what, $answer) {
  $script:last = '{0:HH:mm:ss} {1:n1}s exit {2}: {3}' -f $at, $w.Elapsed.TotalSeconds, $script:code, $what
  [IO.File]::AppendAllText((Join-Path $Root 'commands.log'), "$script:last`r`n$answer`r`n")
}
function Http($path) { try { [int](Invoke-WebRequest "http://127.0.0.1:$($Ports.api)$path" -UseBasicParsing -TimeoutSec 6).StatusCode } catch { if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 } } }
function Until([scriptblock]$t, $sec) { $w = [Diagnostics.Stopwatch]::StartNew(); while ($w.Elapsed.TotalSeconds -lt $sec) { if (& $t) { return $true }; Start-Sleep -Milliseconds 300 }; $false }
function Sql($db, $sql) {
  $env:PGPASSWORD = ([IO.File]::ReadAllLines((Join-Path $Root 'config\admin.env')) | Where-Object { $_ -like 'PG_ADMIN_PASSWORD=*' }).Split('=')[1]
  try { $o = ($sql | & (Join-Path $Root 'postgres\bin\psql.exe') -X -q -A -t -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $Ports.postgres -U fes_admin -d $db | Out-String).Trim(); $c = $LASTEXITCODE } finally { Remove-Item Env:PGPASSWORD }
  if ($c) { throw "SQL failed on $db (exit $c)" }   # two failed queries would otherwise count as equal
  $o
}
# Other PostgreSQL servers on this PC must look the same before and after. Those of other self-tests come and go by themselves.
function Others { (Get-CimInstance Win32_Process -Filter "Name='postgres.exe'" | Where-Object { $_.ExecutablePath -and -not ($_.ExecutablePath -replace '/', '\').StartsWith("$Base\", 'OrdinalIgnoreCase') -and $_.CommandLine -match ' -D ' } | ForEach-Object { "$($_.ProcessId)@$($_.CreationDate.Ticks)" }) -join ',' }
$others = Others
# What a self-test must never change: backups, settings and running services of the development environment.
function DevState {
  $f = foreach ($d in 'backups','config') { if (Test-Path (Join-Path $Dev $d)) { Get-ChildItem -LiteralPath (Join-Path $Dev $d) -Recurse -File | Where-Object Name -ne 'sms-sandbox.log' | ForEach-Object { "$($_.FullName)|$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" } } }
  $p = foreach ($x in 'postgres\data\postmaster.pid','redis\garnet.pid','logs\api.pid','logs\worker.pid','logs\storefront.pid','logs\admin.pid') { $y = Join-Path $Dev $x; if (Test-Path $y) { "$x=$(([IO.File]::ReadAllLines($y))[0])" } }
  $k = Join-Path $env:LOCALAPPDATA 'Fesgheli'; $q = if (Test-Path $k) { Get-ChildItem -LiteralPath $k -Recurse -File | ForEach-Object { "$($_.FullName)|$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" } }
  (@($f) + @($p) + @($q) | Sort-Object) -join "`n"
}
$devBefore = DevState
$finished = $false
try {
foreach ($d in 'postgres\bin','postgres\lib','postgres\share','redis\bin','redis\dotnet','tools\age') {
  & robocopy.exe (Join-Path $Dev $d) (Join-Path $Root $d) /E /MT:8 /NFL /NDL /NJH /NJS /NP | Out-Null; if ($LASTEXITCODE -ge 8) { throw "cannot copy $d" }
}
# Five free ports, held together so that they differ. If another program listens on one in between, setup refuses and names it.
# Not port 0: Windows would choose from 49152 up, where every outgoing connection of any program gets its port too. Such a connection makes
# Windows refuse the port (AccessDenied) to a server that starts, or starts again, later.
$dice = New-Object Random
$l = 1..5 | ForEach-Object { for ($i = 0; ; $i++) { $t = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $dice.Next(20000, 32000)); $t.ExclusiveAddressUse = $true; try { $t.Start(); break } catch { if ($i -ge 50) { throw 'no free port between 20000 and 32000' } } }; $t }
$n = @($l | ForEach-Object { $_.LocalEndpoint.Port }); $l | ForEach-Object { $_.Stop() }
$Ports = [pscustomobject]@{ postgres = $n[0]; redis = $n[1]; api = $n[2]; admin = $n[3]; storefront = $n[4] }
New-Item -ItemType Directory (Join-Path $Root 'config') | Out-Null
[IO.File]::WriteAllText((Join-Path $Root 'config\ports.json'), ($Ports | ConvertTo-Json))
$env:FESGHELI_DEV_ROOT = $Root; $env:FESGHELI_KEY_DIR = Join-Path $Root 'keys'   # never the key of the real backups
$o = Run setup; Check 'setup of a new environment' ($code -eq 0); if ($code) { throw $o }
if ($ApiTests) {
  $a = @('test'); if ($Frontend) { $a += '-Frontend' }
  $w = [Diagnostics.Stopwatch]::StartNew(); $at = Get-Date
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Script @a; $code = $LASTEXITCODE; Write-Command $at $w "$a" '(its answer went to the window)'; Check 'test suites' ($code -eq 0)
} else {

Run start -Only infra | Out-Null; Run start -Only api | Out-Null; Run start -Only worker | Out-Null
Check 'the worker starts and registers' ($code -eq 0)
Check 'start' ($code -eq 0 -and (Http '/health/ready') -eq 200)
Check 'start again is harmless' ((Run start -Only api) -match 'already running' -and $code -eq 0)
$h = Run health -Only infra; Check 'health of the infrastructure' ($code -eq 0)
Run start -Only admin | Out-Null; Check 'the panel is built and reaches its own API' ($code -eq 0 -and (Invoke-WebRequest "http://127.0.0.1:$($Ports.admin)/api/v1/categories" -UseBasicParsing -TimeoutSec 6).StatusCode -eq 200)
# The answers of a person, and no browser. The link itself must not be in the answer: it opens the shop to whoever has it.
$env:FESGHELI_NO_BROWSER = '1'; $at = Get-Date; $w = [Diagnostics.Stopwatch]::StartNew()
$o = "owner@selftest.example`nSelf Test`n" | & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Script owner | Out-String; $code = $LASTEXITCODE; Write-Command $at $w 'owner' $o
Check 'owner makes the first account and does not show the link' ($code -eq 0 -and $o -match 'open in the browser' -and $o -notmatch 'setup#' -and (Sql 'fesgheli_dev' "SELECT count(*) FROM staff_users WHERE email = 'owner@selftest.example'") -eq '1')
Run stop -Only storefront | Out-Null; Run stop -Only admin | Out-Null; Check 'the panel stops' ($code -eq 0 -and -not @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $Ports.admin).Count)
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
# a new password for Garnet, and settings that are looked at without their values
$cfg = Join-Path $Root 'config'; $secret = { ([IO.File]::ReadAllText((Join-Path $cfg 'redis.env')) -replace '^REDIS_PASSWORD=', '').Trim() }
$before = & $secret; $o = Run rotate-redis; $after = & $secret
Check 'the password of Garnet is changed' ($code -eq 0 -and $after -cmatch '^[0-9a-f]{64}$' -and $after -cne $before)
Check 'neither the old nor the new one is shown' (-not $o.Contains($before) -and -not $o.Contains($after))
$all = @('redis.env','garnet.conf','api.dev.env','api.test.env' | ForEach-Object { [IO.File]::ReadAllText((Join-Path $cfg $_)) })
Check 'every file has the new one, none the old one' (-not ($all | Where-Object { -not $_.Contains($after) -or $_.Contains($before) }) -and -not (Test-Path (Join-Path $cfg '*.new')))
$env:FESGHELI_SELFTEST_OLD = $before
Check 'Garnet refuses the old one' ((& $redis "async r=>{const u=new URL(process.env.REDIS_URL);const o=new Redis({host:u.hostname,port:+u.port,password:process.env.FESGHELI_SELFTEST_OLD,lazyConnect:true,retryStrategy:null});o.on('error',()=>{});try{await o.connect();await o.ping();return 'open'}catch(e){return 'refused'}finally{o.disconnect()}}") -eq 'refused')
Remove-Item Env:FESGHELI_SELFTEST_OLD
Check 'the data is still there, and the API works' ((& $redis "r=>r.get('fes:selftest')") -eq 'kept' -and (Http '/health/ready') -eq 200)
$o = Run settings
Check 'settings are listed by name, without any value' ($code -eq 0 -and $o -match 'REDIS_PASSWORD +set' -and $o -match 'Password +set' -and $o -match 'NESHAN_SERVICE_API_KEY +empty' -and $o -notmatch '[0-9a-f]{32}' -and $o -notmatch '://')
$pgpid = [int]([IO.File]::ReadAllLines((Join-Path $Root 'postgres\data\postmaster.pid'))[0])
if (((Get-Process -Id $pgpid).Path -replace '/', '\').StartsWith($Root, 'OrdinalIgnoreCase')) {
  Stop-Process -Id $pgpid -Force; Until { -not (Get-Process -Id $pgpid -ErrorAction SilentlyContinue) } 10 | Out-Null; Start-Sleep 2
  Run start -Only postgres | Out-Null
  Check 'committed data survives a crash of PostgreSQL' ((Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
}

# backup and restore. Older copies stand in for real ones: no command may remove them.
$bk = Join-Path $Root 'backups'
$old = @(1..16 | ForEach-Object { 'dev-20200101-0000{0:00}-000.dump.age' -f $_ }) + 'safety-20200101-000000-000.dump', 'my-own-copy.dump'
foreach ($x in $old) { [IO.File]::WriteAllText((Join-Path $bk $x), 'old'); if ($x -like 'dev-*') { foreach ($y in "$x.json", ($x -replace 'dump', 'media'), "$($x -replace 'dump', 'media').json") { [IO.File]::WriteAllText((Join-Path $bk $y), 'old') } } }   # the automatic ones are whole
Sql 'postgres' 'CREATE DATABASE fesgheli_dev_before_20200101000000' | Out-Null
function Safeties { @(Get-ChildItem $bk -File | Where-Object Name -cmatch '^safety-.*\.dump(\.age)?$').Count }
$left = { @($old | Where-Object { Test-Path -LiteralPath (Join-Path $bk $_) }).Count }
$media = Join-Path $Root 'media'; $pic = 'products\00000000-0000-4000-8000-000000000001\320.webp'; $living = Join-Path $media $pic
New-Item -ItemType Directory (Split-Path $living) | Out-Null; [IO.File]::WriteAllText($living, 'picture 1')
$note = Join-Path $media 'note.txt'; [IO.File]::WriteAllText($note, 'x'); Check 'a strange file among the pictures is named, not left out silently' ((Run backup) -match 'note\.txt' -and $code -ne 0); Remove-Item $note
foreach ($x in @(Get-ChildItem $bk -File | Where-Object Name -cmatch '^dev-(?!2020).*\.dump\.age(\.json)?$')) { Remove-Item -LiteralPath $x.FullName }   # the half pair of that attempt
Rename-Item $media 'media_lost'; $o = Run backup; Check 'a lost folder of pictures is no empty one' ($o -match 'pictures is not there' -and $code -ne 0); Rename-Item (Join-Path $Root 'media_lost') 'media'
Sql 'fesgheli_dev' "INSERT INTO media_assets (status, mime, bytes, width, height) SELECT 'READY', 'image/webp', 7, 1, 1 FROM generate_series(1, 2)" | Out-Null
$o = Run backup; Check 'a backup with fewer pictures than the database knows is none' ($o -match 'knows 2 finished' -and $code -ne 0 -and -not @(Get-ChildItem $bk -File | Where-Object Name -cmatch '^dev-(?!2020).*\.media\.age').Count)
Sql 'fesgheli_dev' "DELETE FROM media_assets WHERE bytes = 7 AND width = 1" | Out-Null
foreach ($x in @(Get-ChildItem $bk -File | Where-Object Name -cmatch '^dev-(?!2020).*\.dump\.age(\.json)?$')) { Remove-Item -LiteralPath $x.FullName }   # the half of that attempt
Run backup | Out-Null; Check 'backup' ($code -eq 0)
$dump = Get-ChildItem $bk -File | Where-Object Name -cmatch '^dev-.*\.dump\.age$' | Sort-Object Name | Select-Object -Last 1
$h = [Security.Cryptography.SHA256]::Create(); $hash = -join ($h.ComputeHash([Text.Encoding]::UTF8.GetBytes([IO.Path]::GetFullPath($Root).TrimEnd('\').ToLowerInvariant())) | Select-Object -First 8 | ForEach-Object { $_.ToString('x2') })
$lock = New-Object Threading.Mutex($false, "Global\fesgheli-$hash"); $lock.WaitOne() | Out-Null
Check 'a second command at the same time is refused' ((Run restore) -match 'is running on' -and $code -ne 0)
Check 'so is stopping the services meanwhile' ((Run stop) -match 'is running on' -and $code -ne 0); $lock.ReleaseMutex(); $lock.Dispose()
# A client that keeps coming back makes the swap of the databases fail. Development must stay usable.
$c = 'postgresql://fes_admin:' + ([IO.File]::ReadAllLines((Join-Path $Root 'config\admin.env')) | Where-Object { $_ -like 'PG_ADMIN_PASSWORD=*' }).Split('=')[1] + "@127.0.0.1:$($Ports.postgres)/fesgheli_dev"
$env:FESGHELI_SELFTEST_URL = $c
$holder = Start-Process $node -WorkingDirectory $api -ArgumentList "-e `"const pg=require('pg');const go=()=>{const c=new pg.Client(process.env.FESGHELI_SELFTEST_URL);let n=0;const again=()=>{if(!n++)setTimeout(go,5)};c.on('error',again);c.on('end',again);c.connect().catch(again)};for(let i=0;i<4;i++)go();setTimeout(()=>process.exit(),120000)`"" -WindowStyle Hidden -PassThru
Remove-Item Env:FESGHELI_SELFTEST_URL
Run stop -Only api | Out-Null; Run stop -Only worker | Out-Null
$o = Run restore -IntoDev
Check 'a swap that fails says so' ($o -match 'was NOT replaced' -and $code -ne 0)
Stop-Process -Id $holder.Id -ErrorAction SilentlyContinue
Run start -Only api | Out-Null; $a = $code; Run start -Only worker | Out-Null
Check 'and leaves development usable' ($a -eq 0 -and $code -eq 0 -and (Http '/health/ready') -eq 200)
Check 'and keeps its data and its safety copy' ((Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1' -and (Safeties) -eq 2)
Sql 'fesgheli_dev' "UPDATE store_settings SET value='2' WHERE key='selftest.marker'" | Out-Null
[IO.File]::WriteAllText($living, 'picture 2')
Run restore | Out-Null
Check 'the pictures are restored beside the living ones' ([IO.File]::ReadAllText((Join-Path $Root "media_restore_check\$pic")) -ceq 'picture 1' -and [IO.File]::ReadAllText($living) -ceq 'picture 2')
$half = Join-Path $bk 'dev-20990101-000000-000.dump.age'; [IO.File]::WriteAllText($half, 'half')
$o = Run restore; Check 'a newer backup without its pictures is passed over, aloud' ($code -eq 0 -and $o -match 'dev-20990101-000000-000\.dump\.age is newer, but'); Remove-Item $half
$alone = Join-Path $Root 'tmp\alone'; New-Item -ItemType Directory $alone | Out-Null; foreach ($x in $dump.FullName, "$($dump.FullName).json") { Copy-Item $x $alone }
$o = Run restore -File (Join-Path $alone $dump.Name) -IntoDev; Check 'a database without its pictures does not replace development' ($code -ne 0 -and $o -match 'WithoutPictures'); foreach ($x in @(Get-ChildItem $alone -File)) { Remove-Item $x.FullName }; Remove-Item $alone
$aside = Join-Path $Root 'media_before_20200101000000'; Rename-Item $media (Split-Path $aside -Leaf); New-Item -ItemType Directory $media | Out-Null
$o = Run restore; Check 'after an unfinished replacement the restored pictures are not thrown away' ($code -ne 0 -and $o -match 'was not finished' -and (Test-Path (Join-Path $Root "media_restore_check\$pic"))); Remove-Item $media; Rename-Item $aside 'media'
Run restore | Out-Null
Check 'restore into a separate database' ($code -eq 0 -and (Sql 'fesgheli_restore_check' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
Check 'that restore did not touch development' ((Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '2')
$shape = "SELECT md5(string_agg(x, '|' ORDER BY x)) FROM (SELECT conrelid::regclass || pg_get_constraintdef(oid) x FROM pg_constraint WHERE connamespace='public'::regnamespace UNION ALL SELECT indexdef FROM pg_indexes WHERE schemaname='public' UNION ALL SELECT tgrelid::regclass || pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal UNION ALL SELECT relname || relowner::regrole || coalesce(relacl, acldefault(CASE relkind WHEN 'S' THEN 's'::""char"" ELSE 'r'::""char"" END, relowner))::text FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','S')) t"
Check 'constraints, indexes, triggers, owners and grants are identical' ((Sql 'fesgheli_dev' $shape) -eq (Sql 'fesgheli_restore_check' $shape))
# encryption, key and origin of the backups
$head = [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($dump.FullName), 0, 21); $keyFile = Join-Path $Root 'keys\key.dpapi'
Check 'the backup is encrypted, and nothing readable or unfinished lies beside it' ($head -ceq 'age-encryption.org/v1' -and -not (Get-ChildItem $bk -File | Where-Object { $_.Name -like '*.part' -or ($_.Name -notin $old -and [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($_.FullName)).Contains('PGDMP')) }))
$known = @([IO.File]::ReadAllText((Join-Path $Root 'config\backup.env')), [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($keyFile))) -join ' '
Check 'the private key is readable nowhere: not in the settings, not in its own file' ($known -match 'BACKUP_RECIPIENT=age1' -and $known -notmatch 'AGE-SECRET-KEY')
$who = @((Get-Acl (Join-Path $Root 'keys')).Access | ForEach-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value } | Sort-Object -Unique)
Check 'only this user and the system may open the folders of key and backups' ($who.Count -eq 2 -and $who -contains 'S-1-5-18' -and $who -contains [Security.Principal.WindowsIdentity]::GetCurrent().User.Value -and @((Get-Acl $bk).Access | ForEach-Object { $_.IdentityReference.Value } | Sort-Object -Unique).Count -eq 2)
$x = Join-Path $Root 'tmp\changed'; New-Item -ItemType Directory $x | Out-Null; $copy = Join-Path $x $dump.Name
$b = [IO.File]::ReadAllBytes($dump.FullName); $b[400] = $b[400] -bxor 255; [IO.File]::WriteAllBytes($copy, $b); Copy-Item "$($dump.FullName).json" "$copy.json"
Check 'a damaged backup is refused' ((Run restore -File $copy) -match 'checksum' -and $code -ne 0)
$j = [IO.File]::ReadAllText("$copy.json") -replace '"sha256": "[0-9a-f]{64}"', "`"sha256`": `"$((Get-FileHash $copy -Algorithm SHA256).Hash.ToLower())`""; [IO.File]::WriteAllText("$copy.json", $j)
Check 'so is one whose description was changed to match' ((Run restore -File $copy) -match 'description was changed' -and $code -ne 0)
Check 'nor is an unsigned file taken without being asked' ((Run restore -File (Join-Path $bk 'my-own-copy.dump')) -match 'not signed' -and $code -ne 0)
Remove-Item "$copy.json"; Check 'and one without a description' ((Run restore -File $copy) -match 'no description' -and $code -ne 0); Remove-Item $copy
# The copy of the key goes outside the environment: that is what the command demands.
$out = Join-Path (Split-Path $Base) "tmp\$($Scope.Id)"; $safe = "$out-key"; New-Item -ItemType Directory $out, $safe | Out-Null
try {
  $k = Join-Path $safe 'key[1].txt'   # brackets are ordinary characters in a name
  Check 'the key is not copied next to the backups or into the repository' ((Run backup-key -File (Join-Path $bk 'k.txt')) -match 'not inside' -and $code -ne 0 -and (Run backup-key -File (Join-Path $PSScriptRoot 'k.txt')) -match 'not inside' -and $code -ne 0 -and -not (Test-Path (Join-Path $bk 'k.txt')) -and -not (Test-Path (Join-Path $PSScriptRoot 'k.txt')))
  Check 'a copy of the key on the disk of the backups needs a clear word' ((Run backup-key -File $k) -match 'physical disk' -and $code -ne 0 -and -not (Test-Path -LiteralPath $k))
  $o = Run backup-key -File $k -SameDisk; Check 'a copy of the key is written, and not shown' ($code -eq 0 -and (Test-Path -LiteralPath $k) -and $o -notmatch 'AGE-SECRET-KEY')
  $b = [IO.File]::ReadAllText($k); $o = Run backup-key -File $k -SameDisk; Check 'an existing copy is never overwritten' ($code -ne 0 -and $o -match 'exists already' -and [IO.File]::ReadAllText($k) -ceq $b)
  Check 'a backup is not copied beside the key' ((Run backup -CopyTo $safe) -match 'two disks' -and $code -ne 0 -and @(Get-ChildItem $safe -File).Count -eq 1)
  Run backup -CopyTo $out | Out-Null; $away = Get-ChildItem $out -Filter '*.dump.age'
  Check 'a backup can go to another place, with its description' ($code -eq 0 -and @($away).Count -eq 1 -and (Test-Path "$($away.FullName).json") -and @(Get-ChildItem $out -File).Count -eq 4)   # database and pictures, each with its description
  Check 'but not into the environment itself' ((Run backup -CopyTo $bk) -match 'outside' -and $code -ne 0)
  Check 'and the key is not copied beside a backup' ((Run backup-key -File (Join-Path $out 'k.txt') -SameDisk) -match 'have both' -and $code -ne 0 -and -not (Test-Path (Join-Path $out 'k.txt')))
  Rename-Item (Join-Path $Root 'config\backup.env') 'gone.env'; $o = Run setup; Check 'lost settings of the backup are made again from the key' ($code -eq 0 -and [IO.File]::ReadAllText((Join-Path $Root 'config\backup.env')) -ceq [IO.File]::ReadAllText((Join-Path $Root 'config\gone.env'))); Remove-Item (Join-Path $Root 'config\gone.env')
  Rename-Item $keyFile 'gone'   # a new PC: the file and the copy of the key are all there is
  Check 'without the key nothing can be restored' ((Run restore -File $away.FullName) -match 'not on this PC' -and $code -ne 0)
  $o = Run setup; Check 'a lost key is reported, never replaced by a new one' ($code -eq 0 -and $o -match 'not on this PC' -and -not (Test-Path $keyFile))
  Run start -Only api | Out-Null; Run start -Only worker | Out-Null
  $n = @(Get-ChildItem $bk -File).Count; $o = Run backup -Prune; Check 'without the key old backups are not removed' ($o -match 'nothing is removed' -and $code -ne 0 -and @(Get-ChildItem $bk -File).Count -eq $n)
  $o = Run backup; Check 'and a new one comes with a warning' ($code -eq 0 -and $o -match 'WARNING: the key'); $o = Run health; Check 'health says so too' ($code -ne 0 -and $o -match 'FAIL the key of the backups fits')
  # The new PC has a DATA_ENCRYPTION_KEY of its own; the copy of the key brings the right one along.
  $e = Join-Path $Root 'config\api.dev.env'; $was = [IO.File]::ReadAllText($e); [IO.File]::WriteAllText($e, ($was -replace '(?m)^DATA_ENCRYPTION_KEY=.*$', "DATA_ENCRYPTION_KEY=$('ab' * 32)"))
  Check 'a backup that needs another data key says so' ((Run restore -File $away.FullName -KeyFile $k) -match 'needs the DATA_ENCRYPTION_KEY' -and $code -eq 0)
  Run stop -Only api | Out-Null; Run stop -Only worker | Out-Null
  Run restore -File $away.FullName -KeyFile $k -IntoDev | Out-Null; $line = { ($args[0] -split "`r?`n") -clike 'DATA_ENCRYPTION_KEY=*' }
  Check 'and -IntoDev puts the right one into the settings' ($code -eq 0 -and (& $line ([IO.File]::ReadAllText($e))) -ceq (& $line $was)); [IO.File]::WriteAllText($e, $was)
  Run start -Only api | Out-Null; Run start -Only worker | Out-Null
  Run restore -File $away.FullName -KeyFile $k | Out-Null; Check 'with the copy of the key it can' ($code -eq 0 -and (Sql 'fesgheli_restore_check' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '2')
  $env:AGE = Join-Path $Root 'tools\age\age.exe'; $w = (& $node (Join-Path $PSScriptRoot '..\backup\backup.mjs') keygen | Out-String).Trim(); Remove-Item Env:AGE; [IO.File]::WriteAllText("$k.other", $w)
  Check 'with another key it cannot' ((Run restore -File $away.FullName -KeyFile "$k.other") -match 'refused' -and $code -ne 0)
  [IO.File]::WriteAllText((Join-Path $Root 'keys\key.dpapi'), 'damaged')
  Check 'a damaged key stops the backup' ((Run backup) -match 'does not fit' -and $code -ne 0)
  Run setup -KeyFile "$k.other" | Out-Null; Check 'a key that does not belong here is not taken' ($code -ne 0 -and [IO.File]::ReadAllText((Join-Path $Root 'keys\key.dpapi')) -eq 'damaged')
  # A copy that was cut off or changed: refused, nothing changed, and the private key is not in the message.
  $whole = [IO.File]::ReadAllText($k); $cut = Join-Path $safe 'cut.txt'; [IO.File]::WriteAllText($cut, $whole.Substring(0, $whole.Length - 10))
  $mac = Join-Path $safe 'mac.txt'; [IO.File]::WriteAllText($mac, ($whole -replace '("macKey":"[0-9a-f]{63})[0-9a-f]', '$1'))
  $silent = { param($o) $code -ne 0 -and $o -match 'damaged or not complete' -and $o -notmatch 'AGE-SECRET-KEY' }
  Check 'a damaged copy is refused without showing the key' ((& $silent (Run setup -KeyFile $cut)) -and (& $silent (Run setup -KeyFile $mac)) -and (& $silent (Run backup-key -File (Join-Path $safe 'n.txt') -KeyFile $cut -SameDisk)) -and -not (Test-Path (Join-Path $safe 'n.txt')))
  Run setup -KeyFile $k | Out-Null; $a = $code; Run backup | Out-Null; $b = $code; Run restore | Out-Null; Check 'a copy brings the key back' ($a -eq 0 -and $b -eq 0 -and $code -eq 0)
  $mix = [IO.File]::ReadAllText($k) | ConvertFrom-Json; $o2 = [IO.File]::ReadAllText("$k.other") | ConvertFrom-Json; $mix.identity = $o2.identity; [IO.File]::WriteAllText("$k.mixed", ($mix | ConvertTo-Json -Compress))
  $o = Run setup -KeyFile "$k.mixed"; Check 'a copy with the right name but another key inside is refused' ($code -ne 0 -and $o -match 'does not open its backups' -and $o -notmatch 'AGE-SECRET-KEY')
  Check 'another key is refused aloud while the right one is here' ((Run setup -KeyFile "$k.other") -match 'for another key' -and $code -ne 0 -and (Run health -Only infra) -and $code -eq 0)
  Remove-Item (Join-Path $Root 'keys\key.dpapi'); Rename-Item (Join-Path $Root 'config\backup.env') 'gone.env'
  Check 'nor does a new PC take a damaged copy' ((& $silent (Run setup -KeyFile $cut)) -and (& $silent (Run setup -KeyFile $mac)) -and -not (Test-Path $keyFile) -and -not (Test-Path (Join-Path $Root 'config\backup.env')))
  [IO.File]::WriteAllText($keyFile, 'of another Windows user')   # a copied profile: Windows cannot open it here
  $o = Run setup -KeyFile $k; $a = $code; $same = [IO.File]::ReadAllText((Join-Path $Root 'config\backup.env')) -ceq [IO.File]::ReadAllText((Join-Path $Root 'config\gone.env')); Remove-Item (Join-Path $Root 'config\gone.env')
  Run restore -File $away.FullName | Out-Null; Check 'a new PC goes on with the key from the copy' ($a -eq 0 -and $same -and $o -notmatch 'generated the key' -and $code -eq 0)
  Run start -Only api | Out-Null; Run start -Only worker | Out-Null
} finally { foreach ($d in $out, $safe) { foreach ($f in @(Get-ChildItem -LiteralPath $d -File)) { Remove-Item -LiteralPath $f.FullName }; Remove-Item -LiteralPath $d } }   # this run made this folder
Check 'replacing development while the API runs is refused' ((Run restore -File $dump.FullName -IntoDev) -match 'stop the API and the worker' -and $code -ne 0)
Run stop -Only api | Out-Null; Run stop -Only worker | Out-Null
Run restore -File $dump.FullName -IntoDev | Out-Null
Check 'restore into development' ($code -eq 0 -and (Sql 'fesgheli_dev' "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '1')
Check 'the pictures of that moment are back, the replaced ones are kept' ([IO.File]::ReadAllText($living) -ceq 'picture 1' -and [IO.File]::ReadAllText((Join-Path (Get-ChildItem $Root -Directory -Filter 'media_before_*' | Sort-Object Name | Select-Object -Last 1).FullName $pic)) -ceq 'picture 2')
Run start -Only api | Out-Null
Check 'the API works on the restored database' ($code -eq 0 -and (Http '/health/ready') -eq 200)
$olds = @((Sql 'postgres' "SELECT datname FROM pg_database WHERE datname LIKE 'fesgheli\_dev\_before\_%'") -split "`r?`n")
Check 'the replaced database was kept, and so was the older one' ($olds.Count -eq 3 -and $olds -contains 'fesgheli_dev_before_20200101000000')
Check 'the data that was replaced is still in it' ((Sql ($olds | Sort-Object | Select-Object -Last 1) "SELECT value FROM store_settings WHERE key='selftest.marker'") -eq '2')
Check 'backup and restore removed no older copy' ((& $left) -eq 18)
$halves = @(1..14 | ForEach-Object { Join-Path $bk ('dev-20990101-0000{0:00}-000.dump.age' -f $_) }); foreach ($x in $halves) { [IO.File]::WriteAllText($x, 'half') }
Run backup -Prune | Out-Null; $a = $code; foreach ($x in $halves) { Remove-Item $x }
$kept = { param($kind) @(Get-ChildItem $bk -File | Where-Object Name -cmatch "^dev-\d{8}-\d{6}-\d{3}\.$kind\.age$").Count }
Check 'prune keeps the newest 14 whole automatic copies, whatever failed after them' ($a -eq 0 -and (& $kept 'dump') -eq 14 -and (& $kept 'media') -eq 14)
Check 'and never a safety copy or a file with another name' ((Test-Path (Join-Path $bk 'safety-20200101-000000-000.dump')) -and (Test-Path (Join-Path $bk 'my-own-copy.dump')) -and (Safeties) -eq 4)

# tests that were started without this script hold a lock in the test database
$env:FESGHELI_SELFTEST_ENV = Join-Path $Root 'config\api.test.env'; $flag = Join-Path $Root 'tmp\locked'; $env:FESGHELI_SELFTEST_FLAG = $flag
$other = Start-Process $node -WorkingDirectory $api -ArgumentList "--env-file=$($env:FESGHELI_SELFTEST_ENV) -e `"const c=new(require('pg').Client)(process.env.DATABASE_URL);c.connect().then(()=>c.query('SELECT pg_advisory_lock(hashtext(\u0027fesgheli-test-run\u0027))')).then(()=>require('fs').writeFileSync(process.env.FESGHELI_SELFTEST_FLAG,'1'));setTimeout(()=>process.exit(),120000)`"" -WindowStyle Hidden -PassThru
$held = Until { Test-Path $flag } 15
Check 'the test database is not reset under a running test' ($held -and (Run reset-test-db) -match 'another test run' -and $code -ne 0 -and -not $other.HasExited)
Check 'nor is its server restarted by setup or stop' ((Run setup) -match 'another test run' -and $code -ne 0 -and (Run stop) -match 'another test run' -and $code -ne 0 -and -not $other.HasExited)
Stop-Process -Id $other.Id -ErrorAction SilentlyContinue
Run reset-test-db | Out-Null; Check 'and is reset once that test has ended' ($code -eq 0)

# process ownership
Run stop -Only api | Out-Null
$stranger = Start-Process $node -ArgumentList "-e `"require('net').createServer().listen($($Ports.api),'127.0.0.1');setTimeout(()=>process.exit(),60000)`"" -WindowStyle Hidden -PassThru
Until { [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $Ports.api } 10 | Out-Null
Check 'a port used by another program: refused' ((Run start -Only api) -match 'not ours' -and $code -ne 0)
[IO.File]::WriteAllText((Join-Path $Root 'logs\api.pid'), "$($stranger.Id)")
Run stop -Only api | Out-Null
Check 'a stale pid file never stops another program' (-not $stranger.HasExited)
Stop-Process -Id $stranger.Id; Remove-Item (Join-Path $Root 'logs\api.pid') -ErrorAction SilentlyContinue

}
if ($FailOnPurpose) { Check 'failure on purpose' $false }
$finished = $true
} catch { $bad++; Write-Host "FAIL stopped: $($_.Exception.Message)"; Write-Host $_.ScriptStackTrace }
finally {
  # Only this run's own services and folder. A failed run keeps its folder: logs, database and backups are the evidence.
  $env:FESGHELI_DEV_ROOT = $Root
  Run stop | Out-Null; if ($code) { $bad++; Write-Host 'FAIL some services of this run did not stop' }
  Check 'development backups, settings and services are unchanged' ((DevState) -ceq $devBefore)
  Check 'other PostgreSQL servers on this PC were not affected' ((Others) -eq $others)
  $env:FESGHELI_DEV_ROOT = $Dev
  if ($finished -and -not $bad) { Remove-RunScope $Base $Scope.Id; Write-Host 'environment removed' }
  else { Write-Host "evidence kept in $Root. When done: test-environment.ps1 -Remove $($Scope.Id)" }
  Complete-Turn
}
Write-Host "$bad failed"; if ($bad) { exit 1 }; exit 0
