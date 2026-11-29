# Deploys Personal Venture Studio to GitHub Pages and creates the private data repo for sync.
# Requires: git and the GitHub CLI (gh), logged in (`gh auth login`).
# Usage (from this folder):  powershell -ExecutionPolicy Bypass -File .\deploy.ps1
param(
  [string]$AppRepo = "venture-studio",
  [string]$DataRepo = "venture-studio-data"
)
$user = (gh api user --jq .login)
if (-not $user) { Write-Host "Run: gh auth login"; exit 1 }
Write-Host "GitHub user: $user"

# 1) Private data repo (holds only the encrypted vault.json)
gh repo view "$user/$DataRepo" --json name 2>$null | Out-Null; $exists = ($LASTEXITCODE -eq 0)
if (-not $exists) {
  gh repo create "$user/$DataRepo" --private --description "Encrypted Venture Studio vault" | Out-Null
  Write-Host "Created private repo $user/$DataRepo"
} else { Write-Host "Private repo $user/$DataRepo already exists" }

# 2) App repo (public code only — private/ is gitignored)
if (-not (Test-Path .git)) { git init -b main | Out-Null }
git add -A
git -c core.safecrlf=false commit -m "Deploy Personal Venture Studio" 2>$null | Out-Null
gh repo view "$user/$AppRepo" --json name 2>$null | Out-Null; $exists = ($LASTEXITCODE -eq 0)
if (-not $exists) {
  gh repo create "$user/$AppRepo" --public --source . --remote origin --push --description "Personal Venture Studio (app code only; data is encrypted elsewhere)" | Out-Null
} else {
  if (-not (git remote | Select-String -Quiet origin)) { git remote add origin "https://github.com/$user/$AppRepo.git" }
  git push -u origin main
}

# 3) Enable GitHub Pages from main / root
gh api -X POST "repos/$user/$AppRepo/pages" -f "source[branch]=main" -f "source[path]=/" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host "(Pages was already enabled, or enable it in repo Settings -> Pages -> Deploy from branch main /root)" }
Write-Host ""
Write-Host "Done. In ~1 minute your app is live at: https://$user.github.io/$AppRepo/"
Write-Host "Next: create a fine-grained token for $DataRepo (Contents: read & write) and set up sync in the app."
Write-Host "Token page: https://github.com/settings/personal-access-tokens/new"
