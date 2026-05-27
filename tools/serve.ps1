param(
  [int]$Port = 4173,
  [string]$Root = (Resolve-Path ".").Path
)

Add-Type -AssemblyName System.Net.Http

$listener = [System.Net.HttpListener]::new()
$prefix = "http://127.0.0.1:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Host "Serving $Root at $prefix"

$mime = @{
  ".html" = "text/html; charset=utf-8"
  ".css" = "text/css; charset=utf-8"
  ".js" = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".png" = "image/png"
  ".jpg" = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".svg" = "image/svg+xml"
  ".webp" = "image/webp"
}

function Invoke-OpenRouterJson {
  param(
    [string]$Uri,
    [hashtable]$Headers,
    [byte[]]$BodyBytes
  )

  $client = [System.Net.Http.HttpClient]::new()
  try {
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post, $Uri)
    foreach ($key in $Headers.Keys) {
      if ($key -ne "Content-Type") {
        [void]$request.Headers.TryAddWithoutValidation($key, [string]$Headers[$key])
      }
    }
    $content = [System.Net.Http.ByteArrayContent]::new($BodyBytes)
    $content.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse("application/json; charset=utf-8")
    $request.Content = $content

    $response = $client.SendAsync($request).Result
    $responseBytes = $response.Content.ReadAsByteArrayAsync().Result
    $responseText = [System.Text.Encoding]::UTF8.GetString($responseBytes)

    if (!$response.IsSuccessStatusCode) {
      try {
        $parsed = $responseText | ConvertFrom-Json
        if ($parsed.error.message) {
          $message = [string]$parsed.error.message
          if ($parsed.error.metadata.raw) {
            $message = "$message | $($parsed.error.metadata.raw)"
          }
          if ($parsed.error.code) {
            $message = "$message ($($parsed.error.code))"
          }
          throw $message
        }
      }
      catch {
        if ($_.Exception.Message -and $_.Exception.Message -ne $responseText) {
          throw $_.Exception.Message
        }
      }
      throw $responseText
    }

    return $responseText | ConvertFrom-Json
  }
  finally {
    $client.Dispose()
  }
}

