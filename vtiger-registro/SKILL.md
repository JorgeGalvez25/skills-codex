---
name: vtiger-registro
description: Registra en VTiger un cambio o un fallo nuevo de Mantenimiento (caso de clase Proyectos, tipo Cambio o Fallo, Sin asignar) a partir de la solicitud de cambio o mejora, o del reporte de caso de un fallo, que soporte envía por correo con su ticket TT##### y la ruta SVN. Copia los datos del ticket de soporte con el estándar de registro, arma el título TT##### -CLIENTE-MÓDULO-DESCRIPCIÓN, crea el Word de la solicitud en la copia local del SVN (en fallos solo verifica el reporte que sube soporte) y deja en Outlook el borrador de respuesta con el folio nuevo. Antes de registrar revisa la solicitud (TT, ruta SVN, fecha y nombre del archivo, reporte en el SVN) y, si encuentra inconsistencias, no registra y deja en Outlook un borrador a soporte con lo que debe corregir. Sin TT, busca las solicitudes y reportes de fallo de los últimos 3 días hábiles que aún no tienen caso. Usar cuando digan "/vtiger-registro", "registra el cambio o el fallo del TT##### de soporte", "da de alta la solicitud de cambio/mejora", "registra el reporte de fallo TT#####", "registra en VTiger la solicitud que mandó soporte" o "dale folio a la solicitud TT#####".
argument-hint: "[TT#####] (ticket de soporte; sin él busca las solicitudes pendientes)"
---

## Ejecución en Codex

- Ejecutar los comandos con `exec_command` en PowerShell y `workdir` en la carpeta de trabajo indicada. Para procesos largos, recuperar el `session_id` y continuar con `write_stdin`; el límite de espera de una llamada no cancela el proceso. No inventar parámetros `timeout` ni asumir notificaciones de término. Mantener al usuario informado durante la ejecución.
- `<scratchpad>` es una carpeta temporal exclusiva de esta tarea, con ruta absoluta. Crear allí los JSON y archivos intermedios; escribir JSON como UTF-8, nunca con la redirección predeterminada de PowerShell 5.1 (UTF-16).
- Leer texto con `Get-Content -Encoding UTF8` y búsquedas con `rg`; usar `view_image` para imágenes y las herramientas disponibles de PDF para PDF. Escribir archivos con `apply_patch` o APIs de archivos, conservando el BOM de los scripts PowerShell.
- Los subagentes se crean con `collaboration.spawn_agent`, se consultan con `collaboration.send_message` o `followup_task` y se esperan con `wait_agent`. Lanzar trabajos independientes antes de esperar y procesar por tandas si se alcanza el límite de agentes de la sesión. Para elegir modelo/esfuerzo por tarea usar `fork_turns: "none"` y proporcionar todo el contexto necesario. Usar un modelo económico disponible para búsqueda y lectura; mayor capacidad/esfuerzo para revisión o contexto complejo. Si no se puede elegir, usar el disponible.
- Las preguntas de negocio o autorizaciones exigidas por esta skill siguen siendo obligatorias. Usar preguntas en el chat o `request_user_input_async` si está disponible y esperar la respuesta antes de ejecutar el paso que dependa de ella.


# Registro de cambios y fallos en VTiger (/vtiger-registro)

Soporte manda un correo «Solicitud de Cambio TT#####» o «Solicitud de Mejora TT#####», donde TT##### es el ticket de soporte (clase *Atencion a casos*), con la ruta `svn://...` de la solicitud. Hasta ahora Diana o Elizabeth creaban el caso de Proyectos y contestaban con el folio. Esta skill hace lo mismo con la cuenta de Jorge.

**Fallos:** soporte manda a Diana (con copia a Jorge) la ruta del *reporte de caso* (`svn://.../05 Reportes de Caso <año>/<carpeta>/AAAAMMDD_TT#####_<módulo>_<cliente>_<descripción>`) con el TT##### del ticket de soporte; el asunto es el nombre del reporte, sin la palabra «solicitud». El flujo es el mismo con estas diferencias (se marcan con **Fallo** en cada paso): el caso es tipo `Fallo` (`tipo=fallo` en `registrar`), el Word lo redacta y sube soporte (la skill no lo crea, solo comprueba que esté) y el correo dice «solicitud de fallo». «Reporte de fallo: TT#####» es el correo que mandaba Diana a Jorge con el folio ya creado; no es la solicitud.

