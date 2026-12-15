# Ajoute à la base commune (src\cablage\donnees\communaute.js) les fiches proposées par les utilisateurs.
# Entrée : un fichier texte (e-mail enregistré, code « RBT1.… » seul, plusieurs à la suite) ou une base exportée (.json).
# Usage : powershell -ExecutionPolicy Bypass -File build\base-commune.ps1 -Fichier proposition.txt [-Liste]
#   -Liste : montre le contenu sans rien écrire. Une fiche de même identifiant est remplacée.
# La base est contrôlée ensuite par src\cablage\tests ; en cas d'erreur, le fichier d'origine est remis.
param([Parameter(Mandatory = $true)][string]$Fichier, [switch]$Liste)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$cible = Join-Path $root 'src\cablage\donnees\communaute.js'
$utf8 = New-Object Text.UTF8Encoding $false
$types = 'connecteurs', 'signaux', 'categories', 'cables', 'appareils', 'racks'

function Read-Proposition([string]$texte) {
  $codes = [regex]::Matches($texte, 'RBT([01])\.([A-Za-z0-9_\-\s]+)\.')
  if (-not $codes.Count) { return , @($texte | ConvertFrom-Json) }
  $r = foreach ($c in $codes) {
    $b = ($c.Groups[2].Value -replace '\s', '').Replace('-', '+').Replace('_', '/')
    $octets = [Convert]::FromBase64String($b.PadRight([math]::Ceiling($b.Length / 4) * 4, '='))
    if ($c.Groups[1].Value -eq '1') {
      $flux = New-Object IO.Compression.DeflateStream((New-Object IO.MemoryStream(, $octets)), [IO.Compression.CompressionMode]::Decompress)
      $json = (New-Object IO.StreamReader($flux, $utf8)).ReadToEnd()
    } else { $json = $utf8.GetString($octets) }
    $json | ConvertFrom-Json
  }
  return , @($r)
}

$fiches = @{}; foreach ($t in $types) { $fiches[$t] = New-Object Collections.Specialized.OrderedDictionary }
# Fiches déjà acceptées : une par ligne dans le fichier
$avant = [IO.File]::ReadAllText($cible, $utf8)
$type = ''
foreach ($l in $avant -split "`r?`n") {
  if ($l -match '^    "?(\w+)"?: \[$') { $type = $Matches[1] }
  elseif ($type -and $l -match '^      (\{.*\}),?$') { $j = $Matches[1]; $fiches[$type][($j | ConvertFrom-Json).id] = $j }
  elseif ($l -match '^    \],?$') { $type = '' }
}
$n = 0
foreach ($p in (Read-Proposition ([IO.File]::ReadAllText((Resolve-Path $Fichier), $utf8)))) {
  if ($p.format -ne 'rbtools.cablage.db') { throw "Ce fichier ne contient ni proposition, ni base d'équipements." }
  foreach ($t in $types) {
    foreach ($e in @($p.elements.$t)) {
      if (-not $e) { continue }
      $e.PSObject.Properties.Remove('_etat')
      # sans page constructeur, la fiche reste « à vérifier »
      if ($t -in 'appareils', 'racks' -and -not $e.source) { $e | Add-Member -NotePropertyName verifie -NotePropertyValue $false -Force }
      $etat = if ($fiches[$t].Contains($e.id)) { 'remplacée' } else { 'ajoutée' }
      $fiches[$t][$e.id] = ConvertTo-Json $e -Depth 12 -Compress
      Write-Output ("{0,-12} {1} : {2} ({3} ports)" -f $t, $e.id, $etat, @($e.ports | Where-Object { $_ }).Count)
      $n++
    }
  }
}
if ($Liste) { return }
if (-not $n) { throw 'Aucune fiche à ajouter.' }
$blocs = foreach ($t in $types) { if ($fiches[$t].Count) { "    ${t}: [`n      " + (@($fiches[$t].Values) -join ",`n      ") + "`n    ]" } }
$i = $avant.IndexOf('  const ajouts = {'); $k = $avant.IndexOf("`n  };", $i)
[IO.File]::WriteAllText($cible, $avant.Substring(0, $i) + "  const ajouts = {`n" + ($blocs -join ",`n") + $avant.Substring($k), $utf8)
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'src\cablage\tests\lancer-tests.ps1')
if ($LASTEXITCODE -ne 0) { [IO.File]::WriteAllText($cible, $avant, $utf8); throw 'Fiches refusées par les contrôles : la base commune n''a pas été modifiée.' }
Write-Output "OK : $n fiche(s) dans la base commune. Elles partent avec la prochaine version."
