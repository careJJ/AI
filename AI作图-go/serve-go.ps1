param(
  [int]$Port = 4174,
  [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path,
  [string]$Data = (Join-Path $PSScriptRoot "data"),
  [string]$Proxy = "http://127.0.0.1:10809"
)

$serverPath = Join-Path $PSScriptRoot "ai-image-tool-server.exe"
if (!(Test-Path -LiteralPath $serverPath -PathType Leaf)) {
  Push-Location $PSScriptRoot
  try {
    go build -o ai-image-tool-server.exe server.go
  }
  finally {
    Pop-Location
  }
}

$userKey = [Environment]::GetEnvironmentVariable("OPENROUTER_API_KEY", "User")
if ([string]::IsNullOrWhiteSpace($env:OPENROUTER_API_KEY) -and ![string]::IsNullOrWhiteSpace($userKey)) {
  $env:OPENROUTER_API_KEY = $userKey
}

$argsList = @("-port", $Port, "-root", $Root, "-data", $Data)
if (![string]::IsNullOrWhiteSpace($Proxy)) {
  $argsList += @("-proxy", $Proxy)
}

& $serverPath @argsList
