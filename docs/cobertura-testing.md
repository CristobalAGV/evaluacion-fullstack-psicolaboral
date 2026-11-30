# AquaChile EA3 · Informe de pruebas y cobertura

## Última validación local IA — 30 de noviembre de 2026

Árbol de trabajo sobre `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`, con cambios sin commit: **backend 229/229 y 94,46 % de líneas; frontend 444/444 y 96,63 % de líneas**. Backend: ramas 85,29 %, funciones 95,97 %; frontend: ramas 89,75 %, funciones 94,83 %. Patrones y umbral mínimo del 85 % conservados. Los 229 casos incluyen 193 de la integración Groq, 22 de diagnóstico y 14 nuevos de loopback. Detalle y límites: [revisión del transporte](revision-transporte-groq-ea3.md).

Las suites usaron mocks/loopback, bloqueo externo y MongoDB efímero local verificado; nunca Atlas ni proveedores reales. Frontend completo pasó con un worker y `--testTimeout=15000`, tras un timeout inicial del caso existente de postulación a 5 s y su comprobación aislada. No se cambiaron sus aserciones ni el código frontend. Sintaxis correcta, lint backend sin incidencias, frontend con dos avisos Fast Refresh previos y build de 146 módulos correcto. Los scripts aislados se verifican funcionalmente; no se les atribuye el porcentaje del patrón estándar backend `src/**/*.js`.

Separadamente existe [generación remota auténtica Groq](evidencia-groq-real-ea3.md), no obtenida por las suites. La consolidación posterior sólo modificó documentación y evidencia: se comprobó integridad, referencias y `git diff --check`, sin repetir las suites completas. Las secciones siguientes conservan resultados históricos con sus propios alcances.

## Validación de instalación limpia — HEAD d4764cb (29 de noviembre de 2026)

Resultados vigentes de la copia aislada del HEAD definitivo:

| Suite | Resultado | Cobertura de líneas | Ramas | Funciones |
| --- | --- | --- | --- | --- |
| Frontend · Vitest | 373/373 en 23 archivos | **96,68 %** (1165/1205) | 88,82 % | 94,81 % |
| Backend · node:test | 102/102 | **93,54 %** | 82,88 % | 96,08 % |

Frontend también pasó lint (dos avisos Fast Refresh conocidos) y build (142 módulos). Backend superó el mínimo de 85 % de líneas. La suite completa incluye `MongoMemoryReplSet`; el binario 8.0.38 se fijó mediante `MONGOMS_SYSTEM_BINARY`, con comprobación de versión activa y descargas automáticas desactivadas. Véase el [complemento de validación backend limpia](validacion-backend-instalacion-limpia-ea3.md) para hash, aislamiento y requisito del helper frontend.

## Resultado EA3 histórico anterior

Medición local del 29 de noviembre de 2026, sobre `0406588`, con Node.js 24.19.0, sin credenciales de producción. El umbral de la rúbrica indicado para EA3 es **85 % de líneas en cada capa**.

| Suite | Baseline EP2 | Resultado EA3 | Cobertura de líneas EA3 |
| --- | --- | --- | --- |
| Frontend · Vitest | 339/339, 97,53 % líneas | 373/373 en 23 archivos | **97,34 %** (1136/1167) |
| Backend · node:test | 57/57, 58,78 % en el informe nativo inicial | 102/102 | **93,07 %** con fuente y scripts de Resend y Calendar |

La nueva ejecución coincide con la auditoría de la corrección de agenda. Frente a la medición previa a esa corrección (379 frontend y 101 backend), se retiraron casos que esperaban programar desde el formulario general y se añadieron regresiones sobre permisos, lectura, confirmación y rechazo de escrituras fuera de la agenda.

El cierre de evidencias reprodujo las mismas cifras. [HTML de cobertura frontend](capturas/ea3-final/16-cobertura-frontend.png) · [Extracto de la salida de node:test](capturas/ea3-final/17-cobertura-backend.png). En esa corrida, React emitió avisos de `act(...)` en un caso de informe psicolaboral. Las suites terminaron con código 0 y la advertencia no acredita una prueba fallida.

