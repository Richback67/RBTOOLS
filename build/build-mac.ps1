# Construit RBTools.app pour macOS (Intel, et Apple Silicon via Rosetta) depuis Windows.
# Prérequis : .NET 8 SDK. Le premier lancement télécharge le moteur .NET macOS depuis nuget.org.
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File build\build-mac.ps1
# Sortie : dist\mac\RBTools-mac.tar.gz (contient RBTools.app avec les droits d'exécution) + dist\mac\LISEZMOI.txt
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$mac = Join-Path $root 'src\mac'
$out = Join-Path $root 'dist\mac'
$work = Join-Path $root '.build'
$rid = 'osx-x64'
$pub = Join-Path $work "mac-publish\$rid"
New-Item -ItemType Directory -Force $out | Out-Null
$v = & (Join-Path $PSScriptRoot 'version.ps1')
& (Join-Path $PSScriptRoot 'app-page.ps1') | Out-Null   # .build\app.html : app.html + RBWire + base Câblage (repris par le .csproj)

# 1) Publication autonome (fichier unique, moteur .NET inclus)
& dotnet publish (Join-Path $mac 'RBToolsMac.csproj') -c Release -r $rid --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true `
  -p:DebugType=none -p:GenerateDocumentationFile=false -o $pub --nologo -v quiet
if ($LASTEXITCODE -ne 0) { throw "dotnet publish a échoué" }

# 2) Structure RBTools.app
$stage = Join-Path $work 'mac-stage'
$app = Join-Path $stage 'RBTools.app'
if (Test-Path $app) { Remove-Item $app -Recurse -Force }
New-Item -ItemType Directory -Force "$app\Contents\MacOS", "$app\Contents\Resources" | Out-Null
Copy-Item (Join-Path $pub 'RBTools') "$app\Contents\MacOS\RBTools"

$plist = @'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>RBTools</string>
  <key>CFBundleDisplayName</key><string>RBTools</string>
  <key>CFBundleIdentifier</key><string>com.rbtools.app</string>
  <key>CFBundleExecutable</key><string>RBTools</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>__VERSION__</string>
  <key>CFBundleVersion</key><string>__VERSION__</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppleEventsUsageDescription</key><string>RBTools affiche les fenêtres Ouvrir et Enregistrer du Mac.</string>
  <key>NSLocalNetworkUsageDescription</key><string>RBTools se connecte au mélangeur ATEM et à la grille Videohub sur le réseau local.</string>
</dict>
</plist>
'@
$plist = $plist.Replace('__VERSION__', $v.version)
[IO.File]::WriteAllText("$app\Contents\Info.plist", $plist, (New-Object Text.UTF8Encoding $false))
[IO.File]::WriteAllText("$app\Contents\PkgInfo", "APPL????", [Text.Encoding]::ASCII)

# 3) Icône : src\assets\AppIcon.icns (générée par build\make-logo.ps1 si absente)
$icnsSrc = Join-Path $root 'src\assets\AppIcon.icns'
if (-not (Test-Path $icnsSrc)) { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'make-logo.ps1'); if ($LASTEXITCODE -ne 0) { throw 'make-logo a échoué' } }
Copy-Item $icnsSrc "$app\Contents\Resources\AppIcon.icns"

# 4) Notice d'installation
$readme = @'
RBTools pour Mac
================

Installation
1. Double-cliquez sur RBTools-mac.tar.gz : le dossier RBTools.app apparaît.
2. Glissez RBTools.app dans le dossier Applications.
3. Premier lancement : clic droit (ou Ctrl+clic) sur RBTools.app > Ouvrir > Ouvrir.
   Si macOS refuse ("développeur non identifié" ou "endommagé") :
   Réglages Système > Confidentialité et sécurité > en bas, "Ouvrir quand même".
   N'utilisez pas de commande Terminal pour contourner cette vérification.
4. Sur un Mac Apple Silicon (M1, M2, M3, M4...), macOS propose d'installer Rosetta :
   acceptez (une seule fois).
5. Autorisez l'accès au réseau local quand macOS le demande
   (nécessaire pour parler au mélangeur ATEM et à la grille Videohub).

Utilisation
- RBTools s'ouvre dans une fenêtre Google Chrome ou Microsoft Edge s'ils sont installés
  (recommandé), sinon dans Safari.
- RBTools n'a pas d'icône dans le Dock : pour le fermer, utilisez le bouton
  "Quitter RBTools" sur l'écran d'accueil (clic sur RBTOOLS en haut à gauche).
  Sinon il se ferme tout seul 20 minutes après la fermeture de la fenêtre.
- Relancer RBTools.app rouvre la fenêtre si l'application tourne déjà.
- Les projets .json et les XML ATEM sont les mêmes que sur Windows.
- Mises à jour : quand une nouvelle version sort, l'écran d'accueil affiche
  "Nouvelle version disponible" ; "Mettre à jour" remplace RBTools.app et le relance.
  Gardez RBTools.app dans Applications (ou un dossier où vous pouvez écrire).
- Tablette : RBMagic > Tablette > Activer l'accès tablette, puis scanner le QR code
  depuis la tablette (même réseau). Acceptez les connexions entrantes si macOS le demande.
'@
[IO.File]::WriteAllText((Join-Path $stage 'LISEZMOI.txt'), $readme.Replace("`r`n", "`n"), (New-Object Text.UTF8Encoding $false))