- **VTiger:** `C:\Users\jorge\.codex\skills\mtto-comun\vtiger.js`, comando `registrar` (webservice `create` y luego `revise` del título con el TT nuevo). Credenciales en `C:\Users\jorge\.mtto\vtiger.json`: nunca las muestres.
- **Correo:** `C:\Users\jorge\.codex\skills\vtiger-registro\scripts\correo.ps1` (Outlook por COM; guardado en UTF-8 con BOM).
- **Word:** `C:\Users\jorge\.codex\skills\vtiger-registro\scripts\solicitud.py` con la plantilla `plantillas\SolicitudDeCambio.docx`, que es el formato de soporte.
- Corre `vtiger.js registrar` con la herramienta **PowerShell**, no con Git Bash: Bash cambia las `\` de la ruta SVN por `/`.

Con varios TT, procesa cada uno por separado.

## Paso 0 — Sin TT: solicitudes pendientes

Si Jorge no da un TT, busca las solicitudes recibidas en los últimos 3 días hábiles. Se cuentan desde las 00:00 del tercer día hábil antes de hoy, sin sábados ni domingos:

```powershell
& 'C:\Users\jorge\.codex\skills\vtiger-registro\scripts\correo.ps1' -Pendientes
```

Devuelve `desde` y una solicitud por TT (`tt`, `fecha`, `de`, `tipo` cambio, mejora o fallo, `svn`). Descarta las que ya tienen caso en VTiger, ya sea por el ticket de soporte o porque el TT de soporte aparece en la descripción (la ruta SVN lo lleva):

```powershell
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" query "SELECT ticket_no,cf_1275 FROM HelpDesk WHERE cf_1275 IN('TT1','TT2')"
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" query "SELECT ticket_no,ticket_title FROM HelpDesk WHERE description LIKE '%TT1%'"
```

Si no queda ninguna, dilo junto con la fecha `desde` y termina. Si quedan, muéstrale a Jorge la tabla (TT, fecha, quién la pide, tipo y ruta SVN) y pregúntale cuáles registrar (preguntas a Jorge multiSelect, o en texto si son más de 4). Las elegidas siguen los pasos 1 a 7 (con el 2b), una por una.

## Paso 1 — Leer la solicitud y el ticket de soporte

```powershell
& 'C:\Users\jorge\.codex\skills\vtiger-registro\scripts\correo.ps1' -TT TT#####
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" query "SELECT * FROM HelpDesk WHERE ticket_no='TT#####'"
```

- El correo da: quién la pide (`de`), `para`, `cc`, `fecha`, `tipo` (cambio, mejora o fallo) y la ruta `svn` (en fallos sin `.docx`). Si no aparece en Outlook, pide a Jorge la ruta SVN y quién la solicitó.
- Del ticket salen `parent_id` (cuenta), `contact_id`, `cf_1663` (módulo), `description`, `ticket_company` y `cf_1661`. Lee el nombre de la cuenta y el contacto (nombre y correo) con `retrieve`, por ejemplo con `node -e "require('C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js').retrieve('11x...').then(a=>console.log(a.accountname))"`.
- Si el ticket no es de clase *Atencion a casos* o ya es un caso de Proyectos, díselo a Jorge antes de seguir.

## Paso 2 — Armar el título

`TT##### -<CLIENTE>-<MÓDULO>-<DESCRIPCIÓN EN MAYÚSCULAS>`: sin comillas ni punto final. El TT lo pone `registrar`; tú das el resto, sin el TT.

- **CLIENTE:** nombre corto de la cuenta en mayúsculas (en fallos, el que trae el nombre del reporte: `SERVICIOS PABA 5 DE FEBRERO` → `PABA`) (`SERVICIO ROBLES`, `TREBOL`, `CADIEZ`, `PETROSERVICIOS`, `GASOLINERAS PRISPAO`). En los casos internos es `IMAGENSOFT`.
- **MÓDULO:** el producto que se cambia, como lo escribe el equipo: `ADMON`, `FACTURACION`/`FACT`, `CXC`, `CNT`, `IGAS PVG`, `PANEL CLIENTE`, `KIOSCO`, `LIQUIDACIONES`, `FCT`. Si no es claro, usa `CAMBIO`.
- **DESCRIPCIÓN:** la referencia de la solicitud (título del ticket o nombre del archivo SVN) en mayúsculas, sin cambiar las palabras. **Fallo:** lo que sigue al cliente en el nombre del reporte; `20261212_TT108826_iGasDrivers_PABA_Referencia a objeto al escanear QR` → `PABA-IGAS DRIVERS-REFERENCIA A OBJETO AL ESCANEAR QR` (el módulo se escribe como en fallos previos: `IGAS DESPACHADORES`, `IGAS MASTER`, `FACT`, `CNT`).
- **Solicitante** (`cf_875`) es una lista de nombres cortos (`CARLOS ARAUJO`, `DIANA GONZALEZ`, `JOSE CORRAL`, `JAVIER LUNA`...): pásalo con `solicitante="CARLOS ARAUJO"` (el asignado del ticket de soporte, nombre y primer apellido) y no con el correo, porque el nombre completo de VTiger (`Carlos Araujo Obeso`) no está en la lista.
- El campo **Módulo** de VTiger (`modulo=`) es uno de la lista: `Volumétrico Anexo30`, `Volumetrico Anexo18`, `Facturación`, `Liquidaciones`, `Kiosco`, `Tablets`, `Cloud facturación`, `Igasmembers`, `Admon`, `Comercial`, `Panel Cliente`, `Otros`. Por omisión se usa el del ticket de soporte.

