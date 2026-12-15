# Lance editeur-fumee.html (essai de fumée de l'éditeur) dans Chrome headless et affiche #resultat puis #details.
# -Mesure : mesures de fluidité seules, sans temps virtuel (vrais temps de rendu).
param([switch]$Mesure)
# Code de sortie : 0 si #resultat commence par "OK", sinon 1.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if(-not (Test-Path $chrome)){ $chrome = "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" }
if(-not (Test-Path $chrome)){ Write-Host "ECHEC : Chrome introuvable"; exit 1 }

$page = (Resolve-Path (Join-Path $PSScriptRoot 'editeur-fumee.html')).Path
$url = ([System.Uri]$page).AbsoluteUri   # encode espaces et accents
if($Mesure){ $url += "?mesure"; $budget = "--disable-extensions" } else { $budget = "--virtual-time-budget=40000" }
$profil = Join-Path ([System.IO.Path]::GetTempPath()) ("rbwire-fumee-" + [guid]::NewGuid().ToString('N'))
$sortie = Join-Path ([System.IO.Path]::GetTempPath()) ("rbwire-dom-" + [guid]::NewGuid().ToString('N') + ".html")
$erreur = $sortie + ".err"
try{
  Start-Process $chrome -ArgumentList "--headless=new","--disable-gpu","--no-first-run","--user-data-dir=$profil","--allow-file-access-from-files","--window-size=1700,1100",$budget,"--dump-dom",$url `
    -RedirectStandardOutput $sortie -RedirectStandardError $erreur -Wait -NoNewWindow
  $dom = [System.IO.File]::ReadAllText($sortie, [System.Text.Encoding]::UTF8)
}finally{
  Remove-Item $sortie, $erreur -Force -ErrorAction SilentlyContinue
  Remove-Item $profil -Recurse -Force -ErrorAction SilentlyContinue
}
function Decoder([string]$s){ [System.Net.WebUtility]::HtmlDecode(($s -replace '<[^>]+>','')) }
$m = [regex]::Match($dom, '<div id="resultat"[^>]*>(.*?)</div>', 'Singleline')
$resultat = if($m.Success){ (Decoder $m.Groups[1].Value).Trim() } else { "ECHEC : #resultat introuvable" }
Write-Host $resultat
$d = [regex]::Match($dom, '<ul id="details"[^>]*>(.*?)</ul>', 'Singleline')
if($d.Success){
  foreach($li in [regex]::Matches($d.Groups[1].Value, '<li[^>]*>(.*?)</li>', 'Singleline')){ Write-Host ("  - " + (Decoder $li.Groups[1].Value)) }
}
if($resultat.StartsWith('OK')){ exit 0 } else { exit 1 }
