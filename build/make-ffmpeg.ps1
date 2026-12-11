# Prépare les zips ffmpeg joints aux releases GitHub (installés par le bouton « Installer ffmpeg » de RBTools).
# Placez d'abord les programmes ffmpeg (builds statiques GPL avec libx264, libx265 et libsnappy pour le HAP) dans :
#   dist\ffmpeg\windows\ffmpeg.exe     dist\ffmpeg\mac-x64\ffmpeg     dist\ffmpeg\mac-arm64\ffmpeg
# et le texte de la licence GPL v3 dans dist\ffmpeg\COPYING.GPLv3.txt (https://www.gnu.org/licenses/gpl-3.0.txt).
# Chaque dossier peut contenir un SOURCE.txt : provenance du build et adresse du code source correspondant (obligatoire avec la GPL).
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File build\make-ffmpeg.ps1
# Sortie : dist\ffmpeg\ffmpeg-windows.zip, ffmpeg-mac-x64.zip, ffmpeg-mac-arm64.zip (release.ps1 les joint à la release)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'dist\ffmpeg'
$gpl = Join-Path $dir 'COPYING.GPLv3.txt'
if (-not (Test-Path $gpl)) { throw "Licence absente : $gpl (https://www.gnu.org/licenses/gpl-3.0.txt)" }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$notice = @'
ffmpeg pour RBTools
===================

Ce dossier contient ffmpeg (https://ffmpeg.org), un logiciel libre distribué sous licence GNU GPL version 3
(voir COPYING.GPLv3.txt). RBTools l'utilise pour l'export vidéo de RBPattern (HAP, ProRes, H.264, H.265).
ffmpeg n'est pas modifié ; il est livré tel quel, à côté de RBTools, qui reste sous licence MIT.
Provenance du build et code source correspondant : voir SOURCE.txt.

ffmpeg for RBTools: ffmpeg (https://ffmpeg.org) is free software under the GNU GPL version 3 (see COPYING.GPLv3.txt).
RBTools uses it for RBPattern video export. It is shipped unmodified, next to RBTools (MIT license).
Build origin and corresponding source code: see SOURCE.txt.
'@

$made = 0
foreach ($p in @(@('windows', 'ffmpeg.exe'), @('mac-x64', 'ffmpeg'), @('mac-arm64', 'ffmpeg')))
{
  $src = Join-Path $dir $p[0]; $bin = Join-Path $src $p[1]
  if (-not (Test-Path $bin)) { Write-Warning "Absent, zip non créé : $bin"; continue }
  $zip = Join-Path $dir "ffmpeg-$($p[0]).zip"
  if (Test-Path $zip) { Remove-Item $zip -Force }
  $z = [IO.Compression.ZipFile]::Open($zip, 'Create')
  try
  {
    $e = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $bin, $p[1], 'Optimal')
    if ($p[1] -eq 'ffmpeg') { $e.ExternalAttributes = 0x81ED -shl 16 }   # -rwxr-xr-x (RBTools refait le chmod de toute façon)
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $gpl, 'COPYING.GPLv3.txt', 'Optimal') | Out-Null
    $w = New-Object IO.StreamWriter(($z.CreateEntry('LISEZMOI-ffmpeg.txt')).Open(), (New-Object Text.UTF8Encoding $false))
    $w.Write($notice.Replace("`r`n", "`n")); $w.Close()
    $s = Join-Path $src 'SOURCE.txt'
    if (Test-Path $s) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $s, 'SOURCE.txt', 'Optimal') | Out-Null }
    else { Write-Warning "SOURCE.txt absent pour $($p[0]) : indiquez la provenance et le code source (GPL)" }
  }
  finally { $z.Dispose() }
  Write-Output ("OK : {0} ({1:N0} Mo)" -f $zip, ((Get-Item $zip).Length / 1MB))
  $made++
}
if ($made -eq 0) { throw "Aucun ffmpeg trouvé dans $dir" }
