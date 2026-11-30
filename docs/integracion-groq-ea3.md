# AquaChile Talent EA3 — integración GroqCloud

30 de noviembre de 2026 · DSY1104 · Desarrollo Fullstack II.

**Estado actual consolidado:** [generación real Groq 20B acreditada](evidencia-groq-real-ea3.md) el 30-11-2026 a las 08:42:30.224 UTC−03: HTTP 200, un despacho, 572 ms, TLS verificado y borrador ficticio de tres secciones. Revisión humana y despliegue pendientes. Gemini sigue como alternativa sin generación exitosa EA3 acreditada. La consolidación no realizó llamadas nuevas.

**Alcance histórico del informe inicial que sigue:** implementación y pruebas locales con mocks, antes del intento real exitoso. En esa implementación no se hicieron llamadas reales ni consultas autenticadas de modelos; se consultó documentación pública oficial. Sus cifras y pendientes históricos se mantienen como registro, y la evidencia enlazada arriba establece el estado actual.

Rama inicial comprobada: `feat/redisenio-visual-aquachile`. HEAD: `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`. Se conservaron los cambios locales y archivos sin seguimiento anteriores, incluida la [preparación Gemini](integracion-gemini-preparacion-ea3.md), que acreditaba 137 pruebas backend y 435 frontend. No se modificaron paquetes académicos, respaldos ni producción.

## Arquitectura implementada

```mermaid
flowchart LR
    UI[React: informe, evaluación y preguntas] --> AX[informeService / Axios]
    AX --> API[Rutas y controladores existentes]
    API --> NEG[servicioIa: prompts y validación de negocio]
    NEG --> SEL[Selector IA_PROVEEDOR]
    SEL --> GQ[proveedores/groq.js]
    SEL --> GM[proveedores/gemini.js]
    GQ --> JSON[Contenido JSON normalizado]
    GM --> JSON
    JSON --> REV[Revisión y edición humanas]
    REV --> PUT[Guardado explícito mediante PUT]
```

El selector `backend/src/services/proveedores/index.js` utiliza exclusivamente el proveedor indicado por backend. Acepta `groq` y `gemini`; un valor inválido devuelve 503 local sin transporte. Si falta la variable, conserva **Gemini por compatibilidad**. El ejemplo de configuración propone Groq expresamente. **No existe fallback entre proveedores.**

La interfaz interna recibe `{instruccionSistema, entrada, esquema, temperatura, signal}` y devuelve `{contenido, modelo, proveedor}`. Los adaptadores construyen el formato remoto, envían, extraen JSON y normalizan errores mediante una única clase `ErrorIa`. El dato `proveedor` queda interno; los controladores conservan sus contratos públicos.

`servicioIa.js` mantiene las tres funciones, prompts, delimitadores de datos, filtrado, normalización y reglas de negocio existentes. La implementación Gemini previamente corregida se trasladó a `proveedores/gemini.js`, conservando sus presupuestos, reintentos y respaldo **dentro de Gemini**. `ErrorIa`, `esperasDeReintento` y `nivelDeRazonamiento` siguen exportándose desde el servicio para no romper consumidores anteriores.

## API, modelo y diferencias

| Aspecto | Groq | Gemini conservado |
|---|---|---|
| Método y endpoint | `POST https://api.groq.com/openai/v1/chat/completions` | `POST .../v1beta/models/{modelo}:generateContent` |
| Autenticación de backend | Cabecera `Authorization: Bearer ...` | Cabecera `x-goog-api-key` |
| Entrada | `messages`, roles `system` y `user` | `systemInstruction` y `contents` |
| Salida | `choices[0].message.content` | `candidates[0].content.parts[].text`, omitiendo `thought` |
| JSON estructurado | `response_format.json_schema`, `strict:true` | `responseMimeType` y `responseSchema` |
| Modelo predeterminado | `openai/gpt-oss-20b` | `gemini-3.8-flash` |
| Modelo alternativo configurable | `openai/gpt-oss-120b`, seleccionado expresamente | Respaldo opcional configurable del mismo proveedor |
| Fallback automático a otro proveedor | Ninguno | Ninguno |

