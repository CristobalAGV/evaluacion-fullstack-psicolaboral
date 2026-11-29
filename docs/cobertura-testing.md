# Cobertura y testing del proyecto real

## Resultado EA3

Medición local con Node.js 24, sin credenciales de producción.

| Suite | Baseline EP2 | Resultado EA3 | Cobertura de líneas EA3 |
| --- | --- | --- | --- |
| Frontend · Vitest | 339/339, 97,53 % líneas | 379/379 en 23 archivos | **97,10 %** (1140/1174) |
| Backend · node:test | 57/57, 58,78 % en el informe nativo inicial | 101/101 | **93,06 %** con fuente y scripts de Resend y Calendar |

El informe nativo inicial también cargaba la utilidad frontend de fechas que reutiliza una prueba EP2. La medición EA3 usa el filtro del directorio `backend/src` y el umbral de 85 %. El frontend también aplica un umbral de 85 % de líneas.

La suite integrada de backend usa Express por HTTP y un replica set temporal de MongoDB. Cubre publicación y filtros, roles, postulaciones concurrentes, lectura del CV desde otra conexión, reversión por fallo de almacenamiento, descarga privada, asignación, evaluaciones y finalización. Gemini se simula con respuestas y fallos predefinidos. Las pruebas de UI usan React Testing Library y `user-event`.

La preselección añade pruebas de cálculo, datos omitidos, permisos, corrección, historial y habilitación manual de IA. Las pruebas de interfaz verifican el envío de antecedentes, las etiquetas de las tarjetas, el filtro, el orden y la autorización desde el detalle.

Las preguntas de entrevista cubren los tres estados de preselección, continuidad manual, privacidad del contexto, errores de Gemini, verificaciones locales y la conservación íntegra de la solicitud. Las pruebas de frontend mantienen desactivada la bandera global de IA para los escenarios de EP2 y simulan su activación en los escenarios de EA3 que la necesitan.

La auditoría del 25 de noviembre de 2026 añadió dos regresiones de backend. Una comprueba que un fallo interno del controlador devuelve solo el mensaje público. La otra registra tres postulaciones ficticias por HTTP y lee sus preselecciones persistidas: Cumple 100 %, No cumple 80 % y Revisión 80 %. El frontend verificó también la lectura del informe guardado, su edición y cancelación.

La estabilización amplió la prueba HTTP de cierre con rectificación por rol, cambio de fecha y evaluador, reemplazo de adjuntos y comprobación de informes intactos. Las pruebas adicionales validan preflight CORS desde orígenes configurados, correspondencia de rutas Express con OpenAPI, ausencia de JWT en llamadas públicas y orden de tabulación del modal. El responsive se revisó por código y DOM. La comprobación visual por ancho queda pendiente.

La integración de correo verifica solicitudes concurrentes, ausencia de registros ante una postulación inválida o revertida, asignación y reasignación, permisos, confirmación pública sin metadatos de correo, resumen autenticado y escape HTML. Los casos de error y aceptación de Resend inyectan un transporte simulado. La suite comprueba que la simulación y los destinatarios fuera de la lista autorizada nunca llaman al proveedor.

El script de Resend se verificó con peticiones simuladas y archivos temporales. Las pruebas cubren configuración inválida, simulación sin red, aceptación, HTTP 401/403/429/500, timeout, respuesta malformada e idempotencia concurrente. El script alcanzó 93,55 % de líneas en la medición ampliada.

La agenda se prueba por HTTP en el replica set temporal de la suite. Se comprueban fechas y duración, roles, cierre, confirmación concurrente, persistencia al recargar, reprogramación, cancelación, reactivación e independencia de informes. Cada transición confirmada registra un aviso simulado al evaluador, incluso con la red externa bloqueada en la prueba. El adaptador Calendar usa peticiones simuladas para verificar métodos, fecha RFC3339, ausencia de invitados y conciliación por ID. La prueba React usa `user-event` para verificar la confirmación y el foco, el bloqueo durante la petición y la recuperación ante un error. La revisión en Edge con MongoDB efímero verificó los anchos de 390, 768 y 1440 px, el recorrido por teclado en la confirmación y la persistencia tras recargar.

OAuth Calendar se prueba con Express en loopback y un proveedor simulado. Se comprueban permisos JWT, CSRF, caducidad y reutilización del `state`, PKCE, rechazo del calendario principal, renovación, desconexión, errores de Google y retorno sin código ni tokens en la URL de destino. La prueba OAuth no requiere MongoDB.

