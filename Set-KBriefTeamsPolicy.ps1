# KBrief — Teams Application Access Policy Setup
# Run as Teams Admin. Grants KBrief app access to read online meeting transcripts.

$AppClientId  = "db9149ad-c97c-4498-a7b4-70752efee903"
$PolicyName   = "KBrief-Policy"

# Install Teams module if not present
if (-not (Get-Module -ListAvailable -Name MicrosoftTeams)) {
    Write-Host "Installing MicrosoftTeams module..." -ForegroundColor Yellow
    Install-Module MicrosoftTeams -Force -AllowClobber
}

Import-Module MicrosoftTeams

Write-Host "Connecting to Microsoft Teams (sign in as Teams Admin)..." -ForegroundColor Cyan
Connect-MicrosoftTeams

Write-Host "Creating application access policy '$PolicyName'..." -ForegroundColor Cyan
New-CsApplicationAccessPolicy `
    -Identity    $PolicyName `
    -AppIds      $AppClientId `
    -Description "Allows KBrief to read Teams meeting transcripts via Graph API"

Write-Host "Granting policy globally to all users..." -ForegroundColor Cyan
Grant-CsApplicationAccessPolicy -PolicyName $PolicyName -Global

Write-Host ""
Write-Host "Done. Policy propagation takes 5-10 minutes." -ForegroundColor Green
Write-Host "After that, generate a brief and transcripts should appear." -ForegroundColor Green
