# Tests of the deletion rules in run-scope.ps1. Needs no database; also runs in CI. Uses a new folder under the temporary folder.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'run-scope.ps1')
$bad = 0
function Check($name, $good) { if (-not $good) { $script:bad++ }; Write-Host ('{0} {1}' -f $(if ($good) { 'PASS' } else { 'FAIL' }), $name) }
function Refused([scriptblock]$do) { try { & $do | Out-Null; $false } catch { "$_" -match '^refused' } }
# Counts every file below a folder: a refused deletion must leave all of them.
function Files($p) { @(Get-ChildItem -LiteralPath $p -Recurse -Force -File).Count }

$top = Join-Path ([IO.Path]::GetTempPath()) ('fesgheli-scope-test-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $top | Out-Null
$top = (Get-Item $top).FullName; $base = Join-Path $top 'selftest'; $backups = Join-Path $top 'backups'
New-Item -ItemType Directory $base, $backups | Out-Null
1..20 | ForEach-Object { [IO.File]::WriteAllText((Join-Path $backups ('dev-20260101-0000{0:00}-000.dump' -f $_)), 'real backup') }

$a = New-RunScope $base; $b = New-RunScope $base
Check 'two runs in the same second get different folders' ($a.Path -ne $b.Path)
[IO.File]::WriteAllText((Join-Path $a.Path 'x.txt'), 'x'); [IO.File]::WriteAllText((Join-Path $b.Path 'evidence.log'), 'b')
$before = Files $top
foreach ($id in '*', 'run-*', '', '.', '..', '..\backups', "$($a.Id)\..\$($b.Id)", "$($a.Id)*", $backups, "$($a.Id)\", $a.Id.ToUpper(), 'run-20260101-000000-000000000000') { Check "refuses '$id'" ((Refused { Remove-RunScope $base $id }) -and (Files $top) -eq $before) }

$foreign = Join-Path $base 'run-20260101-000000-abcdefabcdef'; New-Item -ItemType Directory $foreign | Out-Null
Check 'refuses a folder without a marker' (Refused { Remove-RunScope $base 'run-20260101-000000-abcdefabcdef' })
Copy-Item (Join-Path $a.Path $ScopeMarker) $foreign
Check 'refuses a marker copied from another run' ((Refused { Remove-RunScope $base 'run-20260101-000000-abcdefabcdef' }) -and (Test-Path $foreign))

& cmd.exe /c mklink /J (Join-Path $a.Path 'link') $backups | Out-Null
Check 'refuses a run that contains a link, and the target keeps its files' ((Refused { Remove-RunScope $base $a.Id }) -and (Files $backups) -eq 20)
[IO.Directory]::Delete((Join-Path $a.Path 'link'))
$other = Join-Path $top 'linked-base'; & cmd.exe /c mklink /J $other $base | Out-Null
Check 'refuses a base reached through a link' (Refused { Remove-RunScope $other $a.Id })
[IO.Directory]::Delete($other)

# Another run that is still going, then one that was killed.
$child = Start-Process powershell.exe -ArgumentList "-NoProfile -Command `". '$PSScriptRoot\run-scope.ps1'; (New-RunScope '$base').Id | Set-Content '$top\child.txt'; Start-Sleep 60`"" -WindowStyle Hidden -PassThru
for ($i = 0; $i -lt 100 -and -not ((Test-Path "$top\child.txt") -and (Get-Content "$top\child.txt")); $i++) { Start-Sleep -Milliseconds 200 }
$cid = (Get-Content "$top\child.txt").Trim()
Check 'refuses to remove a run that is still going' ((Refused { Remove-RunScope $base $cid }) -and (Test-Path (Join-Path $base $cid)))
Stop-Process -Id $child.Id -Force; $child.WaitForExit()
Check 'a killed run stays for diagnosis' (Test-Path (Join-Path $base $cid))
Remove-RunScope $base $cid
Check 'and can then be removed by its exact id' (-not (Test-Path (Join-Path $base $cid)))

Remove-RunScope $base $a.Id
Check 'removes its own folder' (-not (Test-Path $a.Path))
Check 'the other run and all backups are untouched' ((Test-Path (Join-Path $b.Path 'evidence.log')) -and (Files $backups) -eq 20)
Remove-RunScope $base $b.Id
if ($bad) { Write-Host "$bad failed; evidence kept in $top"; exit 1 }
[IO.Directory]::Delete($top, $true)   # the folder with a random name made above
Write-Host '0 failed'; exit 0
