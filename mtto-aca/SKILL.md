---
name: mtto-aca
description: Asigna y registra una solicitud de cambio nueva de Mantenimiento a partir del TT##### (los datos salen de VTiger) o de la captura del caso en VTiger (Id Caso TT#####, Título, Asignado a). Agrega el cambio a CambiosProceso.xlsm con los valores por omisión, deja en Outlook el borrador "TT##### ACA" para el colaborador asignado, con copia a Diana y al solicitante de soporte y la captura incrustada (o una imagen del caso generada desde VTiger), y con aprobación de Jorge pasa el caso a Codificando o Analizando en VTiger. Usar cuando digan "/mtto-aca", "asigna este cambio", "registra el cambio", "haz el ACA", "asignación de actividad de cambio" o adjunten la captura de un caso de VTiger de clase Proyectos para asignarlo.
argument-hint: "TT##### [colaborador] | [captura del caso de VTiger]"
---

## Ejecución en Codex

- Ejecutar los comandos con `exec_command` en PowerShell y `workdir` en la carpeta de trabajo indicada. Para procesos largos, recuperar el `session_id` y continuar con `write_stdin`; el límite de espera de una llamada no cancela el proceso. No inventar parámetros `timeout` ni asumir notificaciones de término. Mantener al usuario informado durante la ejecución.
- `<scratchpad>` es una carpeta temporal exclusiva de esta tarea, con ruta absoluta. Crear allí los JSON y archivos intermedios; escribir JSON como UTF-8, nunca con la redirección predeterminada de PowerShell 5.1 (UTF-16).
- Leer texto con `Get-Content -Encoding UTF8` y búsquedas con `rg`; usar `view_image` para imágenes y las herramientas disponibles de PDF para PDF. Escribir archivos con `apply_patch` o APIs de archivos, conservando el BOM de los scripts PowerShell.
- Los subagentes se crean con `collaboration.spawn_agent`, se consultan con `collaboration.send_message` o `followup_task` y se esperan con `wait_agent`. Lanzar trabajos independientes antes de esperar y procesar por tandas si se alcanza el límite de agentes de la sesión. Para elegir modelo/esfuerzo por tarea usar `fork_turns: "none"` y proporcionar todo el contexto necesario. Usar un modelo económico disponible para búsqueda y lectura; mayor capacidad/esfuerzo para revisión o contexto complejo. Si no se puede elegir, usar el disponible.
- Las preguntas de negocio o autorizaciones exigidas por esta skill siguen siendo obligatorias. Usar preguntas en el chat o `request_user_input_async` si está disponible y esperar la respuesta antes de ejecutar el paso que dependa de ella.


# Asignación de actividad de cambio (/mtto-aca)

Jorge da el TT (y, si quiere, a quién se asigna) o pega la captura del caso de VTiger. Con eso registras el cambio en `CambiosProceso.xlsm`, preparas el correo de asignación al colaborador y mueves el caso en VTiger.

- **Script:** `C:\Users\jorge\.codex\skills\mtto-aca\scripts\aca.ps1` (PowerShell 5.1, Excel y Outlook por COM, guardado en UTF-8 con BOM; si lo editas, consérvalo con BOM).
- **Registro:** `C:\Users\jorge\Dropbox\MTTO\ReportesMTTO\CambiosProceso.xlsm`, tabla `Tabla1` de `Hoja1`.
- **VTiger:** `C:\Users\jorge\.codex\skills\mtto-comun\vtiger.js` (credenciales en `C:\Users\jorge\.mtto\vtiger.json`; nunca las muestres).

## Paso 1 — Datos del caso

Lee el caso en VTiger (con captura también, para no transcribir el título a mano):

```powershell
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" caso TT#####
```

| Dato | De dónde | Uso |
|---|---|---|
| TT | `Caso (ticket_no)` | `-TT` |
| Título | `Título (ticket_title)`, tal cual (p. ej. `TT107494 -EL TREBOL-PANEL CLIENTE-AÑADIR CAMPO FECHA DE PAGO REPORTE DE ABONOS`) | `-Titulo` |
| Desarrollador | El que dé Jorge; si no, `asignado` de VTiger si es del equipo; si no, el "Asignado a" de la captura | `-Desarrollador` |
| Solicitante | Correo (`email1`) del `asignado` del ticket de soporte (`soporte` del resultado; si no hay, `Solicitante (cf_875)`), con `vtiger.js query "SELECT email1 FROM Users WHERE first_name='Jose' AND last_name='Corral'"` | `-Solicitante` |

