# AquaChile EA3 — revisión del transporte Groq frente a fetch

30 de noviembre de 2026. Rama `feat/redisenio-visual-aquachile`, HEAD `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`.

**Cero solicitudes HTTP externas y ningún modo real ejecutado, tampoco desde tests.** Se usaron credenciales ficticias, mocks y servidores efímeros en `127.0.0.1`, con bloqueo de red externa. No se abrieron `.env` reales ni se utilizaron claves reales. La reserva y evidencia del primer intento se conservaron.

## Decisión sustentada en pruebas

Se mantiene `https.request` para el ejecutor de un único POST. No se agrega otro adaptador ni un segundo ejecutor basado en fetch. Se corrigieron la lectura de respuestas comprimidas, la validación previa de cabeceras y los límites de respuesta/plazo.

La decisión no obedece a preferencia de estilo:

1. El transporte anterior enviaba correctamente URL, método, cabeceras y JSON UTF-8, pero trataba un cuerpo gzip como si fuera JSON sin comprimir. Un servidor loopback con HTTP 200 reprodujo ese defecto; fetch nativo decodificó correctamente el mismo contenido.
2. En el Node **24.19.0** instalado, un servidor loopback que contestó primero HTTP 421 recibió **dos POST** desde una sola llamada a fetch, aun con `redirect:"error"`. El segundo intento terminó con `UND_ERR_REQ_CONTENT_LENGTH_MISMATCH`. El transporte de HTTPS recibió 421 y realizó **un solo POST**, sin repetir. La configuración básica propuesta de fetch no ofrece por sí sola la garantía estricta de un único POST que exige esta prueba.

Esto no demuestra que Groq haya enviado gzip o 421 en el intento histórico. No hubo estado HTTP registrado en aquel intento, que falló antes de `requestCreado`; su causa específica sigue indeterminada. Las reproducciones detectan defectos/riesgos del transporte, no reconstruyen una respuesta remota inexistente.

## Conectividad manual comunicada por el usuario

El usuario informó resolución DNS a dos direcciones y `TLS_OK:true` desde Node. Se acepta como evidencia de conectividad básica TCP/TLS de esa comprobación manual. No se repitieron consultas DNS, conexiones TLS ni pruebas externas.

Eso no acredita autenticación, permisos, cuota, aceptación del JSON, generación, funcionamiento productivo ni equivalencia de configuración con el proceso histórico. No se fijaron direcciones IP en el código ni se alteró la validación del certificado.

## Comparación

| Aspecto | Transporte controlado HTTPS | Fetch nativo básico probado |
|---|---|---|
| URL de producción | Constante HTTPS de chat completions de Groq | Puede usar la misma URL; no se contactó en esta revisión. |
| Authorization / Content-Type / UTF-8 | Correctos con credencial ficticia; Content-Length coincide con los bytes recibidos. | Correctos en loopback; calcula sus propias cabeceras de transporte. |
| Cuerpo gzip | Fallaba antes de la corrección; ahora se decodifica con límite. | Decodificación automática correcta en la prueba local. |
| HTTP 421 | Devuelve ese estado con un POST. | Dos POST observados en este Node; `redirect:error` no impidió el reenvío. |
| Redirecciones | No se siguen; se conserva el estado remoto para el adaptador. | `redirect:error` las rechaza; no elimina todo posible reenvío interno. |
| Timeout/cancelación | AbortController y temporizador de hasta 40 s para Groq, también durante lectura. | Admite AbortController; habría que demostrar además el resto de garantías. |
| TLS | `rejectUnauthorized:true`; nunca se desactiva. | Validación estándar, condicionada al entorno efectivo del proceso. |
| Evidencia de fases | Construcción, escritura, socket y eventos disponibles. | No expone directamente las mismas fases del socket en la interfaz básica. |
| Reserva | Exclusiva antes del despacho, guardia de un solo uso | Requeriría conservar esa envoltura; una llamada a fetch no equivalió a un POST en el caso 421. |

El puente de los tests sólo sustituye el destino físico por loopback: nunca se ejecutó `https.request` contra Groq. Al ser HTTP local, esos tests no inventan `tlsVerificado:true`. Los dobles de socket de otras pruebas continúan siendo mocks, no evidencia TLS remota.

## Correcciones mínimas

