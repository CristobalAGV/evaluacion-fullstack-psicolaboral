# AquaChile EA3 · Documento técnico

**DSY1104 · Desarrollo Fullstack II · Evaluación Parcial N.º 3**

Referencia funcional auditada · `0406588`.

## Arquitectura y repositorio

React, Vite y Bootstrap forman la SPA. Axios consume una API REST de Express con Node.js. Mongoose conecta la API con MongoDB Atlas. El backend valida permisos, organiza el expediente privado y ejecuta las integraciones externas. Vercel publica el frontend y Render ejecuta el backend.

```mermaid
flowchart LR
  web["React · Vercel"] -->|"HTTPS · REST · JWT"| api["Express · Render"]
  api -->|"Mongoose"| db[("MongoDB Atlas")]
  api -->|"IA a solicitud del profesional"| ia["Gemini"]
  api -->|"Agenda y avisos simulados"| db
```

| Carpeta | Responsabilidad |
|---|---|
| `frontend/src/pages`, `components`, `services` | Portal público, panel, formularios, navegación y llamadas autenticadas. |
| `backend/src/routes`, `controllers`, `middleware` | Contrato HTTP, flujo de negocio, JWT y validaciones. |
| `backend/src/models`, `services`, `utils` | Persistencia, reglas, transacciones y adaptadores. |
| `backend/plantillas`, `backend/scripts` | Pautas por familia y herramientas aisladas de demo o pruebas técnicas. |
| `backend/test`, `frontend/src/pruebas`, `docs` | Pruebas, documentación y capturas académicas. |

## Modelo de datos

| Entidad | Relaciones y contenido |
|---|---|
| `Usuario` | Correo único, contraseña con bcrypt y rol. Una solicitud puede referenciar un evaluador y un analista. |
| `FamiliaDeCargo`, `Oferta` | La oferta referencia una familia y registra ficha, requisitos estructurados y estado de publicación. |
| `Candidato`, `Solicitud` | La postulación vinculada a oferta se representa en la solicitud, que referencia candidato, oferta y CV. La ficha admite también solicitudes manuales. |
| `Archivo` | Metadatos y binario privado en MongoDB, con referencias de candidato o solicitud según el flujo. |
| `Evaluacion`, `Informe` | La evaluación humana y el informe narrativo referencian la solicitud. La evaluación IA se guarda en `Solicitud.evaluacionIa`. El Word de entrevista es un archivo independiente. |
| `EventoCalendario` | Subdocumento de solicitud con identificador estable, horario, estado, versión y trazabilidad. |
| `NotificacionEmail` | Registro por solicitud y tipo de aviso. Su clave única de idempotencia evita duplicados. |

## API, reglas y validaciones

