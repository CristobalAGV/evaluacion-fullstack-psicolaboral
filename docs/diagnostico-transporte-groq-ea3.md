# AquaChile EA3 — diagnóstico offline del transporte Groq

30 de noviembre de 2026. Rama `feat/redisenio-visual-aquachile`, HEAD `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`. Se conservaron los cambios locales previos.

**No puede determinarse la causa concreta del fallo original con la evidencia conservada.** La clase de fallo más compatible, con confianza alta, es una excepción local durante la construcción/instrumentación de la solicitud, antes de la marca `requestCreado`. No hay evidencia para atribuirla a una caída, rechazo de credencial, cuota o modelo de Groq. Sí se confirmó un defecto de diagnóstico: varios códigos útiles se sustituían por `TRANSPORTE`, perdiendo la distinción necesaria.

**Solicitudes reales nuevas: cero.** No se hicieron pruebas de conectividad ni solicitudes HTTP/HTTPS, DNS, TLS o API externas. La reserva original y su resultado se inspeccionaron sólo en lectura y se conservaron íntegros. La autorización histórica está consumida; no se repitió el intento ni se intentó sortear la reserva.

## Evidencia original inspeccionada

Origen: `$env:TEMP\ea3-groq-autorizacion-acordada\un-post.reserva.resultado.json`.

| Dato | Valor original |
|---|---|
| Inicio registrado | `2026-11-30T04:25:12.622Z` |
| Proveedor / modelo solicitado | Groq / `openai/gpt-oss-20b` |
| Despachos | 1 |
| Límite / tokens | 40000 ms / 4096 |
| Duración de la operación | 24 ms |
| Fases completas del registro | `{"error":3}` |
| Código de transporte | `TRANSPORTE` |
| Estado de aplicación / origen | 502 / `transporte` |
| Estado HTTP del proveedor / modelo informado | Ambos `null` |
| Resultado | `sin_generacion_acreditada` |

La reserva mide 0 bytes y el resultado 505 bytes. Se compararon antes/después tamaño, SHA-256 y fecha de modificación de ambos: **sin cambios**. Son huellas de archivos de evidencia, nunca de una clave.

| Archivo | SHA-256 original y conservado |
|---|---|
| `un-post.reserva` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `un-post.reserva.resultado.json` | `c505b9c3bea7166cc6e010720af1f0a8aadf5bae469c934b87f646610831a454` |

## Qué significa `fases.error = 3`

En el transporte se toma `inicio = performance.now()` **después** de adquirir la reserva y fijar `despachos=1`. Cada marca calcula `Math.round(performance.now() - inicio)`. Por tanto, `3` es un tiempo transcurrido aproximado, en milisegundos, hasta llamar a `fallar(error)`.

No es un código HTTP, errno, número de intento ni “fase 3”. Tampoco demuestra que se completara una conexión, DNS o TLS.

En la versión que produjo el registro, el orden era:

1. Adquirir la reserva exclusiva; fijar contador e inicio de evidencia.
2. Empezar el reloj del transporte.
3. Invocar `https.request(destino, opciones, callback)`.
4. Registrar listeners de `error`, `socket` y `finish` en el objeto devuelto.
5. Marcar `requestCreado`.
6. Ejecutar `req.end(bytes)`.

La ausencia de `requestCreado` sitúa el fallo observado antes de esa marca. Con el `https.request` nativo y el comportamiento normal de Node, apunta principalmente a una excepción síncrona al construir la solicitud. Un wrapper que devolviera un objeto inválido o fallara al instalar listeners también produciría esa huella; el registro antiguo no distingue esos casos.

`despachos=1` se asigna **antes de llamar a HTTPS**: representa un intento reservado, no un POST confirmado en la red. No acredita que se enviaran bytes ni que Groq recibiera la petición. No se cambia retrospectivamente ese contador.

Los 24 ms se miden en el ejecutor alrededor de `generarBorradorInforme`; incluyen preparación, reserva, tratamiento del error y registros previos al cálculo final. Los 3 ms usan otro inicio posterior a la reserva. La diferencia no identifica una fase de red ni permite asignar el tiempo restante a una operación concreta.

