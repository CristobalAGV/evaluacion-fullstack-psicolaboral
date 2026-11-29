# AquaChile EA3 — complemento de validación backend limpia

Fecha: 29 de noviembre de 2026. Código validado: rama `feat/redisenio-visual-aquachile`, HEAD `d4764cb9078bde78c59dbae06b31556814f9ba5f`.

Este complemento actualiza los resultados backend del paquete académico v3.1 sin modificar ni regenerar sus ZIP originales.

El README original v3.1 sigue intacto; contiene resultados previos y comandos `npm ci` sin `--ignore-scripts`. Este complemento aporta la evidencia posterior y los comandos usados en el entorno validado. Para distribuir v3.1, acompáñalo como documento separado; no hace falta reconstruir los ZIP de código.

## Resultado

- Backend: **102/102 pruebas aprobadas**, 0 fallidas, 0 omitidas.
- Cobertura estándar de líneas: **93,54 %**; ramas: 82,88 %; funciones: 96,08 %.
- El umbral backend es 85 % de líneas; se superó.
- `MongoMemoryReplSet` funcionó con un replica set efímero y una base temporal.
- Pasaron las pruebas integradas de HTTP, JWT y roles, ofertas, postulaciones, CV privados, evaluaciones, agenda y simulaciones de proveedores.

## Instalación y aislamiento

La copia de ejecución se generó desde los archivos versionados de HEAD. Excluyó `.env`, `node_modules` copiados y archivos sin seguimiento. Sus dependencias se instalaron desde la caché local con `npm ci --offline --ignore-scripts`; la instalación limpia anterior también había confirmado `npm ci` desde los lockfiles con el registro oficial de npm.

MongoDB Community Server 8.0.38 se reutilizó desde el ZIP local `mongodb-windows-x86_64-8.0.38.zip`. SHA-256 verificado: `85147AE32F9BB9A2E5A0A3875B0FFCC4423AB7A49BC4F75CB4BBC9811883D3DE`. El [catálogo oficial de MongoDB](https://www.mongodb.com/try/download/community-edition/releases) publica el archivo Windows x64 y la [receta comunitaria de Chocolatey](https://community.chocolatey.org/packages/mongodb.portable/8.0.38) publica el mismo URL y checksum; el checksum de Chocolatey es referencia de terceros, no firma digital.

El ejecutable se indicó al `mongodb-memory-server-core` 11.3.0 mediante `MONGOMS_SYSTEM_BINARY`; se fijó `MONGOMS_VERSION=8.0.38`, `MONGOMS_SYSTEM_BINARY_VERSION_CHECK=true` y `MONGOMS_RUNTIME_DOWNLOAD=false`. La versión se comprobó antes de la suite. La instancia temporal escuchó en loopback y usó puertos libres. Los datos temporales de la biblioteca se redirigieron mediante `TEMP`, `TMP` y `TMPDIR` del proceso de pruebas.

Un guard temporal para Node bloqueó `fetch`, HTTP, HTTPS y sockets TCP que no fueran loopback. No registró intentos externos durante la suite. No se usó MongoDB Atlas ni se conectó a Gemini, Google Calendar, Resend, Render o Vercel. Se eliminaron los datos temporales de la suite y se conservaron el ZIP local y el ejecutable verificado fuera del repositorio.

## Scripts de instalación

Los comandos reproducibles desde la raíz del repositorio son:

```powershell
npm.cmd --prefix backend ci --ignore-scripts
npm.cmd --prefix frontend ci --ignore-scripts
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:cobertura
```

En la ejecución limpia se usó `--ignore-scripts`. El lockfile backend contiene `@scarf/scarf`, cuyo `postinstall` envía telemetría a Scarf, y `fsevents`, opcional en Windows. Ninguno fue necesario para compilar o ejecutar esta suite. En otras plataformas, revisar los hooks antes de deshabilitarlos.

Para repetir la suite en Windows con un binario local compatible, asignar las variables al proceso antes de los comandos de prueba:

```powershell
$env:MONGOMS_SYSTEM_BINARY = 'C:\ruta\local\mongodb-8.0.38\bin\mongod.exe'
$env:MONGOMS_VERSION = '8.0.38'
$env:MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'true'
$env:MONGOMS_RUNTIME_DOWNLOAD = 'false'
$env:NODE_ENV = 'test'
```

No se configuró ni se requiere un servicio MongoDB persistente.

## Requisito del ZIP backend

`backend/test/solicitud-campos.test.js` importa `../../frontend/src/utils/fechas.js` para probar conversiones de fecha local y cambios DST. El archivo `frontend/src/utils/fechas.js` está versionado en el HEAD y se incluye en `AquaChile_EA3_Frontend.zip`, pero no en `AquaChile_EA3_Backend.zip`.

Por tanto, el ZIP backend aislado **no basta** para ejecutar todas las pruebas. El paquete v3.1 contiene el helper en el ZIP frontend y su README indica extraer los tres ZIP en una carpeta común; esa disposición satisface la ruta relativa requerida. La suite completa se ejecutó en una copia de HEAD, no desde una extracción de los ZIP, por lo que no se afirma una ejecución integral del paquete ya extraído. Para una validación de entrega reproducible, ejecutar las pruebas desde esa estructura compartida o desde el repositorio completo.

El primer snapshot mínimo de backend omitió ese helper y produjo 101/102; la prueba restante terminó con `ERR_MODULE_NOT_FOUND`. Se añadió a la copia temporal el archivo versionado exacto del HEAD y se repitió la suite completa: 102/102, sin cambios en código ni aserciones.

## Bloqueos de release revisados

Este trabajo no consultó servicios ni cuentas externas. Según el plan local de release, y sin verificación administrativa actual:

- Rotación o revocación de credenciales que pudieron exponerse: **NO VERIFICADO**; el plan no contiene evidencia de aplicación.
- Configuración efectiva de Vercel: **NO VERIFICADO**.
- Configuración efectiva de Render: **NO VERIFICADO**.
- Auto-deploy de Vercel/Render al actualizar `main`: **NO VERIFICADO**.
- Procedimiento y permisos de rollback en ambos proveedores: **NO VERIFICADO**.
- SHA actual de `main` en GitHub: **NO VERIFICADO**. El SHA mencionado en el plan corresponde a una observación anterior y debe volver a consultarse antes de publicar.

El archivo `docs/plan-release-main-talent-ea3.md` sigue sin seguimiento y no se incorporó a Git. Sus comandos de publicación apuntan a un SHA anterior al HEAD actual; no deben reutilizarse sin una nueva revisión y autorización.
