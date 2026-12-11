# Compile RBTools.exe (Windows) avec le compilateur C# du .NET Framework inclus dans Windows (aucune installation requise).
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File build\build-windows.ps1
# Sortie : dist\windows\RBTools.exe et dist\windows\RBMagic (navigateur).html
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$src = Join-Path $root 'src'
$out = Join-Path $root 'dist\windows'
New-Item -ItemType Directory -Force $out | Out-Null

# Icône : src\assets\app.ico (générée par build\make-logo.ps1 si absente)
$ico = Join-Path $src 'assets\app.ico'
if (-not (Test-Path $ico)) { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'make-logo.ps1'); if ($LASTEXITCODE -ne 0) { throw 'make-logo a échoué' } }

$v = & (Join-Path $PSScriptRoot 'version.ps1')
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$exe = Join-Path $out 'RBTools.exe'
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$exe" "/win32icon:$ico" "/resource:$(Join-Path $src 'app\app.html'),app.html" `
  "/resource:$(Join-Path $src 'app\tablet.html'),tablet.html" "/resource:$(Join-Path $src 'assets\logo.svg'),logo.svg" `
  /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.dll `
  (Join-Path $src 'windows\Program.cs') (Join-Path $src 'shared\AppInfo.cs') (Join-Path $src 'shared\Atem.cs') `
  (Join-Path $src 'shared\Live.cs') (Join-Path $src 'shared\Updater.cs') (Join-Path $src 'shared\Tablet.cs') `
  (Join-Path $src 'shared\Ptz.cs') (Join-Path $src 'shared\Ndi.cs') (Join-Path $src 'shared\Feedback.cs') (Join-Path $src 'shared\VideoExport.cs') (Join-Path $src 'shared\HyperDeck.cs')
if ($LASTEXITCODE -ne 0) { throw "Compilation échouée" }
Copy-Item (Join-Path $src 'app\app.html') (Join-Path $out 'RBMagic (navigateur).html') -Force
Write-Output "OK : $exe (version $($v.version))"