- Cabeceras construidas una sola vez, con `Content-Type:application/json`, longitud de bytes UTF-8, autenticación correspondiente y `Accept-Encoding:identity`. No se registran valores de cabeceras.
- `validateHeaderValue`, la validación nativa de Node, se ejecuta antes de reservar. Una cabecera ficticia con salto de línea falla localmente sin consumir una reserva ni invocar request. No se valida ni inspecciona aquí una clave real.
- Se toleran respuestas gzip, deflate y Brotli usando `node:zlib`, sin dependencias nuevas. Se mantienen límites de **256 KiB tanto de datos recibidos como descomprimidos**. `maxOutputLength` evita que un cuerpo comprimido pequeño eluda el límite.
- Codificación no admitida, compresión corrupta y exceso de tamaño se convierten en errores controlados y depurados. Toda la lectura final queda dentro del manejo de errores; no se dejan excepciones de descompresión sueltas en el callback.
- Los HTTP sin cuerpo, como 204, se reconstruyen con cuerpo nulo en vez de un Buffer vacío incompatible con `Response`.
- Se añade `codificacionRespuesta` sólo para codificaciones admitidas y se distinguen `bytesTransportados` de `bytesRespuesta`. El SHA-256 corresponde al cuerpo decodificado, útil para comparar con el JSON recibido por el adaptador; no es una firma del proveedor. La evidencia histórica no se reescribió.
- Groq rechaza configuraciones de transporte superiores a **40000 ms**. Gemini conserva su límite anterior independiente. El script Groq sigue fijando 40 s.

No se alteraron endpoint, modelo, prompts, criterios, reintentos, fallback, JWT, persistencia, revisión humana ni decisiones de candidatos. No se agregaron opciones de proxy, certificados, SDK o endpoints alternativos.

## Mismo adaptador y negocio

El ejecutor sigue invocando `generarBorradorInforme(casoFicticio)`. Este servicio construye las mismas instrucciones y esquema usados por AquaChile, selecciona `proveedores/groq.js`, valida y normaliza su respuesta. La sustitución temporal de fetch únicamente aplica el transporte/reserva; no crea otra lógica de evaluación.

Una prueba completa lo recorre así:

```text
generarBorradorInforme → selector Groq → adaptador Groq → transporte controlado
→ servidor loopback → respuesta gzip → esquema/normalización → tres secciones
```

El servidor local comprueba modelo 20B, roles system/user, JSON Schema estricto, máximo de tokens y autenticación ficticia. El resultado conserva el contrato de borrador y no tiene una decisión laboral definitiva.

## Proceso heredado y seguridad

No se cambió automáticamente ninguna variable de proxy o confianza TLS para intentar “arreglar” la conexión. Los riesgos de preloads, cabeceras inválidas y configuración del hijo siguen documentados en el [diagnóstico anterior](diagnostico-transporte-groq-ea3.md). La prueba manual de TLS no sustituye esa inspección del proceso exacto.

Se retiraron variables de claves únicamente del entorno de los procesos de validación, sin leer ni imprimir sus valores, y se usaron fixtures ficticios. Vite usa la configuración temporal existente con `envDir:false`, evitando cargar `.env`. Las pruebas usan la guardia de red externa y MongoDB efímero local verificado cuando corresponde; nunca Atlas.

Se sustituyeron las dos pruebas históricas que lanzaban un modo real por validadores **puros** de los mismos flags de autorización. Los ejecutores usan esos validadores y conservan su interfaz. Las pruebas comprueban rechazo de autorización ausente/cruzada sin entrar en una rama real ni invocar la CLI Gemini. El único subproceso CLI de esas pruebas es el dry-run Groq sin red.

Antes de la suite completa se auditó que `backend/test` no contuviera argumentos del modo prohibido. No se empleó un filtro por nombre para confiar en su exclusión.

## Validación

| Comprobación | Resultado |
|---|---|
| Pruebas pertinentes de transporte, diagnóstico y loopback | **48/48**, cero fallidas/omitidas. |
| Backend completo y cobertura estándar | **229/229**, líneas **94,46 %**, ramas 85,29 %, funciones 95,97 %. |
| Frontend completo y cobertura estándar | **444/444**, líneas **96,63 %**, ramas 89,75 %, funciones 94,83 %. |
| Sintaxis de siete archivos JS/MJS | Correcta mediante `node --check`. |
| Lint y build | Backend: siete archivos JS/MJS sin errores ni avisos. Frontend: sin errores, dos avisos Fast Refresh preexistentes. Build: correcto, 146 módulos. |
| `git diff --check` | Correcto; sólo avisos existentes de normalización LF/CRLF. |

