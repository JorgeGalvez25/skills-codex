---
name: mtto-fechas
description: 'Revisa el canal de Slack #mtto y compara los standups diarios del equipo de mantenimiento con el tablero de fallos (columnas PROCESO / ENTREGADO con TT#####, responsable y fecha promesa), que lee en vivo de VTiger o de una captura, para decir a qué tickets hay que moverles la fecha, cuáles revisar/cerrar y cuáles van bien; también cruza los correos de los casos (entregas, RSP, CEC, LDP, cambios de ID) como evidencia y, con aprobación de Jorge, mueve las fechas en VTiger. Usar cuando digan "/mtto-fechas", adjunten la imagen del tablero, o pregunten "a cuál le muevo la fecha".'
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


# Revisión de fechas del tablero vs. #mtto (/mtto-fechas)

El usuario (Jorge Gálvez, jefe de mantenimiento) invoca esta skill, con o sin **captura del tablero**, o con una lista de TT.
No hace falta que explique nada más: haz todo el flujo y entrega el resultado.

## 1. Leer el tablero

El tablero es el de fallos de VTiger: **PROCESO** = estatus fallo `Revisión` (fecha = promesa de entrega, `cf_1229`) y **ENTREGADO** = `Entregado` (fecha = promesa de respuesta, `cf_1078`).

```powershell
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" promesas
```

Devuelve por tarjeta `columna`, `caso`, `soporte` (ID de soporte, `cf_1275`), `titulo`, `descripcion` (la del ticket de soporte, que es la que describe el problema), `tipo`, `responsable`, `fecha` (AAAA-MM-DD), `entrega` y `accion` (la de `mover` para cambiar su fecha).
Úsalo siempre: es el tablero vigente. Credenciales en `C:\Users\jorge\.mtto\vtiger.json`; nunca las muestres.

- **Con captura:** extrae de la imagen, por tarjeta, columna, TT#####, responsable y fecha (dd/mm/aaaa); ignora el número del círculo junto al reloj.
  Contrasta con `promesas` y menciona las diferencias (tarjeta que ya no está, fecha distinta).
- **Con una lista de TT:** `vtiger.js casos TT##### TT#####` y revisa solo esos.
- Si VTiger falla y no hay captura, pídela y detente.

## 2. Estado de los casos en #mtto

**No leas el canal tú.** Los standups salen de la caché compartida de #mtto:

1. Actualiza la caché siguiendo `C:\Users\jorge\.codex\skills\mtto-comun\canal.md` (léelo), con `canal.js oldest` de **hace 12 días**.
   Puedes lanzar el subagente lector **antes** de leer la imagen, para que trabaje mientras tanto.
2. Obtén el estado por colaborador y TT de esos 12 días:
   ```powershell
   node "C:/Users/jorge/.codex/skills/mtto-comun/canal.js" estado <dd/mm/aaaa de hace 12 días>
   ```
   Por cada TT trae `estatus` (el último), `fecha` (de ese standup), `etapa`, `contador`, `historial` (cambios de estatus con su fecha) y
   `enUltimo` (si sigue en el último standup de su responsable); además `ultimoStandup` por colaborador, `sinTT`, `eventos` y `rango`.
   Cómo interpretarlo: `C:\Users\jorge\.codex\skills\mtto-comun\vocabulario.md`.
3. Si necesitas el texto exacto de un caso dudoso: `canal.js mensajes <desde> [hasta]`. Las respuestas en hilo no están en la caché; léelas con `slack_read_thread`.

Usa el **último standup de cada responsable** como estatus vigente y el `historial` para ver la tendencia.
Un caso con `enUltimo: false` y sin etapa de cierre (`rsp`, `ldp`, `cierre`) ni `revpr` se trata como "dejó de aparecer".

## 2b. Correos de los casos

1. Actualiza la caché de correos (sin argumentos; puedes lanzarla en paralelo con el subagente lector del canal).
   Si Outlook falla, avisa y sigue solo con el canal:
   ```powershell
   powershell -File "C:/Users/jorge/.codex/skills/mtto-comun/correos.ps1"
   ```