## Punto de código y normalización a 502

El valor genérico se generaba en `fallar(error)`, dentro de `backend/scripts/ia/transporte-unico.mjs`. Se consultaba sólo `error.code` contra una lista corta de DNS/conexión/TLS. Si no coincidía, se aceptaban los nombres AbortError/TimeoutError; el resto se convertía en `TRANSPORTE`.

Eso ocultaba, entre otros, `RED_EXTERNA_BLOQUEADA`, `ERR_INVALID_CHAR`, `ERR_HTTP_INVALID_HEADER_VALUE`, `EPERM`, `EACCES`, errores de permisos de Node y varios códigos TLS. Tampoco se inspeccionaban `cause` ni `AggregateError.errors`, ni se conservaba el tipo de excepción o el punto de la construcción donde falló.

El ejecutor sustituye `globalThis.fetch` por ese adaptador. Aunque `proveedores/groq.js` llama a `fetch`, en esta prueba **el transporte efectivo es `https.request`, no el fetch nativo/Undici**. No se utiliza un SDK ni su mecanismo de reintentos.

La promesa rechazada llega a `pedirUnaVez` del adaptador Groq. Si no hay señal abortada, código/nombre de timeout reconocido o `ErrorIa` previo, se convierte en un `ErrorIa` local de estado 502 y `origen=transporte`. El ejecutor guarda esos campos. **Ese 502 no es un HTTP 502 recibido de Groq.** `estadoProveedor=null` indica que no se registró estado remoto.

Un timeout normal de 40 s no explica una operación de 24 ms: faltan además las marcas de límite/abort y el diagnóstico previo reconocía TimeoutError/AbortError. Tampoco un EEXIST al reservar explica el registro: el rechazo de reserva ocurre antes de crear `fases` y fijar `despachos=1`.

## Hipótesis y grado de certeza

| Hipótesis | Evaluación offline |
|---|---|
| Fallo local antes de preparar/enviar el cuerpo | **Confianza alta** por el orden del código y la ausencia de `requestCreado`. No identifica un componente exacto. |
| Guardia/preload que rechaza HTTPS externo de forma síncrona | Compatible. La guardia local arroja `RED_EXTERNA_BLOQUEADA`, que antes se ocultaba. Se reprodujo la misma forma de registro con un doble. No se sabe si el proceso histórico la heredó. |
| Cabecera inválida rechazada por Node | Compatible. `validateHeaderValue` con una cadena ficticia y un salto de línea genera `ERR_INVALID_CHAR` sin red y reproduce la huella. **No se leyó ni validó la clave real**; no se afirma que estuviera mal formada o fuera inválida. |
| Wrapper o instrumentación de `https.request` defectuosa | Compatible: devolución inválida/errores al registrar listeners. Sin evidencia histórica de que existiera ese wrapper. |
| Permiso local/sandbox/sistema operativo | Compatible con errores síncronos como EPERM/EACCES; el código antiguo también los ocultaba. No se identifica una política concreta. |
| DNS, conexión TCP o certificado TLS remoto | No descartados en términos absolutos, pero los fallos asíncronos habituales ocurren después de `requestCreado` y normalmente dejan más marcas. No hay mediciones históricas que los confirmen. |
| Credencial rechazada, modelo inaccesible, cuota o JSON Schema rechazado por Groq | **No acreditados**: normalmente requieren envío y respuesta HTTP. No hay 400/401/403/404/429 ni cuerpo remoto. |
| Caída del proveedor | **No acreditada**. La duración y el error genérico no constituyen prueba de fallo de Groq. |

No hay fundamento para elegir entre guardia y cabecera inválida como causa concreta, ni para cambiar de clave, modelo, endpoint, proxy o certificados automáticamente. No se implementaron esos cambios especulativos.

## Solicitud, TLS, proxy y proceso hijo

Por inspección, el endpoint es el constante de chat completions de Groq, método POST, modelo en `body.model`, longitud calculada desde `Buffer` UTF-8 y cabeceras constantes salvo la autenticación. Los mensajes system/user y JSON Schema estricto conservan el contrato de la integración. No se encontró un defecto comprobable de esos parámetros que explique el fallo inmediato; su aceptación real no se pudo comprobar offline.