**Pregunta a Jorge** (preguntas a Jorge, con tu recomendación primero) cuando haya duda: el módulo del ticket no coincide con el del archivo o el correo (p. ej. ticket `Facturación` y archivo `IgasAdmon`), el nombre de la cuenta es largo o ambiguo, o la referencia no se entiende. No lo adivines.

## Paso 2b — Revisar inconsistencias de la solicitud

Antes de la vista previa, revisa que la solicitud esté bien hecha. En fallos, haz aquí la actualización del SVN del Paso 5 (punto 1) para comprobar el reporte.

- **TT:** el del asunto, el de la ruta o nombre del archivo y el ticket de soporte son el mismo, y el ticket existe, es de clase *Atencion a casos* y trae cuenta y contacto.
- **Ruta SVN:** viene en el correo, empieza con `svn://192.168.0.10/03 CAMBIOS Y CORRECCIONES/` y la carpeta del año es la de la fecha del correo. Un fallo va en `05 Reportes de Caso <año>/<carpeta>`; un cambio o mejora, fuera de esa carpeta. `correo.ps1` quita los espacios que sobran junto a las `/`; no hace falta pedir que los corrijan.
- **Nombre del archivo** (`AAAAMMDD_TT#####_<módulo>_<cliente>_<descripción>`): la fecha es válida, no es posterior al correo ni muy anterior (más de 5 días hábiles), y el cliente y el producto corresponden a la cuenta y al módulo del ticket.
- **Fallo:** el reporte `<ruta local>.docx` está en el SVN local después de actualizar.

Si encuentras alguna, no registres. Muéstrale a Jorge la lista y deja el borrador de respuesta a soporte con lo que debe corregir, una observación por renglón, en frases cortas y concretas («La fecha del nombre del archivo es 20261212 y el correo es del 08/12; corrígela.»):

```powershell
& 'C:\Users\jorge\.codex\skills\vtiger-registro\scripts\correo.ps1' -TT TT<soporte> -Corregir '<observación 1>','<observación 2>' -Nombre '<nombre de pila con acentos>'
```

Responde a todos (mismos Para y CC que el Paso 6) y lo deja en Borradores **sin enviarlo**; si ya había uno de correcciones de ese TT, lo reemplaza. El texto no menciona VTiger. Lo que solo sea duda tuya (p. ej. el módulo, que resuelves en el Paso 2) pregúntalo a Jorge antes de meterlo al borrador. Si Jorge decide registrar de todos modos, sigue con el Paso 3.

## Paso 3 — Vista previa y confirmación

```powershell
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" registrar TT<soporte> titulo="<CLIENTE>-<MÓDULO>-<DESCRIPCIÓN>" modulo=<Módulo> solicitante=<correo o nombre de quien la pide> "descripcion=<ruta svn tal como viene en el correo>"
```

**Fallo:** agrega `tipo=fallo`; `registrar` le pone `.docx` a la ruta.

Sin `--confirmar` solo devuelve el `elemento` que se va a crear y los `existentes` (casos que ya tienen ese soporte en `cf_1275`). Valores fijos: Clase `Proyectos`, Tipo `Cambio`, Categoría del caso `Cambio`, Tipo cambio `Mejora`, Suite `I-Gas`, Estatus `Sin asignar`, asignado a Melissa Virtual (`19x64`), Estado `Open`, Prioridad `Normal`, Severidad `Minor`, Categoría `Poliza`, Motivo `No reporta - Programable`, Usuario Alta `General`, Desarrollo `1` y Alta Caso = usuario de Jorge. Solicitante (`cf_875`) es quien pide, en mayúsculas sin acentos. **Fallo:** Tipo y Categoría del caso `Fallo`, sin Tipo cambio, Estatus fallo (`cf_1084`) `Sin asignar` en lugar del Estatus cambio, y Clasificación (`ticket_classification`) la del ticket de soporte si es `No reporta - ...` y, si no (p. ej. `Solucion Call Center`), `No reporta - Programable`. La Suite es `I-Gas`; para los reportes de la carpeta `Ventas` (facturación de Diversos) pasa `cf_871=Diversos`. Asignado a Melissa Virtual; el paso a Revisión y la asignación al desarrollador (correo «REVISIÓN DE FALLO») los hace Jorge aparte.
Para cambiar otro campo, agrega `campo=valor`; en un cambio interno de IMAGENSOFT, por ejemplo, `ticketcategories=Interno cf_757=Mejora cf_905=Interno`.

