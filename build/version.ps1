# Numéro de version unique : version.json (racine du dépôt). Appelé par build-windows.ps1 et build-mac.ps1.
# Écrit src\shared\AppInfo.cs (version, étape, dépôt GitHub des mises à jour) et renvoie l'objet version.
$root = Split-Path -Parent $PSScriptRoot
$v = Get-Content (Join-Path $root 'version.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($v.version -notmatch '^\d+\.\d+\.\d+$') { throw "version.json : « version » doit être de la forme 1.2.3" }
if ($v.repo -and $v.repo -notmatch '^[A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+$') { throw "version.json : « repo » doit être de la forme proprietaire/depot" }
$q = { param($s) ([string]$s).Replace('\', '\\').Replace('"', '\"') }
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
}
"@
[IO.File]::WriteAllText((Join-Path $root 'src\shared\AppInfo.cs'), $cs, (New-Object Text.UTF8Encoding $false))
$v
