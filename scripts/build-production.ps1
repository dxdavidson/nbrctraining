# Builds the production frontend for public_html/training. Run from anywhere:
#   .\scripts\build-production.ps1
# Output: dist\ and dist.zip (upload and extract the zip; it includes .htaccess).
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)

$names = 'BASE_PATH', 'VITE_API_BASE_URL', 'VITE_ENV_LABEL'
$saved = @{}
foreach ($name in $names) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$temporaryZip = Join-Path (Get-Location) ("production-{0}.zip" -f [Guid]::NewGuid().ToString('N'))

try {
  if (-not (Test-Path '.env.production' -PathType Leaf) -or
      -not (Select-String -Path '.env.production' -Pattern '^\s*VITE_API_BASE_URL\s*=\s*\S+' -Quiet)) {
    throw 'Set VITE_API_BASE_URL to the production API URL in .env.production before building.'
  }

  $env:BASE_PATH = '/training/'
  [Environment]::SetEnvironmentVariable('VITE_API_BASE_URL', $null, 'Process')
  [Environment]::SetEnvironmentVariable('VITE_ENV_LABEL', $null, 'Process')

  $loadApiUrl = "import('vite').then(({loadEnv}) => console.log(loadEnv('production', process.cwd(), 'VITE_API_BASE_URL').VITE_API_BASE_URL || ''))"
  $apiUrl = & node -e $loadApiUrl
  if ($LASTEXITCODE -ne 0) { throw 'Could not load the production Vite environment.' }
  $apiUri = $null
  if (-not [Uri]::TryCreate($apiUrl, [UriKind]::Absolute, [ref]$apiUri) -or
      $apiUri.Scheme -ne 'https' -or $apiUri.IsLoopback -or $apiUri.UserInfo -or
      $apiUri.AbsolutePath -ne '/' -or $apiUri.Query -or $apiUri.Fragment) {
    throw 'VITE_API_BASE_URL must be an HTTPS API origin without localhost, credentials, or a path.'
  }
  $env:VITE_API_BASE_URL = $apiUrl
  Write-Host "Building with API: $apiUrl"

  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }

  $manifest = Get-Content 'dist\manifest.webmanifest' -Raw | ConvertFrom-Json
  if ($manifest.name -ne 'NBRC Training' -or $manifest.scope -ne '/training/' -or $manifest.start_url -ne '/training/') {
    throw 'The build does not have the expected production name and /training/ paths. Check the Vite environment files.'
  }
  if (-not (Test-Path 'dist\.htaccess' -PathType Leaf)) {
    throw 'The build is missing .htaccess.'
  }

  # tar.exe includes dotfiles, unlike Compress-Archive in Windows PowerShell 5.
  tar.exe -a -c -f $temporaryZip -C dist .
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the production ZIP.' }
  $zip = Join-Path (Get-Location) 'dist.zip'
  Move-Item -Path $temporaryZip -Destination $zip -Force

  Write-Host "`nDone. Upload and extract $zip in public_html/training." -ForegroundColor Green
}
finally {
  if (Test-Path $temporaryZip) { Remove-Item $temporaryZip }
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
  Pop-Location
}