Muéstrale a Jorge una tabla corta con el título completo, la cuenta, el contacto, el módulo, el solicitante y la descripción, más los datos del Word (Paso 5). Espera su «sí» explícito.

- Si `existentes` no está vacío, el cambio ya se registró: díselo y no lo crees. Solo si Jorge confirma que es otro cambio, agrega `--duplicar`.

## Paso 4 — Registrar

Repite el comando con `--confirmar`. Devuelve `caso` (el TT nuevo), `titulo`, `id` y `liga`. La escritura queda en `C:\Users\jorge\Dropbox\MTTO\ReportesMTTO\datos\vtiger_escrituras.log`. Si falla después del `create`, por ejemplo en el `revise` del título, busca el caso con `vtiger.js buscar TT<soporte>` y corrígelo con `vtiger.js editar` (ver `C:\Users\jorge\.codex\skills\vtiger\SKILL.md`); no lo vuelvas a crear.

## Paso 5 — Word de la solicitud en el SVN local

**Fallo:** el reporte de caso lo escribe y sube soporte; no lo crees. Ya lo comprobaste en el Paso 2b; salta este paso.

La copia local está en `C:\Proyecto Cambios y Correcciones a Productos <año>`. La ruta `svn://192.168.0.10/03 CAMBIOS Y CORRECCIONES/...` del correo corresponde a `C:\...`; el script la convierte y agrega `.docx`.

1. Actualiza la carpeta para no crear un archivo que ya esté en el repositorio:
   `$p = Start-Process 'C:\Program Files\TortoiseSVN\bin\TortoiseProc.exe' -ArgumentList '/command:update','/path:"<carpeta local de la solicitud>"','/closeonend:2' -Wait -PassThru; $p.ExitCode`
   Con `-Wait` el código de salida es real; sin él TortoiseProc regresa de inmediato. Si es distinto de 0 (o sin conexión al servidor), avisa a Jorge que la copia no está al día y sigue.
2. Escribe un JSON en el scratchpad y córrelo con `python "C:/Users/jorge/.codex/skills/vtiger-registro/scripts/solicitud.py" <datos.json>`:

| Clave | Valor |
|---|---|
| `svn` | Ruta del correo, tal cual |
| `fecha` | Fecha del correo, `AAAA-MM-DD` |
| `elaboro` | Quien pidió, con acentos (`José Corral`) |
| `cliente` | Nombre de la cuenta |
| `contactoCliente` / `correo` | Contacto del ticket; si no trae correo, el de la cuenta |
| `referencia` | Referencia de la solicitud, como la escribió soporte |
| `modulos` | Producto afectado (`Igas Admon`, `Igas Facturacion`, `Igas PVG`...) |
| `descripcion` | Requerimiento: descripción del ticket y lo que agregue el correo |
| `justificacion`, `observaciones`, `version`, `distribuidor`, `contactoDistribuidor`, `poliza` | Solo si vienen en el correo o el ticket; si no, vacíos |

No inventes justificación ni versión. Si el archivo ya existe (`creado: false`), no lo toques: es el que subió soporte. El script no hace commit; Jorge lo sube al SVN.

## Paso 6 — Borrador de respuesta

```powershell
& 'C:\Users\jorge\.codex\skills\vtiger-registro\scripts\correo.ps1' -TT TT<soporte> -Folio TT<nuevo> -Nombre '<nombre de pila con acentos>'
```

Responde a todos sobre el correo de la solicitud y lo deja en Borradores, **sin enviarlo**. Va **Para** quien la pidió y en **CC** el resto del correo original, sin Jorge ni Enrique Leyva. El cuerpo sigue el formato de Diana:

> Buen día José, (o «Buenas tardes» desde las 12:00)
> Envío solicitud de mejora con el siguiente folio: TT#####   *(o «de cambio» o «de fallo», según el asunto)*
> svn://... *(la ruta, en azul; en fallos con `.docx`)*
> firma de Jorge *(la agrega Outlook al responder; el script no la escribe)*

Si ya había un borrador de ese folio, lo reemplaza.

## Paso 7 — Entregar (en el chat, breve)

TT nuevo y título, liga de VTiger, ruta completa del Word (o «ya existía»), que el borrador quedó en Outlook listo para revisar y enviar, y la ruta del log. Recuérdale a Jorge que suba el Word al SVN. La asignación la pide él aparte con `/mtto-aca`.

**Fallo:** en lugar de la ruta del Word, di si el reporte de caso de soporte ya está en el SVN local; no hay Word que subir. La asignación del fallo la hace él aparte (`/vtiger` `en-proceso` y el correo «REVISIÓN DE FALLO»).