El informe nativo inicial también cargaba la utilidad frontend de fechas que reutiliza una prueba EP2. La medición EA3 incluye `backend/src` y los dos scripts de proveedores indicados en el comando. Node y Vitest aplican el umbral de 85 % de líneas por separado.

La suite integrada de backend usa Express por HTTP y un replica set temporal de MongoDB. Cubre publicación y filtros, roles, postulaciones concurrentes, lectura del CV desde otra conexión, reversión por fallo de almacenamiento, descarga privada, asignación, evaluaciones y finalización. Gemini se simula con respuestas y fallos predefinidos. Las pruebas de UI usan React Testing Library y `user-event`.

La preselección añade pruebas de cálculo, datos omitidos, permisos, corrección, historial y habilitación manual de IA. Las pruebas de interfaz verifican el envío de antecedentes, las etiquetas de las tarjetas, el filtro, el orden y la autorización desde el detalle.

Las preguntas de entrevista cubren los tres estados de preselección, continuidad manual, privacidad del contexto, errores de Gemini, verificaciones locales y la conservación íntegra de la solicitud. Las pruebas de frontend mantienen desactivada la bandera global de IA para los escenarios de EP2 y simulan su activación en los escenarios de EA3 que la necesitan.

La auditoría del 25 de noviembre de 2026 añadió dos regresiones de backend. Una comprueba que un fallo interno del controlador devuelve solo el mensaje público. La otra registra tres postulaciones ficticias por HTTP y lee sus preselecciones persistidas: Cumple 100 %, No cumple 80 % y Revisión 80 %. El frontend verificó también la lectura del informe guardado, su edición y cancelación.

Las regresiones del cierre cubren rectificación de otros campos, cambio de evaluador y reemplazo autorizado de adjuntos. La fecha se cambia únicamente desde la agenda activa con confirmación. Un GET exitoso muestra una confirmación visible y un error conserva el último estado. Las pruebas también validan CORS, correspondencia de Express con OpenAPI y permisos JWT.

La integración de correo verifica solicitudes concurrentes, ausencia de registros ante una postulación inválida o revertida, asignación y reasignación, permisos, confirmación pública sin metadatos de correo, resumen autenticado y escape HTML. Los casos de error y aceptación de Resend inyectan un transporte simulado. La suite comprueba que la simulación y los destinatarios fuera de la lista autorizada nunca llaman al proveedor.

El script de Resend se verifica con peticiones simuladas y archivos temporales. Las pruebas cubren configuración inválida, simulación sin red, aceptación, HTTP 401/403/429/500, timeout, respuesta malformada e idempotencia concurrente.

La agenda se prueba por HTTP en el replica set temporal de la suite. Se comprueban fechas y duración, roles, cierre, confirmación concurrente, persistencia al recargar, reprogramación, cancelación, reactivación e independencia de informes. Cada transición confirmada registra un aviso simulado al evaluador, incluso con la red externa bloqueada en la prueba. El adaptador Calendar usa peticiones simuladas para verificar métodos, fecha RFC3339, ausencia de invitados y conciliación por ID. La prueba React usa `user-event` para verificar la confirmación y el foco, el bloqueo durante la petición y la recuperación ante un error. La revisión en Edge con MongoDB efímero verificó los anchos de 390, 768 y 1440 px, el recorrido por teclado en la confirmación y la persistencia tras recargar.

OAuth Calendar se prueba con Express en loopback y un proveedor simulado. Se comprueban permisos JWT, CSRF, caducidad y reutilización del `state`, PKCE, rechazo del calendario principal, renovación, desconexión, errores de Google y retorno sin código ni tokens en la URL de destino. La prueba OAuth no requiere MongoDB.

El ensayo de un solo evento usa Google simulado y registros temporales. Cubre la confirmación de la CLI, lectura de permisos, rechazo de destinos no autorizados, reserva concurrente, conciliación tras timeout o 409 y ausencia de datos privados e invitados. El registro técnico y las rutas de prueba no dependen de MongoDB.

## Reproducir EA3 en Windows PowerShell

