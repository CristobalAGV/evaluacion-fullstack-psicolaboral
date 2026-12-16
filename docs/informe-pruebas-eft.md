# Informe de pruebas · EFT

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)  
**Versión:** 1.0 · 14 de diciembre de 2026  
**Autor:** Cristóbal (desarrollo individual)  
**Ejecución medida:** 14-12-2026 (backend repetido el 15-12-2026, tras la corrección de la agenda), Windows 11, Node 24, rama `main`

Este informe reemplaza las cifras de EA3. El informe anterior (`docs/cobertura-testing.md`) se
conserva como referencia histórica de EP2 y EA3.

---

## 1. Resultado

| Capa | Herramientas | Pruebas | Líneas | Ramas | Funciones | Sentencias |
|---|---|---|---|---|---|---|
| Backend | node:test, Express real, MongoDB en memoria (replica set), proveedores simulados | **291/291** en 21 archivos | **95,17 %** | 86,79 % | 95,34 % | — |
| Frontend | Vitest 5, React Testing Library, user-event, jsdom | **528/528** en 36 archivos | **98,11 %** (1617/1648) | 91,47 % | 97,53 % | 96,79 % |

- Las dos capas superan el **85 % de líneas exigido por separado**. Los comandos de cobertura
  fallan por sí solos si alguna capa baja de ese umbral (`--test-coverage-lines=85` en el backend
  y `thresholds: { lines: 85 }` en `frontend/vite.config.js`).
- Ninguna prueba falla. El frontend corre en orden aleatorio (Vitest muestra la semilla) y sin
  avisos de React en la consola.
- `npm run lint` en el frontend termina sin errores, con dos avisos de *Fast Refresh*
  (`AuthContext.jsx` y `EtiquetaPostulacionPublica.jsx`) que vienen de EP2 y no afectan el
  funcionamiento. `npm run build` compila 163 módulos.
- Node no informa porcentaje de sentencias; por eso esa celda del backend queda vacía.

**Evidencia** (en `docs/evidencias/pruebas-2026-12-14/`):

- `backend-cobertura.txt`: salida completa de `npm run test:cobertura` en el backend, con la tabla
  por archivo.
- `frontend-cobertura.txt`: salida completa de Vitest; su tabla lista los archivos que no llegan al 100 % en alguna métrica, con las líneas sin cubrir.
- `frontend-cobertura-html.png`: resumen del reporte HTML del frontend.

En los archivos de evidencia se reemplazó la ruta local del equipo por `<repo>`.

![Reporte HTML de cobertura del frontend](evidencias/pruebas-2026-12-14/frontend-cobertura-html.png)

## 2. Cómo reproducirlo

Requisitos: Node 24 y las dependencias instaladas (`npm ci` en `backend` y en `frontend`). Las
pruebas **no usan internet ni credenciales**: MongoDB se levanta en memoria y Resend, Google
Calendar y la IA se reemplazan por dobles de prueba.

```bash
# Backend
cd backend
npm test                  # pruebas
npm run test:cobertura    # pruebas + cobertura de líneas (umbral 85 %)

# Frontend
cd frontend
npm test                  # pruebas
npm run test:cobertura    # pruebas + cobertura (HTML en frontend/coverage/index.html)
npm run lint
npm run build
```

- `npm test` en el backend carga `scripts/entorno-pruebas.mjs`, que fija `NODE_ENV=test`.
- `mongodb-memory-server` descarga el binario de MongoDB la primera vez. Sin conexión, se puede
  indicar un binario local con `MONGOMS_SYSTEM_BINARY`.
- El backend demora cerca de 25 segundos y el frontend cerca de 45.

## 3. Estrategia

