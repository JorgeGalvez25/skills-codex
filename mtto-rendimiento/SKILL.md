---
name: mtto-rendimiento
description: 'Genera el reporte mensual privado de rendimiento por colaborador de Mantenimiento (MMYYYY_RendimientoColaboradores.xlsx en C:\Users\jorge\Dropbox\MTTO\Reportes Mensuales\Rendimiento\YYYYMM): casos atendidos por mes, días hábiles para entregar y para liberar (LDP) cambios y fallos, cumplimiento por criticidad, calidad (ORIGEN, reaperturas, REVPR, hallazgos de PR), carga de trabajo, fortalezas y dificultades por tipo, módulo, criticidad y complejidad, y mapa de conocimiento por módulo. Cruza los standups de #mtto con CambiosProceso.xlsm, las relaciones de /rfallos, los acuerdos de versión y las revisiones de /mtto-revpr. Recibe el mes como YYYYMM y se ejecuta al mes siguiente. Usar cuando digan "/mtto-rendimiento YYYYMM", "rendimiento del equipo", "rendimiento por colaborador", "cuánto tarda cada uno", "fortalezas y dificultades de cada colaborador" o "desempeño del mes".'
argument-hint: YYYYMM
---

## Ejecución en Codex

- Ejecutar los comandos con `exec_command` en PowerShell y `workdir` en la carpeta de trabajo indicada. Para procesos largos, recuperar el `session_id` y continuar con `write_stdin`; el límite de espera de una llamada no cancela el proceso. No inventar parámetros `timeout` ni asumir notificaciones de término. Mantener al usuario informado durante la ejecución.
- `<scratchpad>` es una carpeta temporal exclusiva de esta tarea, con ruta absoluta. Crear allí los JSON y archivos intermedios; escribir JSON como UTF-8, nunca con la redirección predeterminada de PowerShell 5.1 (UTF-16).
- Leer texto con `Get-Content -Encoding UTF8` y búsquedas con `rg`; usar `view_image` para imágenes y las herramientas disponibles de PDF para PDF. Escribir archivos con `apply_patch` o APIs de archivos, conservando el BOM de los scripts PowerShell.
- Los subagentes se crean con `collaboration.spawn_agent`, se consultan con `collaboration.send_message` o `followup_task` y se esperan con `wait_agent`. Lanzar trabajos independientes antes de esperar y procesar por tandas si se alcanza el límite de agentes de la sesión. Para elegir modelo/esfuerzo por tarea usar `fork_turns: "none"` y proporcionar todo el contexto necesario. Usar un modelo económico disponible para búsqueda y lectura; mayor capacidad/esfuerzo para revisión o contexto complejo. Si no se puede elegir, usar el disponible.
- Las preguntas de negocio o autorizaciones exigidas por esta skill siguen siendo obligatorias. Usar preguntas en el chat o `request_user_input_async` si está disponible y esperar la respuesta antes de ejecutar el paso que dependa de ella.

### Slack en Codex

Usar el conector de Slack disponible, descubierto por nombre/descripción de herramienta; los nombres cortos `slack_read_channel`, `slack_read_thread`, `slack_search_public_and_private`, `slack_list_channel_members` y `slack_send_message_draft` se refieren a las herramientas equivalentes del conector. No depender del helper externo de Antigravity ni copiar sus credenciales.

Paginar con `cursor` hasta cubrir el rango solicitado; comprobar timestamps y fechas antes de leer. Si el rango o volumen es inesperado, detener la lectura y corregir o dividir la ventana sin omitir mensajes. Pedir `response_format: "detailed"` cuando se necesiten `ts`, hilos o texto completo. Leer los textos truncados y los hilos relevantes antes de transcribir. `slack_read_thread` recibe `message_ts` del padre, no `thread_ts` como parámetro de lectura. Si falla la autenticación o no hay conector, avisar y detenerse; no producir datos parciales como completos.

Solo crear borradores cuando lo autorice Jorge y conservar las prohibiciones de envío de esta skill. Si ya existe un borrador, informar el conflicto y conservarlo; no borrarlo ni enviar el mensaje como alternativa.


# Rendimiento por colaborador (/mtto-rendimiento YYYYMM)

Reporte **solo para Jorge Gálvez**, para coaching: no se comparte con los colaboradores ni con Dirección. Por eso:
- nunca lo publiques, adjuntes, envíes ni lo guardes en la carpeta de Indicadores (esa carpeta va al consultor externo);
- no menciones su contenido en Slack, correos ni otros reportes;
- el mensaje fijado de #mtto dice que los eventos "evalúan al departamento": este reporte no cambia esa regla hacia el equipo.

