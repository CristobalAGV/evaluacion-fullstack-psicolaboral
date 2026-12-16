# Informe técnico · EFT

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)  
**Versión:** 1.0 · 14 de diciembre de 2026  
**Autor:** Cristóbal (desarrollo individual)  
**Repositorio:** <https://github.com/CristobalAGV/evaluacion-fullstack-psicolaboral>  
**Aplicación:** <https://evaluacion-fullstack-psicolaboral.vercel.app> · API:
<https://evaluacion-fullstack-psicolaboral.onrender.com/api>

Este informe describe la versión final del MVP. El documento técnico de EA3
(`docs/documento-tecnico-ea3.md`) se conserva como referencia histórica: describe la agenda y los
correos en simulación, que en la versión final son integraciones reales.

---

## 1. Resumen

Aplicación web que centraliza las solicitudes y evaluaciones psicolaborales de AquaChile. Un
candidato postula sin cuenta en un portal público. El analista revisa la preselección, asigna al
evaluador y agenda la entrevista. El evaluador entrevista, guarda la transcripción autorizada y
redacta el informe con apoyo de IA, siempre bajo su revisión. La jefatura supervisa en modo de
solo consulta. Cada paso queda en una bitácora. Todos los datos son ficticios.

| Aspecto | Solución |
|---|---|
| Frontend | React 19, Vite 8, Bootstrap 5, React Router 7, axios |
| Backend | Node 24, Express 5 (monolito), API REST con JWT |
| Base de datos | MongoDB Atlas con Mongoose 9 (transacciones en replica set) |
| Documentación de la API | OpenAPI 3 con Swagger UI en `/api/docs` (69 operaciones) |
| Integraciones | Resend (correo), Google Calendar con Meet (agenda), Groq o Gemini (IA) |
| Acceso corporativo | Dominio `@aquachile.cl` y Microsoft Entra ID simulado (OIDC con PKCE) |
| Infraestructura | Vercel (frontend), Render (backend), MongoDB Atlas (datos) |
| Pruebas | node:test (291) y Vitest con Testing Library (528); 95 % y 98 % de líneas |

## 2. Arquitectura

```
NAVEGADOR · React (SPA) en Vercel
   páginas → servicios axios → api.js (agrega el token JWT)
        │
        │  HTTPS · REST · JSON y multipart
        ▼
API · Express en Render
   rutas → middleware (JWT, rol, límites) → controladores → servicios → modelos
        │
        ├──► MongoDB Atlas (Mongoose): datos y archivos privados
        ├──► Resend: correos
        ├──► Google Calendar: eventos con enlace de Meet
        └──► Groq o Gemini: borradores con IA
```

Es un **monolito en capas**: la API concentra autenticación, reglas de negocio, persistencia e
integraciones, y el frontend solo consume su contrato REST. La pauta pide un backend monolítico, y
este diseño simplifica el despliegue y las transacciones.

| Carpeta | Responsabilidad |
|---|---|
| `frontend/src/pages`, `components`, `layouts` | Pantallas, componentes y marcos público y privado |
| `frontend/src/services`, `context` | Llamadas a la API (axios) y sesión (`AuthContext`) |
| `frontend/src/config`, `utils` | Estados, permisos de interfaz, tutorial, fechas y PKCE |
| `backend/src/routes`, `middleware` | Contrato HTTP, JWT, roles, límites de intentos y subida de archivos |
| `backend/src/controllers`, `services` | Lógica de negocio e integraciones (Resend, Calendar, IA, bitácora) |
| `backend/src/models`, `utils` | Esquemas Mongoose, validación de archivos, preselección, dominio corporativo |
| `backend/plantillas` | Pautas de entrevista y plantillas de informe por familia de cargo |
| `backend/test`, `frontend/src/pruebas` | Pruebas automatizadas |
| `demo-aislada` | Demo local con datos ficticios e integraciones simuladas |
| `docs` | ERS, manual, informes, planes y evidencias |

## 3. Integración React–backend

- **Cliente HTTP** (`frontend/src/services/api.js`): instancia de axios con la base
  `VITE_API_URL`. Un interceptor agrega `Authorization: Bearer <token>` a las rutas privadas.