El transporte usa `agent:false` y `rejectUnauthorized:true`, sin redirecciones. Su reloj de 40 s cubre cabeceras y cuerpo; el servicio tiene un intento de hasta 45 s y el ejecutor fuerza esperas vacías. No hay fallback a Gemini. El caso importado desde la preparación anterior es texto académico fijo; importar el archivo no ejecuta la CLI Gemini ni accede a documentos o bases.

Se revisaron las fuentes integradas del Node **24.19.0** instalado mediante `process.binding('natives')`, sin descargar documentación ni abrir conexiones:

- `https.request` construye un `ClientRequest` y puede arrojar errores antes de devolverlo.
- `_http_outgoing.validateHeaderValue` genera errores locales de cabecera antes de su envío.
- Con `agent:false`, `_http_client` crea un agente nuevo sin las opciones del agente global. La configuración `proxyEnv` del agente global no se hereda automáticamente de esa manera. Si una red exige proxy, eso requeriría una revisión específica, no una corrección asumida aquí.
- La configuración predeterminada puede verse afectada por flags/preloads del proceso, confianza de certificados y políticas del entorno; esto no prueba que fueran la causa histórica.

En el **proceso actual de inspección, antes de cargar la guardia de tests**, se comprobaron únicamente booleanos de presencia. Estaban ausentes `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`, `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_USE_SYSTEM_CA`, `NODE_USE_ENV_PROXY`, `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY`, `NO_PROXY`, `SSL_CERT_FILE` y `SSL_CERT_DIR`. No se imprimieron sus valores, rutas, hosts, usuarios o credenciales.

Ese estado actual **no reconstruye el entorno del proceso histórico ya terminado**. El lanzador documentado retira NODE_OPTIONS y NODE_TLS_REJECT_UNAUTHORIZED del hijo; no existe evidencia que confirme que se usara exactamente ese lanzador. No se consultaron almacenes de certificados, credenciales, `.env`, configuración de cuentas ni conectividad externa.

## Correcciones implementadas

1. Nuevo `backend/src/services/proveedores/diagnosticoTransporte.js`: vocabulario cerrado de códigos y tipos, clasificación orientativa y lectura acotada de causas/AggregateError, con protección frente a ciclos. No devuelve mensajes, stack, direcciones, rutas, cabeceras ni nombres/códigos arbitrarios.
2. El transporte conserva `codigoTransporte` y añade `errorTransporte` con código depurado, tipo, categoría, códigos causales permitidos y etapa. Nuevas marcas `requestDevuelto` y `socketAsignado` distinguen mejor fallos de constructor, instrumentación y eventos posteriores. `requestCreado` conserva su posición anterior.
3. La limpieza es tolerante a un request instrumentado inválido o a una excepción al destruirlo: no sustituye la causa original por un segundo error de limpieza. Se verificó con dobles.
4. Groq usa el mismo depurador en su diagnóstico. Se conserva su clasificación pública, mensajes, estados y política previa de reintentos; la selección de código para decidir reintentos no se modificó. El ejecutor mantiene reintentos vacíos y su guardia de un solo POST.

No se cambió el ejecutor real, el timeout, el modelo, la autenticación, la verificación TLS, la reserva, el payload de negocio ni reglas de selección humana. Los campos nuevos sólo beneficiarían a una ejecución posterior autorizada: **no recuperan el código original ya descartado ni se añadieron a la evidencia histórica**.

## Pruebas locales

Antes de corregir se reprodujeron con dobles tres errores distintos —guardia, cabecera ficticia inválida y EPERM— que dejaban `codigoTransporte=TRANSPORTE` y sólo la fase `error`. Los tiempos del mock varían; no se presentan como una repetición del intento remoto ni se fuerza un valor de 3 ms.

Validación final estrictamente sin CLI real: **72/72 pruebas correctas**, cero omitidas/fallidas, mediante:

```powershell
# Desde backend. La guardia debe estar precargada antes de iniciar Node.
$env:NODE_OPTIONS = '--require "C:/Users/PC GAMER/Desktop/Proyecto fullstack 2/backend/scripts/ia/bloqueo-red.cjs"'
$env:NODE_ENV = 'test'
Remove-Item Env:GROQ_API_KEY -ErrorAction SilentlyContinue
Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue
node --test --test-reporter=spec test/diagnostico-transporte-groq.test.js test/groq.test.js
```

Son 22 casos nuevos y 50 del servicio/adaptador Groq. Incluyen fallo síncrono, validación nativa de cabecera ficticia, request mal instrumentado, end fallido, errores asíncronos DNS/conexión/TLS simulados, causas anidadas/cíclicas, AggregateError, limpieza, timeout a 40 s, cancelación, prohibición de segundo intento y normalización a 502 local sin estado remoto. Se verifica que los diagnósticos no contengan valores ficticios marcados como privados. No se usa la reserva histórica ni sockets/servidores reales.

El preload bloquea red externa. Los tests reemplazan fetch/request y usan sólo claves ficticias de fixture; se retiraron las variables de clave del proceso de validación sin leer sus valores. No se ejecutó la suite HTTP/MongoDB ni el conjunto completo del proyecto, porque no hace falta para esta corrección y el alcance exige aislamiento estricto. No se recalculan las coberturas generales históricas.

También se ejecutaron `node --check` en los cuatro archivos JS/MJS del cambio y `git diff --check`: correctos. Reportes temporales: `.tmp/groq-transporte-offline/`. No se instalaron dependencias ni se modificó frontend.

### Incidencia al seleccionar pruebas históricas

Un filtro por nombre no excluyó dos casos CLI históricos como se pretendía. Se ejecutaron doce pruebas adicionales de transporte, incluidas dos invocaciones de `--real` **sin autorizaciones ni credenciales**, rechazadas por las guardias antes de reservar o transportar. Esto contravenía la prohibición literal de invocar ese modo, aunque **no produjo solicitudes ni modificó la reserva**. La incidencia se comunicó y no se repitió.

La verificación final se limitó a los dos archivos indicados arriba, que no invocan CLI real. Los hashes, tamaño y fechas de la reserva y del resultado originales se comprobaron de nuevo inmediatamente después de la incidencia y al cierre. No se presenta ese error de selección como una llamada real o como evidencia de proveedor.

## Seguridad y evidencia académica

- Cero solicitudes reales nuevas a Groq, Gemini u otros servicios; sin sondas de DNS, TCP, TLS o HTTP.
- No se buscaron ni imprimieron claves, sus prefijos/sufijos, longitudes o hashes. No se abrieron `.env` reales, CV ni datos personales.
- Se mantienen una sola reserva por autorización, un único uso del transportador, ausencia de reintentos/fallback en el ejecutor y verificación TLS.
- No hubo MongoDB Atlas, producción, Render, Vercel, GitHub, correos ni eventos. No se hicieron staging, commit, push, despliegues o cambios de rama/main.
- Reserva y evidencia originales idénticas. No se reetiquetó un mock como generación auténtica ni se completó revisión profesional inexistente.

El estado académico continúa **sin generación real acreditada**. El intento histórico no recibió un estado HTTP registrado ni un borrador válido. Las pruebas locales acreditan manejo de errores y mejores diagnósticos; no disponibilidad de cuenta/proveedor, cuota, calidad de texto ni funcionamiento productivo.

## Próximo paso

Primero, revisar offline el procedimiento exacto del lanzamiento histórico y cualquier código nativo ya registrado de forma depurada, si existe. Interesa saber si hubo preload/guardia o fallo local de validación, sin compartir claves, cabeceras o entorno completo. El JSON existente no permite recuperar esa distinción.

Si sigue siendo necesario un intento externo, requerirá **una nueva autorización expresa**, una reserva nueva asociada exclusivamente a esa autorización y conservar la original sin cambios. Antes se debe revisar el entorno del hijo mediante booleanos seguros, el origen autorizado de la clave y los controles de transporte. Sólo esa futura ejecución podría aportar el nuevo código/etapa o una respuesta HTTP. Este diagnóstico no la ejecuta ni autoriza reintentos.