El Excel lo crea **siempre** `scripts/generar.js`. Tu trabajo: actualizar la caché de #mtto, consolidar, resolver dudas con Jorge, generar y entregar la lectura.

- **Skill** (`$SK`): `C:\Users\jorge\.codex\skills\mtto-rendimiento`. Scripts Node en `$SK\scripts` (con `xlsx` y `exceljs`). No hay Python.
- **Carpeta** (`$R`): `C:\Users\jorge\Dropbox\MTTO\Reportes Mensuales\Rendimiento`. `generar.js` crea `$R\YYYYMM`.
  - `$R\datos\standups.json`: caché acumulada de todos los mensajes de #mtto desde el 01/09/2026 (la amplía `datos.js`; no la edites a mano).
  - `$R\datos\atribuciones.json`: decisiones de Jorge sobre quién atendió un caso (`{"TT106583": "Miguel Armenta"}`). Persistente.
- JSON de trabajo en el scratchpad.

## Reglas

1. `YYYYMM` = mes reportado; los datos confiables empiezan en **202610** (septiembre es solo contexto). Sin argumento o con otro formato, pregunta.
2. Si la salida ya existe, pregunta antes de usar `--sobrescribir`.
3. No inventes fechas ni dueños. Lo que no se puede atribuir se le pregunta a Jorge y se guarda en `atribuciones.json` solo con su respuesta.
4. No modifiques los scripts para un mes en particular ni los archivos de origen (CambiosProceso, relaciones, acuerdos, revisiones).
5. Español con acentos; fechas `dd/mm/aaaa`. Señala datos, no califiques a la persona.

## Fuentes (qué sale de dónde)

| Dato | Fuente |
|---|---|
| Dueño del caso | `atribuciones.json` > quien lo trae en su standup (no como tester) > Desarrollador de CambiosProceso > Responsable de los acuerdos |
| Fecha de asignación | La más temprana entre la columna `Fecha asignación` de CambiosProceso (la llena `/mtto-aca`; los históricos salieron de los correos "TT##### ACA"), la asignación de VTiger de la relación de `/rfallos` y el primer standup |
| Entrega | Fallos y AP: fecha real de respuesta de VTiger (relación de `/rfallos`). Cambios: primer standup en Entregado o posterior |
| RSP | `Fecha Entrega dd/mm/aaaa` del motivo del RSP o, sin ella, el primer standup en RSP |
| LDP | Evento `LDP`/`LIBERADO` (`rcalidad/scripts/eventos.js`) o el standup en LDP |
| Criticidad y cumplimiento | Relaciones `MMYYYY_RelacionFallosAtendidos.xlsx` de todos los meses |
| Complejidad y módulos curados | `Versiones\*\Acuerdos_IGAS_RSP*.xlsx` (desde 2024) |
| Hallazgos de PR | `Versiones\*\Revision_PR\TT#####.md` (severidad de la tabla de hallazgos) |
| ORIGEN / REABIERTO / REVPR | Eventos y standups de #mtto |

El colaborador que atendió un fallo **no** sale de VTiger (la relación va al consultor y no debe llevar ese dato): sale de los standups.

## Paso 1 — Actualizar la caché de #mtto [subagente]

Calcula el `oldest` con `node -e`: la fecha del último mensaje de `$R\datos\standups.json` menos 3 días, a las 00:00 MST (UTC−7). Si la caché no existe, `1788246000` (01/09/2026).
Lanza un subagente (con `collaboration.spawn_agent`, modelo económico y esfuerzo bajo) con estas instrucciones y pídele que responda solo con ruta, total de mensajes, rango y mensajes por autor:

- Descubrir `slack_read_channel` en las herramientas del conector de Slack. Canal **#mtto**, ID `C02CGD1D9NX`, `limit: 100`, `response_format: "detailed"` (el concise no trae `ts`), `oldest` = el calculado; paginar con `cursor` o por ventanas semanales con `oldest`/`latest` hasta hoy.
- Leer completo cualquier mensaje truncado. Si el conector no está autorizado, detenerse y avisar.
- Escribir **todos** los mensajes, en orden ascendente y sin resumir, en `<scratchpad>/nuevos.json`: `[{"ts":"…","fecha":"AAAA-MM-DD HH:MM","autor":"…","texto":"…"}]` y validar con `node -e` que el JSON se parsea.

## Paso 2 — Consolidar

