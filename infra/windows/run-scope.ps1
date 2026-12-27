# One disposable folder per test run. Everything a run creates lives inside it, and only that folder can be removed.
# Dot-sourced by test-environment.ps1 and test-run-scope.ps1. ASCII only: Windows PowerShell 5.1.
$ScopeMarker = '.fesgheli-test-run'
$ScopeName = '^run-\d{8}-\d{6}-[0-9a-f]{12}$'

function New-RunScope([string]$base) {
  $id = 'run-{0}-{1}' -f (Get-Date -Format 'yyyyMMdd-HHmmss'), ([guid]::NewGuid().ToString('N').Substring(0, 12))
  $path = Join-Path ([IO.Path]::GetFullPath($base)) $id
  if (Test-Path -LiteralPath $path) { throw "$path exists already" }
  New-Item -ItemType Directory -Path $path | Out-Null
  $me = Get-Process -Id $PID
  # The start time tells a process apart from a later one with the same number.
  [IO.File]::WriteAllText((Join-Path $path $ScopeMarker), (@{ id = $id; pid = $PID; started = $me.StartTime.Ticks } | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
  [pscustomobject]@{ Id = $id; Path = $path; Base = [IO.Path]::GetFullPath($base) }
}

# Returns the exact folder of a run, or throws. No wildcard, no other place, no link, no folder without its own marker.
function Resolve-RunScope([string]$base, [string]$id) {
  if ($id -cnotmatch $ScopeName) { throw "refused: '$id' is not the id of a test run" }
  $root = [IO.Path]::GetFullPath($base).TrimEnd('\'); $path = Join-Path $root $id
  if ([IO.Path]::GetFullPath($path) -ne $path -or [IO.Path]::GetDirectoryName($path) -ne $root) { throw "refused: $path is outside $root" }
  if (-not (Test-Path -LiteralPath $path -PathType Container)) { throw "refused: $path does not exist" }
  for ($d = Get-Item -LiteralPath $path -Force; $d; $d = $d.Parent) { if ($d.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "refused: $($d.FullName) is a link" } }
  $m = Join-Path $path $ScopeMarker
  if (-not (Test-Path -LiteralPath $m -PathType Leaf)) { throw "refused: $path was not made by a test run" }
  $mark = [IO.File]::ReadAllText($m) | ConvertFrom-Json
  if ($mark.id -cne $id) { throw "refused: the marker in $path belongs to $($mark.id)" }
  [pscustomobject]@{ Id = $id; Path = $path; Base = $root; Pid = [int]$mark.pid; Started = [long]$mark.started }
}
function Test-RunAlive($scope) { $p = Get-Process -Id $scope.Pid -ErrorAction SilentlyContinue; [bool]($p -and $p.StartTime.Ticks -eq $scope.Started) }

function Remove-RunScope([string]$base, [string]$id) {
  $s = Resolve-RunScope $base $id
  if ($s.Pid -ne $PID -and (Test-RunAlive $s)) { throw "refused: run $id is still going (process $($s.Pid))" }
  $under = $s.Path + '\'
  $busy = @(Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and ((($_.ExecutablePath, $_.CommandLine) -join ' ') -replace '/', '\').IndexOf($under, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
  if ($busy) { throw "refused: programs of run $id still run: $(($busy | ForEach-Object { "$($_.Name) $($_.ProcessId)" }) -join ', ')" }
  # A link inside would lead the deletion somewhere else.
  $queue = New-Object Collections.Generic.Queue[string]; $queue.Enqueue($s.Path)
  while ($queue.Count) {
    foreach ($e in (New-Object IO.DirectoryInfo($queue.Dequeue())).EnumerateFileSystemInfos()) {
      if ($e.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "refused: $($e.FullName) is a link" }
      if ($e.Attributes -band [IO.FileAttributes]::Directory) { $queue.Enqueue($e.FullName) }
    }
  }
  # Windows may hold a file for a moment after its program ended.
  for ($i = 0; ; $i++) { try { [IO.Directory]::Delete($s.Path, $true); return } catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 500 } }
}