- **Sesión expirada:** otro interceptor detecta un 401 en una ruta privada, borra la sesión y
  redirige al login con un aviso. En las rutas públicas (login, Entra ID, postulación) un 401
  significa "credenciales incorrectas" y no cierra la sesión.
- **Estado de sesión** (`AuthContext`): guarda el token y el usuario, y expone `iniciarSesion`,
  `establecerSesion` (login local o Entra ID) y `cerrarSesion`.
- **Rutas:** `RutaProtegida` exige sesión y, cuando corresponde, un rol. El menú lateral muestra
  solo las secciones del rol (`layouts/enlaces.js`). La API vuelve a validar todo, así que ocultar
  un botón nunca reemplaza el control del servidor.
- **Errores:** los mensajes de la API (`{ mensaje }`) se muestran junto al formulario o como aviso
  (`role="alert"`).
- **Descargas:** los archivos se piden con el token y se descargan como `Blob`; el nombre viene en
  `Content-Disposition`, que CORS expone a propósito.

## 4. Modelo de datos

| Colección | Contenido principal | Relaciones |
|---|---|---|
| `Usuario` | nombre, correo único, contraseña (bcrypt), rol, activo | Responsable o analista de solicitudes |
| `FamiliaDeCargo` | nombre, competencias, pauta y plantilla de informe | Ofertas y solicitudes |
| `Oferta` | ficha del cargo, requisitos excluyentes y deseables, estado (borrador, publicada, cerrada, archivada), fecha límite, cierre (motivo, detalle, fecha, usuario) | Familia; solicitudes por postulación |
| `Candidato` | datos personales ficticios, identidad de postulación única | Solicitudes y archivos |
| `Solicitud` | estado, resultado, observaciones, responsable, preselección, agenda, CV, informe, transcripción y su autorización, evaluación IA | Candidato, oferta, familia, usuarios y archivos |
| `Archivo` | tipo (cv, informe, transcripción), nombre, MIME, tamaño, **contenido binario**, clave de carpeta | Candidato y solicitud |
| `Evaluacion` | evaluación humana: fecha, estado, resultado | Solicitud y evaluador |
| `Informe`, `RevisionIa` | informe psicolaboral y trazabilidad de la revisión humana del texto de IA | Solicitud |
| `Entrevista`, `EventoCalendario` | agenda de la entrevista, evento de Google, versión y estado | Solicitud |
| `NotificacionEmail` | tipo, destinatario, estado (simulada, pendiente, enviada, fallida), clave de idempotencia | Solicitud |
| `Bitacora` | fecha, usuario, rol, acción y detalle; índice por solicitud y fecha | Solicitud |

La postulación (candidato, solicitud, CV y bitácora) se guarda en una **transacción**: o se guarda
todo o nada. El mismo patrón se usa en la agenda y en el reemplazo de documentos.

## 5. API REST y Swagger/OpenAPI

- Prefijo `/api`, JSON y `multipart/form-data` para archivos. Códigos HTTP estándar: 200, 201,
  400, 401, 403, 404, 409, 410, 413 y 500, siempre con `{ mensaje }`.
- **Swagger UI** en `/api/docs` y la especificación en `/api/docs/openapi.json`
  (`backend/src/openapi.js`). Cada operación indica su rol, cuerpo, respuesta y errores.
- Una prueba (`test/openapi.test.js`) recorre todas las rutas de Express y **falla si alguna no
  está documentada** o si un código de error no tiene descripción.

| Grupo | Operaciones | Ejemplos |
|---|---|---|
| Autenticación | 6 | `POST /auth/login`, `GET /auth/perfil`, Entra ID simulado |
| Usuarios | 5 | `POST /auth/registro`, `GET /usuarios/gestion`, `PATCH /usuarios/:id/estado` |
| Ofertas | 10 | `GET /ofertas/publicas`, `POST /ofertas`, `PATCH /ofertas/:id/cierre` |
| Postulaciones | 2 | `POST /postulaciones` (multipart con CV) |
| Solicitudes | 8 | `GET /solicitudes`, `PATCH /solicitudes/:id/estado`, `GET /solicitudes/:id/bitacora`, `GET /dashboard` |
| Preselección | 3 | consultar, recalcular, autorizar continuidad |
| Archivos | 7 | carpeta, CV, informe de entrevista, transcripción, pauta, `GET /archivos/:id` |
| Agenda | 11 | `PATCH /solicitudes/:id/calendario` (programar o reprogramar), `DELETE` (cancelar) |
| Evaluaciones | 3 | listar, crear y editar la evaluación humana |
| IA | 11 | generar y revisar el informe, la evaluación orientativa y las preguntas |
| Operación | 3 | `GET /health`, Swagger |
| **Total** | **69** | |

