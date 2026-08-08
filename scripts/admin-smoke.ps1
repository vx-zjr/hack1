param(
  [string]$BaseUrl = $(if ($env:ADMIN_BASE_URL) { $env:ADMIN_BASE_URL } else { 'http://127.0.0.1:51960' }),
  [string]$AdminUsername = $(if ($env:ADMIN_USERNAME) { $env:ADMIN_USERNAME } else { 'admin' }),
  [string]$AdminPassword = $(if ($env:ADMIN_PASSWORD) { $env:ADMIN_PASSWORD } else { 'replace-this-before-start' })
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
Add-Type -AssemblyName System.Net.Http

function New-ApiClient {
  $cookies = [System.Net.CookieContainer]::new()
  $handler = [System.Net.Http.HttpClientHandler]::new()
  $handler.CookieContainer = $cookies
  $handler.UseCookies = $true
  $client = [System.Net.Http.HttpClient]::new($handler)
  $client.BaseAddress = [Uri]::new("$BaseUrl/")
  return $client
}

function Invoke-Api {
  param(
    [System.Net.Http.HttpClient]$Client,
    [string]$Method,
    [string]$Path,
    [System.Net.Http.HttpContent]$Content
  )
  $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($Method), $Path)
  $request.Headers.Add('Origin', $BaseUrl)
  if ($null -ne $Content) { $request.Content = $Content }
  $response = $Client.SendAsync($request).GetAwaiter().GetResult()
  $body = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  if (-not $response.IsSuccessStatusCode) {
    throw "$Method $Path failed with HTTP $([int]$response.StatusCode): $body"
  }
  return [PSCustomObject]@{ Response = $response; Body = $body }
}

function New-JsonContent([hashtable]$Value) {
  return [System.Net.Http.StringContent]::new(($Value | ConvertTo-Json -Compress), [Text.Encoding]::UTF8, 'application/json')
}

$admin = New-ApiClient
$viewer = New-ApiClient

$health = Invoke-Api $admin 'GET' '/health' $null
if ((ConvertFrom-Json $health.Body).status -ne 'ok') { throw 'Health check did not report ok' }

$testLogin = Invoke-Api $viewer 'POST' '/api/auth/login' (New-JsonContent @{ username = 'test'; password = '123' })
if ((ConvertFrom-Json $testLogin.Body).user.role -ne 'viewer') { throw 'test account is not a viewer' }

$adminLogin = Invoke-Api $admin 'POST' '/api/auth/login' (New-JsonContent @{ username = $AdminUsername; password = $AdminPassword })
if ((ConvertFrom-Json $adminLogin.Body).user.role -ne 'admin') { throw 'configured admin account is not an admin' }

$published = Invoke-Api $admin 'GET' '/api/resources?status=published' $null
$resource = (ConvertFrom-Json $published.Body).resources | Where-Object { $_.title -eq 'admin-smoke-resource' } | Select-Object -First 1

if ($null -eq $resource) {
  $png = [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
  $multipart = [System.Net.Http.MultipartFormDataContent]::new()
  $multipart.Add([System.Net.Http.StringContent]::new('admin-smoke-resource'), 'title')
  $multipart.Add([System.Net.Http.StringContent]::new('Smoke upload from the admin API.'), 'body')
  $file = [System.Net.Http.ByteArrayContent]::new($png)
  $file.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::new('image/png')
  $multipart.Add($file, 'image', 'smoke.png')
  $created = Invoke-Api $admin 'POST' '/api/resources' $multipart
  $resourceId = (ConvertFrom-Json $created.Body).resource.id
  Invoke-Api $admin 'POST' "/api/resources/$resourceId/publish" $null | Out-Null
} else {
  $resourceId = $resource.id
}

$catalog = Invoke-Api $viewer 'GET' '/api/resources' $null
$visible = (ConvertFrom-Json $catalog.Body).resources | Where-Object { $_.id -eq $resourceId }
if ($null -eq $visible) { throw 'viewer could not see the published smoke resource' }

$download = Invoke-Api $viewer 'GET' "/api/resources/$resourceId/download" $null
if ($download.Response.Content.Headers.ContentType.MediaType -ne 'image/png') { throw 'download did not return a PNG' }
if ($download.Response.Content.Headers.ContentLength -le 0) { throw 'download returned an empty file' }

Write-Host "admin smoke passed: $BaseUrl (resource $resourceId)"