2. Consúltala con los mismos 12 días:
   ```powershell
   node "C:/Users/jorge/.codex/skills/mtto-comun/correos.js" estado <dd/mm/aaaa de hace 12 días>
   ```
   Por TT usa `casos[TT].ultimo` (último correo propio: tipo, fecha, asunto), `sinRespuesta` (entrega o estatus sin respuesta posterior; se apaga con una respuesta externa o con un RSP, CEC o LDP posterior), `soporte` (ID anterior de soporte)
   y `atiendeCon` (TT con el que sigue el trabajo tras un CEC). A nivel global, `cambiosId` (`antes` → `nuevo`) y `anomalias` (ruta de entrega de otro TT).

## 3. Cruzar y clasificar

Hoy = fecha actual. Para cada ticket del tablero:

1. **Mover fecha**: la fecha ya pasó o es hoy, y el canal muestra que sigue abierto
   (standby, pausa, revisando, en espera de logs/respuesta, entregado sin respuesta, o sin evidencia de entrega).
2. **Revisar estatus**: la fecha ya pasó y el ticket **dejó de aparecer** en los standups, o la última
   mención fue "mandar a RSP"/"LDP"/"entrega"/"cancelado". Probablemente necesita cambiar de columna o cerrarse, no una fecha nueva
   (si se canceló, la acción sugerida es cerrarlo como cancelado en el tablero).
3. **Sin cambio**: va en tiempo, o el canal indica cierre (CEC) / siguiente paso claro. Si la fecha es futura pero
   el ticket lleva mucho tiempo pausado ("x3", "pausado"), menciónalo como riesgo.
4. **Sin información**: no aparece en el canal; dilo, no inventes.

Aplica "Seguimiento sin respuesta o en espera" de `vocabulario.md`:

- **Sin respuesta de soporte** (5 días hábiles o más desde la última entrega): va en "Revisar estatus" con la sugerencia `RSP` o `CEC` y su porqué, no en "Mover fecha".
- **Soporte pidió tiempo o fallo intermitente**: si el desarrollador indicó el plazo (standup o una entrada del TT en `C:\Users\jorge\.codex\skills\mtto-standup\aclaraciones.json`),
  la fecha propuesta es ese plazo. Si no lo indicó, va en "Mover fecha" con una fecha provisional y la sugerencia de pedirle el plazo al desarrollador.

El canal sigue siendo la fuente del estatus; el correo lo confirma o lo contradice:

- **Entregado por correo y `sinRespuesta`**: refuerza "Mover fecha" (en espera de respuesta) mientras no lleve 5 días hábiles; cita la fecha del correo de entrega.
  Si hubo respuesta del cliente o soporte después de la entrega, menciónalo.
- **Correo `cec`, `rsp` o `ldp` del caso**: "Revisar estatus" (cerrar, pasar a Entregado, confirmar RSP/LDP), aunque el standup no lo diga todavía; señala la discrepancia con el standup.
- **CEC con `atiendeCon`**: la tarjeta se cierra y el trabajo sigue en el otro TT; di cuál.
- **ID de soporte:** el standup o el correo pueden traer el caso con su `soporte` de VTiger en lugar del definitivo; búscalo con los dos.
- **TT de la tarjeta que en `cambiosId` es el ID de soporte (`antes`)**: indica el ID definitivo (`nuevo`), busca el estatus con ese ID y sugiere actualizar la tarjeta.
- **Nada en el canal pero con correos**: ya no es "Sin información"; usa el último correo como evidencia.
- **`anomalias`** de TT del tablero: menciónalas aparte.

VTiger también es evidencia:

- **Tarjeta de PROCESO con `entrega`** (`cf_1076`): la corrección ya se entregó; va en "Revisar estatus" (pasar a Entregado con la fecha de `entrega`).
- **Tarjeta sin `fecha`**: va en "Mover fecha" con la fecha propuesta, aunque el canal diga que va bien.
- **Comentarios del caso:** para las tarjetas de "Mover fecha", "Revisar estatus" y "Sin información", lee los comentarios con `vtiger.js caso TT#####`. Un comentario posterior al último standup o correo (el cliente respondió, soporte pidió cerrar, se espera información) es evidencia: cítalo con fecha y autor. Con un comentario, el caso ya no es "Sin información".
- **`responsable` distinto** de quien lo trae en su standup (salvo como tester): menciónalo en "Revisar estatus" para reasignar.

Nunca supongas lo que el canal, el correo o VTiger no digan; cita brevemente lo que dice el standup y de qué día, del correo tipo, fecha y asunto, y del comentario fecha y autor.

## 4. Respuesta

En español, breve, con este formato:

- Una línea con el origen del tablero y el rango leído (ej. "Tablero de VTiger: 9 tarjetas. Leí #mtto del 21/09 al 01/10 y correos del 21/09 al 01/10").
- **Mover fecha**: tabla `Ticket (responsable) | Fecha actual | Fecha propuesta`, del más atrasado al menos, y debajo, por ticket en el mismo orden, una ficha:
  - **Descripción**: el `descripcion` de `promesas` (la del ticket de soporte), en una línea, resumida si es larga. Si viene `null`, usa el título.
  - **Qué se ha revisado**: resumen breve del `historial` del standup (qué se hizo, desde cuándo y cuántas veces se repite) y lo que digan correos y comentarios, con su fecha.
  - **Por qué mover la fecha**: la justificación concreta (pausa, en espera de logs o respuesta, sin respuesta desde la entrega del dd/mm…) y por qué la fecha propuesta da tiempo suficiente.
    Si la fecha es provisional porque falta el plazo del desarrollador, dilo y sugiere pedírselo.
- **Revisar estatus**: viñetas con la descripción del caso en una línea, la acción sugerida (pasar a Entregado, confirmar RSP o LDP, cerrar) y su justificación.
- **Correos que contradicen el standup** (si aplica): viñetas cortas, también las `anomalias`.
- **Sin cambio**: viñetas cortas, con la descripción del caso en pocas palabras.
- **Sin información** (si aplica).

En "Mover fecha" propón la fecha nueva (día hábil futuro, según lo que diga el canal) y termina preguntando cuáles se aplican.

## 5. Aplicar en VTiger (solo con aprobación)

Cuando Jorge apruebe fechas o cambios de estatus, aplícalos con el flujo de `C:\Users\jorge\.codex\skills\vtiger\SKILL.md` (léelo: simular, confirmar, ejecutar, revisar `despues`):

```powershell
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" mover TT##### promesa-entrega fecha=AAAA-MM-DD     # PROCESO
node "C:/Users/jorge/.codex/skills/mtto-comun/vtiger.js" mover TT##### promesa-respuesta fecha=AAAA-MM-DD   # ENTREGADO
```

- Simula todas, muéstralas en una tabla (caso, columna, fecha actual → nueva) y pide **una** confirmación para el lote; después repite cada una con `--confirmar`.
- La fecha debe ser futura. `promesa-entrega` recalcula también la promesa de respuesta (4 días hábiles después, sin feriados).
- Los cambios de estatus que salgan de "Revisar estatus" (`entregado`, `terminado`, `cerrado`, `cancelado`, `regresa-en-proceso`) van igual, uno por uno con su confirmación.
- Al final, da la ruta del log `C:\Users\jorge\Dropbox\MTTO\ReportesMTTO\datos\vtiger_escrituras.log`.

Nunca envíes mensajes a Slack. Si el usuario después pide
mandar recordatorios a los responsables, redacta el mensaje en mrkdwn y pide confirmación; con ella, déjalo como borrador
(`slack_send_message_draft`) para que Jorge lo envíe. Nunca lo envíes con `slack_send_message`.
