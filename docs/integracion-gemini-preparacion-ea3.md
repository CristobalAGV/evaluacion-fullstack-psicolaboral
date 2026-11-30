# AquaChile EA3 — integración Gemini preparada localmente

Revisión iniciada el 29 y cerrada el 30 de noviembre de 2026 (America/Santiago). Rama comprobada: `feat/redisenio-visual-aquachile`. HEAD: `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`.

**Generación real exitosa: pendiente. Esta ejecución no envió peticiones a Gemini, no consultó modelos autenticados y no abrió archivos `.env` reales.** Las únicas consultas externas fueron documentación pública oficial. No se hicieron commit, push, despliegue ni cambios productivos.

**Actualización multiproveedor del 30-11-2026:** este documento conserva la preparación y el diagnóstico históricos de **Gemini**, que permanece como alternativa explícita mediante `IA_PROVEEDOR=gemini`. La generación real acreditada corresponde a **Groq 20B**, no a Gemini: [registro auténtico, hashes y límites](evidencia-groq-real-ea3.md). El servicio actual delega al selector `proveedores/index.js`; no hay fallback entre proveedores. Revisión humana y publicación productiva siguen pendientes. No se realizaron llamadas nuevas para actualizar este informe.

## Arquitectura y funcionalidades existentes

```mermaid
flowchart LR
    U[Evaluador responsable o admin] --> F[Componentes React]
    F --> S[informeService y Axios]
    S --> R[Express: JWT, rol, asignación y continuidad]
    R --> C[informeController]
    C --> IA[servicioIa: fetch REST generateContent]
    IA --> B[Borrador o sugerencias]
    B --> H[Revisión humana]
    H --> P[PUT separado para guardar]
```

Todas las rutas de la tabla llevan el prefijo `/api/solicitudes/:id`. Se registran con `IA_HABILITADA=true`; la interfaz usa `VITE_IA_HABILITADA`. No se leyó la configuración secreta efectiva local ni productiva.

| Funcionalidad | POST que inicia generación | Datos enviados al modelo | Salida y uso humano |
|---|---|---|---|
| Preguntas de entrevista | `/preguntas-entrevista/generar` | Cargo, familia y, cuando procede, tipos de verificación y booleano de continuidad. No incluye identidad, contacto, CV ni motivo privado de continuidad. | `preguntas`, `modelo`, `preguntasVerificacion`; React muestra sugerencias. El evaluador decide cuáles usar y verifica las respuestas. |
| Borrador psicolaboral | `/informe/generar` | Cargo, familia, títulos de la plantilla, apuntes (hasta 20.000 caracteres) e indicaciones (hasta 2.000). | `secciones`, `modeloIa`, `generadoEn`; el profesional revisa y edita antes de `PUT /informe`. Generar no guarda. |
| Evaluación de apoyo | `/informe/evaluacion/generar` | Cargo, familia, competencias, texto extraído de CV e informe de entrevista (hasta 15.000 caracteres por documento) y apuntes opcionales. | Puntaje global, competencias, fortalezas, áreas, recomendaciones, resumen y avisos de recorte. `Confirmar y guardar` hace `PUT /informe/evaluacion`; `Descartar borrador` lo elimina de la vista. |

La tercera función puede transmitir datos personales presentes en documentos: **no se debe ejecutar con expedientes reales en la demostración**. El ejecutor futuro usa únicamente el borrador de texto fijo ficticio, sin adjuntos ni acceso a MongoDB. No existe anonimización automática integral que permita considerar seguro cualquier CV real.

Los GET de informe/evaluación recuperan contenido guardado con control de acceso. Los PUT vuelven a verificar permisos y estado. La normalización de evaluación vuelve a ejecutarse al guardar. Se conservan JWT, roles, asignación, bloqueo por solicitud finalizada y autorización humana de continuidad. No se modificaron las reglas de preselección.

## Contrato REST, modelos y validación