| Nivel | Qué se prueba | Cómo |
|---|---|---|
| Unitario (backend) | Preselección, fechas en `America/Santiago`, validación de archivos, servicios de IA, transportes HTTP | Funciones aisladas, sin red |
| Integración (backend) | Rutas completas: JWT, roles, transacciones, archivos, correo, agenda, bitácora | Express real por HTTP contra MongoDB en memoria con replica set |
| Contrato | Cada ruta de Express está documentada en OpenAPI | `openapi.test.js` compara las rutas reales con `openapi.js` |
| Componentes e interfaz (frontend) | Formularios, validaciones, permisos visibles por rol, accesibilidad, mensajes de error | React Testing Library con `user-event`; axios simulado |
| Servicios (frontend) | URL, método, cuerpo y manejo de errores de cada llamada | axios simulado |

**Por qué dobles de prueba para Resend, Google e IA:** las pruebas deben repetirse sin costo, sin
claves y sin enviar correos o invitaciones reales. Un *preload* del backend bloquea `fetch`, HTTPS
y DNS durante las pruebas de IA (`bloqueo-red-ia.test.js`), así que ninguna prueba puede llamar
a un servicio externo por accidente. Las integraciones reales se verifican aparte (sección 6).

## 4. Casos funcionales que pide la pauta

| Requisito (pauta EFT, punto 12) | Pruebas que lo cubren |
|---|---|
| **Creación de carpetas** | `ea3.test.js`: "flujo integrado de dos ofertas reutiliza candidato y mantiene separados los CV privados", "un fallo al persistir el CV revierte el alta y permite reintentar", "reemplaza únicamente el CV de la solicitud y valida PDF, permisos y archivos previos", "transcripción de la entrevista: exige autorización, valida formato, restringe acceso y queda en la bitácora". Frontend: `postular.spec.jsx`, `transcripcion.spec.jsx`, `archivo-descargable.spec.jsx`. |
| **Control de acceso** | `ea3.test.js`: "login emite JWT verificable y las rutas exigen rol y sesión", "jefatura consulta el avance de todas las solicitudes, pero no modifica ni abre documentos privados", "dominio corporativo: solo @aquachile.cl o cuentas de prueba autorizadas acceden y se registran", "administración de cuentas…", "Entra ID simulado: flujo OIDC con PKCE…", "CORS habilita solo orígenes configurados…". `ep2.test.js` (registro solo para admin). Frontend: `autenticacion.spec.jsx`, `api-interceptores.spec.jsx`, `entra.spec.jsx`, `layouts.spec.jsx`, `usuarios.spec.jsx`. |
| **Envíos mediante Resend** | `ea3.test.js`: "Resend real: confirmación, aviso al analista, asignación, avance, rechazo y entrevista con registro de resultados", "simulación registra postulación y cambios de responsable sin duplicados…", "fallo del registro no revierte la postulación y fallo de proveedor simulado se sanitiza". `prueba-correo-resend.test.js`: errores 401, 403, 429 y 500 de Resend, timeout, idempotencia y destinatario autorizado. |
| **Agendamiento Calendar/Meet** | `agenda-google.test.js`: "programa, reprograma, consulta y cancela un evento real con Meet e invitaciones", "solo invita correos autorizados e informa a quién omitió", "si Google falla, la programación se conserva con error y se puede reintentar sin duplicar", "cambiar de evaluador con la entrevista agendada traspasa el evento y avisa al nuevo evaluador". `google-calendar.test.js` (horario de verano e invierno en Santiago), `oauth-calendario.test.js`, `prueba-google-calendar.test.js`. Frontend: `agenda-google.spec.jsx`. |
| **Cambios de estado** | `solicitud-campos.test.js` (30 pruebas: transiciones Pendiente → En proceso → Finalizada, resultado final, permisos), `ea3.test.js`: "bitácora: registra postulación, asignación, estado, agenda, archivos, evaluaciones y resultado con autor y fecha", "cierre de oferta con motivo y fecha…". Frontend: `panel.spec.jsx` (Kanban), `solicitud-detalle.spec.jsx`, `bitacora.spec.jsx`, `cierre-oferta.spec.jsx`. |
| **Pruebas de componentes e interfaz React** | Los 36 archivos de `frontend/src/pruebas` (detalle en la sección 5). |

