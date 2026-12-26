# Compile RBTools.exe (Windows) avec le compilateur C# du .NET Framework inclus dans Windows (aucune installation requise).
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File build\build-windows.ps1
# Sortie : dist\windows\RBTools.exe et dist\windows\RBMagic (navigateur).html ; -Sortie pour un autre dossier
# (essai pendant que RBTools est ouvert : l'exécutable de dist est alors verrouillé).
param([string]$Sortie)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$src = Join-Path $root 'src'
$out = if ($Sortie) { $Sortie } else { Join-Path $root 'dist\windows' }
New-Item -ItemType Directory -Force $out | Out-Null

# Icône : src\assets\app.ico (générée par build\make-logo.ps1 si absente)
$ico = Join-Path $src 'assets\app.ico'
if (-not (Test-Path $ico)) { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'make-logo.ps1'); if ($LASTEXITCODE -ne 0) { throw 'make-logo a échoué' } }

$v = & (Join-Path $PSScriptRoot 'version.ps1')
$page = & (Join-Path $PSScriptRoot 'app-page.ps1')   # app.html + RBWire + base Câblage
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$exe = Join-Path $out 'RBTools.exe'
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$exe" "/win32icon:$ico" "/resource:$page,app.html" `
  "/resource:$(Join-Path $src 'app\tablet.html'),tablet.html" "/resource:$(Join-Path $src 'assets\logo.svg'),logo.svg" `
  /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.dll /r:System.Numerics.dll /r:System.Security.dll `
  (Join-Path $src 'windows\Program.cs') (Join-Path $src 'shared\AppInfo.cs') (Join-Path $src 'shared\Securite.cs') (Join-Path $src 'shared\Canal.cs') (Join-Path $src 'shared\Coffre.cs') (Join-Path $src 'shared\Atem.cs') `
  (Join-Path $src 'shared\Live.cs') (Join-Path $src 'shared\Updater.cs') (Join-Path $src 'shared\Tablet.cs') `
  (Join-Path $src 'shared\Ptz.cs') (Join-Path $src 'shared\Tally.cs') (Join-Path $src 'shared\RopPreview.cs') (Join-Path $src 'shared\Memoire.cs') (Join-Path $src 'shared\Ndi.cs') (Join-Path $src 'shared\Feedback.cs') (Join-Path $src 'shared\VideoExport.cs') (Join-Path $src 'shared\HyperDeck.cs') (Join-Path $src 'shared\PageWeb.cs')
if ($LASTEXITCODE -ne 0) { throw "Compilation échouée" }
Copy-Item $page (Join-Path $out 'RBMagic (navigateur).html') -Force
Remove-Item $page -Force
Write-Output "OK : $exe (version $($v.version))"
