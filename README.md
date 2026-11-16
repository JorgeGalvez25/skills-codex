# Skills personales de Codex

Adaptación de las 16 skills versionadas de Claude, autor original, siguiendo los criterios de `C:\Users\jorge\Dropbox\Sync-Skills.ps1` y `GEMINI.md` de Antigravity. Los archivos originales y los de Antigravity permanecen intactos.

`sources.json` registra los commits consultados y las huellas SHA-256 de cada archivo original y adaptado. Se usa el contenido de trabajo de los archivos seguidos por Git; no se importan archivos no seguidos, dependencias, credenciales ni aclaraciones personales. Claude tiene prioridad como origen; una skill exclusiva de Antigravity se importa solo si está versionada.

## Actualización reproducible

Ejecutar `node C:\Users\jorge\Dropbox\CodexSkills\sync-skills.cjs <carpeta-destino>` para generar una copia de validación. Sin argumento, actualiza este repositorio. El script solo escribe los archivos seleccionados y no borra datos de ejecución existentes. Al retirar un archivo del origen, revisar y retirar expresamente su antigua copia del destino.

Validar con `powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\jorge\Dropbox\CodexSkills\validate.ps1`. Generar también en una carpeta temporal y comparar sus archivos y hashes con este repositorio antes de aceptar una actualización.

Las adaptaciones se mantienen en `sync-skills.cjs`: rutas absolutas de Codex, herramientas de ejecución, sesiones largas, subagentes según rol y cupos disponibles, conector Slack, lectura de imágenes/PDF y escritura UTF-8. Se conservan las condiciones de detención, preguntas obligatorias, restricciones de solo lectura, aprobación para sobrescritura/publicación y borradores sin envío. Markdown usa LF y UTF-8 sin BOM; PowerShell conserva BOM donde el origen lo requiere.

## Instalación

Las 16 carpetas se enlazan individualmente desde `C:\Users\jorge\.codex\skills` a este repositorio. No se reemplazan `.system`, `commit` ni las carpetas compartidas de Antigravity. Abrir una sesión nueva para refrescar el catálogo de skills.

Los paquetes Node se instalan con `npm ci` desde la carpeta `scripts` de cada skill que tenga `package-lock.json`. Se requieren Excel/Word/Outlook y los permisos correspondientes para los flujos que los usan. La validación no ejecuta reportes productivos, borradores, limpieza del sistema ni operaciones de Azure DevOps.