En el backend, "real" en el nombre de una prueba significa que se ejercita el **modo** real
(`MAIL_MODE=resend`, `GOOGLE_CALENDAR_MODE=google`) contra un servidor simulado que responde como
Resend o Google. Se comprueba qué se envía y cómo se registra la respuesta, sin salir a internet.

## 5. Detalle por archivo

### Backend (291 pruebas)

| Archivo | Pruebas | Qué cubre |
|---|---:|---|
| `ea3.test.js` | 25 | Integración completa por HTTP: ofertas, postulación, carpetas, roles, jefatura, dashboard, Resend, agenda, dominio, usuarios, bitácora, cierre, transcripción, Entra ID |
| `solicitud-campos.test.js` | 30 | Esquema de solicitud, fechas, mensaje adicional, estados y resultado final |
| `servicioIa.test.js` | 54 | Servicio de IA: reintentos, modelo de respaldo, formato de respuesta |
| `groq.test.js` | 50 | Proveedor Groq: selección exclusiva, esquema JSON, filtrado de preguntas |
| `informe-completo.test.js` | 22 | Generación del informe psicolaboral por secciones |
| `revisionIa.test.js` | 22 | Trazabilidad de la revisión humana del texto de IA |
| `diagnostico-transporte-groq.test.js` | 22 | Errores del transporte HTTP de Groq |
| `transporte-loopback.test.js` | 14 | Transporte HTTP contra un servidor local: cuerpo, límites y compresión |
| `preseleccion.test.js` | 7 | Preselección determinística: excluyentes, deseables, datos faltantes |
| `transporte-gemini-controlado.test.js` | 7 | Transporte de Gemini con respuestas controladas |
| `agenda-google.test.js` | 6 | Agenda con Google Calendar y Meet: crear, reprogramar, cancelar, invitados, fallos, cambio de evaluador |
| `prueba-correo-resend.test.js` | 5 | Script de envío de prueba de Resend y sus errores |
| `prueba-google-calendar.test.js` | 5 | Script de evento de prueba de Calendar y sus errores |
| `transporte-groq-controlado.test.js` | 5 | Transporte de Groq con respuestas controladas |
| `oauth-calendario.test.js` | 4 | OAuth de Calendar: `state`, PKCE, renovación y desconexión |
| `ep2.test.js` | 3 | Registro solo por admin; rutas de IA según la variable `IA_HABILITADA` |
| `google-calendar.test.js` | 3 | Zona horaria de Santiago y adaptador REST de Calendar |
| `limiteGeneracionIa.test.js` | 3 | Corte de la IA a los 140 segundos con respuesta 504 |
| `preguntasVerificacion.test.js` | 2 | Preguntas de verificación de antecedentes |
| `openapi.test.js` | 1 | Toda ruta de Express está documentada en OpenAPI |
| `bloqueo-red-ia.test.js` | 1 | Las pruebas no pueden salir a internet |

### Frontend (528 pruebas)