Usa estos comandos desde la raíz del repositorio y extrae frontend y backend como carpetas hermanas. La prueba backend de conversión de fechas importa `frontend/src/utils/fechas.js`; el ZIP backend separado no incluye ese helper. En Windows, con Node 24, instala los locks sin ejecutar scripts de dependencias y fija un MongoDB local verificado antes de probar:

```powershell
$env:MONGOMS_SYSTEM_BINARY = 'C:\ruta\local\mongodb-8.0.38\bin\mongod.exe'
$env:MONGOMS_VERSION = '8.0.38'
$env:MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'true'
$env:MONGOMS_RUNTIME_DOWNLOAD = 'false'
$env:NODE_ENV = 'test'
$env:runTemp = Join-Path $env:TEMP ('aquachile-ea3-tests-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $env:runTemp | Out-Null
$env:TEMP = $env:runTemp
$env:TMP = $env:runTemp
$env:TMPDIR = $env:runTemp
foreach ($variable in @('MONGO_URI', 'MONGODB_URI', 'JWT_SECRET', 'GEMINI_API_KEY', 'RESEND_API_KEY', 'MAIL_API_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'GOOGLE_CALENDAR_ID', 'CALENDAR_TEST_REAL_SEND')) {
  Remove-Item "Env:$variable" -ErrorAction SilentlyContinue
}
npm.cmd --prefix backend ci --ignore-scripts
npm.cmd --prefix frontend ci --ignore-scripts
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:cobertura
$env:VITE_IA_HABILITADA = 'false'
npm.cmd --prefix frontend run test:cobertura -- --maxWorkers=2 --testTimeout=15000
npm.cmd --prefix frontend run lint
$env:VITE_IA_HABILITADA = 'true'
$env:VITE_API_URL = 'https://api-aquachile.example.invalid/api'
npm.cmd --prefix frontend run build
git diff --check
```

La validación limpia usó `npm ci --offline --ignore-scripts` para backend; en la instalación anterior, los lockfiles se instalaron con el registro oficial de npm. `@scarf/scarf` tiene un `postinstall` de telemetría y `fsevents` es opcional en Windows, por lo que el entorno validado deshabilitó scripts. Revisar scripts antes de trasladar esta opción a otras plataformas. `mongodb-memory-server-core` 11.3.0 dirige sus bases temporales mediante el directorio temporal del proceso; por eso se aislaron `TEMP`/`TMP`/`TMPDIR`. No se usó Atlas ni se contactaron Gemini, Calendar o Resend.

Los comandos de cobertura ejecutan las suites completas. Vite genera `frontend/coverage/index.html` y `frontend/coverage/coverage-summary.json`. Node presenta el reporte de backend en consola. El lint frontend pasó con dos avisos de Fast Refresh existentes y el build de producción pasó con IA activa y URL ficticia. El backend carece de scripts propios de lint y build. Las suites no validan el funcionamiento de la revisión alojada ni implican un ensayo real de proveedores.

## Referencia histórica de EP2

Ejecución: 2 de noviembre de 2026. Estas cifras provienen del repositorio real,
no de una copia de auditoría.

339 pruebas frontend aprobadas en 22 archivos. Cobertura: **96,66 % statements,
90,52 % branches, 98,83 % functions y 97,53 % lines**.

### Reproducción histórica

Desde `frontend/`: `npm.cmd test`, `npm.cmd run test:cobertura`,
`npm.cmd run build` y `npm.cmd run lint`. Los cuatro finalizaron con código 0.
Lint conserva dos warnings previos de Fast Refresh en AuthContext y
EtiquetaPostulacionPublica. No se observaron warnings de React en los tests.
El reporte HTML queda en
`frontend/coverage/index.html`; los totales y esta tabla se obtuvieron de
`frontend/coverage/coverage-summary.json`. Vitest ejecuta en orden aleatorio.

### Alcance histórico

