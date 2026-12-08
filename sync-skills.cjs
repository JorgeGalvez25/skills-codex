const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const claude = 'C:/Users/jorge/.claude/skills';
const antigravity = 'C:/Users/jorge/.agents/skills';
const destination = path.resolve(process.argv[2] || __dirname);
const git = (repo, ...args) => execFileSync('git', ['-c', `safe.directory=${repo}`, '-c', 'core.excludesFile=', '-C', repo, ...args], { encoding: 'utf8' }).trim();
const tracked = repo => git(repo, 'ls-files').split('\n').filter(Boolean);
const originalFiles = tracked(claude);
const secondaryFiles = tracked(antigravity);
const excludedSkills = new Set(['actualizar-backlog', 'descomprimir-descargas']);
const skillNames = [...new Set([...originalFiles, ...secondaryFiles].filter(f => /^[^/]+\/SKILL.md$/.test(f)).map(f => f.split('/')[0]))].filter(name => !excludedSkills.has(name)).sort();
const previousManifest = fs.existsSync(path.join(destination, 'sources.json')) ? JSON.parse(fs.readFileSync(path.join(destination, 'sources.json'), 'utf8')) : null;
const entries = [];
const changes = [];
function replace(text, target, replacement, file, required = false) {
  const found = typeof target === 'string' ? text.includes(target) : target.test(text);
  if (!found) {
    if (required) throw new Error(`${file}: no se encontró ${target}`);
    return text;
  }
  const result = typeof target === 'string' ? text.split(target).join(replacement) : text.replace(target, replacement);
  if (result !== text) changes.push({ file, rule: String(target) });
  return result;
}
const runtime = `
## Ejecución en Codex

- Ejecutar los comandos con \`exec_command\` en PowerShell y \`workdir\` en la carpeta de trabajo indicada. Para procesos largos, recuperar el \`session_id\` y continuar con \`write_stdin\`; el límite de espera de una llamada no cancela el proceso. No inventar parámetros \`timeout\` ni asumir notificaciones de término. Mantener al usuario informado durante la ejecución.
- \`<scratchpad>\` es una carpeta temporal exclusiva de esta tarea, con ruta absoluta. Crear allí los JSON y archivos intermedios; escribir JSON como UTF-8, nunca con la redirección predeterminada de PowerShell 5.1 (UTF-16).
- Leer texto con \`Get-Content -Encoding UTF8\` y búsquedas con \`rg\`; usar \`view_image\` para imágenes y las herramientas disponibles de PDF para PDF. Escribir archivos con \`apply_patch\` o APIs de archivos, conservando el BOM de los scripts PowerShell.
- Los subagentes se crean con \`collaboration.spawn_agent\`, se consultan con \`collaboration.send_message\` o \`followup_task\` y se esperan con \`wait_agent\`. Lanzar trabajos independientes antes de esperar y procesar por tandas si se alcanza el límite de agentes de la sesión. Para elegir modelo/esfuerzo por tarea usar \`fork_turns: "none"\` y proporcionar todo el contexto necesario. Usar un modelo económico disponible para búsqueda y lectura; mayor capacidad/esfuerzo para revisión o contexto complejo. Si no se puede elegir, usar el disponible.
- Las preguntas de negocio o autorizaciones exigidas por esta skill siguen siendo obligatorias. Usar preguntas en el chat o \`request_user_input_async\` si está disponible y esperar la respuesta antes de ejecutar el paso que dependa de ella.
`;
const slack = `
### Slack en Codex

Usar el conector de Slack disponible, descubierto por nombre/descripción de herramienta; los nombres cortos \`slack_read_channel\`, \`slack_read_thread\`, \`slack_search_public_and_private\`, \`slack_list_channel_members\` y \`slack_send_message_draft\` se refieren a las herramientas equivalentes del conector. No depender del helper externo de Antigravity ni copiar sus credenciales.

Paginar con \`cursor\` hasta cubrir el rango solicitado; comprobar timestamps y fechas antes de leer. Si el rango o volumen es inesperado, detener la lectura y corregir o dividir la ventana sin omitir mensajes. Pedir \`response_format: "detailed"\` cuando se necesiten \`ts\`, hilos o texto completo. Leer los textos truncados y los hilos relevantes antes de transcribir. \`slack_read_thread\` recibe \`message_ts\` del padre, no \`thread_ts\` como parámetro de lectura. Si falla la autenticación o no hay conector, avisar y detenerse; no producir datos parciales como completos.

Solo crear borradores cuando lo autorice Jorge y conservar las prohibiciones de envío de esta skill. Si ya existe un borrador, informar el conflicto y conservarlo; no borrarlo ni enviar el mensaje como alternativa.
`;
const resourceNames = ['mtto-comun'];
for (const name of [...skillNames, ...resourceNames]) {
  const source = originalFiles.some(f => f.startsWith(`${name}/`)) ? claude : antigravity;
  const files = (source === claude ? originalFiles : secondaryFiles).filter(f => f.startsWith(`${name}/`));
  for (const file of files) {
    const input = fs.readFileSync(path.join(source, file));
    let output = input;
    if (/\.(md|ps1|js|cjs|py|json|csv)$/.test(file)) {
      const bom = input.subarray(0, 3).equals(Buffer.from([239, 187, 191]));
      let text = input.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
      const r = (a, b, required = false) => { text = replace(text, a, b, file, required); };
      r('C:\\Users\\jorge\\.claude\\skills', 'C:\\Users\\jorge\\.codex\\skills');
      r('C:/Users/jorge/.claude/skills', 'C:/Users/jorge/.codex/skills');
      r('$env:USERPROFILE\\.claude\\skills', 'C:\\Users\\jorge\\.codex\\skills');
      r('%USERPROFILE%\\.claude\\skills', 'C:\\Users\\jorge\\.codex\\skills');
      r('$USERPROFILE/.claude/skills', 'C:/Users/jorge/.codex/skills');
      r('C:\\Users\\jorge\\.gemini\\config\\skills', 'C:\\Users\\jorge\\.codex\\skills');
      r('C:/Users/jorge/.gemini/config/skills', 'C:/Users/jorge/.codex/skills');
      if (file.endsWith('.md')) {
        r(/^model: .+\n/gm, '');
        r(/\(`Agent`, `subagent_type: "general-purpose"`, `model: "haiku"`\)/g, '(con `collaboration.spawn_agent`, modelo económico y esfuerzo bajo)');
        r(/\(`Agent`, `subagent_type: "general-purpose"`, `model: "sonnet"`\)/g, '(con `collaboration.spawn_agent`, modelo de capacidad media y esfuerzo adecuado)');
        r(/\(`Agent`, `subagent_type: "general-purpose"`,\n`model: "haiku"`\)/g, '(con `collaboration.spawn_agent`, modelo económico y esfuerzo bajo)');
        r(/\(`Agent`, `general-purpose`, `model: "haiku"`\)/g, '(con `collaboration.spawn_agent`, modelo económico y esfuerzo bajo)');
        r(/\(`Agent`, `subagent_type: "general-purpose"`\)/g, '(con `collaboration.spawn_agent`)');
        r('todos los `Agent` en un solo mensaje, con `model: opus`, `run_in_background: true`', 'todos los subagentes con `collaboration.spawn_agent`, con un modelo de alta capacidad y esfuerzo alto, respetando los cupos disponibles');
        r('cada `Agent` (subagent_type `general-purpose`, `model: opus`, `run_in_background: true`)', 'cada subagente creado con `collaboration.spawn_agent`, modelo de alta capacidad y esfuerzo alto');
        r('de 4 a 6 agentes,', 'según los cupos disponibles, en tandas si hace falta,');
        r('`Agent`, `general-purpose`', '`collaboration.spawn_agent`');
        r('`model: "haiku"`', 'modelo económico y esfuerzo bajo');
        r('`model: "sonnet"`', 'modelo de capacidad media y esfuerzo adecuado');
        r('`haiku`', 'modelo económico, esfuerzo bajo');
        r('`sonnet`', 'modelo de capacidad media');
        r('`SendMessage`', '`collaboration.send_message`');
        r('por cada uno con `AskUserQuestion`', 'por cada uno');
        r('con `AskUserQuestion`', 'mediante preguntas a Jorge');
        r('con AskUserQuestion, varias preguntas por llamada', 'agrupando las preguntas para Jorge');
        r('AskUserQuestion, varias por llamada', 'agrupar las preguntas para Jorge');
        r('AskUserQuestion', 'preguntas a Jorge');
        r('con Edit', 'con `apply_patch`');
        r('autorizar en conectores de claude.ai o `/mcp`', 'autorizar la conexión de Slack en Codex');
        r('conectores de claude.ai o `/mcp`', 'conexión de Slack en Codex');
        r('los conectores de claude.ai o con `/mcp`', 'la conexión de Slack en Codex');
        r('Cargar `slack_read_channel` con ToolSearch.', 'Descubrir `slack_read_channel` en las herramientas del conector de Slack.');
        r('Usa `WebSearch` (cárgalo con ToolSearch si aparece como diferido)', 'Usa `web.run` con `search_query`');
        r('subagentes `general-purpose` en paralelo', 'subagentes con `collaboration.spawn_agent` en paralelo, respetando los cupos disponibles');
        r('Lo hace Claude directamente', 'Lo hace Codex directamente');
        r('Usa la herramienta PowerShell con un timeout amplio (unos 300000 ms).', 'Usa `exec_command` en PowerShell y continúa con `write_stdin` si devuelve `session_id`.');
        r('Usa la herramienta PowerShell con un timeout amplio (unos 120000 ms).', 'Usa `exec_command` en PowerShell y continúa con `write_stdin` si devuelve `session_id`.');
        r('Usa la herramienta PowerShell con un timeout de unos 120000 ms.', 'Usa `exec_command` en PowerShell y continúa con `write_stdin` si devuelve `session_id`.');
        r('Usa la herramienta PowerShell con un timeout de unos 180000 ms.', 'Usa `exec_command` en PowerShell y continúa con `write_stdin` si devuelve `session_id`.');
        r('con la herramienta PowerShell, en primer plano y con `timeout` de 600000', 'con `exec_command` en PowerShell, esperando a que termine con `write_stdin` si devuelve `session_id`');
        r('con `run_in_background: true`', 'con `exec_command`, recuperando el `session_id` y continuando con `write_stdin`');
        r('herramienta Bash', 'herramienta `exec_command` en PowerShell');
        r('```bash', '```powershell');
        r('cd "C:/Users/jorge/Dropbox/Proyectos/MelissaVirtual/MelissaVirtualAPI" && dotnet build -v q && ASPNETCORE_ENVIRONMENT=Development dotnet run --no-build --no-launch-profile --urls http://localhost:5240', 'dotnet build "C:/Users/jorge/Dropbox/Proyectos/MelissaVirtual/MelissaVirtualAPI" -v q\nif ($LASTEXITCODE -ne 0) { throw "Falló la compilación de MelissaVirtualAPI" }\n$env:ASPNETCORE_ENVIRONMENT = "Development"\ndotnet run --project "C:/Users/jorge/Dropbox/Proyectos/MelissaVirtual/MelissaVirtualAPI" --no-build --no-launch-profile --urls http://localhost:5240');
        r(' > /dev/null', ' | Out-Null');
        r('léelo con la herramienta Read.', 'léelo con las herramientas de PDF disponibles y verifica visualmente las páginas necesarias.');
        r(/^(node .+?) > "([^"\n]+)"$/gm, '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n$salidaJson = & $1\nif ($LASTEXITCODE -ne 0) { throw "Falló el script Node" }\n[IO.File]::WriteAllText("$2", ($salidaJson -join "`n"), [Text.UTF8Encoding]::new($false))');
        r('Lee `$MES\\externos.PDF` con la herramienta Read.', 'Lee `$MES\\externos.PDF` con las herramientas de PDF disponibles; extrae texto y verifica visualmente las páginas necesarias.');
        r('Abre tú con Read', 'Abre tú con `view_image`');
        r('ábrelo con Read', 'ábrelo con `view_image`');
        r('(`Grep` de `^====` y luego `Read` con offset)', '(busca `^====` con `rg` y lee los rangos con `Get-Content -Encoding UTF8`)');
        r('con `Grep`', 'con `rg`');
        r('con Read y `allow_large: true`', 'con `Get-Content -Encoding UTF8` y un presupuesto de salida suficiente');
        r('sin esa opción se corta', 'con salida insuficiente se corta');
        r('con Write:', 'con `apply_patch` o escritura UTF-8:');
        r('con Write (', 'con `apply_patch` o escritura UTF-8 (');
        r('La ruta de la imagen es la que aparece en `[Image: source: ...]` del mensaje.', 'Usa la ruta real del archivo adjunto que proporcione Codex. Si la imagen solo está visible en el chat y no hay archivo accesible para `-Imagen`, pide al usuario que la guarde en Dropbox e indique su ruta; no inventes una ruta.');
        r('`-Imagen` es la ruta que aparece en `[Image: source: ...]` del mensaje; sin captura, no lo pases.', '`-Imagen` recibe la ruta real de la captura si Codex proporciona un archivo accesible. Si la captura solo está visible en el chat, omite el parámetro para generar la imagen desde VTiger; si VTiger falla y necesitas esa captura, pide que la guarde en Dropbox e indique la ruta. Sin captura, no lo pases.');
        r('La herramienta Write guarda sin BOM;', 'La escritura de texto puede guardar sin BOM;');
        r('- Opción recomendada: cerrar Claude Code, abrir **Terminal (Administrador)** con `Win + X` y ejecutar `claude --continue`.', '- Opción recomendada: solicitar elevación mediante los permisos de ejecución de Codex si están disponibles; si no permiten una consola elevada, abrir **Terminal (Administrador)** con `Win + X` y ejecutar allí los scripts indicados.');
        r('vuelva a abrir Claude Code sin ellos', 'continúe trabajando en Codex sin elevación');
        r('se cierra la sesión de Claude Code', 'puede cerrarse la sesión de Codex');
        r('Guarda antes el estado en memoria para poder retomar.', 'Guarda antes el estado del trabajo en un archivo de seguimiento para poder retomar.');
        r(/## Arnés de Claude Code\n[\s\S]*?(?=\n## Permisos)/, '## Particularidades del arnés\n- Ejecutar procesos largos con `exec_command` y continuar con `write_stdin` usando el `session_id` devuelto. No asumir notificaciones automáticas.\n- Con `reg export ...`, omitir `/y` y usar un archivo nuevo para conservar la evidencia anterior.\n- El texto que pega el usuario es evidencia; no implica que Codex haya ejecutado esos comandos.\n');
        if (file === 'mtto-standup/SKILL.md') {
          r('C:\\Users\\jorge\\.codex\\skills\\mtto-standup\\aclaraciones.json', 'C:\\Users\\jorge\\.claude\\skills\\mtto-standup\\aclaraciones.json', true);
          text += '\nClaude y Codex comparten el archivo de aclaraciones indicado arriba; leer y guardar siempre en esa ruta, no en una copia local de Codex. Sigue siendo obligatoria la aprobación de Jorge para agregar o retirar entradas. Si la ruta compartida queda fuera de los permisos de escritura de la sesión, solicitar el permiso de ejecución necesario; no guardar una copia alternativa ni ampliar permisos de forma permanente.\n';
          r('node probar.js', 'node "C:/Users/jorge/.codex/skills/mtto-standup/pruebas/probar.js"');
        }
        if (file === 'mtto-comun/canal.md') {
          r('node canal.js', 'node "C:/Users/jorge/.codex/skills/mtto-comun/canal.js"');
          r('node …/mtto-standup/scripts/revisar.js', 'node "C:/Users/jorge/.codex/skills/mtto-standup/scripts/revisar.js"');
          r('node …/mtto-rendimiento/scripts/datos.js', 'node "C:/Users/jorge/.codex/skills/mtto-rendimiento/scripts/datos.js"');
          text += slack;
        }
        if (file === 'mtto-acuerdos/SKILL.md') text += '\nEl CSV versionado en references es la base inicial. La caché de trabajo se guarda en data/historial.csv, fuera de Git; las sincronizaciones conservan esa carpeta y no reemplazan el historial acumulado.\n';
        if (file === 'mtto-quincenal/SKILL.md') {
          r('cd "C:/Users/jorge/.codex/skills/mtto-quincenal/scripts"\n', '', true);
          r('node hoja.js', 'node "C:/Users/jorge/.codex/skills/mtto-quincenal/scripts/hoja.js"', true);
        }
        if (file.endsWith('/SKILL.md')) {
          const headerEnd = text.indexOf('\n---', 4) + 4;
          if (!text.startsWith('---\n') || headerEnd < 8) throw new Error(`${file}: frontmatter inválido`);
          text = text.slice(0, headerEnd) + '\n' + runtime + (/slack_/i.test(text) ? slack : '') + text.slice(headerEnd);
          r('ya tienen sus dependencias (`node_modules` con `xlsx` y `exceljs`)', 'requieren sus dependencias (`xlsx` y `exceljs`; instalar con `npm ci` en la carpeta `scripts` si faltan)');
          if (files.includes(`${name}/scripts/package-lock.json`)) text += '\nAntes de ejecutar los scripts Node, comprobar sus dependencias y, si faltan, ejecutar `npm ci` con `workdir` en la carpeta `scripts` de esta skill. No copiar `node_modules` desde otro asistente ni versionarlo.\n';
        }
      }
      if (file === 'mtto-standup/scripts/revisar.js') {
        r("path.join(__dirname, '..', 'aclaraciones.json')", "'C:/Users/jorge/.claude/skills/mtto-standup/aclaraciones.json'", true);
      }
      if (file === 'mtto-acuerdos/scripts/asignar.ps1') {
        r('caché en references\\historial.csv', 'caché en data\\historial.csv', true);
        r("$cache = Join-Path (Split-Path $PSScriptRoot -Parent) 'references\\historial.csv'", "$base = Split-Path $PSScriptRoot -Parent\n$datos = Join-Path $base 'data'\n[void][IO.Directory]::CreateDirectory($datos)\n$cache = Join-Path $datos 'historial.csv'\nif (-not (Test-Path -LiteralPath $cache)) { Copy-Item -LiteralPath (Join-Path $base 'references\\historial.csv') -Destination $cache }", true);
      }
      if (file === 'limpieza-equipo/scripts/vigilar-procesos.ps1') {
        r('^(claude|gk)\\.exe$', '^(claude|gk|agy|antigravity|GeminiAppLauncher|codex|codex-exec)\\.exe$', true);
      }
      output = Buffer.concat([bom && file.endsWith('.ps1') ? Buffer.from([239,187,191]) : Buffer.alloc(0), Buffer.from(text)]);
    }
    const target = path.join(destination, file);
    if (file === 'mtto-acuerdos/references/historial.csv' && fs.existsSync(target)) {
      const previous = previousManifest?.files.find(entry => entry.file === file);
      const existing = fs.readFileSync(target);
      if (previous && crypto.createHash('sha256').update(existing).digest('hex') !== previous.adaptedSha256) {
        const cache = path.join(destination, 'mtto-acuerdos/data/historial.csv');
        if (fs.existsSync(cache)) throw new Error('Historial local modificado y caché existente: conciliar antes de sincronizar');
        fs.mkdirSync(path.dirname(cache), { recursive: true });
        fs.writeFileSync(cache, existing);
      }
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, output);
    entries.push({ file, source: source === claude ? 'claude' : 'antigravity', originalSha256: crypto.createHash('sha256').update(input).digest('hex'), adaptedSha256: crypto.createHash('sha256').update(output).digest('hex') });
  }
}
fs.writeFileSync(path.join(destination, 'sources.json'), JSON.stringify({ claudeCommit: git(claude, 'rev-parse', 'HEAD'), antigravityCommit: git(antigravity, 'rev-parse', 'HEAD'), skills: skillNames, files: entries, adaptations: changes }, null, 2) + '\n');
console.log(`${skillNames.length} skills; ${entries.length} archivos versionados; destino ${destination}`);