| Archivo | Pruebas | Qué cubre |
|---|---:|---|
| `solicitud-detalle.spec.jsx` | 54 | Detalle de la solicitud: estados, archivos, evaluación, permisos por rol |
| `campos-solicitud.spec.jsx` | 42 | Campos de la solicitud: fechas, resultado, mensaje adicional |
| `informe-psicolaboral.spec.jsx` | 28 | Informe con IA: generar, editar, guardar revisado |
| `navegacion-contextual.spec.jsx` | 26 | Navegación entre pantallas y regreso sin perder datos |
| `solicitud-detalle-marcado.spec.jsx` | 24 | Estructura del detalle, estados de carga y error |
| `layouts.spec.jsx` | 22 | Marcos público y privado, menú por rol |
| `panel-filtros.spec.jsx` | 22 | Filtros del Panel |
| `postular.spec.jsx` | 21 | Formulario de postulación: validaciones, CV, campo trampa |
| `registro-dashboard.spec.jsx` | 21 | Registro de usuarios y dashboard (incluida la jefatura) |
| `postular-preseleccion.spec.jsx` | 19 | Antecedentes para la preselección |
| `servicios.spec.jsx` | 19 | Servicios de la API |
| `panel.spec.jsx` | 18 | Tablero Kanban y cambios de estado |
| `solicitud-formulario.spec.jsx` | 18 | Formulario de solicitud |
| `evaluacion-ia.spec.jsx` | 16 | Evaluación orientativa con IA |
| `revision-humana-ia.spec.jsx` | 16 | Revisión humana del texto generado |
| `autenticacion.spec.jsx` | 14 | Login, sesión y rutas protegidas |
| `formulario-protegido.spec.jsx` | 14 | Aviso al salir o recargar con cambios sin guardar |
| `api-interceptores.spec.jsx` | 13 | Token en cada petición; sesión expirada; rutas públicas |
| `evaluacion-ia-marcado.spec.jsx` | 13 | Estructura de la evaluación con IA |
| `ea3.spec.jsx` | 11 | Portal público: búsqueda, filtros, detalle y postulación; gestión de ofertas |
| `ep2.spec.jsx` | 12 | Regresiones de EP2: registro interno, IA desactivada, foco del modal |
| `campo-password.spec.jsx` | 11 | Mostrar y ocultar la contraseña |
| `origen-groq.spec.jsx` | 9 | Origen del texto de IA mostrado al usuario |
| `entra.spec.jsx` | 8 | Acceso con Entra ID simulado y PKCE |
| `filtros-panel.spec.jsx` | 7 | Lógica de filtros |
| `agenda-google.spec.jsx` | 6 | Agenda: programar, reprogramar, cancelar, estado de Google |
| `componentes-simples.spec.jsx` | 6 | Etiqueta de origen y selector de CV |
| `integracion-ia-local.spec.jsx` | 6 | Tiempo máximo, cancelación y mensajes de error de la IA |
| `cierre-oferta.spec.jsx` | 5 | Cierre de ofertas con motivo |
| `transcripcion.spec.jsx` | 5 | Transcripción con autorización |
| `archivo-descargable.spec.jsx` | 4 | Descarga de archivos privados |
| `bitacora.spec.jsx` | 4 | Bitácora de la solicitud |
| `fechas.spec.jsx` | 4 | Fechas en hora de Chile |
| `tutorial.spec.jsx` | 4 | Tutorial guiado por rol |
| `usuarios.spec.jsx` | 4 | Administración de usuarios |
| `modulos.spec.jsx` | 2 | Todos los componentes, páginas y servicios se pueden importar |

### Archivos con menor cobertura de líneas

| Capa | Archivo | Líneas | Motivo |
|---|---|---:|---|
| Backend | `utils/extraerTextoArchivo.js` | 70,9 % | Lectores de PDF y DOC y sus mensajes de error (archivo dañado, PDF escaneado sin texto); las pruebas de IA le pasan texto ya extraído |
| Backend | `controllers/familiaController.js` | 80,0 % | Respuesta 500 si MongoDB falla al listar las familias |
| Backend | `controllers/evaluacionController.js` | 86,6 % | Respuestas de error al registrar o editar la evaluación humana (400, 403, 404 y 409) |
| Frontend | `components/PreseleccionDetalle.jsx` | 90,2 % | Error al consultar la trazabilidad y el botón Cancelar del formulario de corrección |
| Frontend | `hooks/useValidacionFormulario.js` | 90,5 % | Mensajes de validación para correo mal escrito y largo mínimo |

## 6. Evidencia de notificaciones y agendamiento

**Automatizada (repetible):** las pruebas de la sección 4 comprueban, con Resend y Google
simulados, que:

- cada evento genera el correo correcto para el destinatario correcto y queda registrado en
  `NotificacionEmail` con su estado;
- un correo a un destinatario no autorizado no se envía (o se redirige a la bandeja de prueba);
- si Resend responde con error, la postulación o el cambio de estado se guardan igual y el
  correo queda como `fallida`;
