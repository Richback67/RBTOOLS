# Assemble la page servie par RBTools : src\app\app.html + RBWire et la base Câblage, chacun réduit à une seule page.
# app.html reste un fichier autonome (application Windows, application Mac et version navigateur). Sortie : .build\app.html
# Usage : appelé par build-windows.ps1 et build-mac.ps1 ; renvoie le chemin de la page.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$src = Join-Path $root 'src'
$utf8 = New-Object Text.UTF8Encoding $false
function Read-Text([string]$p) { if (-not (Test-Path -LiteralPath $p)) { throw "Fichier introuvable : $p" }; return [IO.File]::ReadAllText($p, $utf8).Replace("`r`n", "`n") }

# Page d'un outil avec ses feuilles de style et ses scripts à l'intérieur
function Join-Page([string]$page) {
  $dir = Split-Path -Parent $page
  $html = Read-Text $page
  $html = [regex]::Replace($html, '<link rel="stylesheet" href="([^"]+)">', { param($m) "<style>`n" + (Read-Text (Join-Path $dir $m.Groups[1].Value)) + "</style>" })
  $html = [regex]::Replace($html, '<script src="([^"]+)"></script>', { param($m) "<script>`n" + (Read-Text (Join-Path $dir $m.Groups[1].Value)).Replace('</script', '<\/script') + "</script>" })
  if ($html -match '<script src=|<link rel="stylesheet"') { throw "Un fichier de $page n'a pas été intégré" }
  return $html
}
# La page est rangée dans un <script type="text/plain"> : « </script » et « <!-- » y sont neutralisés (remis par rwDoc dans app.html)
function Add-Page([string]$app, [string]$id, [string]$page) {
  $vide = '<script type="text/plain" id="' + $id + '"></script>'
  if ($app.IndexOf($vide) -lt 0) { throw "Emplacement $id introuvable dans app.html" }
  $doc = (Join-Page $page).Replace('</script', '<§/script').Replace('<!--', '<§!--')
  return $app.Replace($vide, '<script type="text/plain" id="' + $id + '">' + $doc + '</script>')
}

$app = Read-Text (Join-Path $src 'app\app.html')
$app = Add-Page $app 'rbwireDoc' (Join-Path $src 'rbwire\index.html')
$app = Add-Page $app 'cablageDoc' (Join-Path $src 'cablage\editeur.html')
$out = Join-Path $root '.build'
New-Item -ItemType Directory -Force $out | Out-Null
$file = Join-Path $out 'app.html'
[IO.File]::WriteAllText($file, $app, $utf8)
Write-Output $file