- Registro interno: solo admin abre `/registro`; conserva token y usuario del administrador.
- El candidato utiliza `/postular` sin cuenta; `/login` permanece público.
- Registro con 401 usa el manejo normal de sesión expirada; 403 conserva la sesión.
- IA conservada para EP3. En EP2 las flags son `VITE_IA_HABILITADA=false` e
  `IA_HABILITADA=false`. Solo `"true"` habilita. Se verifica que apagada no monta
  InformePsicolaboral ni hace consultas. Las pruebas previas de IA habilitan
  explícitamente el módulo para conservar su cobertura.
- Modal: nombre, foco inicial, Tab/Shift+Tab, Escape y restauración del foco.
  Se mantienen pruebas de cierre por botón, Cancelar y fondo.
- Formularios: asociaciones de errores, aria-invalid y foco al primer inválido;
  CampoArchivo asocia label, ayuda y error. El menú anuncia abierto/cerrado.
- Se mantienen las pruebas de servicios, Kanban, filtros, archivos, evaluaciones
  e informe de entrevista manual.
- Fecha y hora de solicitud: conversión local ↔ ISO/UTC, ausencia/null, fechas
  imposibles, preservación del instante al editar y horario de America/Santiago
  en verano, invierno y cambio DST (la comprobación de zona explícita corre desde backend).
- Resultado final: separado del estado, Aprobada/Rechazada/null, permisos,
  transiciones y eliminación al salir de Finalizada.
- Mensaje adicional: opcional, límite de 800 caracteres, sanitización y saltos
  de línea; envío por FormData y visualización como texto en el detalle.

### Backend histórico

`cd backend` y `npm.cmd test`: **57 pruebas aprobadas**. `servicioIa.test.js`
simula Gemini; `ep2.test.js` verifica JWT/roles, rechazo de crear admin, respuesta
201 sin token y las seis rutas IA condicionadas por flag con el 404 normal.
También comprueba que permanecen registradas entrevista y evaluaciones manuales.
`solicitud-campos.test.js` verifica los campos nuevos, permisos, fechas imposibles,
conversión horaria y preservación de fecha, resultado, mensaje y archivos al hacer PUT.
El test de registro simula persistencia. El comando histórico `npm.cmd test`
ejecuta los casos y la medición nativa inicial se indica en la tabla de referencia.
Los tests conservan avisos de deprecación de `validateSync()` de Mongoose.

Comprobación histórica del 1 de noviembre (no repetida en este cierre):
`npm.cmd run dev` conectó a MongoDB y escuchó en 4000 fuera del
sandbox; el primer intento tuvo timeout DNS. Health 200 y consultas autenticadas
a informe IA/evaluación IA 404. Credenciales originales conservadas.

### Límites históricos

Las pruebas frontend usan jsdom y axios simulado: no acreditan integración completa
con MongoDB, apariencia final ni una auditoría exhaustiva de accesibilidad.
No se realizaron pruebas de carga ni llamadas a Gemini real. Los caminos sin
cubrir pueden revisarse en el HTML; alcanzar cobertura no garantiza ausencia de errores.

Los archivos `.env` reales se excluyen de Git. Usa un secreto JWT propio por entorno.

### Cobertura histórica por archivo

