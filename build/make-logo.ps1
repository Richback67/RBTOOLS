# Génère les images du logo RBTools à partir de la même géométrie que src\assets\logo.svg :
#   src\assets\app.ico         icône Windows (16 à 256 px)
#   src\assets\AppIcon.icns    icône macOS (128 à 1024 px)
#   src\assets\logo-1024.png   logo seul
#   src\assets\social-preview.png  image d'aperçu GitHub (1280x640)
# Usage : powershell -ExecutionPolicy Bypass -File build\make-logo.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$assets = Join-Path $root 'src\assets'
New-Item -ItemType Directory -Force $assets | Out-Null

function C([int]$a, [int]$r, [int]$g, [int]$b) { return [System.Drawing.Color]::FromArgb($a, $r, $g, $b) }
function Pt([float]$x, [float]$y) { return New-Object System.Drawing.PointF $x, $y }

function New-RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc(($x + $w - $d), $y, $d, $d, 270, 90)
  $p.AddArc(($x + $w - $d), ($y + $h - $d), $d, $d, 0, 90)
  $p.AddArc($x, ($y + $h - $d), $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# Dessine l'icône dans le repère 512x512 (la transformation est appliquée par l'appelant)
function Draw-Icon($g, [int]$px) {
  $tile = New-RoundRect 24 24 464 464 104
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (Pt 0 24), (Pt 0 488), (C 255 46 46 46), (C 255 17 17 17)
  $g.FillPath($bg, $tile)

  $oldClip = $g.Clip
  $g.SetClip($tile)
  if ($px -ge 48) {
    # grille de crosspoints
    $dot = New-Object System.Drawing.SolidBrush (C 18 255 255 255)
    for ($yy = 24; $yy -lt 488; $yy += 32) { for ($xx = 24; $xx -lt 488; $xx += 32) { $g.FillEllipse($dot, ($xx - 2.2), ($yy - 2.2), 4.4, 4.4) } }
  }
  # halo du tally
  $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $glowPath.AddEllipse(340, 44, 128, 128)
  $glow = New-Object System.Drawing.Drawing2D.PathGradientBrush $glowPath
  $glow.CenterColor = (C 140 139 124 246)
  $glow.SurroundColors = [System.Drawing.Color[]]@((C 0 139 124 246))
  $g.FillPath($glow, $glowPath)
  $g.Clip = $oldClip

  if ($px -ge 32) {
    $edge = New-Object System.Drawing.Pen (C 26 255 255 255), 3
    $inner = New-RoundRect 25.5 25.5 461 461 102.5
    $g.DrawPath($edge, $inner)
  }

  # Monogramme RB (traits épais, extrémités arrondies)
  $fg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (Pt 0 137), (Pt 0 375), (C 255 255 255 255), (C 255 180 180 180)
  $pen = New-Object System.Drawing.Pen $fg, 44
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  $r = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r.AddLine(122, 352, 122, 160); $r.AddLine(122, 160, 187, 160)
  $r.AddArc(136, 160, 102, 102, 270, 180)
  $r.AddLine(187, 262, 122, 262)
  $r.StartFigure(); $r.AddLine(172, 262, 234, 352)
  $g.DrawPath($pen, $r)
  $b = New-Object System.Drawing.Drawing2D.GraphicsPath
  $b.AddLine(306, 352, 306, 160); $b.AddLine(306, 160, 361, 160)
  $b.AddArc(310, 160, 102, 102, 270, 180)
  $b.AddLine(361, 262, 306, 262); $b.AddLine(306, 262, 366, 262)
  $b.AddArc(321, 262, 90, 90, 270, 180)
  $b.AddLine(366, 352, 306, 352)
  $g.DrawPath($pen, $b)

  # Tally orange
  $tPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $tPath.AddEllipse(380, 84, 48, 48)
  $tally = New-Object System.Drawing.Drawing2D.PathGradientBrush $tPath
  $tally.CenterPoint = (Pt 397 99)
  $tally.CenterColor = (C 255 214 206 255)
  $tally.SurroundColors = [System.Drawing.Color[]]@((C 255 91 72 214))
  $blend = New-Object System.Drawing.Drawing2D.ColorBlend 3
  $blend.Colors = [System.Drawing.Color[]]@((C 255 91 72 214), (C 255 139 124 246), (C 255 214 206 255))
  $blend.Positions = [float[]]@(0, 0.55, 1)
  $tally.InterpolationColors = $blend
  $g.FillPath($tally, $tPath)
}

function New-Graphics($bmp) {
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
  $g.TextRenderingHint = 'AntiAliasGridFit'; $g.InterpolationMode = 'HighQualityBicubic'
  return $g
}

function Get-IconPng([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = New-Graphics $bmp
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.ScaleTransform(($size / 512.0), ($size / 512.0))
  Draw-Icon $g $size
  $g.Dispose()
  $ms = New-Object IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  return , $ms.ToArray()
}

# ---------- PNG 1024 ----------
[IO.File]::WriteAllBytes((Join-Path $assets 'logo-1024.png'), (Get-IconPng 1024))

# ---------- ICO Windows (entrées PNG) ----------
$icoSizes = @(16, 24, 32, 48, 64, 128, 256)
$pngs = @{}; foreach ($s in $icoSizes) { $pngs[$s] = Get-IconPng $s }
$fs = [IO.File]::Create((Join-Path $assets 'app.ico'))
$w = New-Object IO.BinaryWriter $fs
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]$icoSizes.Count)
$offset = 6 + 16 * $icoSizes.Count
foreach ($s in $icoSizes) {
  $dim = if ($s -ge 256) { 0 } else { $s }
  $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
  $w.Write([UInt16]1); $w.Write([UInt16]32)
  $w.Write([UInt32]$pngs[$s].Length); $w.Write([UInt32]$offset)
  $offset += $pngs[$s].Length
}
foreach ($s in $icoSizes) { $w.Write($pngs[$s]) }
$w.Close()

