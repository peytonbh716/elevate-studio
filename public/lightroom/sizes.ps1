# Makes the two small copies of one photo on Windows, and the check number of each file. Used by Sizes.lua.
param([string]$from, [string]$page, [string]$thumb, [string]$note, [int]$pageMax, [int]$thumbMax)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Drawing
  Add-Type -TypeDefinition @'
public static class ElevateCrc {
  public static uint Of(byte[] b) {
    uint[] t = new uint[256];
    for (uint n = 0; n < 256; n++) { uint c = n; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1; t[n] = c; }
    uint r = 0xFFFFFFFFu;
    for (int i = 0; i < b.Length; i++) r = t[(r ^ b[i]) & 255] ^ (r >> 8);
    return r ^ 0xFFFFFFFFu;
  }
}
'@
  function Save-Size($img, [string]$to, [int]$max, [long]$quality) {
    $k = [Math]::Min(1.0, $max / [Math]::Max($img.Width, $img.Height))
    $w = [Math]::Max(1, [int][Math]::Round($img.Width * $k)); $h = [Math]::Max(1, [int][Math]::Round($img.Height * $k))
    $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
    $edge = New-Object System.Drawing.Imaging.ImageAttributes; $edge.SetWrapMode('TileFlipXY')
    $g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $w, $h)), 0, 0, $img.Width, $img.Height, 'Pixel', $edge)
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
    $opt = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $opt.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $quality)
    $bmp.Save($to, $codec, $opt); $g.Dispose(); $bmp.Dispose()
  }
  $img = [System.Drawing.Image]::FromFile($from)
  Save-Size $img $page $pageMax 86
  Save-Size $img $thumb $thumbMax 80
  $img.Dispose()
  $a = [ElevateCrc]::Of([System.IO.File]::ReadAllBytes($from)); $b = [ElevateCrc]::Of([System.IO.File]::ReadAllBytes($page))
  [System.IO.File]::WriteAllText($note, "$a`r`n$b`r`n", [System.Text.Encoding]::ASCII)
  exit 0
} catch { exit 1 }