## 6. Autenticación JWT y permisos

- **Login local:** correo y contraseña (bcrypt). Si está configurado `DOMINIO_CORPORATIVO`, el
  correo se valida antes de buscar la cuenta, para no revelar si existe.
- **Token:** JWT HS256 firmado con `JWT_SECRET`, con `{ id, rol, nombre }` y vencimiento
  `JWT_EXPIRES_IN` (1 día). El middleware `verificarToken` exige el algoritmo HS256 y un rol
  válido, y rechaza al instante una cuenta desactivada aunque su token siga vigente.
- **Roles:** `permitirRoles(...)` en cada ruta y, para las solicitudes, una regla adicional: el
  evaluador solo accede a las que tiene asignadas (`esEvaluadorResponsable`).

| Acción | Público | Analista | Evaluador | Jefatura | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Ver ofertas y postular | ✔ | | | | |
| Gestionar ofertas (crear, publicar, cerrar) | | ✔ | | | ✔ |
| Ver solicitudes y su bitácora | | ✔ | Asignadas | ✔ (consulta) | ✔ |
| Crear, editar, asignar y agendar solicitudes | | ✔ | | | ✔ |
| Descargar CV, pauta, informe y transcripción | | ✔ | Asignadas | ✘ | ✔ |
| Subir informe y transcripción | | ✔ | Asignadas | | ✔ |
| Generar y revisar con IA; registrar la evaluación | | | Asignadas | | ✔ |
| Dashboard | | ✔ | Propio | ✔ | ✔ |
| Administrar usuarios; eliminar solicitudes | | | | | ✔ |

## 7. Almacenamiento privado de archivos

- Los CV, los informes de entrevista y las transcripciones se guardan **dentro de MongoDB**
  (colección `archivos`, campo binario), no en el disco de Render (que se borra en cada despliegue)
  ni en una URL pública.
- Cada candidato tiene una **carpeta privada** (clave `postulantes/<nombre>-<id del candidato>/<tipo>/<solicitud>/...`)
  que reúne sus documentos.
- **Validación al subir:** extensión permitida, tipo MIME, **firma de bytes** del contenido (PDF,
  DOC, DOCX) o UTF-8 válido sin bytes nulos (TXT), y un máximo de 5 MB con un solo archivo por
  petición.
- **Descarga:** exige JWT, rol y permiso sobre la solicitud; responde con
  `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
- **Transcripción:** solo se acepta si se declara la autorización del candidato (medio, fecha y
  usuario) y se puede eliminar si la retira. La jefatura no accede.
- Al reemplazar un documento se borra el anterior, y al eliminar una solicitud se borran los
  archivos propios de esa solicitud, su bitácora y sus notificaciones.

## 8. Notificaciones con Resend

| Evento | Destinatario |
|---|---|
| Postulación recibida | Postulante (confirmación) y analistas (nueva postulación) |
| Evaluador asignado | Evaluador |
| Cambio de etapa (avance, rechazo, cierre) | Postulante |
| Entrevista programada, reprogramada o cancelada | Evaluador |

- **Envío real** con `MAIL_MODE=resend` y `MAIL_ENABLE_REAL_SEND=true`. Con cualquier otro valor,
  el correo se registra como simulado.
- **Destinatarios controlados:** solo se entrega a `MAIL_TEST_RECIPIENT`. Con
  `MAIL_TEST_REDIRECT`, los correos para otras direcciones (por ejemplo, los `@aquachile.cl`
  ficticios) se redirigen a esa bandeja indicando el destinatario original. Así ningún correo
  ficticio llega a una persona real.
- Cada envío queda en `NotificacionEmail` con su estado y una **clave de idempotencia**, para no
  repetir el mismo aviso.
- El correo se envía **después de guardar** los datos: si Resend falla, la operación principal no
  se pierde y el error queda registrado.
- Los correos solo llevan lo necesario (nombre, cargo, etapa u horario). **Nunca adjuntan el CV**.

## 9. Google Calendar y Meet

- Con `GOOGLE_CALENDAR_MODE=google`, programar una entrevista crea un **evento real** en el
  calendario de la cuenta de demostración, con **enlace de Google Meet** (`conferenceData`) e
  invitaciones (`sendUpdates=all`).
- **Autenticación:** OAuth de Google con un refresh token de la cuenta de demostración
  (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`). El token se obtiene una vez
  con `npm run calendar:token`; el de la demostración vence cerca del 20-12-2026.