| Archivo | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| `src/App.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/ArchivoDescargable.jsx` | 100 % | 93.75 % | 100 % | 100 % |
| `src/components/CampoArchivo.jsx` | 100 % | 92.3 % | 100 % | 100 % |
| `src/components/CampoPassword.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/EtiquetaPostulacionPublica.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/EvaluacionIa.jsx` | 100 % | 95.23 % | 100 % | 100 % |
| `src/components/FiltrosPanel.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/Footer.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/InformePsicolaboral.jsx` | 100 % | 82.75 % | 100 % | 100 % |
| `src/components/InsigniaResultado.jsx` | 100 % | 75 % | 100 % | 100 % |
| `src/components/Modal.jsx` | 93.93 % | 79.16 % | 100 % | 100 % |
| `src/components/Navbar.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/NavbarPublico.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/RutaProtegida.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/SelectorCv.jsx` | 100 % | 87.5 % | 100 % | 100 % |
| `src/components/Sidebar.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/SolicitudFormulario.jsx` | 94.87 % | 91.66 % | 100 % | 94.73 % |
| `src/config/catalogoCargos.js` | 100 % | 100 % | 100 % | 100 % |
| `src/config/funcionalidades.js` | 100 % | 100 % | 100 % | 100 % |
| `src/config/solicitud.js` | 100 % | 100 % | 100 % | 100 % |
| `src/context/AuthContext.jsx` | 96.87 % | 75 % | 100 % | 96.87 % |
| `src/hooks/useValidacionFormulario.js` | 87.5 % | 80 % | 100 % | 88.88 % |
| `src/layouts/AppLayout.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/layouts/PublicLayout.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/layouts/enlaces.js` | 100 % | 100 % | 100 % | 100 % |
| `src/pages/Dashboard.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/pages/Login.jsx` | 100 % | 83.33 % | 100 % | 100 % |
| `src/pages/NotFoundPage.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/pages/NuevaSolicitud.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/pages/Panel.jsx` | 97.43 % | 91.66 % | 100 % | 97.22 % |
| `src/pages/Postular.jsx` | 92.94 % | 91.54 % | 95 % | 93.82 % |
| `src/pages/Registro.jsx` | 100 % | 100 % | 100 % | 100 % |
| `src/pages/SolicitudDetalle.jsx` | 96.72 % | 92.24 % | 97.43 % | 99.07 % |
| `src/services/api.js` | 100 % | 81.81 % | 100 % | 100 % |
| `src/services/archivoService.js` | 76 % | 40 % | 75 % | 82.6 % |
| `src/services/authService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/dashboardService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/evaluacionService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/familiaService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/informeService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/postulacionService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/solicitudService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/services/usuarioService.js` | 100 % | 100 % | 100 % | 100 % |
| `src/utils/fechas.js` | 100 % | 100 % | 100 % | 100 % |
| `src/utils/filtrosPanel.js` | 100 % | 100 % | 100 % | 100 % |
| `src/utils/mensajeErrorIa.js` | 100 % | 100 % | 100 % | 100 % |


## Revalidacion posterior: AquaChile Talent

El 29 de noviembre de 2026 se repitieron las suites en una copia local aislada cotejada por SHA-256. Frontend: 373/373, 23 archivos, 97.23 % de lineas (1161/1194), 95.45 % de sentencias, 90.27 % de ramas y 96.17 % de funciones. Backend: 102/102, 93.54 % de lineas, 82.88 % de ramas y 96.08 % de funciones. Ambas capas superan el minimo de 85 % de lineas.

La demostracion integrada uso Express local, MongoDB efimero, datos ficticios y simuladores locales. Estas cifras no acreditan Gemini real ni el despliegue. Vease docs/validacion-final-ui-talent-ea3.md.


## Actualizacion de cobertura — cierre Talent v3.1 (29 de noviembre de 2026)

En un snapshot limpio equivalente al HEAD `b7cf5a2`, sin archivos sin seguimiento ni `.env`, se retiró el componente UI `InsigniaEstado.jsx`, que no tenía consumidores y bloqueaba el análisis de cobertura estándar. Sin exclusiones adicionales: frontend **373/373 pruebas, 23/23 archivos y 96,68 % de líneas (1165/1205)**; sentencias 94,90 %, ramas 88,82 % y funciones 94,81 %. La suite se ejecutó con `VITE_IA_HABILITADA=false` y timeout Vitest de 15 s para el entorno, sin cambiar pruebas ni aserciones.

En el snapshot de cierre v3.1, la nueva comprobación backend y la instalación offline aún no se habían repetido; esos pendientes quedaron resueltos después. La validación posterior, registrada al inicio de este informe y en el [complemento backend](validacion-backend-instalacion-limpia-ea3.md), instaló desde caché con `npm ci --offline --ignore-scripts` y completó 102/102 pruebas con 93,54 % de líneas. Lint conserva dos avisos Fast Refresh; el build pasó con 142 módulos. Gemini real y el despliegue no están acreditados; Calendar y Resend se probaron con simuladores. La inspección renderizada de escritorio/móvil corresponde a la ronda anterior, no a la instalación limpia.