# 5) Archive .tar.gz avec les droits Unix (l'exécutable doit être en 0755)
$spec = Join-Path $stage 'rbtools.mtree'
$files = @(
  @('RBTools.app', 'dir', '0755', $null), @('RBTools.app/Contents', 'dir', '0755', $null),
  @('RBTools.app/Contents/MacOS', 'dir', '0755', $null), @('RBTools.app/Contents/Resources', 'dir', '0755', $null),
  @('RBTools.app/Contents/MacOS/RBTools', 'file', '0755', 'RBTools.app/Contents/MacOS/RBTools'),
  @('RBTools.app/Contents/Info.plist', 'file', '0644', 'RBTools.app/Contents/Info.plist'),
  @('RBTools.app/Contents/PkgInfo', 'file', '0644', 'RBTools.app/Contents/PkgInfo'),
  @('RBTools.app/Contents/Resources/AppIcon.icns', 'file', '0644', 'RBTools.app/Contents/Resources/AppIcon.icns'),
  @('LISEZMOI.txt', 'file', '0644', 'LISEZMOI.txt')
)
$lines = @('#mtree')
foreach ($f in $files) { $l = "./$($f[0]) type=$($f[1]) mode=$($f[2]) uname=root gname=wheel"; if ($f[3]) { $l += " contents=$($f[3])" }; $lines += $l }   # chemins en ./ : sinon mtree les rattache au dernier dossier
[IO.File]::WriteAllText($spec, ($lines -join "`n") + "`n", [Text.Encoding]::ASCII)
$tgz = Join-Path $out 'RBTools-mac.tar.gz'
if (Test-Path $tgz) { Remove-Item $tgz -Force }
Push-Location $stage
try { & "$env:WINDIR\System32\tar.exe" -czf $tgz "@rbtools.mtree"; if ($LASTEXITCODE -ne 0) { throw "tar a échoué" } } finally { Pop-Location }
Remove-Item $spec -Force
Copy-Item (Join-Path $stage 'LISEZMOI.txt') (Join-Path $out 'LISEZMOI.txt') -Force

# 6) Ménage : fichiers intermédiaires (régénérés à chaque compilation)
foreach ($d in @($work, (Join-Path $mac 'bin'), (Join-Path $mac 'obj'))) { if (Test-Path $d) { Remove-Item $d -Recurse -Force } }
Write-Output "OK : $tgz (version $($v.version))"
