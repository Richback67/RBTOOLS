# Numéro de version unique : version.json (racine du dépôt). Appelé par build-windows.ps1 et build-mac.ps1.
# Écrit src\shared\AppInfo.cs (version, étape, dépôt GitHub des mises à jour) et renvoie l'objet version.
$root = Split-Path -Parent $PSScriptRoot
$v = Get-Content (Join-Path $root 'version.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($v.version -notmatch '^\d+\.\d+\.\d+$') { throw "version.json : « version » doit être de la forme 1.2.3" }
if ($v.repo -and $v.repo -notmatch '^[A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+$') { throw "version.json : « repo » doit être de la forme proprietaire/depot" }
$q = { param($s) ([string]$s).Replace('\', '\\').Replace('"', '\"') }
# Clé publique des mises à jour (build\cle-maj.txt, écrite par build\cle-signature.ps1) : « module|exposant » en base64.
# Absente, les versions compilées vérifient l'empreinte SHA-256 donnée par GitHub, mais pas de signature.
$cf = Join-Path $PSScriptRoot 'cle-maj.txt'
$cle = if (Test-Path $cf) { (Get-Content $cf -Raw).Trim() } else { '' }
if ($cle -and $cle -notmatch '^[A-Za-z0-9+/=]+\|[A-Za-z0-9+/=]+$') { throw "build\cle-maj.txt illisible" }
$cs = @"
// Généré par build\version.ps1 depuis version.json : ne pas modifier à la main.
using System.Reflection;
[assembly: AssemblyVersion(AppInfo.Version + ".0")]
[assembly: AssemblyFileVersion(AppInfo.Version + ".0")]
static class AppInfo
{
    public const string Version = "$(& $q $v.version)";
    public const string Stage = "$(& $q $v.stage)";
    public const string Repo = "$(& $q $v.repo)";
    public static readonly string CleMaj = "$cle";   // clé publique des mises à jour (vide : pas de signature exigée)
}
"@
[IO.File]::WriteAllText((Join-Path $root 'src\shared\AppInfo.cs'), $cs, (New-Object Text.UTF8Encoding $false))
$v
