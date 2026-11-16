[CmdletBinding()]
param([string]$Repository = $PSScriptRoot, [string]$SkillsDirectory = 'C:\Users\jorge\.codex\skills')
$ErrorActionPreference = 'Stop'
$manifest = Get-Content -LiteralPath (Join-Path $Repository 'sources.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($skill in $manifest.skills) {
    $source = Join-Path $Repository $skill
    $target = Join-Path $SkillsDirectory $skill
    if (Test-Path -LiteralPath $target) {
        $existing = Get-Item -LiteralPath $target -Force
        if ($existing.LinkType -eq 'Junction' -and $existing.Target -contains $source) { continue }
        throw "Ya existe $target; se conserva sin sobrescribir."
    }
    New-Item -ItemType Junction -Path $target -Target $source | Out-Null
}
Write-Output "Instaladas $($manifest.skills.Count) skills mediante enlaces a $Repository"
