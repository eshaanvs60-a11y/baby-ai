# Serves the app folder at http://localhost:8765 so the browser allows camera + microphone,
# then opens it in Chrome (or Edge). Only this computer can reach it. Close the window to stop.
param([switch]$NoBrowser)
$port = 8765
$url  = "http://localhost:$port/"
$dir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = [IO.Path]::GetFullPath((Join-Path $dir 'app'))
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.webmanifest'='application/manifest+json';
            '.json'='application/json'; '.png'='image/png'; '.css'='text/css' }

function Open-Baby {
  if ($NoBrowser) { return }
  $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
              "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
              "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($chrome) { Start-Process $chrome $url }
  else { try { Start-Process 'msedge' $url } catch { Start-Process $url } }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() }
catch {
  Write-Host "Port $port is already in use. The baby is probably already running; opening it."
  Open-Baby; Start-Sleep 3; exit
}

Write-Host ""
Write-Host "  Digital Baby is running at $url"
Write-Host "  Keep this window open while you play. Close it to stop."
Write-Host ""
Open-Baby

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($path -eq '/') { $path = '/index.html' }
    $full = [IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
    if ($full.StartsWith($root + [IO.Path]::DirectorySeparatorChar) -and (Test-Path $full -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($full)
      $ext = [IO.Path]::GetExtension($full).ToLower()
      $res.ContentType = $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
      $res.Headers.Add('Cache-Control', 'no-cache')
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $res.StatusCode = 404 }
  } catch { $res.StatusCode = 500 }
  $res.Close()
}
