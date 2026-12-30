# Fesgheli local development environment for Windows. No admin rights, no services, no PATH changes.
# Usage: fesgheli.ps1 <setup|start|stop|restart|status|health|backup|restore|backup-key|settings|rotate-redis|owner|test|reset-test-db> [options]
# Runtime lives in D:\fesgheli-dev (override: FESGHELI_DEV_ROOT). This file is ASCII only: Windows PowerShell 5.1.
#
# Safety rule: a process is touched only if its executable AND command line prove that it belongs to Fesgheli.
# Nothing here ever stops processes by name.
param(
  [Parameter(Position = 0)][ValidateSet('setup','start','stop','restart','status','health','backup','restore','backup-key','settings','rotate-redis','owner','test','reset-test-db')][string]$Command = 'status',
  [ValidateSet('all','infra','postgres','redis','api','worker','storefront','admin')][string]$Only = 'all',
  [string]$File,          # restore: backup to use (default: newest). backup-key: where to write the copy of the key
  [string]$KeyFile,       # restore: use this copy of the key, for example on a new PC
  [string]$CopyTo,        # backup: also copy it to this folder, such as a USB disk
  [switch]$SameDisk,      # backup-key: write the copy although it is on the disk that holds the backups. It is then lost together with them
  [switch]$Unsigned,      # restore: accept a file from before the encryption, .dump with .sha256. Anyone can make such a file
  [switch]$IntoDev,       # restore: replace the development database (a safety backup is taken first)
  [switch]$WithoutPictures, # restore -IntoDev: also when no pictures lie beside the backup. Those that only newer goods use are then deleted a day later
  [switch]$Reset,         # owner: the owner lost the password (or the phone and the codes). Everything open is signed out
  [switch]$Frontend,      # test: also run the suites of the storefront and the panel
  [switch]$Prune          # backup: afterwards remove automatic backups beyond the newest 14. Nothing is removed without it
)
$ErrorActionPreference = 'Stop'
$Root = if ($env:FESGHELI_DEV_ROOT) { $env:FESGHELI_DEV_ROOT } else { 'D:\fesgheli-dev' }
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Api = Join-Path $Repo 'apps\api'; $Front = Join-Path $Repo 'front'; $Admin = Join-Path $Repo 'apps\admin'
$Age = Join-Path $Root 'tools\age\age.exe'; $BackupTool = Join-Path $Repo 'infra\backup\backup.mjs'
$Cfg = Join-Path $Root 'config'; $PgBin = Join-Path $Root 'postgres\bin'; $PgData = Join-Path $Root 'postgres\data'
$RedisExe = Join-Path $Root 'redis\bin\GarnetServer.exe'
$Media = Join-Path $Root 'media'   # pictures of the goods (ADR 0011)
$PortsFile = Join-Path $Cfg 'ports.json'
$Ports = if (Test-Path $PortsFile) { Get-Content $PortsFile -Raw | ConvertFrom-Json } else { [pscustomobject]@{ postgres = 5434; redis = 6381; api = 3100; admin = 3101; storefront = 3102 } }
$env:TMP = Join-Path $Root 'tmp'; $env:TEMP = $env:TMP; $env:npm_config_cache = Join-Path $Root 'cache\npm'
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Say($m) { Write-Host $m }
function Die($m) { Write-Host "ERROR: $m" -ForegroundColor Red; exit 1 }
# One name per environment, from its folder.
function Get-RootId { $h = [Security.Cryptography.SHA256]::Create(); try { -join ($h.ComputeHash([Text.Encoding]::UTF8.GetBytes([IO.Path]::GetFullPath($Root).TrimEnd('\').ToLowerInvariant())) | Select-Object -First 8 | ForEach-Object { $_.ToString('x2') }) } finally { $h.Dispose() } }
# One command at a time changes one environment, in every Windows session. The lock disappears with the process, also after a crash.
function Enter-Lock {
  $n = Get-RootId
  $script:Lock = New-Object Threading.Mutex($false, "Global\fesgheli-$n")
  try { $mine = $script:Lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $mine = $true }
  if (-not $mine) { Die "another command (setup, start, stop, backup, restore or test) is running on $Root. Nothing was changed." }
}
function New-Secret { $b = New-Object byte[] 32; $r = [Security.Cryptography.RandomNumberGenerator]::Create(); $r.GetBytes($b); $r.Dispose(); -join ($b | ForEach-Object { $_.ToString('x2') }) }
function Read-EnvFile($name) {
  $p = Join-Path $Cfg $name; if (-not (Test-Path $p)) { Die "missing $p. Run setup first." }
  $h = @{}; foreach ($l in [IO.File]::ReadAllLines($p)) { if ($l -match '^([A-Z0-9_]+)=(.*)$') { $h[$Matches[1]] = $Matches[2] } }; $h
}
function Write-NewFile($path, $text) {   # never replaces a file, whatever its name looks like
  if (Test-Path -LiteralPath $path) { return $false }
  $b = $Utf8.GetBytes($text); $s = New-Object IO.FileStream($path, [IO.FileMode]::CreateNew); try { $s.Write($b, 0, $b.Length); $s.Flush($true) } finally { $s.Dispose() }; $true
}

function Write-Swapped($path, $text) {   # the file is swapped, never half written; it keeps its access rights
  $b = $Utf8.GetBytes($text); $s = New-Object IO.FileStream("$path.new", [IO.FileMode]::Create); try { $s.Write($b, 0, $b.Length); $s.Flush($true) } finally { $s.Dispose() }
  if (Test-Path -LiteralPath $path) { [IO.File]::Replace("$path.new", $path, [NullString]::Value) } else { [IO.File]::Move("$path.new", $path) }
}

# Runs a native program, waits for it (not for its children) and returns its exit code. Output goes to a log.
function Invoke-Native([string]$exe, [string[]]$argv, [hashtable]$vars = @{}, [string]$cwd = $Root, [string]$stdin = $null, [switch]$Capture) {
  $i = New-Object Diagnostics.ProcessStartInfo
  $i.FileName = $exe; $i.Arguments = ($argv | ForEach-Object { if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ } }) -join ' '
  $i.WorkingDirectory = $cwd; $i.UseShellExecute = $false; $i.CreateNoWindow = $true
  $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = [bool]$Capture; $i.RedirectStandardError = [bool]$Capture
  foreach ($k in $vars.Keys) { $i.EnvironmentVariables[$k] = [string]$vars[$k] }
  $p = [Diagnostics.Process]::Start($i)
  $o = $null; $e = $null
  if ($Capture) { $o = $p.StandardOutput.ReadToEndAsync(); $e = $p.StandardError.ReadToEndAsync() }
  if ($stdin) { $p.StandardInput.Write($stdin) }; $p.StandardInput.Close()
  $p.WaitForExit()
  [pscustomobject]@{ Code = $p.ExitCode; Out = $(if ($o) { $o.Result }); Err = $(if ($e) { $e.Result }) }
}
function Invoke-Sql([string]$db, [string]$sql, [switch]$AllowFail) {
  $a = Read-EnvFile 'admin.env'
  $r = Invoke-Native (Join-Path $PgBin 'psql.exe') @('-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',$Ports.postgres,'-U','fes_admin','-d',$db) @{ PGPASSWORD = $a.PG_ADMIN_PASSWORD; PGCLIENTENCODING = 'UTF8' } $Root $sql -Capture
  if ($r.Code -ne 0 -and -not $AllowFail) { Die "SQL failed on ${db}: $($r.Err)" }   # psql reports the error text, not the statement
  if ($r.Out) { $r.Out.Trim() } else { '' }
}

# ---- process ownership ----
function Get-Owned([int]$id, [string]$exeUnder, [string]$cmdContains) {
  if ($id -le 0) { return $null }
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
  if (-not $p -or -not $p.ExecutablePath) { return $null }
  $exe = $p.ExecutablePath -replace '/', '\'; $cmd = ([string]$p.CommandLine) -replace '/', '\'
  if (-not $exe.StartsWith($exeUnder, 'OrdinalIgnoreCase')) { return $null }
  if ($cmd.IndexOf($cmdContains, [StringComparison]::OrdinalIgnoreCase) -lt 0) { return $null }
  $p
}
function Read-Pid($path) { if (Test-Path $path) { $n = 0; if ([int]::TryParse(([IO.File]::ReadAllLines($path) | Select-Object -First 1), [ref]$n)) { return $n } }; 0 }
$NodeExe = (Get-Command node.exe).Source
$PidOf = @{ redis = (Join-Path $Root 'redis\garnet.pid'); api = (Join-Path $Root 'logs\api.pid'); worker = (Join-Path $Root 'logs\worker.pid'); storefront = (Join-Path $Root 'logs\storefront.pid'); admin = (Join-Path $Root 'logs\admin.pid') }
$ViteJs = Join-Path $Front 'node_modules\vite\bin\vite.js'; $AdminVite = Join-Path $Admin 'node_modules\vite\bin\vite.js'; $ApiJs = Join-Path $Api 'dist\main.js'; $WorkerJs = Join-Path $Api 'dist\worker.js'
function Get-Svc($n) {
  switch ($n) {
    'postgres'   { Get-Owned (Read-Pid (Join-Path $PgData 'postmaster.pid')) $PgBin $PgData }
    'redis'      { Get-Owned (Read-Pid $PidOf.redis) (Join-Path $Root 'redis\bin') (Join-Path $Cfg 'garnet.conf') }
    'api'        { Get-Owned (Read-Pid $PidOf.api) $NodeExe "$Cfg\api.dev.env`" `"$ApiJs" }   # the settings file tells two environments of one repository apart
    'worker'     { Get-Owned (Read-Pid $PidOf.worker) $NodeExe "$Cfg\api.dev.env`" `"$WorkerJs" }
    'storefront' { Get-Owned (Read-Pid $PidOf.storefront) $NodeExe "$ViteJs`" --host 127.0.0.1 --port $($Ports.storefront) " }
    'admin'      { Get-Owned (Read-Pid $PidOf.admin) $NodeExe "$AdminVite`" preview --port $($Ports.admin) " }
  }
}
# Get-NetTCPConnection takes about 3 s per call, so it is used only to name the owner of a taken port.
function Get-Addresses([int]$port) { @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $port | ForEach-Object { $_.Address.ToString() } | Sort-Object -Unique) }
function Get-PortOwner([int]$port) { (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess }
function Assert-PortFree($n) {
  if (Get-Addresses $Ports.$n) { Die "port $($Ports.$n) for $n is used by process $(Get-PortOwner $Ports.$n), which is not ours. It was left alone. Pick a free port in $PortsFile and run setup again." }
}
# The name $test would be hidden by the one of Wait-Until. "Ended by itself" is a fault of the program, "still starting" one of a busy computer. The message says which.
function Wait-Ready($p, [scriptblock]$ready, [int]$seconds, [string]$what, [string]$log) {
  if ((Wait-Until { $p.HasExited -or (& $ready) } $seconds) -and -not $p.HasExited) { return }
  if ($p.HasExited) { Die "$what ended by itself. See $log" }
  $load = try { (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average } catch { '?' }
  Die "$what is still starting after $seconds s (processor $load % busy). See $log"
}
function Wait-Until([scriptblock]$test, [int]$seconds) { $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt $seconds) { if (& $test) { return $true }; Start-Sleep -Milliseconds 200 }; $false }
# Started through the shell, so the service inherits no handles: otherwise "start | more" would wait for ever.
function Start-Detached([string]$exe, [string]$argv, [string]$cwd, [hashtable]$vars, [string]$log) {
  $old = @{}; foreach ($k in $vars.Keys) { $old[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $vars[$k]) }
  try { $c = Start-Process -FilePath $env:ComSpec -ArgumentList "/d /s /c `"`"$exe`" $argv > `"$log.out.log`" 2> `"$log.err.log`"`"" -WorkingDirectory $cwd -WindowStyle Hidden -PassThru }
  finally { foreach ($k in $old.Keys) { [Environment]::SetEnvironmentVariable($k, $old[$k]) } }
  $w = [Diagnostics.Stopwatch]::StartNew()
  while ($w.Elapsed.TotalSeconds -lt 10) {
    $child = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($c.Id)" | Where-Object { $_.ExecutablePath -eq $exe } | Select-Object -First 1
    if ($child) { return Get-Process -Id $child.ProcessId }
    if ($c.HasExited) { break }; Start-Sleep -Milliseconds 100
  }
  Die "$exe ended at once. See $log.err.log"
}
# ---- Redis protocol, just enough for PING/SHUTDOWN without a client program ----
function Invoke-Redis([string[]]$cmd, [string]$db = '0', [string]$pw = (Read-EnvFile 'redis.env').REDIS_PASSWORD) {
  $c = New-Object Net.Sockets.TcpClient
  try {
    $c.Connect('127.0.0.1', $Ports.redis); $s = $c.GetStream(); $s.ReadTimeout = 5000
    $enc = { param($a) "*$($a.Count)`r`n" + (($a | ForEach-Object { "`$$($_.Length)`r`n$_`r`n" }) -join '') }
    $rd = New-Object IO.StreamReader($s)
    foreach ($x in @(@('AUTH', $pw), @('SELECT', $db), $cmd)) { $b = [Text.Encoding]::ASCII.GetBytes((& $enc $x)); $s.Write($b, 0, $b.Length); $line = $rd.ReadLine(); if ($line -like '-*') { return $line } }
    $line
  } catch { "-ERR $($_.Exception.Message)" } finally { $c.Close() }
}

# ---- setup ----
# redis.env holds the password; every other file that needs it is written from there.
function Sync-RedisPassword {
  $r = (Read-EnvFile 'redis.env').REDIS_PASSWORD
  $data = (Join-Path $Root 'redis\data'); $j = @{ Address = '127.0.0.1'; Port = [int]$Ports.redis; AuthenticationMode = 'Password'; Password = $r
    LogMemorySize = '128m'; PageSize = '4m'; IndexMemorySize = '16m'; LuaScriptTimeoutMs = 2000; AofMemorySize = '64m'; AofPageSize = '8m'; BufferPoolMemoryBudget = '64m'; NetworkBufferMemoryBudget = '64m'
    EnableAOF = $true; CommitFrequencyMs = 0; Recover = $true; AofSizeLimit = '256m'; CheckpointDir = "$data\checkpoints"
    EnableLua = $true; LuaTransactionMode = $true; FileLogger = (Join-Path $Root 'redis\logs\garnet.log'); DisableConsoleLogger = $true }
  Write-Swapped (Join-Path $Cfg 'garnet.conf') ($j | ConvertTo-Json)
  foreach ($w in 'dev','test') {
    $p = Join-Path $Cfg "api.$w.env"; if (-not (Test-Path $p)) { continue }
    $t = [IO.File]::ReadAllText($p); $n = $t -replace '(?m)^(REDIS_URL=redis://:)[^@\r\n]*@', "`${1}$r@"
    if ($n -cne $t) { Write-Swapped $p $n }
  }
}
# A new password for Garnet. Its data stays; customers and staff stay signed in. If this is interrupted, run it again.
function Do-RotateRedis {
  Assert-NoTestRun
  $was = @('api','worker' | Where-Object { Get-Svc $_ })
  if (-not (Get-Svc 'redis')) { Sync-RedisPassword; Start-Svc 'redis' }
  $old = (Read-EnvFile 'redis.env').REDIS_PASSWORD; $mark = "fes:rotation:$([guid]::NewGuid().ToString('N'))"
  foreach ($db in '0','1') { if ((Invoke-Redis @('SET', $mark, '1', 'EX', '900') $db) -ne '+OK') { Die 'Garnet does not accept the present password. Nothing was changed.' } }
  foreach ($n in 'worker','api','redis') { Stop-Svc $n }
  Write-Swapped (Join-Path $Cfg 'redis.env') "REDIS_PASSWORD=$(New-Secret)`n"
  Sync-RedisPassword
  Start-Svc 'redis'
  foreach ($n in $was) { Start-Svc $n }
  if ((Invoke-Redis @('PING') '0' $old) -notmatch '^-(WRONGPASS|NOAUTH|ERR.*(password|auth))') { Die 'the old password was not refused' }
  foreach ($db in '0','1') { if ((Invoke-Redis @('EXISTS', $mark) $db) -ne ':1') { Die "data of Garnet database $db did not survive" }; Invoke-Redis @('DEL', $mark) $db | Out-Null }
  Say 'the password of Garnet was changed: the old one is refused, the data is still there'
}
# The only way to look at the settings: names, never values. A value may be secret in a file of any format.
function Do-Settings {
  foreach ($f in Get-ChildItem -LiteralPath $Cfg -File | Where-Object { $_.Extension -in '.env', '.conf' }) {
    Say $f.Name
    if ($f.Extension -eq '.env') { $h = Read-EnvFile $f.Name } else { $h = @{}; ([IO.File]::ReadAllText($f.FullName) | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $h[$_.Name] = "$($_.Value)" } }
    foreach ($k in $h.Keys | Sort-Object) { Say ('  {0,-28}{1}' -f $k, $(if ($h[$k]) { 'set' } else { 'empty' })) }
  }
}

function Set-PrivateAcl($dir) {   # the folder keeps two entries, and everything inside inherits them
  $a = New-Object Security.AccessControl.DirectorySecurity; $a.SetAccessRuleProtection($true, $false)
  foreach ($who in [Security.Principal.WindowsIdentity]::GetCurrent().User, (New-Object Security.Principal.SecurityIdentifier 'S-1-5-18')) { $a.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($who, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'))) }
  [IO.Directory]::SetAccessControl($dir, $a)
  if (Get-ChildItem $dir -Force) { & icacls.exe "$dir\*" /reset /T /Q | Out-Null; if ($LASTEXITCODE) { Die "cannot protect the files in $dir" } }
}
function Grant-Db($db, $prefix) {
  Invoke-Sql 'postgres' "REVOKE ALL ON DATABASE $db FROM PUBLIC; GRANT CONNECT ON DATABASE $db TO ${prefix}_app, ${prefix}_migrator; ALTER DATABASE $db SET timezone='UTC';" | Out-Null
  if ($prefix -eq 'fesgheli_dev') { Invoke-Sql 'postgres' "GRANT CONNECT ON DATABASE $db TO fesgheli_backup;" | Out-Null }
}
function New-Db($db, $prefix) {
  Invoke-Sql 'postgres' "CREATE DATABASE $db TEMPLATE template0;" | Out-Null
  Grant-Db $db $prefix
  Invoke-Sql $db "REVOKE ALL ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO ${prefix}_migrator; GRANT USAGE ON SCHEMA public TO fesgheli_runtime;" | Out-Null
  Add-JobSchema $db $prefix
}
# Queue tables live in their own schema. Created here, so the migration role needs no right on the database.
function Add-JobSchema($db, $prefix) { Invoke-Sql $db "SET client_min_messages=warning; CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION ${prefix}_migrator;" | Out-Null }
# Environments share the build folder, so only one builds at a time, and an unchanged source is not built again under a running API.
function Build-Api {
  $m = New-Object Threading.Mutex($false, 'Global\fesgheli-build')
  try { $m.WaitOne() | Out-Null } catch [Threading.AbandonedMutexException] { }
  try {
    $stamp = Join-Path $Api 'dist\.built-from'; $now = "$((@(Get-ChildItem (Join-Path $Api 'src'), (Join-Path $Api 'prisma') -Recurse -File | Where-Object FullName -notmatch '\\src\\generated\\') + @(Get-Item (Join-Path $Api 'package-lock.json'), (Join-Path $Api 'tsconfig*.json')) | Sort-Object FullName | ForEach-Object { "$($_.FullName)=$((Get-FileHash $_.FullName).Hash)" }) -join "`n")"
    $built = { if (Test-Path $ApiJs) { "$now`n$((Get-Item $ApiJs).LastWriteTimeUtc.Ticks)" } }
    if ((Test-Path $stamp) -and [IO.File]::ReadAllText($stamp) -eq (& $built)) { return }
    & npm.cmd --prefix $Api run -s build | Out-Null; if ($LASTEXITCODE) { Die 'the API build failed. Run: npm --prefix apps/api ci, then npm --prefix apps/api run build' }
    [IO.File]::WriteAllText($stamp, (& $built), $Utf8)
  } finally { $m.ReleaseMutex(); $m.Dispose() }
}
function Invoke-Migrate($which) {
  $m = Read-EnvFile "migrate.$which.env"
  $r = Invoke-Native $NodeExe @((Join-Path $Api 'node_modules\prisma\build\index.js'),'migrate','deploy') @{ MIGRATE_DATABASE_URL = $m.MIGRATE_DATABASE_URL; CHECKPOINT_DISABLE = '1' } $Api -Capture
  if ($r.Code -ne 0) { Die "migration failed on ${which}:`n$($r.Out)`n$($r.Err)" }
  $r = Invoke-Native $NodeExe @((Join-Path $Api 'dist\jobs\install-cli.js')) @{ MIGRATE_DATABASE_URL = $m.MIGRATE_DATABASE_URL } $Api -Capture
  if ($r.Code -ne 0) { Die "queue setup failed on ${which}: $($r.Err)" }
  Say "migrations applied: $which"
}
# Adds settings that a newer version needs. Values that exist stay as they are; secrets are not printed.
function Update-ApiEnv($w) {
  $path = Join-Path $Cfg "api.$w.env"; if (-not (Test-Path $path)) { return }
  $have = Read-EnvFile "api.$w.env"; $shop = "http://localhost:$($Ports.storefront),http://127.0.0.1:$($Ports.storefront)"
  $lines = [Collections.Generic.List[string]][IO.File]::ReadAllLines($path)
  if (-not $have.ADMIN_ORIGINS) {
    for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i] -like 'CORS_ORIGINS=*') { $lines[$i] = "CORS_ORIGINS=$shop" } }
    $lines.Add("ADMIN_ORIGINS=http://localhost:$($Ports.admin),http://127.0.0.1:$($Ports.admin)")
  }
  foreach ($k in 'AUTH_SECRET','DATA_ENCRYPTION_KEY') { if (-not $have.$k) { $lines.Add("$k=$(New-Secret)") } }
  if (-not $have.SMS_PROVIDER) { $lines.Add('SMS_PROVIDER=sandbox'); if ($w -eq 'dev') { $lines.Add("SMS_SANDBOX_FILE=$(Join-Path $Cfg 'sms-sandbox.log')") } }
  if (-not $have.PAYMENT_PROVIDER) { $lines.Add('PAYMENT_PROVIDER=sandbox') }   # the test gateway; production refuses it
  # Here the pictures come from the API too, and all browsers of this PC are one address: 120 a minute would be eight pages.
  if ($w -eq 'dev' -and -not $have.RATE_LIMIT_PER_MINUTE) { $lines.Add('RATE_LIMIT_PER_MINUTE=1200') }
  if ($w -eq 'dev' -and -not $have.MEDIA_ROOT) { $lines.Add("MEDIA_ROOT=$Media") }   # tests make a folder of their own
  [IO.File]::WriteAllText($path, (($lines | Where-Object { $_ }) -join "`n") + "`n", $Utf8)
}

# The lock of test/helpers/one-run.ts: tests started without this script are not cut off either. A server that is down or broken has none.
function Assert-NoTestRun {
  if ((Get-Svc 'postgres') -and [int]("0" + (Invoke-Sql 'postgres' "SELECT count(*) FROM pg_locks l JOIN pg_database d ON d.oid=l.database WHERE l.locktype='advisory' AND l.granted AND d.datname='fesgheli_test' AND l.objid::bigint=(hashtext('fesgheli-test-run')::bigint & 4294967295)" -AllowFail))) { Die 'another test run is using the test database. Nothing was changed.' }
}
function Do-Setup {
  Assert-NoTestRun
  foreach ($d in 'postgres\data','postgres\logs','redis\data','redis\logs','backups','scripts','logs','downloads','config','tmp','cache\npm','media') { New-Item -ItemType Directory -Force (Join-Path $Root $d) | Out-Null }
  foreach ($f in (Join-Path $PgBin 'postgres.exe'), $RedisExe, (Join-Path $Root 'redis\dotnet\dotnet.exe'), $Age) { if (-not (Test-Path $f)) { Die "missing $f. See docs/LOCAL_DEVELOPMENT.md for the verified downloads." } }
  Set-PrivateAcl $Cfg; Set-PrivateAcl (Join-Path $Root 'backups')
  Set-PrivateAcl (Join-Path $Root 'tools')   # age is given the private key, so nobody else may replace it
  Write-NewFile $PortsFile ($Ports | ConvertTo-Json) | Out-Null
  foreach ($n in 'postgres','redis') { if (-not (Get-Svc $n)) { Assert-PortFree $n } }

  # Secrets are generated once and never printed.
  $r = New-Secret
  if (Write-NewFile (Join-Path $Cfg 'redis.env') "REDIS_PASSWORD=$r`n") { Say 'generated redis password' }
  $r = (Read-EnvFile 'redis.env').REDIS_PASSWORD
  Write-NewFile (Join-Path $Cfg 'admin.env') "PG_ADMIN_PASSWORD=$(New-Secret)`nPG_BACKUP_PASSWORD=$(New-Secret)`n" | Out-Null
  # Keys of the map service: filled in by hand. The first one stays on this PC, the second one is public in the browser.
  Write-NewFile (Join-Path $Cfg 'map.env') "NESHAN_SERVICE_API_KEY=`nVITE_NESHAN_MAP_KEY=`n" | Out-Null
  $i = 0
  foreach ($w in 'dev','test') {
    $h = "127.0.0.1:$($Ports.postgres)/fesgheli_$w"
    Write-NewFile (Join-Path $Cfg "migrate.$w.env") "MIGRATE_DATABASE_URL=postgresql://fesgheli_${w}_migrator:$(New-Secret)@$h`n" | Out-Null
    $nodeEnv = if ($w -eq 'dev') { 'development' } else { 'test' }
    Write-NewFile (Join-Path $Cfg "api.$w.env") ("NODE_ENV=$nodeEnv`nHOST=127.0.0.1`nPORT=$($Ports.api)`nLOG_LEVEL=info`nDATABASE_URL=postgresql://fesgheli_${w}_app:$(New-Secret)@$h`nREDIS_URL=redis://:$r@127.0.0.1:$($Ports.redis)/$i`nREDIS_KEY_PREFIX=fes:${w}:`nCORS_ORIGINS=http://localhost:$($Ports.storefront),http://127.0.0.1:$($Ports.storefront)`nSWAGGER_ENABLED=true`n") | Out-Null
    $i++; Update-ApiEnv $w
  }
  $adm = Read-EnvFile 'admin.env'
  Initialize-BackupKey

  if (-not (Test-Path (Join-Path $PgData 'PG_VERSION'))) {
    $pw = Join-Path $Cfg 'initdb.tmp'; [IO.File]::WriteAllText($pw, $adm.PG_ADMIN_PASSWORD, $Utf8)
    try { $x = Invoke-Native (Join-Path $PgBin 'initdb.exe') @('-D',$PgData,'-U','fes_admin','-A','scram-sha-256',"--pwfile=$pw",'-E','UTF8','--locale-provider=builtin','--locale=C','--builtin-locale=C.UTF-8','--data-checksums') @{} $Root -Capture } finally { Remove-Item $pw -Force }
    if ($x.Code) { Die "initdb failed: $($x.Err)" }
    [IO.File]::AppendAllText((Join-Path $PgData 'postgresql.conf'), "`ninclude 'fesgheli.conf'`n", $Utf8)
    Say 'created PostgreSQL cluster'
  }
  $logs = (Join-Path $Root 'postgres\logs') -replace '\\', '/'
  [IO.File]::WriteAllText((Join-Path $PgData 'fesgheli.conf'), @"
# written by infra/windows/fesgheli.ps1
listen_addresses = '127.0.0.1'
port = $($Ports.postgres)
max_connections = 100   # as in CI: four test workers beside a running API need more than 60
shared_buffers = 128MB
password_encryption = 'scram-sha-256'
timezone = 'UTC'
log_timezone = 'UTC'
logging_collector = on
log_directory = '$logs'
log_filename = 'postgres-%a.log'
log_truncate_on_rotation = on
log_rotation_age = 1d
log_statement = 'none'
log_parameter_max_length_on_error = 0
log_min_error_statement = panic
log_error_verbosity = terse
log_connections = off
"@, $Utf8)
  [IO.File]::WriteAllText((Join-Path $PgData 'pg_hba.conf'), @'
# written by infra/windows/fesgheli.ps1: each role reaches only its own database
host all              fes_admin                                        127.0.0.1/32 scram-sha-256
host fesgheli_dev     fesgheli_dev_app,fesgheli_dev_migrator,fesgheli_backup 127.0.0.1/32 scram-sha-256
host fesgheli_test    fesgheli_test_app,fesgheli_test_migrator         127.0.0.1/32 scram-sha-256
host all              all                                              0.0.0.0/0    reject
host all              all                                              ::/0         reject
'@, $Utf8)
  Sync-RedisPassword

  if (Get-Svc 'postgres') { Stop-Svc 'postgres' }
  Start-Svc 'postgres'
  $have = (Invoke-Sql 'postgres' 'SELECT rolname FROM pg_roles') -split "`r?`n"
  if ($have -notcontains 'fesgheli_runtime') { Invoke-Sql 'postgres' 'CREATE ROLE fesgheli_runtime NOLOGIN;' | Out-Null }
  $pwOf = { param($u) if ($u -match '://[^:]+:([^@]+)@') { $Matches[1] } }
  foreach ($w in 'dev','test') {
    foreach ($k in @(@("fesgheli_${w}_migrator", (& $pwOf (Read-EnvFile "migrate.$w.env").MIGRATE_DATABASE_URL)), @("fesgheli_${w}_app", (& $pwOf (Read-EnvFile "api.$w.env").DATABASE_URL)))) {
      $verb = if ($have -contains $k[0]) { 'ALTER' } else { 'CREATE' }
      Invoke-Sql 'postgres' "$verb ROLE $($k[0]) LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '$($k[1])';" | Out-Null
    }
    Invoke-Sql 'postgres' "GRANT fesgheli_runtime TO fesgheli_${w}_app; ALTER ROLE fesgheli_${w}_app SET statement_timeout='10s'; ALTER ROLE fesgheli_${w}_app SET idle_in_transaction_session_timeout='15s';" | Out-Null
  }
  $verb = if ($have -contains 'fesgheli_backup') { 'ALTER' } else { 'CREATE' }
  Invoke-Sql 'postgres' "$verb ROLE fesgheli_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 2 PASSWORD '$($adm.PG_BACKUP_PASSWORD)'; GRANT pg_read_all_data TO fesgheli_backup; REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;" | Out-Null
  $dbs = (Invoke-Sql 'postgres' 'SELECT datname FROM pg_database') -split "`r?`n"
  foreach ($w in 'dev','test') { if ($dbs -notcontains "fesgheli_$w") { New-Db "fesgheli_$w" "fesgheli_$w"; Say "created database fesgheli_$w" } else { Grant-Db "fesgheli_$w" "fesgheli_$w"; Add-JobSchema "fesgheli_$w" "fesgheli_$w" } }

  foreach ($n in 'setup','start','stop','restart','status','health','backup','restore','backup-key','settings','rotate-redis','owner','test') {
    [IO.File]::WriteAllText((Join-Path $Root "scripts\$n.cmd"), "@echo off`r`nrem generated by fesgheli.ps1 setup`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\fesgheli.ps1`" $n %*`r`n", $Utf8)
  }
  [IO.File]::WriteAllText((Join-Path $Root 'scripts\owner-reset.cmd'), "@echo off`r`nrem generated by fesgheli.ps1 setup`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\fesgheli.ps1`" owner -Reset %*`r`n", $Utf8)
  Start-Svc 'redis'
  Build-Api; Invoke-Migrate 'dev'; Reset-TestDb
  Say 'setup finished'
}

# ---- start / stop ----
function Start-Svc($n) {
  if (Get-Svc $n) { Say "$n already running"; return }
  if ($Ports.$n) { Assert-PortFree $n }
  switch ($n) {
    'postgres' {
      $p = Start-Process -FilePath (Join-Path $PgBin 'pg_ctl.exe') -ArgumentList "start -w -t 40 -D `"$PgData`" -l `"$Root\postgres\logs\startup.log`"" -WindowStyle Hidden -PassThru
      if (-not $p.WaitForExit(60000)) { Die 'pg_ctl did not return' }
      if (-not (Wait-Until { Get-Svc 'postgres' } 5)) { Die "PostgreSQL did not start. See $Root\postgres\logs" }
    }
    'redis' {
      $p = Start-Detached $RedisExe "--config-import-path `"$Cfg\garnet.conf`"" (Join-Path $Root 'redis\bin') @{ DOTNET_ROOT = (Join-Path $Root 'redis\dotnet'); DOTNET_CLI_TELEMETRY_OPTOUT = '1' } "$Root\redis\logs\stdio"
      [IO.File]::WriteAllText($PidOf.redis, "$($p.Id)", $Utf8)
      Wait-Ready $p { (Invoke-Redis @('PING')) -eq '+PONG' } 25 'Garnet' "$Root\redis\logs"
      # Garnet 2.2.15 splits a database other than 0 when several connections are the first to open it: each sees only its own keys (ADR 0003).
      # Database 1 (tests) is therefore opened once, by one connection, before anyone else can.
      if ((Invoke-Redis @('SET', 'fes:opened', '1', 'PX', '1000') '1') -ne '+OK') { Die "Garnet database 1 cannot be written. See $Root\redis\logs" }
    }
    'api' {
      if (-not (Test-Path $ApiJs)) { Die 'the API is not built. Run: npm --prefix apps/api run build' }
      $p = Start-Detached $NodeExe "--env-file=`"$Cfg\api.dev.env`" `"$ApiJs`"" $Api @{} "$Root\logs\api"
      [IO.File]::WriteAllText($PidOf.api, "$($p.Id)", $Utf8)
      Wait-Ready $p { (Get-Http "http://127.0.0.1:$($Ports.api)/health/ready").Code -eq 200 } 25 'the API' "$Root\logs\api.out.log"
    }
    'worker' {   # has no port: it is ready when it has registered itself in the database
      if (-not (Test-Path $WorkerJs)) { Die 'the API is not built. Run: npm --prefix apps/api run build' }
      $p = Start-Detached $NodeExe "--env-file=`"$Cfg\api.dev.env`" `"$WorkerJs`"" $Api @{} "$Root\logs\worker"
      [IO.File]::WriteAllText($PidOf.worker, "$($p.Id)", $Utf8)
      Wait-Ready $p { Test-Worker $p.Id } 25 'the worker' "$Root\logs\worker.out.log"
    }
    'storefront' {
      if (-not (Test-Path $ViteJs)) { Die 'storefront packages are missing. Run: npm --prefix front ci' }
      $vars = @{ VITE_CACHE_DIR = (Join-Path $Root 'cache\vite') }
      if (Test-Path (Join-Path $Cfg 'map.env')) { $map = Read-EnvFile 'map.env'; foreach ($k in 'NESHAN_SERVICE_API_KEY','VITE_NESHAN_MAP_KEY') { if ($map.$k) { $vars[$k] = $map.$k } } }
      $p = Start-Detached $NodeExe "`"$ViteJs`" --host 127.0.0.1 --port $($Ports.storefront) --strictPort" $Front $vars "$Root\logs\storefront"
      [IO.File]::WriteAllText($PidOf.storefront, "$($p.Id)", $Utf8)
      Wait-Ready $p { (Get-Http "http://127.0.0.1:$($Ports.storefront)/").Code -eq 200 } 30 'the storefront' "$Root\logs\storefront.err.log"
    }
    # --bypass-lock: Vite allows one preview of a project; here each environment has its own folder and its own port, which --strictPort holds.
    'admin' {   # built anew at every start, in the folder of this environment, and given out with the same rules for the browser as on a server
      if (-not (Test-Path $AdminVite)) { Die 'the packages of the panel are missing. Run: npm --prefix apps/admin ci' }
      $dist = Join-Path $Root 'cache\admin'
      $b = Invoke-Native $NodeExe @($AdminVite,'build','--outDir',$dist,'--emptyOutDir','--logLevel','warn') @{} $Admin -Capture
      if ($b.Code) { Die "the panel could not be built: $($b.Err)" }
      $p = Start-Detached $NodeExe "`"$AdminVite`" preview --port $($Ports.admin) --strictPort --bypass-lock --outDir `"$dist`"" $Admin @{ API_URL = "http://127.0.0.1:$($Ports.api)" } "$Root\logs\admin"
      [IO.File]::WriteAllText($PidOf.admin, "$($p.Id)", $Utf8)
      Wait-Ready $p { (Get-Http "http://127.0.0.1:$($Ports.admin)/").Code -eq 200 } 30 'the panel' "$Root\logs\admin.err.log"
    }
  }
  Say "$n started$(if ($Ports.$n) { " on 127.0.0.1:$($Ports.$n)" })"
}
function Test-Worker([int]$id) { (Invoke-Sql 'fesgheli_dev' "SELECT count(*) FROM pgboss.instance WHERE pid=$id AND host='$(hostname)' AND stopped_on IS NULL AND heartbeat_on > now() - interval '3 minutes'") -eq '1' }
function Stop-Svc($n) {
  $p = Get-Svc $n
  if (-not $p) { Say "$n is not running"; return }
  switch ($n) {
    'postgres' { $r = Invoke-Native (Join-Path $PgBin 'pg_ctl.exe') @('stop','-m','fast','-w','-t','40','-D',$PgData) @{} $Root -Capture; if ($r.Code) { Die "pg_ctl stop failed: $($r.Err)" } }
    default {
      if ($n -eq 'redis') { $x = Invoke-Redis @('SAVE'); if ($x -ne '+OK') { Say "warning: checkpoint said $x (the append-only file still holds the data)" } }
      # Re-checked ownership above; the id cannot have been reused while we hold the object.
      Stop-Process -Id $p.ProcessId -Force
      if (-not (Wait-Until { -not (Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue) } 10)) { Die "$n did not stop" }
      Remove-Item $PidOf.$n -ErrorAction SilentlyContinue
    }
  }
  Say "$n stopped"
}
function Get-Names { switch ($Only) { 'all' { 'postgres','redis','api','worker','storefront','admin' } 'infra' { 'postgres','redis' } default { $Only } } }

# ---- status / health ----
function Get-Http($url) {
  try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5; [pscustomobject]@{ Code = [int]$r.StatusCode; Body = $r.Content } }
  catch { $c = 0; if ($_.Exception.Response) { $c = [int]$_.Exception.Response.StatusCode }; [pscustomobject]@{ Code = $c; Body = '' } }
}
function Do-Status {
  foreach ($n in 'postgres','redis','api','worker','storefront','admin') {
    $p = Get-Svc $n; $l = @(if ($Ports.$n) { Get-Addresses $Ports.$n })
    $state = if ($p) { "running  pid $($p.ProcessId)  $([math]::Round($p.WorkingSetSize/1MB)) MB  $(if ($Ports.$n) { "listens on $($l -join ',')" })" } elseif ($l) { "stopped  (port taken by process $(Get-PortOwner $Ports.$n), not ours)" } else { 'stopped' }
    Say ('{0,-11}{1,-6}{2}' -f $n, $Ports.$n, $state)
  }
}
function Do-Health {
  $bad = 0
  $check = { param($name, $good, $note) if (-not $good) { $script:bad++ }; Say ('{0} {1} {2}' -f $(if ($good) { 'OK  ' } else { 'FAIL' }), $name, $note) }
  $script:bad = 0
  $r = Invoke-Native (Join-Path $PgBin 'pg_isready.exe') @('-h','127.0.0.1','-p',$Ports.postgres) @{} $Root -Capture
  & $check 'postgres accepts connections' ($r.Code -eq 0 -and (Get-Svc 'postgres')) ''
  if ($r.Code -eq 0) { & $check 'migrations recorded in dev' ([int](Invoke-Sql 'fesgheli_dev' 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL') -gt 0) '' }
  & $check 'redis-compatible service answers' ((Invoke-Redis @('PING')) -eq '+PONG') ''
  if (Test-Path (Join-Path $Cfg 'backup.env')) { $k = Get-KeyState; & $check 'the key of the backups fits' ($k -eq 'ok') $(if ($k -ne 'ok') { $k }) }
  if ($Only -ne 'infra') {
    & $check 'api live' ((Get-Http "http://127.0.0.1:$($Ports.api)/health/live").Code -eq 200) ''
    & $check 'api ready' ((Get-Http "http://127.0.0.1:$($Ports.api)/health/ready").Code -eq 200) ''
    $w = Get-Svc 'worker'; & $check 'worker reports itself alive' ($r.Code -eq 0 -and $w -and (Test-Worker $w.ProcessId)) ''
    if ($r.Code -eq 0) { $d = Invoke-Sql 'fesgheli_dev' "SELECT count(*) FROM pgboss.job WHERE name='dead-letter' AND state < 'active'"; & $check 'no job has failed for good' ($d -eq '0') "waiting for a person: $d" }
    & $check 'panel reaches the api' ((Get-Http "http://127.0.0.1:$($Ports.admin)/api/v1/categories").Code -eq 200) ''
    & $check 'storefront' ((Get-Http "http://127.0.0.1:$($Ports.storefront)/").Code -eq 200) ''
  }
  foreach ($n in 'postgres','redis','api','storefront','admin') { $l = @(Get-Addresses $Ports.$n | Where-Object { $_ -notin '127.0.0.1','::1' }); if ($l) { & $check "$n is local only" $false "listens on $($l[0])" } }
  if ($script:bad) { exit 1 }
}

# ---- backup / restore ----
$CountSql = "SELECT string_agg(t.relname || '=' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', t.relname), false, true, '')))[1]::text, ',' ORDER BY t.relname) FROM pg_class t WHERE t.relnamespace='public'::regnamespace AND t.relkind='r'"
# The key that opens backups lives in the Windows profile, on another drive than the backups, encrypted for this Windows user (DPAPI).
# The backup program only gets the public half and the key that signs descriptions: config\backup.env.
$KeyDir = if ($env:FESGHELI_KEY_DIR) { $env:FESGHELI_KEY_DIR } else { Join-Path $env:LOCALAPPDATA "Fesgheli\backup-key-$(Get-RootId)" }
$KeyPath = Join-Path $KeyDir 'key.dpapi'
function Test-Inside([string]$path, [string]$folder) { ([IO.Path]::GetFullPath($path).TrimEnd('\') + '\').StartsWith([IO.Path]::GetFullPath($folder).TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) }
function Save-BackupKey([string]$text) {
  Add-Type -AssemblyName System.Security
  [IO.File]::WriteAllBytes($KeyPath, [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($text), $null, 'CurrentUser'))
  if ([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($KeyPath), $null, 'CurrentUser')) -cne $text) { Die 'the key of the backups cannot be read back' }
}
function Initialize-BackupKey {
  if (Test-Inside $KeyDir (Join-Path $Root 'backups')) { Die 'the key of the backups must not lie beside them' }
  $envFile = Join-Path $Cfg 'backup.env'
  if (Test-Path $envFile) {
    if ($KeyFile -and (Get-KeyState) -ne 'ok') {   # brings a copy back
      $text = Read-BackupKey; $p = Read-KeyPack $text; $r = Invoke-BackupTool 'check-key' '-' @{} $text; if ($r.Code) { Die "$($r.Err)".Trim() }
      New-Item -ItemType Directory -Force $KeyDir | Out-Null; Set-PrivateAcl $KeyDir
      if (Test-Path $KeyPath) { Move-StaleKey }
      Save-BackupKey ([ordered]@{ identity = $p.identity; recipient = $p.recipient; macKey = $p.macKey } | ConvertTo-Json -Compress); Say 'the key of the backups is back on this PC'
    } elseif ($KeyFile) {   # never without a word: the owner would believe that the other key is in use
      $text = Read-BackupKey
      if ((Read-KeyPack $text).recipient -cne (Read-EnvFile 'backup.env').BACKUP_RECIPIENT) { Die 'this PC already makes its backups for another key. Nothing was changed. To open an old backup: restore.cmd -File <backup> -KeyFile <path>' }
      if ((Invoke-BackupTool 'check-key' '-' @{} $text).Code) { Die 'this copy names the key of this PC but does not open its backups. Do not rely on it. Make a new one: backup-key.cmd -File <path on a USB disk>' }
      Say 'this PC already uses the key from the copy'
    } elseif (-not (Test-Path $KeyPath)) { Say "warning: the key that opens the backups is not on this PC ($KeyPath). Bring it back from a copy: setup.cmd -KeyFile <path>" }
    return
  }
  # Never a second key by accident: older backups could then no longer be opened. The file is made again from the key.
  $stale = (Test-Path $KeyPath) -and $null -eq (Open-StoredKey)   # of another Windows user, or damaged: it opens nothing here
  if ((Test-Path $KeyPath) -and -not ($KeyFile -and $stale)) {
    if ($KeyFile) { Die "$KeyPath exists, but $envFile is missing. Run setup without -KeyFile: it makes the file again from the key on this PC" }
    $pack = Read-KeyPack (Read-BackupKey)
    Write-NewFile $envFile "BACKUP_RECIPIENT=$($pack.recipient)`nBACKUP_MAC_KEY=$($pack.macKey)`n" | Out-Null; Say "made $envFile again from the key of the backups"; return
  }
  if ($KeyFile) {   # a new PC goes on with the key of the old one
    $p = Read-KeyPack (Read-BackupKey); $made = [ordered]@{ identity = $p.identity; recipient = $p.recipient; macKey = $p.macKey } | ConvertTo-Json -Compress
    $r = Invoke-Native $NodeExe @($BackupTool, 'check-key') @{ AGE = $Age; BACKUP_RECIPIENT = "$($p.recipient)"; BACKUP_MAC_KEY = "$($p.macKey)" } $Root $made -Capture; if ($r.Code) { Die "this copy of the key is not usable: $($r.Err)" }
  } else {
    $r = Invoke-Native $NodeExe @($BackupTool, 'keygen') @{ AGE = $Age } $Root -Capture; if ($r.Code) { Die "no key for the backups: $($r.Err)" }
    $made = $r.Out.Trim()
  }
  $pack = Read-KeyPack $made
  New-Item -ItemType Directory -Force $KeyDir | Out-Null; Set-PrivateAcl $KeyDir
  if ($stale) { Move-StaleKey }
  Save-BackupKey $made
  Write-NewFile $envFile "BACKUP_RECIPIENT=$($pack.recipient)`nBACKUP_MAC_KEY=$($pack.macKey)`n" | Out-Null
  if ($KeyFile) { Say 'this PC uses the key from the copy. Only an old backup shows that nothing in it was changed: try restore.cmd -File <old backup>'; return }
  Say "generated the key of the backups. Keep a copy outside this PC: backup-key.cmd -File <path on a USB disk>"
}
function Move-StaleKey { Rename-Item $KeyPath ('key-unusable-{0}.dpapi' -f (Get-Date -Format 'yyyyMMddHHmmss')) }
# $null if this Windows user cannot open it.
function Open-StoredKey {
  Add-Type -AssemblyName System.Security
  try { [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($KeyPath), $null, 'CurrentUser')) } catch { $null }
}
# The only place that takes a key apart. The message of ConvertFrom-Json repeats its input, which here is the private key: it is never shown.
function Read-KeyPack([string]$text) {
  $p = try { $text | ConvertFrom-Json } catch { $null }
  if ("$($p.identity)" -cnotmatch '^AGE-SECRET-KEY-[0-9A-Z-]+$' -or "$($p.recipient)" -cnotmatch '^age1[0-9a-z]{58,4000}$' -or "$($p.macKey)" -cnotmatch '^[0-9a-f]{64}$') { Die 'this key of the backups is damaged or not complete. Nothing was changed. Use another copy of it' }
  $p
}
function Read-BackupKey {
  if ($KeyFile) { if (-not (Test-Path -LiteralPath $KeyFile)) { Die "missing $KeyFile" }; return [IO.File]::ReadAllText((Resolve-Path -LiteralPath $KeyFile).Path).Trim() }
  if (-not (Test-Path $KeyPath)) { Die "the key that opens the backups is not on this PC ($KeyPath). Use a copy: -KeyFile <path>" }
  $k = Open-StoredKey; if ($null -ne $k) { $k } else { Die 'the key of the backups was made by another Windows user, or is damaged. Use a copy: -KeyFile <path>' }
}
# 'ok', 'missing' or the reason why the key on this PC does not open the backups that are made here.
function Get-KeyState {
  if (-not (Test-Path $KeyPath)) { return 'missing' }
  $k = Open-StoredKey; if ($null -eq $k) { return 'it was made by another Windows user, or is damaged' }
  $r = Invoke-BackupTool 'check-key' '-' @{} $k; if ($r.Code) { "$($r.Err)".Trim() } else { 'ok' }
}
# The number of the physical disk: C:, D: and E: are often parts of one. Empty if Windows does not say.
function Get-DiskNumber([string]$path) { $l = [IO.Path]::GetPathRoot([IO.Path]::GetFullPath($path)); if ($l -match '^([A-Za-z]):') { try { "$((Get-Partition -DriveLetter $Matches[1] -ErrorAction Stop).DiskNumber)" } catch { '' } } }
function Test-SameDisk([string]$path) { ([IO.Path]::GetPathRoot([IO.Path]::GetFullPath($path)) -eq [IO.Path]::GetPathRoot($Root)) -or ("$(Get-DiskNumber $path)" -ne '' -and (Get-DiskNumber $path) -eq (Get-DiskNumber $Root)) }
# Whoever finds one disk must not hold both. Looks into the folder, and on another disk into its first levels too.
function Find-OnSameDisk([string]$folder, [scriptblock]$is) {
  $d = [IO.Path]::GetPathRoot($folder); $wide = $d -match '^[A-Za-z]:' -and -not (Test-SameDisk $folder)
  $all = if ($wide) { Get-ChildItem -LiteralPath $d -File -Force -Recurse -Depth 3 -ErrorAction SilentlyContinue } else { Get-ChildItem -LiteralPath $folder -File -Force }
  $all | Where-Object $is | Select-Object -First 1
}
# Some columns are encrypted with DATA_ENCRYPTION_KEY of the API. The backup names its fingerprint.
function Get-DataKey { $p = Join-Path $Cfg 'api.dev.env'; if (Test-Path $p) { (Read-EnvFile 'api.dev.env').DATA_ENCRYPTION_KEY } }
function Get-DataKeyMark([string]$k) { if (-not $k) { return '' }; $h = [Security.Cryptography.SHA256]::Create(); try { -join ($h.ComputeHash([Text.Encoding]::UTF8.GetBytes("fesgheli-data-key:$k")) | Select-Object -First 8 | ForEach-Object { $_.ToString('x2') }) } finally { $h.Dispose() } }
function Test-HoldsKey($f) {
  if ($f.Length -ge 64KB) { return $false }
  try { [IO.File]::ReadAllText($f.FullName).Contains('AGE-SECRET-KEY') } catch { Say "note: $($f.FullName) could not be read, so it was not checked for a key"; $false }
}
function Do-BackupKey {   # the copy is readable by whoever holds it: it belongs in a safe, not in a cloud folder
  if (-not $File) { Die 'say where: backup-key -File <path on a USB disk>' }
  $to = [IO.Path]::GetFullPath($File)
  foreach ($d in $Root, $Repo, $KeyDir) { if (Test-Inside $to $d) { Die "not inside $d. Choose a place outside this PC, such as a USB disk" } }
  if (-not (Test-Path -LiteralPath (Split-Path $to) -PathType Container)) { Die "missing folder: $(Split-Path $to)" }
  if (-not $SameDisk -and (Test-SameDisk $to)) { Die "$to is on the physical disk that holds the backups, even if its letter is another one. If that disk fails, both are gone. Use a USB disk, or add -SameDisk if you know what you do" }
  $near = Find-OnSameDisk (Split-Path $to) { $_.Name -like '*.dump.age' }; if ($near) { Die "a backup lies on the same place ($($near.FullName)). Whoever finds it would have both: choose another disk" }
  $p = Read-KeyPack (Read-BackupKey)
  # With the second key a restored database is also usable: the second factors of the staff are encrypted with it.
  $data = if ($KeyFile) { "$($p.dataEncryptionKey)" } else { Get-DataKey }   # a copy of a copy keeps what belongs to its backups
  if (-not $data) { Die 'DATA_ENCRYPTION_KEY is missing: without it a restored database is not fully usable. Nothing was written' }
  if ($data -cne (Get-DataKey)) { Say 'note: this PC uses another DATA_ENCRYPTION_KEY. The copy keeps the one from -KeyFile' }
  $k = [ordered]@{ identity = $p.identity; recipient = $p.recipient; macKey = $p.macKey; dataEncryptionKey = $data } | ConvertTo-Json -Compress
  if (-not (Write-NewFile $to "$k`n")) { Die "$to exists already" }
  if ([IO.File]::ReadAllText($to).Trim() -cne $k) { Die "$to cannot be read back. Do not rely on it" }
  Say "copy written: $to. Whoever has it can open the backups. Keep it away from them, then test it: restore.cmd -KeyFile <path>"
}
function Invoke-BackupTool([string]$command, [string]$path, [hashtable]$vars, [string]$stdin = $null) {
  $e = Read-EnvFile 'backup.env'
  $v = @{ PGHOST = '127.0.0.1'; PGPORT = $Ports.postgres; PG_BIN = $PgBin; AGE = $Age; BACKUP_RECIPIENT = $e.BACKUP_RECIPIENT; BACKUP_MAC_KEY = $e.BACKUP_MAC_KEY }
  foreach ($k in $vars.Keys) { $v[$k] = $vars[$k] }
  Invoke-Native $NodeExe @($BackupTool, $command, $path) $v $Root $stdin -Capture
}

# Where the API really keeps them. A backup of another folder would look good and hold nothing.
function Get-MediaRoot { $m = (Read-EnvFile 'api.dev.env').MEDIA_ROOT; if ($m) { [IO.Path]::GetFullPath($m).TrimEnd('\') } else { $Media } }
# The database, its pictures and both descriptions: only the four together bring the shop back.
function Get-Backups { Get-ChildItem -LiteralPath (Join-Path $Root 'backups') -File | Where-Object Name -cmatch '^dev-\d{8}-\d{6}-\d{3}\.dump(\.age)?$' | Sort-Object Name -Descending }
function Test-Whole([string]$dump) { $twin = Get-MediaTwin $dump; [bool]$twin -and -not @("$dump.json", $twin, "$twin.json" | Where-Object { -not (Test-Path -LiteralPath $_) }).Count }

function Do-Backup([string]$kind = 'dev') {   # 'safety' copies are made before development is replaced and are never pruned
  $a = Read-EnvFile 'admin.env'; $f = Join-Path $Root ("backups\$kind-{0}.dump.age" -f (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
  if ($CopyTo -and ((Test-Inside $CopyTo $Root) -or -not (Test-Path -LiteralPath $CopyTo -PathType Container))) { Die "-CopyTo must be an existing folder outside $Root" }
  if ($CopyTo) { $near = Find-OnSameDisk (Resolve-Path -LiteralPath $CopyTo).Path { Test-HoldsKey $_ }; if ($near) { Die "the key of the backups lies on the same place ($($near.FullName)). Keep them on two disks" } }
  $state = Get-KeyState
  if ($state -eq 'missing') { Say 'WARNING: the key that opens this backup is not on this PC. Is there a copy? Without one the backup is worthless'; if ($Prune) { Die 'nothing is removed while the key is missing: older backups may be the only ones that can be opened' } }
  elseif ($state -ne 'ok' -and $kind -eq 'safety') { Say "WARNING: the key on this PC does not fit ($state). The replaced database itself is kept too" }
  elseif ($state -ne 'ok') { Die "the key on this PC does not fit: $state. No backup was made" }
  foreach ($x in @(Get-ChildItem -LiteralPath (Join-Path $Root 'backups') -File -Filter '*.part')) { Say "note: $($x.Name) was left by a backup that was interrupted. It can be deleted" }
  $folder = Get-MediaRoot; if (-not (Test-Path -LiteralPath $folder -PathType Container)) { Die "the folder of the pictures is not there: $folder. Nothing was backed up" }
  $ready = if (Invoke-Sql 'fesgheli_dev' "SELECT to_regclass('public.media_assets')") { [int](Invoke-Sql 'fesgheli_dev' "SELECT count(*) FROM media_assets WHERE status = 'READY'") } else { 0 }
  $r = Invoke-BackupTool 'create' $f @{ PGUSER = 'fesgheli_backup'; PGPASSWORD = $a.PG_BACKUP_PASSWORD; PGDATABASE = 'fesgheli_dev'; DATA_ENCRYPTION_KEY = Get-DataKey }
  if ($r.Code) { Die "backup failed: $($r.Err)" }
  Test-Backup $f
  # The pictures come second: every picture that the database of this backup knows was already in the folder.
  $g = Get-MediaTwin $f; $r = Invoke-BackupTool 'create-media' $g @{ MEDIA_ROOT = $folder }
  if ($r.Code) { Die "the database is backed up ($f), but its pictures are not: $($r.Err)" }
  Test-Backup $g; $pictures = ($r.Out | ConvertFrom-Json).rows
  if ($pictures -lt $ready) { foreach ($x in $g, "$g.json") { Remove-Item -LiteralPath $x }; Die "the database knows $ready finished picture(s), but $folder holds only $pictures file(s). The database is backed up ($f), the pictures are not" }
  if ($CopyTo) {
    $to = (Resolve-Path -LiteralPath $CopyTo).Path
    $all = $f, "$f.json", $g, "$g.json"; $copies = @($all | ForEach-Object { Join-Path $to (Split-Path $_ -Leaf) })
    foreach ($c in $copies) { if (Test-Path -LiteralPath $c) { Die "$c exists already" } }
    $why = try { foreach ($x in $all) { Copy-Item -LiteralPath $x -Destination $to }; foreach ($c in $copies[0], $copies[2]) { $r = Invoke-BackupTool 'verify' $c @{}; if ($r.Code) { "it cannot be verified ($($r.Code)) $($r.Err)" } } } catch { $_.Exception.Message }   # reads the copies back
    if ($why) { foreach ($x in $copies) { if (Test-Path -LiteralPath $x) { Remove-Item -LiteralPath $x } }; Die "the backup is good, but its copy is not and was removed: $why" }
    Say "copied to $to"
    if (Test-SameDisk $to) { Say 'WARNING: the copy is on the same physical disk. It does not help when the drive fails' }
  }
  if ($Prune -and $kind -eq 'dev') {   # asked for by a person: one exact file after the other, each one named
    # Counted are only whole ones: fourteen failed backups must not push out the last good one.
    $last = @(Get-Backups | Where-Object { Test-Whole $_.FullName } | Select-Object -Skip 13 -First 1).Name
    if (-not $last) { Say 'there are fewer than 14 whole backups: no older one is removed' }
    foreach ($old in @(Get-Backups | Where-Object { $last -and [string]::CompareOrdinal($_.Name, $last) -lt 0 })) {
      Remove-Item -LiteralPath $old.FullName; foreach ($x in 'json','sha256') { if (Test-Path -LiteralPath "$($old.FullName).$x") { Remove-Item -LiteralPath "$($old.FullName).$x" } }
      $twin = Get-MediaTwin $old.FullName; if ($twin) { foreach ($x in $twin, "$twin.json") { if (Test-Path -LiteralPath $x) { Remove-Item -LiteralPath $x } } }; Say "removed old backup: $($old.Name)"
    }
  }
  Say "backup written: $f ($([math]::Round((Get-Item $f).Length/1KB,1)) KB, encrypted) and $pictures picture file(s) beside it"
  $f
}
function Get-MediaTwin([string]$dump) { if ($dump -clike '*.dump.age') { $dump.Substring(0, $dump.Length - '.dump.age'.Length) + '.media.age' } }   # nothing for files from before the encryption
function Test-Backup($path) { $r = Invoke-BackupTool 'verify' $path @{}; if ($r.Code) { Die "$($r.Err)".Trim() } }
# The old one stays in the file as a comment: the replaced database still needs it. The file is swapped, never half written.
function Set-DataKey([string]$k, [string]$old) {
  $p = Join-Path $Cfg 'api.dev.env'
  Write-Swapped $p ((@([IO.File]::ReadAllLines($p) | ForEach-Object { if ($_ -like 'DATA_ENCRYPTION_KEY=*') { "# for ${old}: $_"; "DATA_ENCRYPTION_KEY=$k" } else { $_ } }) -join "`n") + "`n")
  Say 'DATA_ENCRYPTION_KEY was taken from the copy of the key'
}
function Do-Restore {
  $f = if ($File) { (Resolve-Path -LiteralPath $File).Path } else {
    $all = @(Get-Backups | Where-Object Name -clike '*.age'); $whole = @($all | Where-Object { Test-Whole $_.FullName })[0]
    if ($whole -and $whole.Name -cne $all[0].Name) { Say "WARNING: $($all[0].Name) is newer, but its pictures or its description are missing. $($whole.Name) is used" }
    if ($whole) { $whole.FullName } else { $all[0].FullName }
  }
  if (-not $f) { Die 'no encrypted backup found' }
  $sealed = $f -like '*.age'   # files from before the encryption: .dump with .sha256
  if ($sealed) { $key = Read-BackupKey }
  elseif (-not $Unsigned) { Die 'this file is not signed: nobody can tell who made it. If you know that it is yours, add -Unsigned' }
  elseif (-not (Test-Path -LiteralPath "$f.sha256")) { Die "no checksum beside $f" }
  elseif ((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash -ne (Get-Content -LiteralPath "$f.sha256" -Raw).Trim()) { Die 'checksum does not match: the backup is damaged or was changed' }
  $twin = Get-MediaTwin $f; $place = Get-MediaRoot; $check = "${place}_restore_check"; $pictures = $twin -and (Test-Path -LiteralPath $twin)
  if ($IntoDev -and -not $pictures -and -not $WithoutPictures) { Die 'there is no backup of the pictures beside this file, so goods and pictures would no longer fit together. Nothing was changed. If you want that, add -WithoutPictures' }
  # The last replacement stopped between the database and its pictures: this folder then holds the only restored ones.
  $empty = { param($d) -not (Test-Path -LiteralPath $d) -or -not @(Get-ChildItem -LiteralPath $d -Force | Select-Object -First 1).Count }
  $earlier = @(Get-ChildItem -LiteralPath (Split-Path $place) -Directory -Filter "$(Split-Path $place -Leaf)_before_*")
  if ($earlier.Count -and (& $empty $place) -and -not (& $empty $check)) { Die "an earlier replacement was not finished. The restored pictures are in $check and must become $place; the replaced ones are in $(($earlier | Sort-Object Name | Select-Object -Last 1).FullName). Nothing was changed" }
  $tmp = 'fesgheli_restore_check'
  Invoke-Sql 'postgres' "DROP DATABASE IF EXISTS $tmp WITH (FORCE);" | Out-Null
  Invoke-Sql 'postgres' "CREATE DATABASE $tmp TEMPLATE template0;" | Out-Null
  $a = Read-EnvFile 'admin.env'
  $r = if ($sealed) { Invoke-BackupTool 'restore' $f @{ PGUSER = 'fes_admin'; PGPASSWORD = $a.PG_ADMIN_PASSWORD; PGDATABASE = $tmp } $key }
    else { Invoke-Native (Join-Path $PgBin 'pg_restore.exe') @('-h','127.0.0.1','-p',$Ports.postgres,'-U','fes_admin','-d',$tmp,'--exit-on-error','--single-transaction',$f) @{ PGPASSWORD = $a.PG_ADMIN_PASSWORD } $Root -Capture }
  if ($r.Code) { Die "restore failed: $($r.Err)" }
  Say "restored into $tmp$(if ($sealed) { '; the rows of every table are as many as in the backup' })"
  Say "rows: $(Invoke-Sql $tmp $CountSql)"
  $mark = if ($sealed) { "$(($r.Out | ConvertFrom-Json).dataMark)" } else { '' }; $newKey = $null
  if ($mark -and $mark -cne (Get-DataKeyMark (Get-DataKey))) {
    $k = "$((Read-KeyPack $key).dataEncryptionKey)"; if ((Get-DataKeyMark $k) -ceq $mark) { $newKey = $k }
    Say $(if ($newKey) { 'this backup needs the DATA_ENCRYPTION_KEY from the copy of the key. -IntoDev puts it into the settings' } else { 'WARNING: this backup was made with another DATA_ENCRYPTION_KEY. Staff cannot use their second factor until it is in config\api.dev.env' })
  }
  if ($pictures) {
    if (Test-Path -LiteralPath $check) { Remove-Item -LiteralPath $check -Recurse }   # like the database of the same name: only this command makes it
    $r = Invoke-BackupTool 'restore-media' $twin @{ MEDIA_ROOT = $check } $key; if ($r.Code) { Die "the database could be restored, its pictures could not: $($r.Err)" }
    Say "pictures restored into ${check}: $(($r.Out | ConvertFrom-Json).rows) file(s), every checksum fits"
  } else { Say 'WARNING: there is no backup of the pictures beside this file. The folder of the pictures stays as it is' }
  if (-not $IntoDev) { Say 'the development database was not touched. Add -IntoDev to replace it.'; return }
  if ((Get-Svc 'api') -or (Get-Svc 'worker')) { Die 'stop the API and the worker first' }
  Do-Backup 'safety' | Out-Null
  $old = 'fesgheli_dev_before_{0}' -f (Get-Date -Format 'yyyyMMddHHmmss'); $before = "$place$($old.Substring('fesgheli_dev'.Length))"
  Say "replacing development. If this is interrupted: run 'fesgheli.ps1 setup', which gives the programs their access back$(if ($newKey) { ', and put DATA_ENCRYPTION_KEY from the copy of the key into config\api.dev.env' })$(if ($pictures) { ". The present pictures become $before, the restored ones are in $check and must become $place" })"
  $done = $false; $moved = $false
  try {
  # The pictures step aside first: whatever stops this, no cleaning can delete them, because it finds nothing in the living folder.
  if ($pictures -and (Test-Path -LiteralPath $place)) { Rename-Item -LiteralPath $place (Split-Path $before -Leaf); $moved = $true }
  Invoke-Sql 'postgres' "REVOKE CONNECT ON DATABASE fesgheli_dev FROM fesgheli_dev_app, fesgheli_dev_migrator, fesgheli_backup; SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='fesgheli_dev';" | Out-Null
  # Both names change together: a stop in between cannot leave the PC without a development database.
  Invoke-Sql 'postgres' "BEGIN; ALTER DATABASE fesgheli_dev RENAME TO $old; ALTER DATABASE $tmp RENAME TO fesgheli_dev; COMMIT;" | Out-Null
  $done = $true
  if ($newKey) { Set-DataKey $newKey $old }
  } finally {   # also after a failure: otherwise development would stay locked for its own programs
    if (-not $done) { Say 'the development database was NOT replaced; its programs get their access back'; if ($moved) { Rename-Item -LiteralPath $before (Split-Path $place -Leaf) } }
    Grant-Db 'fesgheli_dev' 'fesgheli_dev'
  }
  if ($pictures) {
    try { Rename-Item -LiteralPath $check (Split-Path $place -Leaf) }
    catch { Die "the database was replaced, the pictures were not: $($_.Exception.Message). The restored pictures are in $check; that folder must become $place. The earlier one is $before" }
    Say "pictures replaced. The previous folder is kept as $(Split-Path $before -Leaf)"
  }
  Say "development database replaced. The previous one is kept as $old"
}

# ---- tests ----
function Reset-TestDb {   # the name is fixed here on purpose; no parameter can point this at another database
  Assert-NoTestRun
  Invoke-Sql 'postgres' 'DROP DATABASE IF EXISTS fesgheli_test WITH (FORCE);' | Out-Null
  New-Db 'fesgheli_test' 'fesgheli_test'; Invoke-Migrate 'test'
}
function Do-Test {
  Update-ApiEnv 'test'
  foreach ($n in 'postgres','redis') { Start-Svc $n }
  $before = Invoke-Sql 'fesgheli_dev' $CountSql
  Build-Api; Reset-TestDb
  $env:FESGHELI_TEST_ENV = Join-Path $Cfg 'api.test.env'; $env:FESGHELI_TEST_MIGRATE_ENV = Join-Path $Cfg 'migrate.test.env'
  $fail = 0
  foreach ($s in 'lint','typecheck','test') { Say "== api $s"; & npm.cmd --prefix $Api run -s $s; if ($LASTEXITCODE) { $fail++; Say "FAILED: $s" } }
  if ((Invoke-Sql 'fesgheli_dev' $CountSql) -ne $before) { $fail++; Say 'FAILED: the development database changed during tests' } else { Say 'OK   development database unchanged by tests' }
  if ($Frontend) {
    Reset-TestDb; $env:FESGHELI_TMP = Join-Path $Root 'tmp'   # the browser tests bring their own goods, API and storefront
    foreach ($s in 'lint','test:browser') { Say "== storefront $s"; & npm.cmd --prefix $Front run -s $s; if ($LASTEXITCODE) { $fail++; Say "FAILED: $s" } }
    Reset-TestDb
    foreach ($s in 'lint','build','test:unit','test:browser') { Say "== panel $s"; & npm.cmd --prefix $Admin run -s $s; if ($LASTEXITCODE) { $fail++; Say "FAILED: $s" } }
  }
  if ($fail) { Die "$fail step(s) failed" }; Say 'all tests passed'
}

# ---- the account of the owner ----
# Asks in this window, and opens the link that sets the password in the browser. The link is not written anywhere: it works once, for 48 hours.
function Do-Owner {
  foreach ($n in 'postgres','redis','api','worker','storefront','admin') { Start-Svc $n }
  $mail = (Read-Host 'E-mail').Trim(); $argv = @("--env-file=$Cfg\api.dev.env", (Join-Path $Api 'dist\staff\create-owner-cli.js'), '--email', $mail)
  if ($Reset) { $argv += '--reset' } else { $argv += @('--name', (Read-Host 'Your name, as colleagues will see it').Trim()) }
  $r = Invoke-Native $NodeExe $argv @{} $Api -Capture
  if ($r.Code) { Die "no account was made: $(([string]$r.Err).Trim())" }
  $link = $r.Out -split "`r?`n" | Where-Object { $_ -match '^http://localhost:\d+/setup#' } | Select-Object -First 1
  if (-not $link) { Die 'the answer has no link for this PC. Run setup, then owner-reset.cmd' }
  if (-not $env:FESGHELI_NO_BROWSER) { Start-Process $link }   # the self-test has nobody to look at it
  Say "the page that sets your password is open in the browser. Close it before you are done, and only owner-reset.cmd makes a new one"
}

if ($Command -notin 'status','health','settings') { Enter-Lock }
switch ($Command) {
  'setup'         { Do-Setup }
  'start'         { Get-Names | ForEach-Object { Start-Svc $_ } }
  'stop'          { if ('postgres' -in (Get-Names)) { Assert-NoTestRun }; $n = @(Get-Names); [array]::Reverse($n); $n | ForEach-Object { Stop-Svc $_ } }
  'restart'       { if ('postgres' -in (Get-Names)) { Assert-NoTestRun }; $n = @(Get-Names); $r = @($n); [array]::Reverse($r); $r | ForEach-Object { Stop-Svc $_ }; $n | ForEach-Object { Start-Svc $_ } }
  'status'        { Do-Status }
  'health'        { Do-Health }
  'backup'        { Do-Backup | Out-Null }
  'restore'       { Do-Restore }
  'backup-key'    { Do-BackupKey }
  'settings'      { Do-Settings }
  'rotate-redis'  { Do-RotateRedis }
  'owner'         { Do-Owner }
  'test'          { Do-Test }
  'reset-test-db' { Assert-NoTestRun; Build-Api; Reset-TestDb }
}
