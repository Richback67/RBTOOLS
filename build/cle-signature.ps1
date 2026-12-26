# Crée la clé qui signe les mises à jour de RBTools (une seule fois), ou réécrit la partie publique depuis une clé existante.
# Usage (depuis la racine du dépôt) : powershell -ExecutionPolicy Bypass -File build\cle-signature.ps1
# - Clé privée : %USERPROFILE%\.rbtools\signature-rbtools.pfx, protégée par un mot de passe demandé ici. Elle ne va ni dans le dépôt,
#   ni dans OneDrive : pour publier depuis un autre ordinateur, copiez ce fichier au même endroit (clé USB) et gardez-en une sauvegarde.
#   Perdue, les versions installées refuseront les suivantes : il faudra les réinstaller à la main.
# - Partie publique : build\cle-maj.txt, à versionner ; elle est inscrite dans RBTools à la compilation.
param([string]$Dossier = (Join-Path $env:USERPROFILE '.rbtools'), [Security.SecureString]$MotDePasse, [string]$Public)
$ErrorActionPreference = 'Stop'
$pfx = Join-Path $Dossier 'signature-rbtools.pfx'
$pub = if ($Public) { $Public } else { Join-Path $PSScriptRoot 'cle-maj.txt' }
if (Test-Path $pfx) {
  Write-Output "Clé existante : $pfx"
  $mdp = if ($MotDePasse) { $MotDePasse } else { Read-Host 'Mot de passe de la clé' -AsSecureString }
} else {
  $mdp = if ($MotDePasse) { $MotDePasse } else { Read-Host 'Choisissez un mot de passe pour la nouvelle clé (12 caractères au moins)' -AsSecureString }
  $bis = if ($MotDePasse) { $MotDePasse } else { Read-Host 'Répétez le mot de passe' -AsSecureString }
  $clair = { param($s) (New-Object Management.Automation.PSCredential 'x', $s).GetNetworkCredential().Password }
  if ((& $clair $mdp) -cne (& $clair $bis)) { throw 'Les deux mots de passe diffèrent' }
  if ((& $clair $mdp).Length -lt 12) { throw 'Mot de passe trop court' }
  New-Item -ItemType Directory -Force $Dossier | Out-Null
  # Clé créée en mémoire : elle ne passe par aucun magasin de Windows et n'existe que dans le fichier protégé
  $rsa = New-Object Security.Cryptography.RSACng 3072
  $dem = New-Object Security.Cryptography.X509Certificates.CertificateRequest('CN=RBTools mises a jour', $rsa, [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $c = $dem.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1), [DateTimeOffset]::Now.AddYears(20))
  [IO.File]::WriteAllBytes($pfx, $c.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $mdp))
  Write-Output "Clé créée : $pfx (faites-en une copie de sauvegarde hors ligne)"
}
$x = New-Object Security.Cryptography.X509Certificates.X509Certificate2($pfx, $mdp)
$p = [Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPublicKey($x).ExportParameters($false)
$ligne = [Convert]::ToBase64String($p.Modulus) + '|' + [Convert]::ToBase64String($p.Exponent)
if ((Test-Path $pub) -and (Get-Content $pub -Raw).Trim() -ne $ligne) { throw "build\cle-maj.txt contient une autre clé : les versions déjà installées ne reconnaîtraient pas celle-ci. Supprimez ce fichier pour confirmer le changement." }
[IO.File]::WriteAllText($pub, $ligne, (New-Object Text.UTF8Encoding $false))
Write-Output "Partie publique écrite dans $pub : à ajouter au dépôt. build\release.ps1 signera les prochaines versions."
