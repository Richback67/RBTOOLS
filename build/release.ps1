# Prépare une release : compile Windows et Mac, puis réunit dans dist\release-<version>\ les fichiers à joindre
# sur GitHub (noms fixes, attendus par la mise à jour automatique) et le texte de la release tiré de CHANGELOG.md.
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File build\release.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$v = & (Join-Path $PSScriptRoot 'version.ps1')
$ver = $v.version
if (-not $v.repo) { Write-Warning "version.json : « repo » est vide. Les versions compilées ne chercheront pas de mises à jour. Renseignez proprietaire/depot avant de publier." }

& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'build-windows.ps1'); if ($LASTEXITCODE -ne 0) { throw 'Compilation Windows échouée' }
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'build-mac.ps1'); if ($LASTEXITCODE -ne 0) { throw 'Compilation Mac échouée' }

$out = Join-Path $root "dist\release-$ver"
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item (Join-Path $root 'dist\windows\RBTools.exe') $out
Copy-Item (Join-Path $root 'dist\mac\RBTools-mac.tar.gz') $out
Copy-Item (Join-Path $root 'dist\windows\RBMagic (navigateur).html') $out
# ffmpeg fourni à part (zips préparés par build\make-ffmpeg.ps1) : jamais un ffmpeg.exe nu, que les anciennes
# versions (2.6.0 et avant) prendraient pour la mise à jour de RBTools.exe
foreach ($z in @('ffmpeg-windows.zip', 'ffmpeg-mac-x64.zip', 'ffmpeg-mac-arm64.zip'))
{
  $zp = Join-Path $root "dist\ffmpeg\$z"
  if (Test-Path $zp) { Copy-Item $zp $out } else { Write-Warning "$z absent (build\make-ffmpeg.ps1) : le bouton « Installer ffmpeg » ne le trouvera que dans une release qui le contient" }
}

# Texte de la release : section de cette version dans CHANGELOG.md
$log = Get-Content (Join-Path $root 'CHANGELOG.md') -Raw -Encoding UTF8
# (section bilingue : la partie anglaise commence par « ## 🇬🇧 English » ; l'application n'affiche que la langue choisie)
$m = [regex]::Match($log, "(?ms)^## $([regex]::Escape($ver))\b.*?(?=^## \d|\z)")
$notes = if ($m.Success) { $m.Value.Trim() } else { "## $ver" }
$instFr = "**Installation** : Windows : RBTools.exe · Mac : RBTools-mac.tar.gz. ffmpeg (export vidéo) : installé par RBTools, ou ffmpeg-windows.zip, ffmpeg-mac-arm64.zip (Apple Silicon), ffmpeg-mac-x64.zip (Intel). Les versions déjà installées proposent la mise à jour au lancement."
$instEn = "**Installation**: Windows: RBTools.exe · Mac: RBTools-mac.tar.gz. ffmpeg (video export): installed by RBTools, or ffmpeg-windows.zip, ffmpeg-mac-arm64.zip (Apple Silicon), ffmpeg-mac-x64.zip (Intel). Installed versions offer the update at launch."
$en = [regex]::Match($notes, "(?m)^#{2,4}\s*" + [char]::ConvertFromUtf32(0x1F1EC) + [char]::ConvertFromUtf32(0x1F1E7) + ".*$")
if ($en.Success) { $notes = $notes.Substring(0, $en.Index).TrimEnd() + "`n`n$instFr`n`n" + $notes.Substring($en.Index).TrimEnd() + "`n`n$instEn" }
else { $notes += "`n`n$instFr" }
[IO.File]::WriteAllText((Join-Path $out 'NOTES.md'), $notes, (New-Object Text.UTF8Encoding $false))

$hash = Get-ChildItem $out -File | ForEach-Object { '{0}  {1}' -f (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower(), $_.Name }
[IO.File]::WriteAllLines((Join-Path $out 'SHA256.txt'), $hash)

Write-Output ""
Write-Output "Release $ver prête dans $out"
Write-Output "Sur GitHub : Releases > Draft a new release > tag v$ver > coller NOTES.md > joindre RBTools.exe, RBTools-mac.tar.gz et les zips ffmpeg-*.zip (jamais un ffmpeg.exe nu) > Publish."
