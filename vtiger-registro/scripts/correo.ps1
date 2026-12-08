# Solicitud de cambio/mejora en Outlook (guardar en UTF-8 con BOM: PowerShell 5.1)
#   correo.ps1 -TT TT#####                                   -> JSON del correo de la solicitud (de, para, cc, fecha, tipo cambio|mejora|fallo, ruta svn, cuerpo)
#   correo.ps1 -TT TT##### -Folio TT##### -Nombre 'José'      -> borrador "RE:" para el solicitante, CC al resto (no lo envía)
#   correo.ps1 -TT TT##### -Corregir 'obs 1','obs 2' -Nombre 'José' -> borrador "RE:" con lo que soporte debe corregir antes del registro (no lo envía)
#   correo.ps1 -Pendientes [-Dias 3]                           -> JSON de las solicitudes recibidas en los últimos N días hábiles, una por TT
param(
  [string]$TT,
  [string]$Folio,
  [string[]]$Corregir,
  [string]$Nombre,
  [switch]$Pendientes,
  [int]$Dias = 3
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$yo = 'jorgegalvez@igas.com.mx'
$excluir = @($yo, 'enriqueleyva@igas.com.mx')  # no van en la respuesta

# Correos de solicitud en la Bandeja de entrada y sus subcarpetas (no respuestas ni reenvíos). Los de fallo traen como asunto el nombre del reporte (AAAAMMDD_TT#####_...)
$ol = New-Object -ComObject Outlook.Application
$ns = $ol.GetNamespace('MAPI')
$hallados = New-Object Collections.ArrayList
function Buscar($carpeta, $filtro) {
  foreach ($x in $carpeta.Items.Restrict("@SQL=""urn:schemas:httpmail:subject"" LIKE '%$filtro%'")) {
    if ($x.Class -eq 43 -and $x.Subject -match 'solicitud|^\s*\d{8}_TT\d+' -and $x.Subject -notmatch '^\s*(RE|RV|FW|FWD)\s*:') { [void]$hallados.Add($x) }
  }
  foreach ($s in $carpeta.Folders) { Buscar $s $filtro }
}
function Correo($r) { if ($r.AddressEntry.Type -eq 'EX') { $r.AddressEntry.GetExchangeUser().PrimarySmtpAddress } else { $r.Address } }
function Tipo($m) { if ($m.Subject -match 'mejora') { 'mejora' } elseif ($m.Subject -match 'fallo|^\s*\d{8}_TT\d+') { 'fallo' } else { 'cambio' } }
function Svn($m) { ([regex]::Match($m.Body, 'svn://[^\r\n<>]+')).Value.Trim() -replace '\s*/\s*', '/' }  # sin espacios sobrantes junto a las /
function Remitente($m) { if ($m.SenderEmailType -eq 'EX') { $m.Sender.GetExchangeUser().PrimarySmtpAddress } else { $m.SenderEmailAddress } }

if ($Pendientes) {
  # Desde las 00:00 del N-ésimo día hábil anterior a hoy (sin sábados ni domingos)
  $desde = (Get-Date).Date; $n = 0
  while ($n -lt $Dias) { $desde = $desde.AddDays(-1); if ($desde.DayOfWeek -notin 'Saturday', 'Sunday') { $n++ } }
  Buscar $ns.GetDefaultFolder(6) 'solicitud de'
  Buscar $ns.GetDefaultFolder(6) '_TT'
  $lista = $hallados | Where-Object { $_.ReceivedTime -ge $desde -and $_.Subject -match 'solicitud\s+de\s+(cambio|mejora|fallo)\s+TT\d+|^\s*\d{8}_TT\d+' } |
    ForEach-Object { [pscustomobject]@{ tt = ([regex]::Match($_.Subject, 'TT\d+')).Value.ToUpper(); m = $_ } } |
    Group-Object tt | ForEach-Object {
      $m = ($_.Group | Sort-Object { $_.m.ReceivedTime } -Descending | Select-Object -First 1).m
      [pscustomobject]@{ tt = $_.Name; asunto = $m.Subject; fecha = $m.ReceivedTime.ToString('yyyy-MM-dd HH:mm'); de = Remitente $m
        tipo = Tipo $m; svn = Svn $m }
    } | Sort-Object fecha
  [pscustomobject]@{ desde = $desde.ToString('yyyy-MM-dd'); solicitudes = @($lista) } | ConvertTo-Json -Depth 3
  return
}

if (-not $TT) { throw 'Falta -TT (o usa -Pendientes)' }
$TT = $TT.Trim().ToUpper()
Buscar $ns.GetDefaultFolder(6) $TT
$m = $hallados | Sort-Object ReceivedTime -Descending | Select-Object -First 1
if (-not $m) { throw "No encontré en Outlook el correo de la solicitud $TT" }

$de = Remitente $m
$para = @(); $cc = @()
foreach ($r in $m.Recipients) { if ($r.Type -eq 2) { $cc += Correo $r } elseif ($r.Type -eq 1) { $para += Correo $r } }
$svn = Svn $m
$tipo = Tipo $m

if (-not $Folio -and -not $Corregir) {
  [pscustomobject]@{ asunto = $m.Subject; fecha = $m.ReceivedTime.ToString('yyyy-MM-dd HH:mm'); de = $de; para = $para; cc = $cc
    tipo = $tipo; svn = $svn; adjuntos = @($m.Attachments | ForEach-Object { $_.FileName }); cuerpo = $m.Body.Trim() } | ConvertTo-Json -Depth 3
  return
}

# Borrador: responder a todos, Para el solicitante y CC el resto (sin $excluir); reemplaza el borrador previo
if (-not $Nombre) { throw 'Falta -Nombre (nombre de pila del solicitante para el saludo)' }
$borradores = $ns.GetDefaultFolder(16)
if ($Corregir) {
  $marca = 'corregir lo siguiente'
  $items = ($Corregir | ForEach-Object { "<li>$([Net.WebUtility]::HtmlEncode($_))</li>" }) -join ''
  $cuerpo = @"
<p class=MsoNormal>Para registrar la solicitud de $tipo $TT y darle folio, te pido $($marca):<o:p></o:p></p>
<ul style='margin-top:0cm'>$items</ul>
<p class=MsoNormal>Con la corrección le doy seguimiento.<o:p></o:p></p>
"@
} else {
  $Folio = $Folio.Trim().ToUpper()
  $marca = "folio: $Folio"
  if ($tipo -eq 'fallo' -and $svn -notmatch '\.docx$') { $svn += '.docx' }  # el reporte de caso es un Word
  $cuerpo = @"
<p class=MsoNormal>Envío solicitud de $tipo con el siguiente folio: $Folio<o:p></o:p></p>
<p class=MsoNormal><span style='color:#2F5597'>$([Net.WebUtility]::HtmlEncode($svn))</span><o:p></o:p></p>
"@
}
$previos = @($borradores.Items | Where-Object { $_.Subject -like "*$TT*" -and $_.HTMLBody -like "*$marca*" })
foreach ($p in $previos) { $p.Delete() }
$r = $m.ReplyAll()
while ($r.Recipients.Count) { $r.Recipients.Remove(1) }
[void]$r.Recipients.Add($de)
foreach ($c in ($para + $cc | Where-Object { $_ -and $_ -notin $excluir -and $_ -ne $de } | Select-Object -Unique)) { $x = $r.Recipients.Add($c); $x.Type = 2 }
[void]$r.Recipients.ResolveAll()
$saludo = if ((Get-Date).Hour -lt 12) { 'Buen día' } else { 'Buenas tardes' }
$texto = @"
<p class=MsoNormal>$saludo $Nombre,<o:p></o:p></p>
$cuerpo
"@
$r.HTMLBody = [regex]::Replace($r.HTMLBody, '(<body[^>]*>(\s*<div[^>]*>)?)', { param($g) $g.Value + $texto }, 'IgnoreCase')
$r.Save()
"Borrador '$($r.Subject)' Para $de, CC $((@($r.Recipients) | Where-Object { $_.Type -eq 2 } | ForEach-Object { $_.Address }) -join '; ')$(if ($previos.Count) { ' - reemplazó el anterior' })"
