$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8765
$url = "http://127.0.0.1:$port/"
$listener = [System.Net.Sockets.TcpListener]::new([Net.IPAddress]::Parse("127.0.0.1"), $port)

$mime = @{
  ".html" = "text/html; charset=utf-8"
  ".css" = "text/css; charset=utf-8"
  ".js" = "application/javascript; charset=utf-8"
  ".xlsx" = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
}

function Write-HttpResponse($stream, [int]$status, [string]$contentType, [byte[]]$body) {
  $reason = if ($status -eq 200) { "OK" } elseif ($status -eq 404) { "Not Found" } else { "Server Error" }
  $headers = "HTTP/1.1 $status $reason`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
  $headerBytes = [Text.Encoding]::ASCII.GetBytes($headers)
  $stream.Write($headerBytes, 0, $headerBytes.Length)
  $stream.Write($body, 0, $body.Length)
}

try {
  $listener.Start()
} catch {
  Write-Host "Port $port is unavailable. Close the program using it and try again."
  throw
}

Start-Process $url
Write-Host "Attendance tool started: $url"
Write-Host "Close this window to stop the tool."

while ($true) {
  $client = $listener.AcceptTcpClient()
  try {
    $stream = $client.GetStream()
    $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::ASCII, $false, 4096, $true)
    $requestLine = $reader.ReadLine()
    while ($reader.ReadLine()) {}

    $target = "/"
    if ($requestLine -match "^[A-Z]+\s+([^\s]+)\s+HTTP/") { $target = $Matches[1] }
    $target = $target.Split("?")[0]
    $path = [Uri]::UnescapeDataString($target.TrimStart("/"))
    if ([string]::IsNullOrWhiteSpace($path)) { $path = "index.html" }

    $file = Join-Path $root $path
    $resolvedRoot = [IO.Path]::GetFullPath($root)
    $resolvedFile = [IO.Path]::GetFullPath($file)

    if (-not $resolvedFile.StartsWith($resolvedRoot, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $resolvedFile -PathType Leaf)) {
      Write-HttpResponse $stream 404 "text/plain; charset=utf-8" ([Text.Encoding]::UTF8.GetBytes("Not found"))
    } else {
      $ext = [IO.Path]::GetExtension($resolvedFile).ToLowerInvariant()
      $contentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { "application/octet-stream" }
      Write-HttpResponse $stream 200 $contentType ([IO.File]::ReadAllBytes($resolvedFile))
    }
  } catch {
    if ($stream) {
      Write-HttpResponse $stream 500 "text/plain; charset=utf-8" ([Text.Encoding]::UTF8.GetBytes($_.Exception.Message))
    }
  } finally {
    $client.Close()
  }
}
