---
name: mtto-fechas
description: 'Revisa el canal de Slack #mtto y compara los standups diarios del equipo de mantenimiento con una captura del tablero de tickets (columnas PROCESO / ENTREGADO con TT#####, responsable y fecha) para decir a qué tickets hay que moverles la fecha, cuáles revisar/cerrar y cuáles van bien. Usar cuando digan "/mtto-fechas", adjunten la imagen del tablero, o pregunten "a cuál le muevo la fecha".'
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

El usuario (Jorge Gálvez, jefe de mantenimiento) invoca esta skill y adjunta una **captura del tablero**.
No hace falta que explique nada más: haz todo el flujo y entrega el resultado.

## 1. Leer la imagen

Extrae de la captura, por cada tarjeta: **columna** (PROCESO / ENTREGADO), **TT#####**, cliente/descripción corta,
**responsable** y **fecha** (formato dd/mm/aaaa). Ignora el número del círculo junto al reloj (no interpretarlo).
Si no hay imagen adjunta, pídela y detente.

## 2. Leer el canal #mtto (subagente)

**No leas el canal tú.** Calcula el `oldest` con `node -e` y delega la lectura a un subagente (con `collaboration.spawn_agent`, modelo económico y esfuerzo bajo); puedes lanzarlo **antes** de leer la imagen, para que trabaje mientras tanto. Pásale esta sección completa (incluida
"Cómo son los mensajes") y pídele que entregue **solo** el estado por TT, una línea cada uno, sin transcribir los mensajes:

`TT##### | responsable | último estatus tal cual | fecha de ese standup | ¿sigue en el último standup del responsable? (sí/no) | estatus previos con fecha, breves`

más una línea con el rango leído y el último standup de cada responsable. El cruce con el tablero (paso 3) lo haces tú. Si necesitas el
texto exacto de un caso dudoso, pídeselo al mismo subagente con `collaboration.send_message` en lugar de releer el canal.

Instrucciones para el subagente:
- Canal: **#mtto**, privado, ID `C02CGD1D9NX` (el usuario a veces escribe "mmto"; es el mismo).
- Herramienta: `slack_read_channel` con `channel_id=C02CGD1D9NX`, `limit=100` y `oldest` = timestamp Unix
  de **hace ~12 días** (calcúlalo con cuidado a partir de la fecha de hoy; un error de año trae meses de
  mensajes y la salida se desborda). Si aun así se desborda, acorta la ventana en lugar de procesar el archivo.
- Si el conector de Slack no está autorizado, díselo al usuario (autorizar en conexión de Slack en Codex) y detente.
- Si algún mensaje relevante tiene hilo, léelo con `slack_read_thread`.

### Cómo son los mensajes

Cada desarrollador publica su standup diario (~17:00) mencionando a Jorge, sin títulos de día:
directamente las secciones **standby** y **seguimiento**, con líneas `TT#####: estatus` (cómo queda cada caso al cierre del día).
Los standups anteriores al 08/10/2026 traen bloques **Ayer** (o "Viernes") y **Hoy**; de esos usa solo el bloque "Hoy".
Un caso que deja de aparecer en el standup sin estatus de cierre (RSP, LDP, CEC, cancelado) ni en `REVPR` se trata como "dejó de aparecer".
Un caso sin ID aparece como `TTsinidN`; el día que recibe su TT, la línea nueva lleva `(antes sin ID)`.
Equipo: Martín Reyes, Miguel Armenta, Susana Gámez, Saulo López.

Vocabulario de estatus:
- **RSP** (Revisión SCRUM Pendiente): el cliente dio por bueno el cambio o la corrección del fallo; falta integrarlo a MAIN y las pruebas previas a liberar la versión. Vuelve a seguimiento cuando entra a integración y pruebas con el tester.
- **REVPR** (Revisión de PR): después de RSP, el desarrollador corrige el código por las observaciones al PR, con el mismo TT. No es cierre ni reapertura; al atender las observaciones sale del standup sin repetir RSP y vuelve en pruebas (ESPLDP).
- **LDP**: el tester terminó sus pruebas y mandó el correo de liberación de pruebas (cambios, mejoras y fallos). "En espera de LDP" sigue abierto.
- **CEC**: se manda a cerrar.
- **Cancelado** (`TT#####: Cancelado` o la línea `CANCELADO TT##### | ...`): ya no se le da seguimiento. "Probablemente se cancele" no cuenta.
- **Entregado / en espera de respuesta**: esperando retroalimentación de soporte/cliente.
- **Pausa / pausado / standby / en espera de logs**: detenido.
- "x2", "x3", "x4"… = veces que se ha repetido la misma acción (indica estancamiento).

Usa el **último standup de cada responsable** como estatus vigente (los casos del más reciente),
y los anteriores para ver la tendencia.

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

Nunca supongas un estatus que el canal no diga; cita brevemente lo que dice el standup y de qué día.

## 4. Respuesta

En español, breve, con este formato:

- Una línea con el rango de mensajes leídos (ej. "Leí #mtto del 21/09 al 01/10").
- **Mover fecha**: tabla `Ticket (responsable) | Fecha actual | Qué dicen en el canal`, del más atrasado al menos.
- **Revisar estatus**: viñetas con la acción sugerida (pasar a Entregado, confirmar RSP o LDP, cerrar).
- **Sin cambio**: viñetas cortas.
- **Sin información** (si aplica).

No envíes mensajes a Slack ni modifiques nada: solo es lectura y recomendación. Si el usuario después pide
mandar recordatorios a los responsables, redacta el mensaje en mrkdwn y pide confirmación; con ella, déjalo como borrador
(`slack_send_message_draft`) para que Jorge lo envíe. Nunca lo envíes con `slack_send_message`.
