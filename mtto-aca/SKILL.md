---
name: mtto-aca
description: Asigna y registra una solicitud de cambio nueva de Mantenimiento a partir de la captura del caso en VTiger (Id Caso TT#####, Título, Asignado a). Agrega el cambio a CambiosProceso.xlsm con los valores por omisión y deja en Outlook el borrador "TT##### ACA" para el colaborador asignado, con copia a Diana y la captura incrustada. Usar cuando digan "/mtto-aca", "asigna este cambio", "registra el cambio", "haz el ACA", "asignación de actividad de cambio" o adjunten la captura de un caso de VTiger de clase Proyectos para asignarlo.
argument-hint: "[captura del caso de VTiger]"
---

## Ejecución en Codex

- Ejecutar los comandos con `exec_command` en PowerShell y `workdir` en la carpeta de trabajo indicada. Para procesos largos, recuperar el `session_id` y continuar con `write_stdin`; el límite de espera de una llamada no cancela el proceso. No inventar parámetros `timeout` ni asumir notificaciones de término. Mantener al usuario informado durante la ejecución.
- `<scratchpad>` es una carpeta temporal exclusiva de esta tarea, con ruta absoluta. Crear allí los JSON y archivos intermedios; escribir JSON como UTF-8, nunca con la redirección predeterminada de PowerShell 5.1 (UTF-16).
- Leer texto con `Get-Content -Encoding UTF8` y búsquedas con `rg`; usar `view_image` para imágenes y las herramientas disponibles de PDF para PDF. Escribir archivos con `apply_patch` o APIs de archivos, conservando el BOM de los scripts PowerShell.
- Los subagentes se crean con `collaboration.spawn_agent`, se consultan con `collaboration.send_message` o `followup_task` y se esperan con `wait_agent`. Lanzar trabajos independientes antes de esperar y procesar por tandas si se alcanza el límite de agentes de la sesión. Para elegir modelo/esfuerzo por tarea usar `fork_turns: "none"` y proporcionar todo el contexto necesario. Usar un modelo económico disponible para búsqueda y lectura; mayor capacidad/esfuerzo para revisión o contexto complejo. Si no se puede elegir, usar el disponible.
- Las preguntas de negocio o autorizaciones exigidas por esta skill siguen siendo obligatorias. Usar preguntas en el chat o `request_user_input_async` si está disponible y esperar la respuesta antes de ejecutar el paso que dependa de ella.


# Asignación de actividad de cambio (/mtto-aca)

Jorge pega la captura del caso de VTiger. Con ella registras el cambio en `CambiosProceso.xlsm` y preparas el correo de asignación al colaborador.

- **Script:** `C:\Users\jorge\.codex\skills\mtto-aca\scripts\aca.ps1` (PowerShell 5.1, Excel y Outlook por COM, guardado en UTF-8 con BOM; si lo editas, consérvalo con BOM).
- **Registro:** `C:\Users\jorge\Dropbox\MTTO\ReportesMTTO\CambiosProceso.xlsm`, tabla `Tabla1` de `Hoja1`.

## Paso 1 — Leer la captura

De la imagen toma:

| Campo de VTiger | Uso |
|---|---|
| Id Caso | `-TT` (TT#####) |
| Titulo | `-Titulo`, tal cual aparece (p. ej. `TT107494 -EL TREBOL-PANEL CLIENTE-AÑADIR CAMPO FECHA DE PAGO REPORTE DE ABONOS`) |
| Asignado a | `-Desarrollador` (VTiger lo escribe sin acentos; el script lo empata con la lista) |

Transcribe el título con cuidado: respeta mayúsculas, guiones, espacios y acentos/Ñ. Si algo no se lee bien en la captura, pregunta; no lo adivines.

Usa la ruta real del archivo adjunto que proporcione Codex. Si la imagen solo está visible en el chat y no hay archivo accesible para `-Imagen`, pide al usuario que la guarde en Dropbox e indique su ruta; no inventes una ruta. Si el usuario dio varias capturas, procesa cada caso por separado.

## Paso 2 — Ejecutar

```powershell
& 'C:\Users\jorge\.codex\skills\mtto-aca\scripts\aca.ps1' -TT TT107494 -Titulo 'TT107494 -EL TREBOL-PANEL CLIENTE-AÑADIR CAMPO FECHA DE PAGO REPORTE DE ABONOS' -Desarrollador 'Martin Reyes' -Imagen '<ruta de la captura>'
```

Usa `exec_command` en PowerShell y continúa con `write_stdin` si devuelve `session_id`. Si el título lleva comillas simples, duplícalas.

El script:

1. **Agrega una fila al final de `Tabla1`** con: ID, Descripción (título), Desarrollador (nombre con acentos, como en la tabla), `Estatus = Proceso`, `Interno` vacío, `Autorizado = No`, `SCRUM = No`, `Cobrado = 0%` y `Fecha asignación` = hoy (columna I, la usa `/mtto-rendimiento`). Reacomoda `Tabla2` (rangos de descuento) para que siempre queden dos filas vacías entre ella y `Tabla1`. Guarda el `.xlsm` (conserva macros).
2. **Deja el borrador en Outlook** (Borradores, **no lo envía**):
   - **Para:** `<usuario>@igas.com.mx` del colaborador. **CC:** `dianagonzalez@imagensoft.com.mx`.
   - **Asunto:** `TT##### ACA`.
   - **Cuerpo:** `<Nombre> buen día, favor de darle seguimiento a la siguiente solicitud de cambio.` (`buenas tardes` desde las 12:00), la captura incrustada y la firma de Jorge.
   - Si ya había un borrador con ese asunto, lo reemplaza.

Colaboradores conocidos: Saulo López, Susana Gámez, Miguel Armenta, Martín Reyes (correo `nombreapellido@igas.com.mx`). Si el script dice que el desarrollador no está en la lista, pregunta su correo y agrégalo a `$colaboradores` en el script.

## Errores

- **`CambiosProceso.xlsm está abierto`:** pide a Jorge que lo guarde y lo cierre, y vuelve a correrlo.
- **`TT##### ya está registrado`:** detente y pregúntale qué hacer (puede ser una reasignación). No modifiques el Excel por tu cuenta. Si te pide solo el correo, vuelve a correr con `-SoloCorreo`.

## Paso 3 — Entregar (en el chat, breve)

TT, título registrado, desarrollador, fila de CambiosProceso y que el borrador `TT##### ACA` está en Outlook listo para revisar y enviar.