- **Invitados controlados:** solo se invita a `CALENDAR_INVITADOS_PERMITIDOS`; el resto se omite y
  se informa en la respuesta.
- **Reprogramar** actualiza el mismo evento (se conserva su identificador) y **cancelar** lo
  elimina avisando a los invitados. La hora usa `America/Santiago`.
- Las solicitudes finalizadas no permiten cambiar la agenda. Cada cambio queda en la bitácora y
  genera el aviso por correo correspondiente.

## 10. Inteligencia artificial

- **Proveedor:** Groq (`openai/gpt-oss-20b`) o Gemini, elegido con `IA_PROVEEDOR`; sin cambio
  automático entre ellos. `IA_HABILITADA=true` activa las rutas. Las claves viven solo en el
  backend.
- **Usos:** borrador del informe psicolaboral (a partir de los apuntes del evaluador y las secciones
  de la plantilla de la familia), evaluación orientativa y preguntas de entrevista.
- **Revisión humana obligatoria:** el texto generado es un borrador. El evaluador lo edita y lo
  guarda como revisado, y queda la trazabilidad (`RevisionIa`). La IA **no puede** cambiar la
  preselección, el estado ni el resultado.
- **Criterios y sesgos:** el modelo puede reproducir sesgos del lenguaje o inventar datos. Por eso
  se usan solo datos ficticios, el evaluador revisa cada sección y la decisión es siempre humana.
  La **preselección no usa IA**: compara de forma determinística los antecedentes declarados con
  los criterios configurados en la oferta.
- **Límites:** tiempo máximo por solicitud (respuesta 504 si se excede), reintentos acotados y
  límite de tokens de salida.

## 11. Acceso corporativo

- **Dominio corporativo:** con `DOMINIO_CORPORATIVO=aquachile.cl`, solo esos correos se registran
  e inician sesión como usuarios internos. `CUENTAS_PRUEBA_INTERNAS` autoriza las cuentas de
  demostración, porque no hay permiso para usar cuentas reales de AquaChile.
- **Microsoft Entra ID simulado** (`ENTRA_MODO=simulado`): flujo OpenID Connect con código de
  autorización y PKCE S256, servido por el propio backend. Usa un código de un solo uso válido por 2
  minutos, verifica el `state` y aplica las mismas reglas que el login. La pantalla del proveedor
  advierte que es una simulación. La integración real se describe en `docs/migracion-entra-id.md`.

## 12. Infraestructura y despliegue

| Servicio | Configuración |
|---|---|
| Vercel (frontend) | Raíz `frontend`, preset Vite, salida `dist`, reescritura de todas las rutas a `index.html` (SPA). Despliegue automático desde `main`. |
| Render (backend) | Raíz `backend`, Node 24, `npm ci` y `npm start`. Despliegue automático desde `main`. `trust proxy` activo para que el límite de intentos vea la IP real. |
| MongoDB Atlas | Replica set (necesario para las transacciones), acceso por usuario y lista de IP. |

**Variables de entorno del backend** (nombres en `backend/.env.example`; los valores nunca se
versionan):