El prefijo `openai/` identifica el modelo abierto servido por **Groq**; esta integración no llama a la API de OpenAI. La referencia oficial confirma endpoint, mensajes, respuesta y formato JSON. Se usa `max_completion_tokens`, evitando el alias obsoleto `max_tokens`. No se envían herramientas, streaming, campos de Gemini ni parámetros OpenAI no soportados. [API oficial](https://console.groq.com/docs/api-reference), [compatibilidad](https://console.groq.com/docs/openai).

El catálogo público incluye GPT-OSS 20B y 120B. La implementación admite esos dos identificadores porque se contrastó su compatibilidad de esquema estricto y razonamiento; otros modelos devuelven un error de configuración antes de la red, hasta revisar y adaptar su compatibilidad. **Su presencia en el catálogo no acredita permisos ni cuota de nuestra cuenta.** [Catálogo](https://console.groq.com/docs/models), [ficha de GPT-OSS 20B](https://console.groq.com/docs/model/openai/gpt-oss-20b).

Para Groq se envía `reasoning_effort:low`, compatible con ambos GPT-OSS, para acotar trabajo de razonamiento. No se traslada el `temperature` de Gemini a Groq: se mantiene el muestreo predeterminado, sin prometer determinismo de puntajes. Los criterios y validaciones posteriores siguen siendo los mismos. Los tokens máximos incluyen el presupuesto que aplique el proveedor al modelo. [Parámetros oficiales](https://console.groq.com/docs/api-reference).

El esquema original se copia y adapta: todos los campos de objetos se marcan requeridos y `additionalProperties:false`, incluidos objetos dentro de arrays. Se omiten enums vacíos, que no constituyen un JSON Schema válido; la normalización de negocio conserva sólo las competencias/secciones pedidas. El adaptador verifica localmente los tipos, campos, enums y arrays de este subconjunto de esquema antes de entregar el contenido al negocio. No agrega una librería de validación ni pretende implementar todo JSON Schema. [Salida estructurada estricta](https://console.groq.com/docs/structured-outputs).

Se rechazan JSON incorrecto del cuerpo HTTP o del contenido, ausencia de contenido, rechazo de seguridad, terminación distinta de `stop`, truncamiento y estructura incompatible. No se interpreta `reasoning` como resultado ni se registran cadenas de razonamiento. Los campos semánticos siguen pasando por las validaciones previas de `servicioIa`.

## Configuración y seguridad

Variables de configuración utilizadas; esta lista contiene sólo nombres:

| Alcance | Nombres |
|---|---|
| Selección y habilitación backend | `IA_PROVEEDOR`, `IA_HABILITADA` |
| Groq, exclusivamente backend | `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_MAX_COMPLETION_TOKENS`, `GROQ_ESPERAS_REINTENTO_MS` |
| Gemini, exclusivamente backend | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_MODEL_RESPALDO`, `GEMINI_NIVEL_RAZONAMIENTO`, `GEMINI_ESPERAS_REINTENTO_MS` |
| Frontend público | `VITE_API_URL`, `VITE_IA_HABILITADA` |
| Ejecutor Groq futuro | `EA3_AUTORIZO_UN_POST_GROQ_FICTICIO`, `EA3_CLAVE_GROQ_AUTORIZADA`, `EA3_RESERVA_GROQ_UNICA` |

Seleccionar `IA_PROVEEDOR=groq` o `IA_PROVEEDOR=gemini` en la configuración del backend y reiniciar el proceso con las variables autorizadas. No se editó ni leyó ningún `.env` real. Los `.env.example` se actualizan con configuración pública y placeholders sin credenciales. El placeholder Groq se rechaza como configuración incompleta, al igual que una clave ausente o con sólo espacios, sin intentar contactar a ningún proveedor.

Los secretos se leen únicamente en backend para el proveedor seleccionado. No se buscaron claves ni se usó la clave expuesta en capturas. No se utilizaron claves antiguas de Gemini ni se afirmó su rotación: **esa acreditación sigue pendiente**. Que el usuario haya creado una clave Groq no autoriza su uso real en esta ejecución.

Las cabeceras, cuerpos de error externos y mensajes de excepciones de red no se propagan a logs ni al frontend. Los diagnósticos Groq sólo incluyen proveedor, modelos admitidos, duración, modo de prueba, estado HTTP remoto si existe, origen y código de transporte permitido. Un valor remoto arbitrario en `model` tampoco se registra. Ningún prompt, CV, contacto ni clave aparece en esos diagnósticos.

El verificador `backend/scripts/ia/verificar-frontend-sin-secretos.mjs` inspecciona exclusivamente código público y bundle. Rechaza nombres de claves privadas en código ejecutable, patrones de claves, cabeceras/destinos directos del proveedor y canarios ficticios. Excluye pruebas y no abre `.env`. El build se comprueba con canarios de ambas capas de configuración, no con credenciales reales. Esto valida el bundle local; no certifica Vercel ni otros despliegues.

## Contratos y funciones conservados

Todas las rutas llevan el prefijo `/api/solicitudes/:id` y conservan los controles de JWT, rol, asignación, continuidad y solicitud finalizada.

| Función | Endpoint generador existente | Contrato conservado |
|---|---|---|
| Preguntas orientativas | `POST /preguntas-entrevista/generar` | `preguntas`, `modelo`, `preguntasVerificacion`; aviso cuando sólo quedan verificaciones locales. |
| Borrador psicolaboral | `POST /informe/generar` | `secciones`, `modeloIa`, `generadoEn`; no se guarda automáticamente. |
| Evaluación orientativa | `POST /informe/evaluacion/generar` | Puntaje global, competencias, fortalezas, áreas, recomendaciones, resumen, `modeloIa`, fecha y avisos. |
| Lectura y persistencia | GET y PUT de informe/evaluación | Operaciones separadas, con el mismo esquema y permisos. Errores públicos mantienen `{mensaje}`. |

No se exponen `choices`, mensajes internos, cabeceras ni errores crudos de Groq. Axios mantiene los mismos endpoints, cuerpos y timeout de 145 s. No se modifican modelos MongoDB, reclutamiento, postulación, cálculos de preselección ni decisiones finales.

Las preguntas usan cargo/familia y contexto mínimo de verificación. El borrador utiliza apuntes e indicaciones. El análisis de apoyo puede extraer texto de CV e informe de entrevista; **no hay anonimización automática integral de esos documentos**. Las pruebas y el futuro ejecutor usan exclusivamente texto/documentos ficticios. No enviar CV reales en la demostración.

## Timeout, cancelación y errores

Groq comparte un presupuesto de **90 segundos** entre todos los intentos y esperas, con máximo de **45 segundos por intento**. Mantiene margen respecto de la ruta de 140 s y Axios de 145 s ya preparados para Gemini. No se aumentaron los límites anteriores.

Las esperas Groq predeterminadas son 1 y 2 segundos, como máximo dos reintentos y tres POST dentro de su presupuesto. Sólo se admiten esperas configuradas entre 0 y 5000 ms, hasta dos. Una variable de esperas **vacía** desactiva todos los reintentos. No hay modelos ni proveedores de respaldo automático en Groq.

`AbortController` cubre cabeceras y cuerpo. La señal de la ruta cancela el transporte y las esperas; se limpian temporizadores/listeners. La desconexión del cliente no se convierte en un nuevo intento ni en una respuesta ficticia. Cancelar localmente no prueba que un proveedor haya detenido un procesamiento ya recibido.

| Causa | Respuesta local y política |
|---|---|
| Proveedor inválido, clave ausente/placeholder, modelo incompatible o tokens fuera de rango | 503 local antes de transporte. |
| HTTP 400 | 502 con orientación de formato/parámetros; sin reintento. |
| HTTP 401 / 403 | 502 con mensaje de autenticación o acceso, sin revelar clave; sin reintento. |
| HTTP 404 | 502 por modelo/recurso no disponible; sin cambiar modelo/proveedor. |
| HTTP 429, con o sin Retry-After | 429 de límite de uso; detener intentos y pedir que el usuario espere. No intentar eludir cuota con Gemini. |
| HTTP 408 / 500 / 502 / 503 / 504 | Reintento limitado dentro del presupuesto. 408/504 se presentan como 504; otros transitorios como 503. Se conserva el HTTP remoto en diagnóstico. |
| Otros errores, incluidos 501 | 502 seguro, sin reintento automático indiscriminado. |
| Timeout local de transporte/conexión/cuerpo | 504 con `origen=timeout_local`; sólo se reintenta si queda presupuesto y está habilitado. |
| Cancelación explícita | 499 interno, sin reintento ni fallback. Si expiró la ruta, ésta ya responde su 504 local. |
| ECONNRESET / EAI_AGAIN | Reintento limitado como fallo transitorio. |
| DNS no resuelto, conexión rechazada o certificado TLS inválido | 502 de transporte; no reintentar ciegamente ni relajar TLS. |
| JSON inválido, vacío, rechazo, truncamiento o esquema incorrecto | 502, sin reintento automático ni persistencia. |

La clasificación conserva por separado estado de aplicación, estado del proveedor y origen local. Los cuerpos externos no se usan como mensajes al usuario. [Errores oficiales Groq](https://console.groq.com/docs/errors).

## Interfaz y revisión humana

Se reutilizan tarjetas, tipografía, colores, navegación, breadcrumbs, accesibilidad y protección de formularios. No se cambió CSS ni el diseño. `OrigenIa.jsx` añade texto discreto según el modelo informado: Groq para los GPT-OSS admitidos, Gemini para sus identificadores, simulación para `simulador-*` y un modelo genérico para registros históricos desconocidos.

La etiqueta usa el contrato existente `modelo`/`modeloIa`: **es procedencia declarada, no una prueba independiente de autenticidad**. No se agregaron campos ni migraciones de base de datos. Las pruebas React que muestran esa etiqueta siguen siendo mocks.

El evaluador responsable o admin revisa y puede editar el borrador antes de guardar. En evaluación puede confirmar o descartar. El analista consulta y realiza sus decisiones de gestión por las operaciones existentes; no adquiere permisos nuevos para generar/guardar IA. La continuidad sigue requiriendo autorización humana previa donde corresponda.

Generar preguntas, informe o análisis no contrata, rechaza ni finaliza una solicitud. Guardar apoyo tampoco modifica estado, resultado ni clasificación de preselección. Los prompts siguen prohibiendo diagnósticos clínicos, inferencias sensibles, invención de antecedentes y decisiones definitivas. Esto no garantiza que toda frase del modelo cumpla: el profesional debe contrastar evidencia, corregir errores y rechazar sugerencias inapropiadas. JSON válido no equivale a evaluación profesional válida.

## Pruebas y resultados locales

| Verificación | Resultado local |
|---|---|
| Backend completo y cobertura estándar | **193/193**, cero fallidas u omitidas. Líneas **94,41 %**, ramas 85,06 %, funciones 95,96 %. |
| Backend pertinente Groq + recorrido HTTP EA3 | **71/71**. También pasaron las pruebas previas pertinentes de Gemini y transporte. |
| Frontend pertinente | **63/63**, cinco archivos de IA, incluidos los nueve casos nuevos de origen/revisión Groq. |
| Frontend completo y cobertura estándar | **444/444**, 28 archivos, cero fallidas. Líneas **96,63 %** (1233/1276), ramas 89,61 %, funciones 94,83 %. |
| Lint | Correcto; dos avisos Fast Refresh preexistentes en AuthContext y EtiquetaPostulacionPublica. |
| Build | Correcto, 146 módulos, IA habilitada y API local; sin cargar `.env`. |
| Verificación de bundle y código público | Correcta con canarios ficticios Groq/Gemini; sin claves, nombres de claves privadas ni destinos directos del proveedor. |
| Sintaxis y whitespace | `node --check` y `git diff --check` correctos; Git sólo advierte normalización LF/CRLF. |
| Ejecutores | Groq `--dry-run` y Gemini `--preparar` correctos, sin red. |

Referencia de entrada: backend 137/137 y 93,91 % de líneas; frontend 435/435 y 96,61 %. Backend añade 56 casos: 50 de adaptador/servicio, cinco de transporte/ejecutor y uno de integración HTTP. Frontend añade nueve casos de origen, revisión, edición y guardado humano. La cobertura utiliza los mismos patrones estándar e incluye ambos adaptadores; no se excluyó código para mejorar el resultado. Las variaciones de porcentaje corresponden al código y casos añadidos; ambas capas superan el 85 % de líneas exigido.

La primera ejecución completa frontend, concurrente con backend/build, terminó con 443 pruebas correctas y un timeout de 5 s en el caso existente de postulación de `ea3.spec.jsx`. Sus aserciones y plazo no se modificaron. La repetición completa, sola y con un worker, pasó **444/444**, compatible con un fallo por carga local y sin evidencia de regresión funcional. Duración final: 248,60 s; semilla `1796009857656`. No se reportaron advertencias React de `act`. Después se repitieron build, lint y análisis de secretos con el código final; todos correctos, conservando sólo los dos avisos de lint preexistentes.

Se conservan todas las pruebas Gemini y del proyecto. Se agregan casos Groq de selección exclusiva, clave ausente, respuesta válida de las tres funciones, estructura estricta, normalización, JSON incorrecto, respuesta vacía, rechazo y truncamiento, modelos no disponibles, 400/401/403/404/429/5xx, timeout, cancelación, red/TLS, reintentos y ausencia de fuga de secretos. El ejecutor se prueba con un transportador HTTPS falso; sus marcas TLS son **simuladas**, sin valor de evidencia real.

La nueva prueba HTTP con MongoDB efímero recorre JWT, roles, asignación, continuidad explícita, tres generaciones, lectura, guardado separado y bloqueo tras finalizar. Compara estado, resultado y preselección antes/después de generar y guardar. El frontend comprueba origen, edición, descarte y guardado sólo por acción humana.

Se utiliza el preload existente `bloqueo-red.cjs`, que sólo permite loopback y bloquea fetch, HTTP/HTTPS, DNS y sockets externos. Los transportes remotos se sustituyen por mocks. MongoDB local 8.0.38 se verifica con versión y hash del binario reutilizado: `33F04B3C295BA02D39683507C39132A27D38D2D19E5D0711971F3CB2569BCA68`. Descargas automáticas desactivadas y comprobación de versión activa. No se conectó a Atlas.

La configuración temporal Vite importa la del proyecto con `envDir:false`: pruebas y build no cargan `.env` reales. Se mantienen umbrales académicos de 85 % e inclusión estándar del código; la ejecución frontend final usa un worker. No se eliminaron aserciones ni se cambiaron paquetes o dependencias. El backend no dispone de script lint/build; se comprueba su sintaxis con `node --check`, además de toda su suite.

Reportes locales ignorados: `backend/.tmp/groq-validacion/` y `frontend/.tmp/groq-validacion/`; cobertura HTML frontend en `frontend/coverage/index.html`. Las suites completas con cobertura cuentan a la vez como ejecución completa y cobertura estándar, sin duplicar innecesariamente la misma ejecución.

Comandos de referencia desde la raíz, con el mismo aislamiento:

```powershell
$guardiaGroq = Join-Path (Get-Location) 'backend/scripts/ia/bloqueo-red.cjs'
$env:NODE_OPTIONS = '--require "' + $guardiaGroq + '"'
$env:NODE_ENV = 'test'
$env:IA_PROVEEDOR = 'gemini' # Las suites Groq seleccionan/restauran su proveedor explícitamente.
$env:GROQ_API_KEY = ''
$env:GEMINI_API_KEY = ''
$env:GEMINI_MODEL = 'gemini-3.8-flash'
$env:GEMINI_MODEL_RESPALDO = ''
$env:GEMINI_ESPERAS_REINTENTO_MS = ''
$env:MONGOMS_SYSTEM_BINARY = 'C:\ruta\verificada\mongod.exe'
$env:MONGOMS_VERSION = '8.0.38'
$env:MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'true'
$env:MONGOMS_RUNTIME_DOWNLOAD = 'false'
$env:MAIL_MODE = 'simulation'
$env:CALENDAR_MODE = 'simulation'
npm.cmd --prefix backend run test:cobertura
# Configuración temporal que evita leer .env; ver preparación Gemini para crearla.
npm.cmd --prefix frontend run test:cobertura -- --config .tmp/validacion-ia/vite.config.mjs --maxWorkers=1 --reporter=dot
npm.cmd --prefix frontend run lint
# El build validado inyectó canarios ficticios, nunca claves reales.
npm.cmd --prefix frontend run build -- --config .tmp/validacion-ia/vite.config.mjs --emptyOutDir=false
node backend/scripts/ia/verificar-frontend-sin-secretos.mjs
git diff --check
```

## Demo aislada

`demo-aislada/iniciar-demo.mjs` conserva su transporte simulado y bloqueo externo. Limpia además variables heredadas Groq/IA y fija el proveedor Gemini con modelo `simulador-local-demo` exclusivamente para ese transporte falso. Eso evita que una selección Groq heredada intente usar el adaptador real al iniciar la demo. **La demo no constituye una generación Gemini ni Groq auténtica.**

Puede recorrerse la demo local con MongoDB efímero, datos ficticios y roles existentes para explicar preselección, preguntas, borrador, revisión y decisión humana. No se habilitó transporte real en ese entorno. Las pruebas HTTP/React acreditan por separado el contrato Groq sin hacer red externa.

## Procedimiento histórico de UNA prueba real — conservar reservas consumidas

**Actualización:** ya existen un intento fallido y un intento posterior exitoso, cada uno con su propia autorización/reserva. No reutilizar las rutas de los ejemplos siguientes ni ejecutar otra prueba con esta documentación como autorización. El éxito del segundo intento está consolidado en [evidencia real](evidencia-groq-real-ea3.md). Cualquier llamada adicional exige autorización nueva; no se realizó ninguna en esta consolidación.

Ejecutor: `backend/scripts/ia/prueba-groq-controlada.mjs`. Usa exactamente `generarBorradorInforme` y el caso académico fijo de la preparación anterior; importar ese caso no ejecuta la CLI Gemini. No importa servidor, dotenv, modelos, archivos de postulantes, MongoDB, correo o Calendar.

1. Revisar y autorizar expresamente **una llamada a Groq** con modelo, cuota y clave vigente de pruebas del titular. Una autorización Gemini no sirve. No utilizar la clave expuesta en capturas ni credenciales productivas. No se necesita inspeccionar `.env` ni listar modelos autenticados.
2. Ejecutar antes sólo el modo seguro: `node backend/scripts/ia/prueba-groq-controlada.mjs --dry-run`. No lee claves ni inicia red. El caso es fijo: cargo/familia ficticios y apuntes académicos de una API sencilla, sin identidad, contactos, CV o adjuntos. No admite texto alternativo por CLI o archivo.
3. Para el intento autorizado, elegir una carpeta temporal y una ruta de reserva propia de **esa autorización**. La reserva exclusiva se crea antes del despacho; incluso un fallo consume el intento. No cambiar la ruta para repetir después de un error. Los archivos de resultado también se crean de forma exclusiva para no sobrescribir evidencia anterior.
4. Entregar sólo al proceso hijo la clave de pruebas mediante entrada protegida. El hijo fija Groq y reintentos vacíos, sin fallback. `GROQ_MAX_COMPLETION_TOKENS` permite 128–8192, con 4096 predeterminado; acordar el valor antes del intento. El transportador limita a **40 segundos**, por debajo de los 45 s por intento del servicio, y **256 KiB** de respuesta. No sigue redirecciones, no reutiliza agente ni realiza reintentos implícitos.
5. Exigir las dos declaraciones específicas de autorización y clave autorizada, además de la reserva. Son declaraciones del operador, no acreditación automática de permisos. Mantener TLS verificado al host fijo y no usar proxies de interceptación ni deshabilitar certificados. No iniciar la aplicación ni usar endpoints de producción.
6. Ejecutar una sola vez el modo `--real`, únicamente bajo una autorización específica independiente. No forma parte de esta consolidación. La suite vigente prueba las autorizaciones mediante validadores puros y sólo ejecuta la CLI Groq en dry-run: no invoca modos reales, tampoco para guardias negativos. Véase la revisión posterior de transporte.
7. Revisar `<reserva>.resultado.json`: HTTP remoto, modelo solicitado/respondiente admitido, duración, fases disponibles, TLS, bytes, hash, resultado y errores depurados. Un despacho reservado y la escritura del cliente no demuestran recepción remota. El hash permite contrastar integridad; no es una certificación independiente de Groq.
8. Sólo con TLS verificado, HTTP 200, modelo informado y tres secciones válidas/no vacías se escribe `<reserva>.borrador-ficticio.json`, marcado pendiente de revisión humana. Registrar observaciones, correcciones y aceptación/rechazo de sugerencias con el profesional usando una copia de la [plantilla Groq](revision-humana-groq-ea3.md). La plantilla sin completar no es evidencia de una generación o revisión realizadas.
9. Ante cualquier fallo o timeout, conservar la evidencia disponible y detenerse. No repetir, cambiar de proveedor, modificar producción ni sustituir el fallo por una respuesta simulada. Cerrar el proceso y retirar la clave de memoria del lanzador. La ejecución directa acreditaría el servicio; no acredita por sí sola un recorrido UI completo conectado al proveedor real.

Ejemplo de lanzamiento **futuro**, sólo después de autorización específica. La clave no se escribe en historial, argumentos ni archivos:

```powershell
$carpetaGroq = Join-Path $env:TEMP 'ea3-groq-autorizacion-acordada'
New-Item -ItemType Directory -Force -Path $carpetaGroq | Out-Null
$inicioGroq = New-Object System.Diagnostics.ProcessStartInfo
$inicioGroq.FileName = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$inicioGroq.UseShellExecute = $false
$inicioGroq.CreateNoWindow = $true
$scriptGroq = Join-Path (Get-Location) 'backend/scripts/ia/prueba-groq-controlada.mjs'
$inicioGroq.Arguments = '"' + $scriptGroq + '" --real'
$inicioGroq.EnvironmentVariables.Remove('NODE_OPTIONS')
$inicioGroq.EnvironmentVariables.Remove('NODE_TLS_REJECT_UNAUTHORIZED')
$inicioGroq.EnvironmentVariables.Remove('GEMINI_API_KEY')
$inicioGroq.EnvironmentVariables['GROQ_MODEL'] = 'openai/gpt-oss-20b'
$inicioGroq.EnvironmentVariables['GROQ_MAX_COMPLETION_TOKENS'] = '4096'
$inicioGroq.EnvironmentVariables['EA3_RESERVA_GROQ_UNICA'] = Join-Path $carpetaGroq 'un-post.reserva'
$inicioGroq.EnvironmentVariables['EA3_AUTORIZO_UN_POST_GROQ_FICTICIO'] = 'SI'
$inicioGroq.EnvironmentVariables['EA3_CLAVE_GROQ_AUTORIZADA'] = 'SI'
$claveProtegidaGroq = Read-Host 'Clave vigente de pruebas Groq autorizada' -AsSecureString
$punteroGroq = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($claveProtegidaGroq)
try {
  $inicioGroq.EnvironmentVariables['GROQ_API_KEY'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($punteroGroq)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($punteroGroq)
  $claveProtegidaGroq.Dispose()
}
try { $hijoGroq = [Diagnostics.Process]::Start($inicioGroq) }
finally { $inicioGroq.EnvironmentVariables.Remove('GROQ_API_KEY') }
$hijoGroq.WaitForExit()
Write-Output ('Resultado del proceso: ' + $hijoGroq.ExitCode)
```

El límite de 40 s cubre el transporte; preparación/escritura local pueden añadir tiempo al proceso. Un límite de tokens pequeño puede truncar la salida: se registra como error y no autoriza repetir. No imprimir el entorno ni capturar claves durante la demostración.

## Archivos y estado Git

| Cambio de esta integración | Archivos |
|---|---|
| Adaptadores y selector nuevos | `backend/src/services/proveedores/index.js`, `groq.js`, `gemini.js` y `errorIa.js`. |
| Servicio existente | `backend/src/services/servicioIa.js`: mantiene negocio y exportaciones; delega al proveedor. |
| Configuración de ejemplo | `backend/.env.example`, `frontend/.env.example`. |
| Pruebas backend | Nuevos `backend/test/groq.test.js`, `transporte-groq-controlado.test.js`; caso HTTP Groq en `ea3.test.js`; selección explícita Gemini en sus pruebas anteriores. |
| Frontend IA | Nuevo `frontend/src/components/OrigenIa.jsx`; uso discreto en preguntas, informe y evaluación; nuevo `frontend/src/pruebas/origen-groq.spec.jsx`. |
| Herramientas | Nuevo `backend/scripts/ia/prueba-groq-controlada.mjs`; `transporte-unico.mjs` parametrizado con valores Gemini anteriores conservados; CLI Gemini fija su proveedor; verificador frontend ampliado. |
| Demo y documentación | `demo-aislada/iniciar-demo.mjs`, este informe, `docs/revision-humana-groq-ea3.md` y una referencia de actualización en el documento técnico. |

Las rutas, controladores y cambios de preparación Gemini que ya existían se conservan. La comparación del manifiesto inicial confirma **cero archivos preexistentes faltantes**, y sólo modificaciones adicionales justificadas de IA. HEAD y rama no cambian; no hay staging, commit, push, merge, rebase, despliegue ni cambio de main. Los archivos sin seguimiento preexistentes se conservan; no se usa `git clean`, no se borra ninguno y el build mantiene los artefactos anteriores mediante `--emptyOutDir=false`. La auditoría inicial guarda nombres/hashes en `.tmp/groq-auditoria/`, sin abrir secretos.

## Estado histórico de evidencia al terminar la implementación inicial

| Alcance | Estado |
|---|---|
| Selector Groq/Gemini sin fallback cruzado | Implementado y probado con mocks. |
| Preguntas, borrador y análisis Groq | Implementados y probados con mocks, HTTP local y base efímera. |
| Contratos, permisos, continuidad y persistencia | Conservados y probados localmente. |
| Revisión y decisiones humanas | Conservadas; la IA no actualiza resultados finales. |
| API/modelos y parámetros | Contrastados con documentación pública oficial; acceso real de cuenta no comprobado. |
| Ejecutor de un solo POST Groq | Preparado y probado sin red con dobles y guardias. |
| Generación exitosa auténtica de Groq | **Pendiente de autorización y comprobación.** |
| Generación exitosa auténtica de Gemini | Continúa pendiente según evidencia previa; no se intentó en este trabajo. |
| Credenciales, cuotas, latencia y calidad reales | Pendientes de comprobación autorizada. No se inspeccionaron secretos. |
| Render, Vercel y comportamiento productivo | Sin modificar ni verificar. |

Antes de publicar se requiere revisar el diff, acreditar manejo/rotación de credenciales expuestas, disponer de configuración autorizada, comprobar cuenta/modelo/cuota, ejecutar la prueba real acordada y revisar profesionalmente su texto. Verificar también límites del despliegue y protección de datos antes de usar documentos de personas reales. No se atribuye generación auténtica a las suites, etiquetas de interfaz o demo simulada, ni se afirma cumplimiento pleno de la rúbrica por disponer sólo de mocks.

## Precheck de ejecución autorizada — 30 de noviembre de 2026

Se recibió autorización condicional para un único POST Groq. Durante el precheck se comprobó únicamente la presencia de `GROQ_API_KEY` en el entorno del proceso: **no disponible**. Conforme a la condición del usuario se ejecutó sólo `--dry-run`, a las 00:55 America/Santiago, con red externa bloqueada y salida 0. **POST reales: 0; sin respuesta HTTP, modelo remoto ni JSON generado.** No se buscó la clave en archivos ni se consumió el despacho autorizado.

La generación real continúa pendiente por falta de la variable en el proceso ejecutor. El [registro de precheck](evidencia-groq-precheck-ea3.md) detalla controles, horario y límites de esta comprobación. No altera los resultados históricos de las suites ni acredita aprobación profesional de contenido alguno.

## Intento posterior y diagnóstico offline — 30 de noviembre de 2026

Posteriormente se registró un intento reservado con modelo 20B, duración de 24 ms, 502 local de transporte y sin cabeceras ni generación acreditadas. Esa autorización está consumida y la reserva se conserva. El [diagnóstico offline](diagnostico-transporte-groq-ea3.md) explica la fase `error=3`, la pérdida del código original, las correcciones de diagnóstico y sus pruebas con mocks. No se repitió la solicitud ni se atribuyó el fallo a Groq sin evidencia. El precheck anterior se conserva como registro de su momento, no como estado actual de aquella autorización.

## Revisión posterior del transporte

La [comparación con fetch nativo](revision-transporte-groq-ea3.md), realizada exclusivamente con mocks/loopback, detectó y corrigió el manejo de respuestas comprimidas y validó el POST completo con credenciales ficticias. Se conservó HTTPS directo porque fetch realizó un reenvío de POST ante 421 en el Node instalado. Las pruebas de autorización ahora usan validadores puros y no invocan modos reales. La reserva/evidencia original se conserva y no se ejecutó ninguna solicitud externa nueva. El informe incorpora las comprobaciones completas y el comando reservado para una futura autorización.

## Generación real y preparación del release — actualización vigente

El titular aportó los tres archivos del intento `ea3-groq-autorizacion-02-despacho`. Se verificaron y copiaron sin alterar sus bytes a [evidencias académicas](evidencias/groq-real-2026-11-30/README.md), con hashes propios. El registro acredita HTTP remoto 200, TLS verificado, modelo solicitado/respondiente `openai/gpt-oss-20b`, un despacho y 572 ms. No se dispone del cuerpo HTTP completo para recalcular su hash registrado ni de una captura independiente del código de salida 0 informado por el titular.

Se acredita el **borrador por el servicio aislado**, que reutiliza servicio/adaptador de AquaChile; no preguntas remotas, evaluación remota, guardado REST/UI ni despliegue. El texto requiere revisión: ausencia de evidencia sobre infraestructura no prueba una carencia. Se prepararon [observaciones separadas](evidencias/groq-real-2026-11-30/observaciones-revision.md) y una plantilla manual sin completar. No hay aprobación humana/profesional.

La validación completa posterior al transporte fue **backend 229/229, 94,46 % líneas; frontend 444/444, 96,63 %**; lint/build correctos con dos avisos frontend previos. Esos resultados con mocks/loopback se distinguen de la llamada auténtica. Esta consolidación sólo cambia documentación/evidencias y no repite las suites. [Configuración Render/Vercel, inventario y publicación/rollback](release-final-ia-ea3.md). Rotación de credenciales expuestas y configuración productiva aún sin acreditar; no se modificó ninguna plataforma.
