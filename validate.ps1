[CmdletBinding()]
param([string]$Root)
$ErrorActionPreference = 'Stop'
if (-not $Root) { $Root = Split-Path -Parent $MyInvocation.MyCommand.Path }
$manifest = Get-Content -LiteralPath (Join-Path $Root 'sources.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$problems = New-Object System.Collections.Generic.List[string]
foreach ($name in @('actualizar-backlog', 'descomprimir-descargas')) {
    if ($manifest.skills -contains $name -or @($manifest.files | Where-Object { $_.file.StartsWith($name + '/') }).Count) { $problems.Add("Skill excluida: $name") }
}
foreach ($entry in $manifest.files) {
    $file = Join-Path $Root $entry.file
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { $problems.Add("Falta $($entry.file)"); continue }
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne $entry.adaptedSha256) { $problems.Add("Hash distinto: $($entry.file)") }
    if ($file -match '\.ps1$') {
        $tokens = $null
        $parseErrors = $null
        [void][System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$parseErrors)
        foreach ($parseError in $parseErrors) { $problems.Add("$($entry.file): $parseError") }
    }
    if ($file -match '\.js$') {
        & node --check $file
        if ($LASTEXITCODE -ne 0) { $problems.Add("Sintaxis JS: $($entry.file)") }
    }
    if ($file -match '\.json$') {
        & node (Join-Path $PSScriptRoot 'validate-json.cjs') $file
        if ($LASTEXITCODE -ne 0) { $problems.Add("JSON invalido: $($entry.file)") }
    }
    if ($file -match '\.md$') {
        $bytes = [IO.File]::ReadAllBytes($file)
        $text = [IO.File]::ReadAllText($file)
        if ($bytes.Length -ge 3 -and $bytes[0] -eq 239 -and $bytes[1] -eq 187 -and $bytes[2] -eq 191) { $problems.Add("BOM Markdown: $($entry.file)") }
        if ($text.Contains("`r")) { $problems.Add("CR Markdown: $($entry.file)") }
        if ($text -match '(?:con|herramienta)\s+`?(?:Edit|Read|Write)\b|`(?:Edit|Read|Write)`|subagent_type|`Agent`|run_in_background|AskUserQuestion|ToolSearch|WebSearch|allow_large|>\s*/dev/null|node\s+[a-zA-Z0-9_-]+\.js|\.gemini[\\/]config[\\/]skills|\binvoke_subagent\b|model:\s*(sonnet|haiku|opus)') { $problems.Add("Referencia sin adaptar: $($entry.file)") }
        if (($text.Replace('C:\Users\jorge\.claude\skills\mtto-standup\aclaraciones.json', '')) -match '\.claude[\\/]skills') { $problems.Add("Ruta de Claude sin adaptar: $($entry.file)") }
        if ($entry.file -match '/SKILL.md$') {
            if ($text -notmatch '(?s)\A---\n.*?\nname: [a-z0-9-]+\n' -and $text -notmatch '\A---\nname: [a-z0-9-]+\n') { $problems.Add("Nombre YAML: $($entry.file)") }
            if ($text -notmatch '(?m)^description: .+') { $problems.Add("Descripcion YAML: $($entry.file)") }
        }
    }
}
if ($problems.Count) { throw ($problems -join "`n") }
Write-Output "OK: $($manifest.skills.Count) skills y $($manifest.files.Count) archivos; hashes, sintaxis, JSON y formato verificados."
