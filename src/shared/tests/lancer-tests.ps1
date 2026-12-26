# Tests des protections du lanceur (Securite, Updater, Memoire, VideoExport, Tablet) : compile et lance un petit programme.
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File src\shared\tests\lancer-tests.ps1
# Avec des arguments, ils sont passés au programme : « reseau v3.0.2 », « signature liste sig cle »
$ErrorActionPreference = 'Stop'
$ici = $PSScriptRoot
$shared = Split-Path -Parent $ici
$racine = Split-Path -Parent (Split-Path -Parent $shared)
$tmp = Join-Path $env:TEMP ("rbtools-tests-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null
try {
  $exe = Join-Path $tmp 'tests.exe'
  $src = @(Get-ChildItem $shared -Filter *.cs) + @(Get-ChildItem $ici -Filter *.cs) | ForEach-Object { $_.FullName }
  & (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe') /nologo /nowarn:649 /codepage:65001 "/out:$exe" /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.Numerics.dll /r:System.Security.dll $src
  if ($LASTEXITCODE -ne 0) { throw 'Compilation échouée' }
  if ($args.Count) { & $exe $args } else { & $exe (Join-Path $racine 'dist\mac\RBTools-mac.tar.gz') }
  $code = $LASTEXITCODE
} finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
exit $code
