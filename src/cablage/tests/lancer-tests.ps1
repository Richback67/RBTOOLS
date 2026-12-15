# Lance tests.html dans Chrome headless et affiche #resultat puis #details.
# Code de sortie : 0 si #resultat commence par "OK", sinon 1.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if(-not (Test-Path $chrome)){ $chrome = "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" }
if(-not (Test-Path $chrome)){ Write-Host "ECHEC : Chrome introuvable"; exit 1 }

$page = (Resolve-Path (Join-Path $PSScriptRoot 'tests.html')).Path
$url = ([System.Uri]$page).AbsoluteUri   # encode espaces et accents
$profil = Join-Path ([System.IO.Path]::GetTempPath()) ("cablage-chrome-" + [guid]::NewGuid().ToString('N'))
$sortie = Join-Path ([System.IO.Path]::GetTempPath()) ("cablage-dom-" + [guid]::NewGuid().ToString('N') + ".html")
$erreur = $sortie + ".err"
try{
  Start-Process $chrome -ArgumentList "--headless=new","--disable-gpu","--no-first-run","--user-data-dir=$profil","--virtual-time-budget=5000","--dump-dom",$url `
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