El ensayo de un solo evento usa Google simulado y registros temporales. Cubre la confirmación de la CLI, lectura de permisos, rechazo de destinos no autorizados, reserva concurrente, conciliación tras timeout o 409 y ausencia de datos privados e invitados. El registro técnico y las rutas de prueba no dependen de MongoDB.

Usa estos comandos desde la raíz del repositorio en PowerShell. La variable de caché de MongoDB se puede ajustar a un directorio local existente. Las variables de IA se asignan al proceso de PowerShell para estas ejecuciones.

```powershell
$env:MONGOMS_DOWNLOAD_DIR = Join-Path $env:TEMP 'aquachile-mongodb-bin'
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:cobertura -- --test-coverage-include=scripts/prueba-correo-resend.js --test-coverage-include=scripts/prueba-google-calendar.js
$env:VITE_IA_HABILITADA = 'false'
npm.cmd --prefix frontend test -- --maxWorkers=2
npm.cmd --prefix frontend run test:cobertura -- --maxWorkers=2 --testTimeout=15000
npm.cmd --prefix frontend run lint
$env:VITE_IA_HABILITADA = 'true'
npm.cmd --prefix frontend run build
git diff --check
```

El build de Vite con IA activa pasó. El lint frontend pasó con dos avisos de Fast Refresh existentes. El backend pasó la revisión de sintaxis y las pruebas HTTP. Lee los comandos y requisitos del [entorno de pruebas EA3](guia-ea3.md#pruebas-y-cobertura).

## Referencia histórica de EP2

Ejecución: 2 de noviembre de 2026. Estas cifras provienen del repositorio real,
no de una copia de auditoría.

339 pruebas frontend aprobadas en 22 archivos. Cobertura: **96,66 % statements,
90,52 % branches, 98,83 % functions y 97,53 % lines**.

## Reproducir

Desde `frontend/`: `npm.cmd test`, `npm.cmd run test:cobertura`,
`npm.cmd run build` y `npm.cmd run lint`. Los cuatro finalizaron con código 0.
Lint conserva dos warnings previos de Fast Refresh en AuthContext y
EtiquetaPostulacionPublica. No se observaron warnings de React en los tests.
El reporte HTML queda en
`frontend/coverage/index.html`; los totales y esta tabla se obtuvieron de
`frontend/coverage/coverage-summary.json`. Vitest ejecuta en orden aleatorio.

## Alcance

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

## Backend reproducible

`cd backend` y `npm.cmd test`: **57 pruebas aprobadas**. `servicioIa.test.js`
simula Gemini; `ep2.test.js` verifica JWT/roles, rechazo de crear admin, respuesta
201 sin token y las seis rutas IA condicionadas por flag con el 404 normal.
También comprueba que permanecen registradas entrevista y evaluaciones manuales.
`solicitud-campos.test.js` verifica los campos nuevos, permisos, fechas imposibles,
conversión horaria y preservación de fecha, resultado, mensaje y archivos al hacer PUT.
El test de registro simula persistencia. No se mide cobertura backend ni se
atribuyen resultados a scripts externos que no están en este repositorio.
Los tests conservan avisos de deprecación de `validateSync()` de Mongoose.

Comprobación histórica del 1 de noviembre (no repetida en este cierre):
`npm.cmd run dev` conectó a MongoDB y escuchó en 4000 fuera del
sandbox; el primer intento tuvo timeout DNS. Health 200 y consultas autenticadas
a informe IA/evaluación IA 404. Credenciales originales conservadas.

## Límites

Las pruebas frontend usan jsdom y axios simulado: no acreditan integración completa
con MongoDB, apariencia final ni una auditoría exhaustiva de accesibilidad.
No se realizaron pruebas de carga ni llamadas a Gemini real. Los caminos sin
cubrir pueden revisarse en el HTML; alcanzar cobertura no garantiza ausencia de errores.

La revisión básica de archivos versionables no detectó claves privadas ni tokens
reales; los `.env` reales están ignorados y el índice está vacío. Se detectó que
el JWT local conserva el valor de ejemplo de la plantilla histórica. Debe
reemplazarse por un secreto propio antes de usar datos reales o desplegar;
no se modificó durante este cierre para no invalidar las sesiones existentes.

## Cobertura por archivo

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