- Verifica que sea un Cambio (`Tipo (cf_867)`) de clase Proyectos; si no, díselo a Jorge antes de seguir.
- Si VTiger falla y hay captura, toma los datos de la imagen (respeta mayúsculas, guiones, espacios y acentos/Ñ; si algo no se lee, pregunta). Sin VTiger ni captura, pide la captura.
- Si no queda claro a quién se asigna (VTiger lo tiene en Melissa Virtual u otra persona fuera del equipo y Jorge no lo dijo), pregúntalo.
- Si no encuentras el correo del solicitante, díselo a Jorge y sigue sin `-Solicitante`.
- Con varios casos, procesa cada uno por separado.

## Paso 2 — Mover el caso en VTiger (con aprobación)

Hazlo antes de ejecutar `aca.ps1` (y nunca en paralelo con `--confirmar`) para que, cuando no hay captura (`-Imagen`), la imagen generada desde VTiger ya muestre al desarrollador asignado y el estado actualizado en lugar de `Melissa Virtual`.

Por omisión el cambio pasa a **Codificando**. Solo va a **Analizando** si la solicitud pide analizar primero (lo dice Jorge, los comentarios del caso en VTiger o el correo de la solicitud: busca el TT en `C:\Users\jorge\Dropbox\MTTO\ReportesMTTO\datos\correos_mtto.json`).

```powershell
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" mover TT##### codificando usuario="<Desarrollador>"
```

Sigue el flujo de `C:\Users\jorge\.codex\skills\vtiger\SKILL.md` (léelo): simula, muestra estatus actual → nuevo y asignado, espera el "sí" de Jorge y repite con `--confirmar`.
Si el caso ya está en Codificando con ese colaborador, no hace falta moverlo. Si la API no permite el cambio desde el estatus actual, dilo y no insistas.

## Paso 3 — Ejecutar

```powershell
& 'C:\Users\jorge\.codex\skills\mtto-aca\scripts\aca.ps1' -TT TT107494 -Titulo 'TT107494 -EL TREBOL-PANEL CLIENTE-AÑADIR CAMPO FECHA DE PAGO REPORTE DE ABONOS' -Desarrollador 'Martin Reyes' -Solicitante 'josecorral@igas.com.mx' [-Imagen '<ruta de la captura>']
```

Usa `exec_command` en PowerShell y continúa con `write_stdin` si devuelve `session_id`. Si el título lleva comillas simples, duplícalas.
`-Imagen` recibe la ruta real de la captura si Codex proporciona un archivo accesible. Si la captura solo está visible en el chat, omite el parámetro para generar la imagen desde VTiger; si VTiger falla y necesitas esa captura, pide que la guarde en Dropbox e indique la ruta. Sin captura, no lo pases.

El script:

1. **Agrega una fila al final de `Tabla1`** con: ID, Descripción (título), Desarrollador (nombre con acentos, como en la tabla), `Estatus = Proceso`, `Interno` vacío, `Autorizado = No`, `SCRUM = No`, `Cobrado = 0%` y `Fecha asignación` = hoy (columna I, la usa `/mtto-rendimiento`). Reacomoda `Tabla2` (rangos de descuento) para que siempre queden dos filas vacías entre ella y `Tabla1`. Guarda el `.xlsm` (conserva macros).
2. **Deja el borrador en Outlook** (Borradores, **no lo envía**):
   - **Para:** `<usuario>@igas.com.mx` del colaborador. **CC:** `dianagonzalez@imagensoft.com.mx` y el solicitante de soporte (`-Solicitante`).
   - **Asunto:** `TT##### ACA`.
   - **Cuerpo:** `<Nombre> buen día, favor de darle seguimiento a la siguiente solicitud de cambio.` (`buenas tardes` desde las 12:00), la captura incrustada (sin captura, una imagen del encabezado del caso como lo muestra VTiger, generada con `vtiger.js vista`, con la misma sombra) y la firma de Jorge.
   - Si ya había un borrador con ese asunto, lo reemplaza.

Los colaboradores, sus correos y la copia salen de `C:\Users\jorge\.codex\skills\mtto-comun\equipo.json`. Si el script dice que el desarrollador no está en la lista, pregunta sus datos y agrégalo a ese archivo (no al script).

## Errores

- **`CambiosProceso.xlsm está abierto`:** pide a Jorge que lo guarde y lo cierre, y vuelve a correrlo.
- **`TT##### ya está registrado`:** detente y pregúntale qué hacer (puede ser una reasignación). No modifiques el Excel por tu cuenta. Si te pide solo el correo, vuelve a correr con `-SoloCorreo`.

## Paso 4 — Entregar (en el chat, breve)

TT, título registrado, desarrollador, solicitante en copia, fila de CambiosProceso, que el borrador `TT##### ACA` está en Outlook listo para revisar y enviar, y el estatus que quedó en VTiger (o que no se movió).