- programar crea un evento con Meet, reprogramar actualiza el mismo evento y cancelar lo elimina;
- si Google falla, la fecha se conserva, el evento queda con error y se puede reintentar sin
  duplicarlo.

**Real (en producción):** con `MAIL_MODE=resend` y `GOOGLE_CALENDAR_MODE=google`, la versión
desplegada envía correos reales a la bandeja de prueba autorizada y crea eventos reales con enlace
de Meet. Esta evidencia se muestra **en el video de la EFT** (bloques 3, 4 y 5 del guion): la
bandeja con los correos de confirmación, asignación y entrevista, el evento en Google Calendar con
su enlace de Meet, y el panel "Notificaciones por correo" del detalle de la solicitud con el estado
`enviada`. No se agregan capturas de las bandejas al repositorio porque muestran correos personales.

**Prueba de humo en producción (14-12-2026, solo lectura):**

| Petición | Esperado | Resultado |
|---|---|---|
| `GET /api/health` | 200 | 200 |
| `GET /api/ofertas/publicas` | 200 | 200 |
| `GET /api/auth/entra` | 200 (modo simulado) | 200 |
| `GET /api/docs/openapi.json` | 200 con 69 operaciones | 200, 69 operaciones |
| `GET /api/solicitudes` sin token | 401 | 401 |
| `GET /api/solicitudes` con token inválido | 401 | 401 |
| `POST /api/auth/login` vacío | 400 | 400 |
| `GET /api/ruta-inexistente` | 404 | 404 |
| Frontend `/` y `/ofertas` (ruta de la SPA) | 200 | 200 y 200 |

## 7. Cambios en las pruebas desde EA3

| Aspecto | EA3 (30-11-2026) | EFT (14-12-2026) |
|---|---|---|
| Pruebas backend | 229 | 291 |
| Pruebas frontend | 444 | 528 |
| Líneas backend | 94,46 % | 95,17 % |
| Líneas frontend | 96,63 % | 98,11 % |

- **Observación de EA3 "pasan las pruebas pero fallan 3":** se corrigieron las causas y hoy no
  falla ninguna. El detalle está en `docs/registro-correcciones.md`.
- **Pruebas nuevas:** jefatura, Resend y Calendar en modo real, dominio corporativo,
  administración de usuarios, bitácora, cierre de ofertas, transcripción, Entra ID simulado y
  tutorial guiado.
- **Limpieza de este cierre:** se eliminaron cuatro componentes de interfaz que nadie usaba
  (`EncabezadoPagina`, `EstadoCarga`, `EstadoVacio`, `TituloSeccion`), que figuraban con 0 % de
  cobertura. También se corrigió una prueba del dashboard que usaba `vi.waitFor` en vez del
  `waitFor` de Testing Library, lo que dejaba un aviso `act(...)` en la consola.
- **Error encontrado en el ensayo del video (15-12-2026):** al cambiar de evaluador con una
  entrevista ya agendada, el evento de Google Calendar seguía invitando al evaluador anterior y
  la agenda mostraba "Programada" y "Sin registro". Ahora el evento pasa al nuevo evaluador
  (mismo evento, nueva invitación), este recibe el correo de la entrevista y queda en la
  bitácora. La prueba nueva de `agenda-google.test.js` falla sin la corrección.

## 8. Límites de las pruebas

- Las pruebas del frontend usan jsdom y axios simulado: verifican comportamiento y accesibilidad
  básica, no la apariencia final en cada navegador.
- No hay pruebas de extremo a extremo automatizadas con un navegador real ni pruebas de carga. El
  flujo completo se probó a mano en la demo aislada y en producción.
- Las integraciones reales (Resend, Google y la IA) dependen de servicios externos y de claves, por
  eso no forman parte de las suites automáticas.
- Cubrir el 85 % de las líneas no garantiza la ausencia de errores; las pruebas se concentran en
  reglas de negocio, permisos y fallos esperados.
- No hay integración continua: las suites se ejecutan antes de cada push (mejora prevista en
  `docs/plan-mantenimiento.md`).