```powershell
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$salidaJson = & node "C:/Users/jorge/.codex/skills/mtto-rendimiento/scripts/datos.js" YYYYMM "<scratchpad>/nuevos.json"
if ($LASTEXITCODE -ne 0) { throw "Falló el script Node" }
[IO.File]::WriteAllText("<scratchpad>/datos.json", ($salidaJson -join "`n"), [Text.UTF8Encoding]::new($false))
```

Une `nuevos.json` a la caché (por `ts`) y arma un registro por caso. Para reconsolidar sin leer Slack, omite el segundo argumento.
Revisa `dudas` y `eventos.noLeidos` del JSON (con `node -e`, sin volcar todo el archivo).

## Paso 3 — Resolver dudas con Jorge (preguntas a Jorge, varias por llamada)

- `dudas.sinDueno`: fallos de la relación o cambios sin standup ni responsable → ¿quién lo atendió? (opciones: los 4 colaboradores; "Otro" para Jorge o alguien de fuera, que se deja sin atribuir).
- `dudas.variosDuenos`: TT en los standups de dos personas → ¿de quién es?
- `dudas.reasignados`: el Desarrollador de CambiosProceso no coincide con el del standup → solo menciónalo si cambia el dueño que eligió el script.

Escribe las respuestas en `$R\datos\atribuciones.json` (agrega, no borres las existentes) y vuelve a correr el paso 2 sin el segundo argumento.
`dudas.entregaAntesDeDatos` (casos que ya venían entregados antes del 01/09/2026) no se pregunta: esos casos no cuentan en los tiempos de entrega.

## Paso 4 — Generar

```powershell
node "C:/Users/jorge/.codex/skills/mtto-rendimiento/scripts/generar.js" YYYYMM "<scratchpad>/datos.json"
```

Crea `$R\YYYYMM\MMYYYY_RendimientoColaboradores.xlsx`:

| Hoja | Contenido |
|---|---|
| Equipo | Una fila por colaborador: atendidos (C/F/AP), nuevos, entregados, LDP, CEC, medianas de entrega y liberación, cumplimiento por criticidad, ORIGEN, reaperturas, REVPR, hallazgos de PR, carga activa y casos probados como tester |
| Saulo / Miguel / Martín / Susana | KPI del mes contra sus meses anteriores y el promedio del equipo; fortalezas y dificultades (acumulado desde 09/2026); incidencias del mes |
| Tendencia | Métricas clave por mes y colaborador |
| Módulos | Casos por módulo y colaborador (acuerdos desde 2024 + casos recientes); marca en rojo los módulos que solo conoce una persona |
| Detalle | Cada caso atendido en el mes con sus fechas por etapa, fuente de la asignación y señales de calidad (auditable) |

Definiciones (fijas en los scripts):
- Días hábiles = NETWORKDAYS inclusivo, lunes a viernes sin feriados LFT. Se reporta la **mediana** (y el promedio en Equipo) porque un caso atorado distorsiona el promedio.
- **Atendido** en el mes: aparece en su standup del mes o tuvo entrega, LDP o cierre en el mes.
- **Fortaleza / dificultad** por categoría (tipo, módulo, criticidad, complejidad): índice = su mediana de días de entrega ÷ mediana del resto del equipo. Fortaleza ≤ 0.8 sin fallos fuera de objetivo; dificultad ≥ 1.25, o alguna ORIGEN o reapertura, o 2 o más fallos fuera de objetivo. Requiere 3 casos suyos y 2 del resto.
- **Carga activa**: casos propios por standup que no están en pausa, RSP ni cierre.

## Paso 5 — Verificar

Vuelca la hoja Equipo con `require('C:/Users/jorge/.codex/skills/mtto-rendimiento/scripts/node_modules/xlsx')` y confirma que coincide con el `resumen` que imprime `generar.js`.

## Paso 6 — Entregar (en el chat, solo para Jorge)

1. Ruta del archivo y rango de standups leído.
2. Tabla breve por colaborador: atendidos, entregados, mediana de entrega (C y F), cumplimiento por criticidad, incidencias de calidad y carga.
3. Por colaborador, **2 o 3 puntos de conversación** para una 1:1: una fortaleza con su dato, una dificultad con su dato y el contexto que la matiza (carga, casos atorados por el cliente, muestra chica).
   Distingue lo que depende del colaborador (asignación → entrega, REVPR, hallazgos de PR) de lo que no (espera del cliente, calendario de versiones).
4. Módulos que solo conoce una persona (riesgo y oportunidad de rotar asignaciones).
5. Atribuciones hechas en el paso 3, eventos `noLeidos` y limitaciones del mes (pocas LDP porque la versión no ha salido, muestras menores a 3, casos sin título o sin módulo).

Antes de ejecutar los scripts Node, comprobar sus dependencias y, si faltan, ejecutar `npm ci` con `workdir` en la carpeta `scripts` de esta skill. No copiar `node_modules` desde otro asistente ni versionarlo.