El contrato y los esquemas están en [Swagger UI local](http://localhost:4000/api/docs) y [OpenAPI en el repositorio](../backend/src/openapi.js). El prefijo es `/api`. La [captura de Swagger](capturas/ea3-final/14-swagger-local.png) se obtuvo sin exponer un token.

| Recurso | Operaciones principales |
|---|---|
| Autenticación | `POST /auth/login`, `GET /auth/perfil`, `POST /auth/registro` solo admin para altas permitidas. |
| Ofertas y postulación | `GET /ofertas/publicas` y detalle públicos. `POST /postulaciones` multipart. Gestión privada en `/ofertas`, cambio de publicación y archivo. |
| Solicitudes | Alta, listado, detalle, edición y eliminación con autorización. `PATCH /solicitudes/:id/estado` gestiona el estado y resultado. |
| Expediente y evaluaciones | Agenda, pauta, Word, preselección, evaluaciones e informes bajo `/solicitudes/:id`. `GET /archivos/:id` descarga previa autorización. `PUT /evaluaciones/:id` edita la evaluación humana autorizada. |
| Operación | `GET /health`, `GET /docs/openapi.json`, `GET /dashboard` autenticado. |

JWT Bearer con expiración y validación de rol. El evaluador tiene acceso a sus solicitudes asignadas. Los formularios públicos validan entradas, limitan intentos y aceptan CV PDF, DOC o DOCX de hasta 5 MB. Las descargas verifican autorización sobre el expediente. Las referencias antiguas en disco pueden perder disponibilidad en un despliegue con disco efímero.

La postulación por oferta usa transacciones para vincular candidato, solicitud y CV. La preselección compara los antecedentes declarados con los requisitos configurados y guarda clasificación, coincidencia y criterios. Analista o admin puede autorizar continuidad con motivo. La decisión final y el resultado se registran manualmente.

## Evaluación asistida y agenda

Gemini se usa desde el backend por acción explícita. Las preguntas de verificación se apoyan en requisitos de preselección y pueden complementarse con preguntas generales. El informe usa apuntes y la evaluación orientativa puede analizar texto extraído del CV y del informe Word. En la demostración se usan documentos ficticios. El profesional revisa el resultado antes del guardado. La IA carece de permisos para cambiar preselección, estado o decisión final.

```mermaid
flowchart LR
  o["Oferta publicada"] --> p["Postulación y CV privado"]
  p --> s["Solicitud y preselección"]
  s --> r["Asignación y revisión humana"]
  r --> a["Agenda con confirmación"]
  r --> e["Entrevista y evaluación"]
  e --> f["Resultado humano"]
```

Para una solicitud activa, `PATCH` y `DELETE /solicitudes/:id/calendario` exigen `confirmarEntrevista: true`. El horario usa `America/Santiago`. Programación, evento y aviso simulado comparten una transacción cuando corresponde. La reprogramación mantiene el identificador y la cancelación conserva el registro. El formulario general no modifica la fecha y las solicitudes finalizadas solo permiten consultar la agenda.

La agenda y los avisos normales **simulan Calendar y Resend**. Los adaptadores y scripts de prueba controlada son independientes del flujo habitual. Las rutas de OAuth y prueba de Calendar se bloquean en producción. Gemini sí puede contactar al proveedor cuando se configura, aunque las suites lo simulan.

## Configuración, despliegue y operación

| Entorno | Variables |
|---|---|
| API esencial | `MONGO_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `NODE_ENV`. `JWT_EXPIRES_IN` es opcional y Render asigna `PORT`. |
| IA | `IA_HABILITADA`, `GEMINI_API_KEY`, `GEMINI_MODEL` y ajustes opcionales de respaldo y reintentos. |
| Web | `VITE_API_URL` con sufijo `/api` y `VITE_IA_HABILITADA` al compilar. |
| Simulación | `MAIL_MODE=simulation`, `CALENDAR_MODE=simulation`, `MAIL_ENABLE_REAL_SEND=false`, `CALENDAR_ENABLE_REAL_EVENTS=false`, `CALENDAR_TEST_REAL_SEND=false`, `GOOGLE_CALENDAR_OAUTH_LOCAL=false`. |

En Render se usa raíz `backend`, Node 24, `npm ci` y `npm start`. Atlas debe admitir transacciones y el usuario de la API debe poder inicializar los índices requeridos. Un error en esa inicialización puede impedir el arranque. En Vercel se usa raíz `frontend`, preset Vite y salida `dist`, con reescritura para rutas SPA. Configura HTTPS y CORS con el origen exacto de la web. Los valores secretos permanecen en backend y fuera de Git. Consulta la [guía de despliegue](guia-ea3.md#despliegue-de-la-versión-ea3).

Evidencia pública de lectura del 29 de noviembre de 2026. [Login en Vercel](capturas/ea3-final/18-vercel-login-publico.png) · [Salud en Render](capturas/ea3-final/19-render-health-publico.png). Las capturas no identifican la revisión publicada.

## Testing, límites y cierre

Backend usa `node:test`, Express en loopback, MongoDB efímero y proveedores simulados. Frontend usa Vitest, React Testing Library y `user-event`. El [informe de pruebas](cobertura-testing.md) documenta cobertura por capa, comandos y límites.

La autorización de expedientes y el guardado transaccional sostienen la trazabilidad del flujo. Los JWT se guardan en `localStorage`, por lo que la seguridad del origen frontend importa. Los servicios remotos pueden tener latencia, límites o fallos. La auditoría no valida la configuración alojada. El [inventario de evidencias](evidencias-pendientes-ea3.md) separa las pruebas locales de las lecturas públicas y las evidencias pendientes para la entrega.


## Presentacion integrada AquaChile Talent

React conserva los servicios Axios y contratos REST existentes. La interfaz organiza rutas publicas y protegidas. JWT, permisos, persistencia, almacenamiento privado y validaciones permanecen en los servicios originales. El backend no se modifico durante la integracion.

La validacion local se documenta en validacion-final-ui-talent-ea3.md. Gemini real sigue sin acreditacion. Calendar y Resend se probaron en simulacion. La version desplegada no se confirmo.