No se usa un SDK Gemini: se usa `fetch` nativo de Node, sin dependencias nuevas. El destino es `POST https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent`. La clave viaja sólo en `x-goog-api-key` desde backend y nunca en la URL. Se mantienen `systemInstruction`, `contents`, `generationConfig.responseMimeType=application/json` y `responseSchema`, con tipos Schema en mayúsculas. La referencia oficial conserva este método y los campos de respuesta. [Referencia generateContent](https://ai.google.dev/api/generate-content).

Se extrae `candidates[0].content.parts[].text`, omitiendo partes `thought`. Se rechazan bloqueos de seguridad, terminaciones incompletas, cuerpo HTTP no JSON, texto generado no JSON y respuestas vacías. El borrador exige títulos/contenidos de tipo texto y sin títulos duplicados; conserva el orden solicitado. Por compatibilidad, secciones faltantes quedan vacías si existe contenido utilizable en otra: **la revisión humana debe detectarlas**. El ejecutor futuro exige las tres secciones completas.

Las preguntas se filtran, deduplican y limitan; se conservan verificaciones deterministas por requisito. La evaluación valida enteros de 0–100, tipos de listas, longitud y resumen de hasta cuatro líneas. Las competencias sin evidencia quedan con `puntaje: null`, manteniendo el contrato previo. Estas validaciones de estructura no certifican la veracidad ni la neutralidad del contenido.

| Variable backend | Valor predeterminado y alcance |
|---|---|
| `GEMINI_API_KEY` | Sin valor predeterminado. Ausencia: 503 local antes de despachar. No se inspeccionó ninguna clave real. |
| `GEMINI_MODEL` | `gemini-3.8-flash`. El catálogo lo documenta como estable; no acredita acceso para nuestra cuenta. |
| `GEMINI_MODEL_RESPALDO` | Vacío: **no hay respaldo automático por defecto**. `gemini-3.6-flash` es una opción documentada con salida estructurada compatible, sólo si el titular autoriza y verifica su acceso. No se cambió ningún modelo configurado en secretos. |
| `GEMINI_NIVEL_RAZONAMIENTO` | `low`. Vacío omite `thinkingConfig`. `minimal` se ajusta a `low` para el identificador exacto 3.8 Flash, que no documenta `minimal`; 3.6 admite ambos. Para familias Gemini 2 no se envía `thinkingLevel`. Otros modelos requieren revisar compatibilidad antes de configurarlos. |
| `GEMINI_ESPERAS_REINTENTO_MS` | `2000,5000`, máximo dos reintentos del principal dentro de 90 s. Vacío deshabilita reintentos. El respaldo, si existe, tiene un único intento. |

Se mantuvo 3.8 Flash porque el catálogo consultado y sus capacidades corresponden al contrato existente. No se adoptó otro modelo por aparecer en el catálogo. [Modelos](https://ai.google.dev/gemini-api/docs/models), [3.8 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash), [3.6 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash).

Google documenta `low` para 3.8 y 3.6; se prepara la configuración por modelo para que el respaldo no herede ciegamente parámetros incompatibles. [Niveles de razonamiento](https://ai.google.dev/gemini-api/docs/thinking).

Se omite `temperature` para Gemini 3 y posteriores: la guía actual desaconseja ajustar muestreo en Gemini 3 y anuncia retirada de esos campos para 3.6+. Se conserva el parámetro existente para otras familias configurables. No se migró a Interactions ni se agregó un SDK. [Guía de problemas](https://ai.google.dev/gemini-api/docs/troubleshooting).

La documentación consultada declara obsoleto `gemini-2.5-flash`, restringido a usuarios anteriores y con redirección anunciada a partir del 1 de diciembre de 2026. No se eligió como respaldo. El catálogo y sus fechas deben volver a revisarse antes de la llamada futura. [Retiradas](https://ai.google.dev/gemini-api/docs/deprecations).

## Diagnóstico del timeout anterior

La [evidencia del intento previo](evidencia-gemini-real-ea3.md) y el [diagnóstico previo](diagnostico-timeout-gemini-ea3.md) sitúan el vencimiento en el **transportador temporal de 35 segundos**. Ese límite podía abortar antes de los 90 s que admite el servicio. La aplicación clasificó la cancelación como 504 local; no se registraron cabeceras ni estado HTTP de Google.

**No puede determinarse la causa de fondo de la demora.** No hay mediciones de DNS, TCP, TLS, escritura o primer byte que permitan atribuirla a Gemini, red, credencial, cuota o modelo. Un despacho reservado localmente tampoco demuestra recepción remota. No se intentó reproducir con red.

Antes de los cambios, Axios no fijaba timeout explícito y Express no imponía un plazo propio para generación. En el Node 24.19.0 instalado se comprobaron `server.timeout=0`, `requestTimeout=300000` y `headersTimeout=60000`. Los dos últimos controlan la recepción de la petición del cliente, no la generación remota. No hay evidencia de un timeout Express a 35 s. Los límites de proxies desplegados siguen sin inspeccionarse.

| Capa después de la corrección | Límite |
|---|---|
| Principal: intentos y esperas combinados | 90 s; hasta 3 intentos. Con respaldo, cada intento del principal tiene además tope de 60 s. |
| Respaldo explícito | 45 s, una vez. Total del servicio hasta aproximadamente 135 s, más planificación local. |
| Ruta Express de generación | 140 s desde entrada al middleware; aborta señal y devuelve 504 local si aún puede responder. Incluye preparación de datos. |
| Axios: sólo los tres POST generadores | 145 s; mensaje específico de espera local. No se alteran GET, PUT ni otras funcionalidades. |
| Futuro ejecutor de un POST | 75 s absolutos desde el despacho; sin reintentos ni respaldo, 900 tokens y cuerpo máximo 256 KiB. |

AbortController cubre cabeceras y lectura del cuerpo; la señal de desconexión del cliente cancela el intento activo y las esperas de reintento. Se retiran temporizadores y listeners al concluir. Cancelar localmente no demuestra que Google haya detenido un procesamiento remoto ya iniciado. La función de preguntas no sustituye una cancelación por preguntas locales.

## Política de errores y correcciones mínimas

| Situación observada | Comportamiento local |
|---|---|
| HTTP 400 | Error 502 con mensaje de solicitud rechazada; sin reintento ni respaldo. Revisar formato/parámetros antes de otra llamada. |
| HTTP 401 / 403 | 502 seguro con orientación de autenticación o permisos/restricciones/facturación. Sin reintento ni respaldo. No se atribuye una única causa a todo 403. |
| HTTP 404 | No reintentar el mismo modelo. Sólo probar un respaldo explícito; sin respaldo, conservar error de modelo no disponible. |
| HTTP 429 | Mensaje de límite de uso, sin afirmar que se agotó necesariamente una cuota gratuita. No reintentar principal. Con `Retry-After`, detener también el respaldo: el usuario espera y vuelve a solicitarlo. Sin esa cabecera se conserva un único respaldo explícito, si existe. Puede compartir cuota y fallar; no se garantiza que resuelva el límite. |
| HTTP 500 / 503 | Reintentos limitados y espera 2/5 s dentro del presupuesto; luego un respaldo explícito. |
| HTTP 408 / 504 | Tiempo agotado informado por el proveedor: conservar su código en diagnóstico. Política limitada de timeout y respaldo. |
| Timeout de AbortController o conexión Node | 504 local con `origen=timeout_local`. Sin estado remoto si no hubo cabeceras. |
| Cancelación del consumidor | 499 interno, sin reintento ni respaldo; la ruta expirada ya responde su 504. |
| DNS, TCP, TLS | 502 de transporte, diagnóstico con códigos permitidos como ENOTFOUND o CERT_HAS_EXPIRED; sin imprimir el error original. No se reintentan fallos de certificado. |
| JSON inválido, vacío, bloqueo o truncamiento | Error 502; no inventar resultados, reintentar a ciegas ni guardar borrador vacío. |

Se preserva el contrato público de éxito y de error `{mensaje}`. La señal opcional es interna. Los metadatos internos distinguen `estadoProveedor` de `estado` de la aplicación. El respaldo ahora conserva su propio error: antes podía ocultar un 404 bajo el mensaje de saturación del principal. Google diferencia errores de petición, acceso, cuota y fallos transitorios; recomienda esperas y un máximo de reintentos. [Errores oficiales](https://ai.google.dev/gemini-api/docs/api-errors), [estrategia de reintento](https://ai.google.dev/gemini-api/docs/troubleshooting#retry-strategy).

El registro por intento contiene modelo validado, duración, modo (`prueba_local`, `simulacion` o `proveedor_configurado`), código HTTP remoto si existe, resultado de lectura JSON, origen y un código de transporte permitido. Los avisos separan estado de aplicación y estado de proveedor. No contiene prompt, documentos, cuerpos remotos, cabeceras, claves ni mensajes de excepciones externas. Un log de lectura JSON no certifica validación semántica ni prueba por sí solo origen real: las pruebas reemplazan el transporte.

## Simulación y revisión humana

En el servidor normal no se transforma un error Gemini en un informe/evaluación ficticio. El único retorno sin generación son las **preguntas de verificación deterministas** ya existentes: `modelo:null`, preguntas generales vacías y aviso explícito. La interfaz ahora señala que esas verificaciones las prepara el sistema.

`demo-aislada/iniciar-demo.mjs` reemplaza `fetch` por un simulador y bloquea red externa. Se corrigió su modelo a `simulador-local-demo`: antes un borrador nuevo podía atribuir el modelo predeterminado real a texto simulado. La lista de preguntas simuladas muestra una advertencia. Sus textos de informe/evaluación ya identifican contenido simulado. La captura histórica `11-gemini-simulado.png` sigue siendo evidencia simulada.

El evaluador responsable o admin revisa, corrige y guarda el informe; puede confirmar o descartar la evaluación de apoyo. El **analista consulta** los resultados y toma las decisiones de gestión que le corresponden; no recibe permisos nuevos para generar/guardar IA. La contratación, rechazo y continuidad permanecen humanos. Generar o guardar apoyo no cambia `Solicitud.estado`, `resultado` ni preselección; la prueba integrada compara esos campos antes y después.

Los prompts prohíben diagnósticos clínicos, inferencias sensibles y recomendaciones definitivas de contratación. Estas instrucciones no son un detector infalible de contenido dañino: el revisor debe contrastar las sugerencias. La revisión es una acción explícita del flujo, sin certificación independiente de que el profesional haya leído cada frase.

## Validación automatizada local

| Comprobación | Resultado |
|---|---|
| Frontend: suite completa con cobertura estándar | **435/435**, 27 archivos, cero fallidas. Líneas **96,61 %** (1228/1271), ramas 89,71 %, funciones 94,81 %. |
| Frontend: pruebas pertinentes de IA y detalle | **113/113**, seis archivos. |
| Backend: suite completa con cobertura estándar | **137/137**, cero fallidas u omitidas. Líneas **93,91 %**, ramas 83,51 %, funciones 95,97 %. MongoDB efímero local y guardia de red final activos. |
| Lint frontend | Correcto; dos avisos Fast Refresh preexistentes en `EtiquetaPostulacionPublica.jsx` y `AuthContext.jsx`. |
| Build frontend | Correcto, 145 módulos; IA habilitada en el build de validación, URL API local, sin cargar `.env`. |
| Verificación de secretos frontend | Correcta en código público y bundle con canario ficticio. No aparece clave, cabecera de autenticación Gemini ni destino directo del proveedor. |
| Sintaxis backend y ejecutores | `node --check` correcto en archivos JS/MJS/CJS modificados. Backend carece de scripts lint/build propios. |
| `git diff --check` | Correcto; Git sólo avisa de normalización LF/CRLF del simulador existente. |
| Preparación del ejecutor | Modo `--preparar` correcto y sin red; guardia y transporte único probados con dobles. |

Los reportes temporales están en `backend/.tmp/validacion-ia/` y `frontend/.tmp/validacion-ia/`; no son artefactos de proveedor real. El reporte HTML frontend está en `frontend/coverage/index.html`.

Frente a las referencias históricas, frontend pasa de 429 a 435 por seis casos nuevos; la cobertura de líneas pasa de 96,60 % a 96,61 %. Se conserva el denominador estándar, incluyendo el helper `estadosSolicitud.js` sin seguimiento que ya existía en el workspace. No se excluyó código para subir cobertura. Backend pasa de 102 a 137 por 35 casos adicionales de servicio, cancelación, transporte y guardia; su cobertura pasa de 93,54 % a 93,91 %. Las variaciones corresponden al código y los casos añadidos. Ambas capas superan el mínimo de 85 %.

Las primeras pasadas detectaron aserciones que todavía esperaban Axios sin configuración y el texto de espera antiguo; se actualizaron para exigir el nuevo timeout y plazo informado. Hubo además un timeout de Vitest al ejecutar ambas capas con alta concurrencia; se redujeron workers, sin aumentar el límite de los tests. Se estabilizó el helper de montaje de informe esperando efectos React con `act`. La suite frontend final no reportó advertencias de `act`.

Se amplían pruebas de respuesta correcta, cuerpos vacíos y JSON inválido, truncamiento, secciones duplicadas/tipos inválidos, partes `thought`, clave ausente, modelos no disponibles, 400/401/403/404/429/500/503/504, cabecera Retry-After, timeout antes de cabeceras y durante lectura, cancelación previa/durante fetch/backoff, reintento limitado, respaldo y diagnósticos DNS/TLS seguros. Las pruebas existentes comprueban roles/asignación, continuidad, persistencia separada, revisión y advertencias. Las nuevas del ejecutor usan un `https.request` falso: **sus marcas TLS simuladas no acreditan una conexión TLS real**.

El preload `backend/scripts/ia/bloqueo-red.cjs` permite sólo loopback durante validación. Se reforzó y verificó con una prueba específica de `fetch`, HTTP/HTTPS, DNS de callbacks/promesas y sockets con argumentos normalizados. El primer autochequeo detectó que faltaba bloquear sincrónicamente ClientRequest y la variante de array normalizado de Socket.connect; la guardia final cubre ambos. Las pruebas de Gemini sustituyen además el transporte por mocks. MongoDB 8.0.38 se reutiliza del binario local verificado; descargas automáticas desactivadas, comprobación de versión activa, replica set y base efímeros. En esta máquina el ejecutable reportó 8.0.38; SHA-256 `33F04B3C295BA02D39683507C39132A27D38D2D19E5D0711971F3CB2569BCA68`. No está firmado mediante Authenticode; el respaldo de procedencia previo está en [validación limpia](validacion-backend-instalacion-limpia-ea3.md). No se conectó a Atlas.

Vite se ejecuta con una configuración temporal que importa la existente y fija `envDir:false`, por lo que pruebas y build no cargan `.env`. La suite mantiene el umbral estándar del 85 %; se usa `--maxWorkers=2` para evitar saturación local. El build usa canarios ficticios `GEMINI_API_KEY` y `VITE_GEMINI_API_KEY`; el verificador inspecciona sólo código público y bundle, sin imprimir coincidencias. No se inspecciona un bundle desplegado ni secretos remotos.

Configuración temporal reproducible desde la raíz, sin modificar `vite.config.js`:

```powershell
New-Item -ItemType Directory -Force frontend/.tmp/validacion-ia | Out-Null
@'
import base from '../../vite.config.js';
export default { ...base, envDir: false };
'@ | Set-Content frontend/.tmp/validacion-ia/vite.config.mjs -Encoding utf8
$guardiaIa = Join-Path (Get-Location) 'backend/scripts/ia/bloqueo-red.cjs'
$env:NODE_OPTIONS = '--require "' + $guardiaIa + '"'
$env:NODE_ENV = 'test'
$env:MONGOMS_SYSTEM_BINARY = 'C:\ruta\verificada\mongod.exe'
$env:MONGOMS_VERSION = '8.0.38'
$env:MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'true'
$env:MONGOMS_RUNTIME_DOWNLOAD = 'false'
$env:GEMINI_API_KEY = ''
$env:GEMINI_MODEL = 'gemini-3.8-flash'
$env:GEMINI_MODEL_RESPALDO = ''
$env:GEMINI_ESPERAS_REINTENTO_MS = ''
$env:MAIL_MODE = 'simulation'
$env:CALENDAR_MODE = 'simulation'
npm.cmd --prefix backend run test:cobertura
npm.cmd --prefix frontend run test:cobertura -- --config .tmp/validacion-ia/vite.config.mjs --maxWorkers=2 --reporter=dot
npm.cmd --prefix frontend run lint
$env:GEMINI_API_KEY = 'CLAVE_FICTICIA_CANARIO_IA_EA3'
$env:VITE_GEMINI_API_KEY = 'CLAVE_FICTICIA_CANARIO_IA_EA3'
$env:VITE_API_URL = 'http://127.0.0.1:4000/api'
$env:VITE_IA_HABILITADA = 'true'
npm.cmd --prefix frontend run build -- --config .tmp/validacion-ia/vite.config.mjs
node backend/scripts/ia/verificar-frontend-sin-secretos.mjs
git diff --check
```

El backend no define script lint ni build: se valida sintaxis de los archivos JS/MJS/CJS modificados con `node --check` y se ejecuta su suite. No se instalaron herramientas adicionales.

## Procedimiento posterior de UNA prueba real — no ejecutado

**Prerrequisitos pendientes:** autorización explícita nueva, clave vigente de pruebas autorizada por el titular y acreditación de revocación/rotación de las claves expuestas anteriormente. **La rotación sigue sin estar acreditada**; no reutilizar esas claves ni marcar el requisito como cumplido por conveniencia. Ningún archivo preparado supone autorización para usar producción.

1. Revisar este diff y el caso fijo en `backend/scripts/ia/prueba-gemini-controlada.mjs`. Ese script importa exactamente `generarBorradorInforme`, no inicia el servidor ni importa persistencia. Ejecutarlo en un proceso aislado de terminal, sin dotenv, Atlas, adjuntos, correos, eventos, Render, Vercel o endpoint productivo.
2. Ejecutar únicamente la preparación segura: `node backend/scripts/ia/prueba-gemini-controlada.mjs --preparar`. No lee claves ni hace red. Acordar modelo exacto y cuota con el titular usando el catálogo público; no llamar a listados autenticados. Para el caso preparado se propone conservar `gemini-3.8-flash`, sujeto a autorización/acceso.
3. Tras la autorización futura, entregar la clave de pruebas **sólo al proceso hijo**, mediante entrada protegida; nunca por argumento CLI, archivo `.env`, repositorio o captura de consola. Quitar el preload de bloqueo sólo para ese hijo autorizado. Mantener verificación TLS; no usar `NODE_TLS_REJECT_UNAUTHORIZED=0`, proxies de interceptación ni certificados inseguros.
4. Crear una carpeta temporal nueva para **esa autorización**, fijar una ruta `EA3_RESERVA_UNICA` dentro de ella, y no cambiarla para volver a intentar. `open(...,"wx")` reserva la autorización antes del despacho; un fallo también la consume. El transportador admite un único POST al host y modelo exactos, no sigue redirecciones, no usa reintentos implícitos y no consulta modelos. Tiempo máximo 75 s, máximo 900 tokens y respuesta máxima 256 KiB. El límite de tokens puede producir truncamiento: se registra como error, sin repetir automáticamente.
5. El ejecutor exige `EA3_AUTORIZO_UN_POST_FICTICIO=SI` y `EA3_ROTACION_ACREDITADA=SI`, además de clave/modelo/reserva. Esas marcas son declaraciones del operador, no pruebas automáticas de autorización o rotación: conservar la acreditación fuera del repositorio. El comando futuro es `node backend/scripts/ia/prueba-gemini-controlada.mjs --real`. **No ejecutarlo como parte de esta preparación ni como test automatizado.**
6. Inspeccionar `<reserva>.resultado.json`: modelo solicitado/informado si existe, duración, estado HTTP remoto, hash y tamaño del cuerpo, fases DNS/TCP/TLS/escritura local/cabeceras/cuerpo, resultado y error depurado. La prueba requiere TLS verificado al host fijo, HTTP 200, JSON válido y tres secciones no vacías. Un hash permite comprobar integridad del registro, no es una atestación independiente de Google. Escritura local tampoco acredita recepción remota.
7. Sólo con esos criterios satisfechos aparece `<reserva>.borrador-ficticio.json`, marcado `pendiente_revision_humana`. Revisar ese archivo contra los apuntes fijos: no inventar antecedentes, explicitar evidencia ausente y eliminar decisiones automáticas o diagnósticos. El analista registra **aceptar para revisión/uso** o **rechazar sugerencia**, con motivo, en una copia de la [plantilla de revisión](revision-humana-gemini-ea3.md). No equivale a contratar o rechazar una persona.
8. Para demostrar la aplicación, usar la demo local efímera y sus roles existentes: el evaluador responsable revisa/edita `InformePsicolaboral`, guarda por acción explícita o descarta en `EvaluacionIa`; el analista consulta y realiza la decisión humana por su flujo habitual. La demo sigue etiquetada como simulación: **no presentar una respuesta del simulador como una segunda generación real**. Esta prueba directa acredita el servicio con proveedor, no una integración productiva completa ni un recorrido UI conectado en vivo; esa evidencia adicional sigue pendiente si la rúbrica la exige.
9. Ante fallo o timeout, conservar el resultado disponible y detenerse. No cambiar de clave/modelo ni hacer un segundo POST dentro de la autorización consumida. Eliminar la variable de clave del proceso y cerrar la terminal; no guardar la clave. Los archivos de evidencia quedan fuera del repositorio y contienen sólo el caso ficticio y metadatos depurados.

Después de obtener la autorización y acreditar la rotación, este ejemplo para PowerShell entrega la clave sin eco sólo al hijo. No se ha ejecutado. La carpeta elegida identifica una autorización: no cambiar la ruta para repetir un intento fallido.

```powershell
# FUTURO: ejecutar sólo tras autorización nueva y rotación acreditada.
$carpetaPruebaIa = Join-Path $env:TEMP 'ea3-gemini-autorizacion-acordada'
New-Item -ItemType Directory -Force -Path $carpetaPruebaIa | Out-Null
$inicioIa = New-Object System.Diagnostics.ProcessStartInfo
$inicioIa.FileName = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$inicioIa.UseShellExecute = $false
$inicioIa.CreateNoWindow = $true
$scriptPruebaIa = Join-Path (Get-Location) 'backend/scripts/ia/prueba-gemini-controlada.mjs'
$inicioIa.Arguments = '"' + $scriptPruebaIa + '" --real'
$inicioIa.EnvironmentVariables.Remove('NODE_OPTIONS')
$inicioIa.EnvironmentVariables.Remove('NODE_TLS_REJECT_UNAUTHORIZED')
$inicioIa.EnvironmentVariables['GEMINI_MODEL'] = 'gemini-3.8-flash'
$inicioIa.EnvironmentVariables['EA3_RESERVA_UNICA'] = Join-Path $carpetaPruebaIa 'un-post.reserva'
$inicioIa.EnvironmentVariables['EA3_AUTORIZO_UN_POST_FICTICIO'] = 'SI'
$inicioIa.EnvironmentVariables['EA3_ROTACION_ACREDITADA'] = 'SI'
$claveProtegidaIa = Read-Host 'Clave vigente de pruebas autorizada' -AsSecureString
$punteroClaveIa = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($claveProtegidaIa)
try {
  $inicioIa.EnvironmentVariables['GEMINI_API_KEY'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($punteroClaveIa)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($punteroClaveIa)
  $claveProtegidaIa.Dispose()
}
try {
  $hijoPruebaIa = [Diagnostics.Process]::Start($inicioIa)
} finally {
  $inicioIa.EnvironmentVariables.Remove('GEMINI_API_KEY')
}
$hijoPruebaIa.WaitForExit()
Write-Output ('Resultado del proceso: ' + $hijoPruebaIa.ExitCode)
```

No incluir una clave literal en comandos ni habilitar el transporte real en el servidor de demo. El script hijo fija por sí mismo reintentos y respaldo vacíos. Si hay reserva previa, se detiene antes de la red. El límite de 75 segundos cubre el transporte; preparación local y escritura de archivos pueden añadir un pequeño tiempo al proceso.

## Estado de evidencia y pendientes académicos

| Alcance | Estado |
|---|---|
| Tres funciones, endpoints, contratos, permisos y revisión | Implementado; validación automatizada local con mocks. |
| Cancelación, límites coherentes, errores, respaldo y cuota | Implementado y probado con mocks, sin proveedor real. |
| Guardia de un solo POST y observación por fases | Preparado y probado con transportador falso; ejecución real pendiente. |
| Catálogo, REST y parámetros | Contrastados con documentación pública; acceso/cuota de cuenta sin verificar. |
| Intento histórico de 35 s | Probado con transporte real, sin cabeceras ni generación acreditada. |
| Borrador exitoso de Gemini, validez y calidad del texto remoto | **Pendiente de comprobación con proveedor real**. |
| Rotación de credenciales expuestas | **Pendiente de acreditación**. |
| IA en producción/Render y límites de proxies | Sin verificar; fuera del alcance autorizado. |
| Captura de revisión humana de un resultado real | Pendiente de la llamada futura y revisión por el profesional. |

No se atribuye un porcentaje de cumplimiento ni una generación auténtica a las pruebas simuladas. Este complemento actualiza sólo la evidencia IA local y no modifica paquetes académicos ni respaldos.

## Archivos del cambio y estado Git

| Grupo | Archivos |
|---|---|
| Servicio y controles IA | `backend/src/services/servicioIa.js`, `backend/src/controllers/informeController.js`, `backend/src/routes/solicitudRoutes.js`, nuevo `backend/src/middleware/limiteGeneracionIa.js`. |
| Pruebas backend | `backend/test/servicioIa.test.js`, `backend/test/ea3.test.js`; nuevos `backend/test/limiteGeneracionIa.test.js`, `backend/test/transporte-gemini-controlado.test.js` y `backend/test/bloqueo-red-ia.test.js`. |
| Herramientas aisladas nuevas | `backend/scripts/ia/bloqueo-red.cjs`, `transporte-unico.mjs`, `prueba-gemini-controlada.mjs`, `verificar-frontend-sin-secretos.mjs`. |
| Frontend IA | `frontend/src/services/informeService.js`, `frontend/src/utils/mensajeErrorIa.js`, `frontend/src/components/EvaluacionIa.jsx`, `InformePsicolaboral.jsx` y `PreguntasEntrevista.jsx`. |
| Pruebas frontend | `frontend/src/pruebas/ea3.spec.jsx`, `evaluacion-ia.spec.jsx`, `evaluacion-ia-marcado.spec.jsx`, `informe-psicolaboral.spec.jsx`, `solicitud-detalle.spec.jsx`; nuevo `integracion-ia-local.spec.jsx`. Sólo se ajustan casos IA. |
| Simulador existente | `demo-aislada/iniciar-demo.mjs`: modelo explícitamente simulado. |
| Documentos | Este informe, nueva plantilla `docs/revision-humana-gemini-ea3.md` y referencias en `docs/diagnostico-timeout-gemini-ea3.md`, `documento-tecnico-ea3.md`, `matriz-cumplimiento-rubrica-ea3.md`. |

HEAD y rama se conservan. Los cambios quedan locales, sin staging, commit, push, merge, rebase ni despliegue. Se preservan los nueve archivos sin seguimiento que ya existían: `docs/plan-release-main-talent-ea3.md`, `frontend/src/config/estadosSolicitud.js` y los CSS de `Dashboard`, `GestionOfertas`, `Login`, `OfertasPublicas`, `Panel`, `Postular`, `SolicitudDetalle`. Los reportes de pruebas, bundle y configuración temporal están en directorios ignorados. No se trabajó sobre las copias antiguas ni se borraron archivos sin seguimiento.