Los 229 casos backend comprenden los 193 de la referencia, 22 del diagnóstico anterior y **14 nuevos de loopback**. Se conservan las pruebas y no se reducen umbrales ni exclusiones. La cobertura estándar mantiene el patrón `src/**/*.js`; el ejecutor bajo `scripts/` se comprueba funcionalmente, sin atribuirle ese porcentaje de cobertura de producción.

La primera ejecución frontend, con el límite predeterminado de 5 s, pasó 443 casos y agotó ese plazo en el caso existente de búsqueda/postulación del portal (`ea3.spec.jsx:37`). Aislado, el caso pasó en 3,58 s. La repetición completa pasó los 444 casos en 237,06 s con `--maxWorkers=1 --testTimeout=15000`, un límite acotado únicamente para el ejecutor de pruebas. No se modificaron tests frontend, aserciones, código de aplicación, configuración de cobertura ni el timeout Groq de 40 s. Ambos porcentajes de líneas superan el mínimo académico del 85 %.

El binario MongoDB reutilizado es 8.0.38, con comprobación de versión y descargas automáticas desactivadas. SHA-256: `33F04B3C295BA02D39683507C39132A27D38D2D19E5D0711971F3CB2569BCA68`.

Las pruebas nuevas verifican solicitud completa UTF-8, negociación de codificación, gzip/deflate/br, límites antes/después de descomprimir, respuesta corrupta/no admitida, cabeceras inválidas antes de reservar, 204, cancelación tras cabeceras, límite de 40 s, comportamiento 421 y recorrido del mismo adaptador/negocio. Los archivos originales de reserva/evidencia se comparan por tamaño, hash y fecha antes/después.

Reportes temporales ignorados: `.tmp/revision-transporte-groq/`. El código y frontend existente permanecen sin commit.

## Comando eventual — no ejecutado

Sólo después de **una nueva autorización expresa**, con una clave de pruebas vigente y autorizada entregada de forma segura **al entorno**, nunca al chat ni por argumento. La terminal debe ser aislada, con TLS estándar y sin un preload que bloquee el despacho autorizado. No eliminar o alterar la reserva anterior.

```powershell
# FUTURO, NO EJECUTADO EN ESTA REVISIÓN.
# GROQ_API_KEY ya debe existir de forma segura en esta misma terminal.
$carpetaNuevaGroq = Join-Path $env:TEMP 'ea3-groq-nueva-autorizacion-acordada'
New-Item -ItemType Directory -Force -Path $carpetaNuevaGroq | Out-Null
$env:GROQ_MODEL = 'openai/gpt-oss-20b'
$env:GROQ_MAX_COMPLETION_TOKENS = '4096'
$env:EA3_AUTORIZO_UN_POST_GROQ_FICTICIO = 'SI'
$env:EA3_CLAVE_GROQ_AUTORIZADA = 'SI'
$env:EA3_RESERVA_GROQ_UNICA = Join-Path $carpetaNuevaGroq 'un-post.reserva'
node backend/scripts/ia/prueba-groq-controlada.mjs --real
```

Los flags SI son declaraciones del operador, no acreditación automática de autorización o validez de cuenta. La carpeta corresponde a esa nueva autorización: no cambiarla para repetir tras un fallo. La reserva exclusiva vuelve a bloquear el despacho si ya existe. El script fija Groq y reintentos vacíos; no hay fallback.

El texto enviado continuará siendo el caso ficticio fijo, sin adjuntos ni MongoDB. La evidencia quedará junto a la nueva reserva, nunca sobrescribiendo el primer intento. Sólo con HTTP/TLS registrados, JSON y tres secciones válidas se podrá acreditar generación técnica; la revisión profesional sigue siendo una acción pendiente y separada. Un éxito aislado tampoco acreditaría todos los endpoints productivos.

## Archivos y estado

Se modificaron `transporte-unico.mjs`, el vocabulario de `diagnosticoTransporte.js`, los validadores de autorización de las dos CLI existentes y sus pruebas de transporte. Se añadió `backend/test/transporte-loopback.test.js` y este informe; la documentación de integración referencia esta revisión. No se cambió frontend, paquetes académicos, dependencias o producción.

Rama y HEAD se mantienen. No hay staging, commit, push, despliegue ni cambios en main, Render o Vercel. La causa concreta del primer fallo sigue sin identificarse y la generación auténtica continúa pendiente. Estas pruebas acreditan el transporte local, no una respuesta de Groq.
