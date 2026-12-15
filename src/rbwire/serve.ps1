# Serveur statique local pour RBWire : sert le dossier PARENT de rbwire/ (pour atteindre ../cablage/)
# sur http://localhost:<Port>/rbwire/index.html
param([int]$Port = 8767)
$ErrorActionPreference = 'Stop'
$racine = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\') + '\'
$types = @{
  '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.json'='application/json; charset=utf-8'
  '.css'='text/css; charset=utf-8'; '.svg'='image/svg+xml'
}
$ecouteur = New-Object System.Net.HttpListener
$ecouteur.Prefixes.Add("http://localhost:$Port/")
$ecouteur.Start()
Write-Host "RBWire : http://localhost:$Port/rbwire/index.html (dossier $racine)"
try{
  while($ecouteur.IsListening){
    $ctx = $ecouteur.GetContext()
    $rep = $ctx.Response
    $rep.Headers.Add('Cache-Control', 'no-store')
    try{
      $chemin = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if($chemin -eq ''){ $chemin = 'rbwire/index.html' }
      $complet = [System.IO.Path]::GetFullPath((Join-Path $racine $chemin.Replace('/','\')))
      if(-not $complet.StartsWith($racine, [System.StringComparison]::OrdinalIgnoreCase)){
        $rep.StatusCode = 403
      }elseif(-not (Test-Path -LiteralPath $complet -PathType Leaf)){
        $rep.StatusCode = 404
      }else{
        $ext = [System.IO.Path]::GetExtension($complet).ToLowerInvariant()
        $rep.ContentType = if($types.ContainsKey($ext)){ $types[$ext] } else { 'application/octet-stream' }
        $octets = [System.IO.File]::ReadAllBytes($complet)
        $rep.ContentLength64 = $octets.Length
        $rep.OutputStream.Write($octets, 0, $octets.Length)
      }
    }catch{
      $rep.StatusCode = 500
    }finally{
      $rep.Close()
    }
  }
}finally{
  $ecouteur.Stop()
}