| Grupo | Variables |
|---|---|
| Base | `PORT`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN` |
| Correo | `MAIL_MODE`, `MAIL_ENABLE_REAL_SEND`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TEST_RECIPIENT`, `MAIL_TEST_REDIRECT` |
| Agenda | `GOOGLE_CALENDAR_MODE`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID`, `CALENDAR_INVITADOS_PERMITIDOS` |
| IA | `IA_HABILITADA`, `IA_PROVEEDOR`, `GROQ_API_KEY`, `GROQ_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL` y ajustes de reintentos |
| Acceso | `DOMINIO_CORPORATIVO`, `CUENTAS_PRUEBA_INTERNAS`, `ENTRA_MODO` |
| Datos de prueba | `SEED_PASSWORD` (solo para `npm run seed-usuarios`) |

**Frontend:** `VITE_API_URL` (con sufijo `/api`) y `VITE_IA_HABILITADA`, que se fijan al compilar.

**Ejecución local:** `npm install` y `npm run dev` en cada carpeta, con MongoDB en replica set. La
demo aislada (`node demo-aislada/iniciar-demo.mjs`) levanta todo con datos ficticios y sin red
externa. El README tiene el detalle.

## 13. Seguridad

| Medida | Dónde |
|---|---|
| Contraseñas con bcrypt; nunca se devuelven en la API | Modelo `Usuario` |
| JWT HS256 con vencimiento; revisión de cuenta activa en cada petición | `middleware/auth.js` |
| Permisos por rol y por asignación en cada ruta | `routes/*`, `puedeConsultarSolicitud` |
| CORS limitado a los orígenes de `CORS_ORIGIN` | `app.js` |
| Límite de intentos en la postulación pública (5 por hora, 20 intentos cada 15 min) y en las consultas públicas | `postulacionRoutes.js` |
| Campo trampa contra bots en el formulario público | `Postular.jsx` |
| Validación de archivos por firma de bytes y tamaño | `utils/validarArchivo.js`, `middleware/upload.js` |
| Archivos privados con `no-store` y `nosniff` | `archivoController.js` |
| Correos e invitaciones solo a destinatarios autorizados | `notificacionesEmail.js`, agenda de Google |
| Secretos solo en variables de entorno; `.env` fuera de Git | `.gitignore`, `.env.example` |
| Dependencias auditadas y parchadas | `docs/plan-mantenimiento.md` |

**Riesgos conocidos:** el JWT se guarda en `localStorage` (expuesto ante un XSS; React escapa el
contenido y la sesión dura un día; se propone migrar a una cookie `HttpOnly`) y el login no tiene
límite de intentos propio.

## 14. Manejo de fallos y resguardo

- Los envíos externos (correo, agenda) ocurren después de guardar y sus errores quedan registrados
  sin detener el proceso. Si la IA falla, el evaluador redacta sin ella.
- Errores de la API con mensajes claros: JSON inválido (400), archivo demasiado grande (413), ruta
  inexistente (404) y error interno genérico (500) sin detalles internos.
- **Respaldo:** `mongodump` semanal (incluye los archivos, porque están en la base), guardado fuera
  del repositorio, con prueba mensual de restauración. RPO de 7 días y RTO de 2 horas.
- El detalle está en `docs/plan-mantenimiento.md` (tareas periódicas, parches según la severidad,
  respaldo y una tabla de fallos con su respuesta).

## 15. Pruebas

| Capa | Herramientas | Resultado | Cobertura de líneas |
|---|---|---|---|
| Backend | node:test, Express real, MongoDB en memoria (replica set), proveedores simulados | 291/291 | 95,2 % |
| Frontend | Vitest, React Testing Library, user-event, jsdom | 528/528 | 98,1 % |

Comandos: `npm run test:cobertura` en `backend` y en `frontend` (falla si la cobertura baja del
85 %). El detalle está en el informe de pruebas (`docs/informe-pruebas-eft.md`).

## 16. Mejoras desde EA3

Las observaciones de EA3 (logo, aplicación web, colores del Panel, pruebas que fallaban) y las
funciones agregadas para la EFT (jefatura, Resend y Calendar reales, dominio corporativo,
usuarios, bitácora, cierre de ofertas, transcripción, Entra ID simulado y tutorial) están en
`docs/registro-correcciones.md`, con el commit de cada cambio.

## 17. Limitaciones del prototipo

- Datos ficticios. No se usan sistemas, cuentas ni información interna de AquaChile.
- Entra ID está simulado; la integración real requiere que TI de AquaChile registre la aplicación.
- Los correos y las invitaciones solo llegan a cuentas de prueba autorizadas. Sin un dominio
  verificado en Resend, el remitente es el de pruebas de Resend.
- El plan gratuito de Render suspende el backend tras un tiempo sin uso; la primera visita tarda
  cerca de un minuto.
- El refresh token de Google de la demostración vence y se debe renovar.
- Sin integración continua automática: las verificaciones se ejecutan antes de cada push (mejora
  prevista en el plan de mantenimiento).