function Repair-MojibakeText {
  param([string]$Text)

  if ([string]::IsNullOrWhiteSpace($Text)) {
    return $Text
  }

  $current = $Text
  for ($i = 0; $i -lt 3; $i++) {
    if ($current -notmatch "[ÃÂâäåèéçæã¦]") {
      break
    }
    try {
      $bytes = [System.Text.Encoding]::GetEncoding(28591).GetBytes($current)
      $fixed = [System.Text.Encoding]::UTF8.GetString($bytes)
      if ($fixed -eq $current) {
        break
      }
      $current = $fixed
    }
    catch {
      break
    }
  }

  return $current
}

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    if ($context.Request.HttpMethod -eq "POST" -and $context.Request.Url.AbsolutePath -eq "/api/generate-text") {
      try {
        $apiKey = [Environment]::GetEnvironmentVariable("OPENROUTER_API_KEY", "User")
        if ([string]::IsNullOrWhiteSpace($apiKey)) {
          $apiKey = [Environment]::GetEnvironmentVariable("OPENROUTER_API_KEY", "Process")
        }
        if ([string]::IsNullOrWhiteSpace($apiKey)) {
          throw "OPENROUTER_API_KEY is not configured. Set it as a user environment variable, then try again."
        }

        $memoryStream = [System.IO.MemoryStream]::new()
        $context.Request.InputStream.CopyTo($memoryStream)
        $requestJson = [System.Text.Encoding]::UTF8.GetString($memoryStream.ToArray())
        $payload = $requestJson | ConvertFrom-Json
        $model = if ($payload.model) { [string]$payload.model } else { "deepseek/deepseek-v4-flash" }
        $prompt = [string]$payload.prompt
        $stage = if ($payload.stage) { [string]$payload.stage } else { "text-generation" }

        if ([string]::IsNullOrWhiteSpace($prompt)) {
          throw "Prompt is empty, so no text can be generated."
        }

        $textMessages = @()
        $textMessages += @{
          role = "system"
          content = "You are a professional market research and visual strategy assistant for cross-border ecommerce operators. Follow the requested structure strictly and keep the requested machine-readable JSON block at the end."
        }
        $textMessages += @{
          role = "user"
          content = $prompt
        }

        $body = @{
          model = $model
          messages = $textMessages
          temperature = 0.55
          max_tokens = 12000
        } | ConvertTo-Json -Depth 8
        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)

        $headers = @{
          Authorization = "Bearer $apiKey"
          "Content-Type" = "application/json; charset=utf-8"
          "HTTP-Referer" = "http://127.0.0.1:$Port/"
          "X-Title" = "Cross-border Ecommerce AI Image Tool"
        }

        $openRouterResponse = Invoke-OpenRouterJson `
          -Uri "https://openrouter.ai/api/v1/chat/completions" `
          -Headers $headers `
          -BodyBytes $bodyBytes

        $text = Repair-MojibakeText ([string]$openRouterResponse.choices[0].message.content)
        if ([string]::IsNullOrWhiteSpace($text)) {
          throw "OpenRouter did not return text for $stage."
        }

        $json = @{ text = $text; model = $model; stage = $stage } | ConvertTo-Json -Depth 6
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
        $context.Response.StatusCode = 200
        $context.Response.ContentType = "application/json; charset=utf-8"
        $context.Response.ContentLength64 = $bytes.Length
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        $context.Response.Close()
      }
      catch {
        $errorMessage = $_.Exception.Message
        if ($_.ErrorDetails -and ![string]::IsNullOrWhiteSpace($_.ErrorDetails.Message)) {
          $errorMessage = $_.ErrorDetails.Message
        }
        elseif ($_.Exception.Response) {
          try {
            $errorStream = $_.Exception.Response.GetResponseStream()
            if ($errorStream) {
              $errorReader = [System.IO.StreamReader]::new($errorStream)
              $errorBody = $errorReader.ReadToEnd()
              if (![string]::IsNullOrWhiteSpace($errorBody)) {
                $errorMessage = $errorBody
              }
            }
          }
          catch {
            $errorMessage = $_.Exception.Message
          }
        }
        $errorCode = $null
        try {
          $parsedError = $errorMessage | ConvertFrom-Json
          if ($parsedError.error.message) {
            $errorMessage = $parsedError.error.message
            if ($parsedError.error.code) {
              $errorCode = [string]$parsedError.error.code
              $errorMessage = "$errorMessage ($errorCode)"
            }
          }
        }
        catch {}
        $json = @{ error = $errorMessage; code = $errorCode } | ConvertTo-Json -Depth 8
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
        $context.Response.StatusCode = 500
        $context.Response.ContentType = "application/json; charset=utf-8"
        $context.Response.ContentLength64 = $bytes.Length
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        $context.Response.Close()
      }
      continue
    }

    if ($context.Request.HttpMethod -eq "POST" -and $context.Request.Url.AbsolutePath -eq "/api/generate-image") {
      try {
        $apiKey = [Environment]::GetEnvironmentVariable("OPENROUTER_API_KEY", "User")
        if ([string]::IsNullOrWhiteSpace($apiKey)) {
          $apiKey = [Environment]::GetEnvironmentVariable("OPENROUTER_API_KEY", "Process")
        }
        if ([string]::IsNullOrWhiteSpace($apiKey)) {
          throw "OPENROUTER_API_KEY is not configured. Set it as a user environment variable, then try again."
        }

        $memoryStream = [System.IO.MemoryStream]::new()
        $context.Request.InputStream.CopyTo($memoryStream)
        $requestJson = [System.Text.Encoding]::UTF8.GetString($memoryStream.ToArray())
        $payload = $requestJson | ConvertFrom-Json
        $model = if ($payload.model) { [string]$payload.model } else { "black-forest-labs/flux.2-pro" }
        $size = if ($payload.size) { [string]$payload.size } else { "1024x1024" }
        $quality = if ($payload.quality) { [string]$payload.quality } else { "low" }
        $prompt = [string]$payload.prompt
        $referenceImages = @()
        if ($payload.referenceImages) {
          $referenceImages = @($payload.referenceImages) | Where-Object { ![string]::IsNullOrWhiteSpace([string]$_) }
        }

        if ([string]::IsNullOrWhiteSpace($prompt)) {
          throw "Prompt is empty, so no image can be generated."
        }
        if ($referenceImages.Count -eq 0) {
          throw "At least one product white-background reference image is required."
        }

        $aspectRatio = switch ($size) {
          "1536x1024" { "3:2" }
          "1024x1536" { "2:3" }
          default { "1:1" }
        }
        $imageSize = switch ($quality) {
          "high" { "2K" }
          default { "1K" }
        }

        $modalities = if ($model -like "openai/*" -or $model -like "google/*") {
          @("image", "text")
        }
        else {
          @("image")
        }

        $content = @(
          @{
            type = "text"
            text = "Generate exactly one photorealistic ecommerce lifestyle SCENE image. The product must be based on the uploaded white-background product reference image(s): preserve the product shape, structure, visible materials, color, proportions, and key functional details. Do not invent a different product. Place the same product naturally into the described scene. Scene description: $prompt"
          }
        )
        foreach ($referenceImage in $referenceImages) {
          $content += @{
            type = "image_url"
            image_url = @{
              url = [string]$referenceImage
            }
          }
        }

        $body = @{
          model = $model
          messages = @(
            @{
              role = "user"
              content = $content
            }
          )
          modalities = $modalities
          stream = $false
          image_config = @{
            aspect_ratio = $aspectRatio
            image_size = $imageSize
          }
        } | ConvertTo-Json -Depth 8
        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)

        $headers = @{
          Authorization = "Bearer $apiKey"
          "Content-Type" = "application/json; charset=utf-8"
          "HTTP-Referer" = "http://127.0.0.1:$Port/"
          "X-Title" = "Cross-border Ecommerce AI Image Tool"
        }

        $openAiResponse = Invoke-OpenRouterJson `
          -Uri "https://openrouter.ai/api/v1/chat/completions" `
          -Headers $headers `
          -BodyBytes $bodyBytes

        if (!$openAiResponse.choices -or $openAiResponse.choices.Count -eq 0) {
          throw "OpenRouter did not return choices for image generation."
        }

        $message = $openAiResponse.choices[0].message
        if (!$message) {
          throw "OpenRouter did not return a message for image generation."
        }

        $imageUrl = $null
        if ($message.images -and $message.images.Count -gt 0) {
          $firstImage = $message.images[0]
          if ($firstImage.image_url -and $firstImage.image_url.url) {
            $imageUrl = [string]$firstImage.image_url.url
          }
          elseif ($firstImage.imageUrl -and $firstImage.imageUrl.url) {
            $imageUrl = [string]$firstImage.imageUrl.url
          }
          elseif ($firstImage.url) {
            $imageUrl = [string]$firstImage.url
          }
          elseif ($firstImage.b64_json) {
            $imageUrl = "data:image/png;base64,$($firstImage.b64_json)"
          }
        }
        if ([string]::IsNullOrWhiteSpace($imageUrl) -and $message.content) {
          $messageContent = $message.content
          if ($messageContent -is [array]) {
            foreach ($part in $messageContent) {
              if ($part.type -eq "image_url" -and $part.image_url -and $part.image_url.url) {
                $imageUrl = [string]$part.image_url.url
                break
              }
              if ($part.type -eq "output_image" -and $part.image_url -and $part.image_url.url) {
                $imageUrl = [string]$part.image_url.url
                break
              }
            }
          }
        }
        if ([string]::IsNullOrWhiteSpace($imageUrl)) {
          $responsePreview = ($openAiResponse | ConvertTo-Json -Depth 12)
          if ($responsePreview.Length -gt 1200) {
            $responsePreview = $responsePreview.Substring(0, 1200)
          }
          throw "OpenRouter did not return image data. $responsePreview"
        }

        $json = @{ image = $imageUrl } | ConvertTo-Json -Depth 4
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
        $context.Response.StatusCode = 200
        $context.Response.ContentType = "application/json; charset=utf-8"
        $context.Response.ContentLength64 = $bytes.Length
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        $context.Response.Close()
      }
      catch {
        $errorMessage = $_.Exception.Message
        if ($_.ErrorDetails -and ![string]::IsNullOrWhiteSpace($_.ErrorDetails.Message)) {
          $errorMessage = $_.ErrorDetails.Message
        }
        elseif ($_.Exception.Response) {
          try {
            $errorStream = $_.Exception.Response.GetResponseStream()
            if ($errorStream) {
              $errorReader = [System.IO.StreamReader]::new($errorStream)
              $errorBody = $errorReader.ReadToEnd()
              if (![string]::IsNullOrWhiteSpace($errorBody)) {
                $errorMessage = $errorBody
              }
            }
          }
          catch {
            $errorMessage = $_.Exception.Message
          }
        }
        $errorCode = $null
        try {
          $parsedError = $errorMessage | ConvertFrom-Json
          if ($parsedError.error.message) {
            $errorMessage = $parsedError.error.message
            if ($parsedError.error.code) {
              $errorCode = [string]$parsedError.error.code
              $errorMessage = "$errorMessage ($errorCode)"
            }
          }
        }
        catch {}
        $json = @{ error = $errorMessage; code = $errorCode } | ConvertTo-Json -Depth 8
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
        $context.Response.StatusCode = if ($errorCode -eq "billing_hard_limit_reached") { 402 } else { 500 }
        $context.Response.ContentType = "application/json; charset=utf-8"
        $context.Response.ContentLength64 = $bytes.Length
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        $context.Response.Close()
      }
      continue
    }

    $requestPath = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath.TrimStart("/"))
    if ([string]::IsNullOrWhiteSpace($requestPath)) {
      $requestPath = "index.html"
    }

    $fullPath = Join-Path $Root $requestPath
    $resolvedRoot = [System.IO.Path]::GetFullPath($Root)
    $resolvedPath = [System.IO.Path]::GetFullPath($fullPath)

    if (!$resolvedPath.StartsWith($resolvedRoot)) {
      $context.Response.StatusCode = 403
      $context.Response.Close()
      continue
    }

    if (!(Test-Path -LiteralPath $resolvedPath -PathType Leaf)) {
      $context.Response.StatusCode = 404
      $context.Response.Close()
      continue
    }

    $bytes = [System.IO.File]::ReadAllBytes($resolvedPath)
    $extension = [System.IO.Path]::GetExtension($resolvedPath).ToLowerInvariant()
    $context.Response.ContentType = if ($mime.ContainsKey($extension)) { $mime[$extension] } else { "application/octet-stream" }
    $context.Response.Headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    $context.Response.Headers["Pragma"] = "no-cache"
    $context.Response.ContentLength64 = $bytes.Length
    $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $context.Response.Close()
  }
}
finally {
  $listener.Stop()
}