# ---------- ICNS macOS (entrées PNG, tailles en big-endian) ----------
function Write-BE32($writer, [int]$v) { $bytes = [BitConverter]::GetBytes([int]$v); [Array]::Reverse($bytes); $writer.Write($bytes) }
$icns = @(@('ic07', 128), @('ic08', 256), @('ic09', 512), @('ic10', 1024))
$parts = @(); $total = 8
foreach ($e in $icns) { $data = Get-IconPng $e[1]; $parts += , @($e[0], $data); $total += 8 + $data.Length }
$fs = [IO.File]::Create((Join-Path $assets 'AppIcon.icns'))
$w = New-Object IO.BinaryWriter $fs
$w.Write([Text.Encoding]::ASCII.GetBytes('icns')); Write-BE32 $w $total
foreach ($p in $parts) { $w.Write([Text.Encoding]::ASCII.GetBytes($p[0])); Write-BE32 $w (8 + $p[1].Length); $w.Write($p[1]) }
$w.Close()

# ---------- Aperçu GitHub (1280x640) ----------
$bmp = New-Object System.Drawing.Bitmap 1280, 640, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = New-Graphics $bmp
$band = New-Object System.Drawing.Drawing2D.LinearGradientBrush (Pt 0 0), (Pt 0 640), (C 255 28 28 28), (C 255 10 10 10)
$g.FillRectangle($band, 0, 0, 1280, 640)
$dot = New-Object System.Drawing.SolidBrush (C 10 255 255 255)
for ($yy = 16; $yy -lt 640; $yy += 32) { for ($xx = 16; $xx -lt 1280; $xx += 32) { $g.FillEllipse($dot, ($xx - 1.6), ($yy - 1.6), 3.2, 3.2) } }
$state = $g.Save()
$g.TranslateTransform(96, 160); $g.ScaleTransform(0.625, 0.625)
Draw-Icon $g 320
$g.Restore($state)
$f1 = New-Object System.Drawing.Font 'Segoe UI', 104, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$f2 = New-Object System.Drawing.Font 'Segoe UI', 34, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$f3 = New-Object System.Drawing.Font 'Segoe UI', 34, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$x0 = 460
$xx = $x0
foreach ($ch in 'RBTOOLS'.ToCharArray()) {
  $g.DrawString([string]$ch, $f1, (New-Object System.Drawing.SolidBrush (C 255 236 236 236)), $xx, 214)
  $xx += $g.MeasureString([string]$ch, $f1, 1000, [System.Drawing.StringFormat]::GenericTypographic).Width + 14
}
$g.FillRectangle((New-Object System.Drawing.SolidBrush (C 255 139 124 246)), ($x0 + 6), 352, 72, 7)
$g.DrawString('Utilitaires pour la régie vidéo', $f2, (New-Object System.Drawing.SolidBrush (C 255 154 154 154)), ($x0 + 2), 380)
$g.DrawString('RBMagic · RB Pattern · RBLED', $f3, (New-Object System.Drawing.SolidBrush (C 255 139 124 246)), ($x0 + 2), 428)
$g.Dispose()
$bmp.Save((Join-Path $assets 'social-preview.png'), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()

Write-Output "OK : logo généré dans $assets"
