# AquaChile EA3 · Documento técnico

**DSY1104 · Desarrollo Fullstack II · Evaluación Parcial N.º 3**

Referencia funcional auditada · `0406588`.

Complemento IA local sobre `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`: [arquitectura Gemini, correcciones, validación y prueba real pendiente](integracion-gemini-preparacion-ea3.md). No acredita generación exitosa del proveedor ni cambios en producción.

Ampliación multiproveedor: [integración GroqCloud y alternativa Gemini](integracion-groq-ea3.md), con selección backend y contratos conservados. El 30-11-2026 a las 08:42:30.224 UTC−03 se acreditó una [generación auténtica Groq 20B](evidencia-groq-real-ea3.md): HTTP 200, un despacho, 572 ms, TLS verificado y tres secciones ficticias. Gemini remoto, revisión humana y recorrido productivo permanecen pendientes. Las pruebas locales y la demo simulada son evidencias distintas.

## Arquitectura y repositorio

React, Vite y Bootstrap forman la SPA. Axios consume una API REST de Express con Node.js. Mongoose conecta la API con MongoDB Atlas. El backend valida permisos, organiza el expediente privado y ejecuta las integraciones externas. Vercel publica el frontend y Render ejecuta el backend.

```mermaid
flowchart LR
  web["React · Vercel"] -->|"HTTPS · REST · JWT"| api["Express · Render"]
  api -->|"Mongoose"| db[("MongoDB Atlas")]
  api -->|"IA_PROVEEDOR: selección exclusiva"| ia["Groq · alternativa Gemini"]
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

Groq o Gemini se usan desde el backend por acción explícita y selección exclusiva mediante `IA_PROVEEDOR`. Las preguntas de verificación se preparan localmente desde preselección y pueden complementarse con preguntas generales IA. El informe usa apuntes y la evaluación orientativa puede analizar texto extraído del CV y del informe Word. En las pruebas se usan exclusivamente documentos ficticios. El profesional revisa el resultado antes del guardado. La IA carece de permisos para cambiar preselección, estado o decisión final.

El ejecutor acreditado invocó el mismo `generarBorradorInforme` y adaptador Groq, con transporte HTTPS reservado de un único POST. No recorrió JWT, controladores REST, UI ni guardado. Esas capas y las otras dos funciones se validaron localmente con mocks. La revisión del texto detecta una inferencia injustificada: ausencia de evidencia de infraestructura no implica carencia de competencia. Las [observaciones](evidencias/groq-real-2026-11-30/observaciones-revision.md) y correcciones propuestas se conservan aparte del original; revisión humana pendiente.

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

La agenda y los avisos normales **simulan Calendar y Resend**. Los adaptadores y scripts de prueba controlada son independientes del flujo habitual. Las rutas de OAuth y prueba de Calendar se bloquean en producción. Los adaptadores IA pueden contactar exclusivamente al proveedor seleccionado cuando se configuran; las suites interceptan su transporte.

## Configuración, despliegue y operación

| Entorno | Variables |
|---|---|
| API esencial | `MONGO_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `NODE_ENV`. `JWT_EXPIRES_IN` es opcional y Render asigna `PORT`. |
| IA Groq | `IA_HABILITADA=true`, `IA_PROVEEDOR=groq`, `GROQ_MODEL=openai/gpt-oss-20b`, `GROQ_API_KEY` exclusivamente backend; límites mediante `GROQ_MAX_COMPLETION_TOKENS` y `GROQ_ESPERAS_REINTENTO_MS`. |
| IA alternativa Gemini | Selección explícita `IA_PROVEEDOR=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL` y ajustes opcionales propios de respaldo/reintentos. Sin selector se conserva Gemini; no hay fallback cruzado. |
| Web | `VITE_API_URL` con sufijo `/api` y `VITE_IA_HABILITADA` al compilar. |
| Simulación | `MAIL_MODE=simulation`, `CALENDAR_MODE=simulation`, `MAIL_ENABLE_REAL_SEND=false`, `CALENDAR_ENABLE_REAL_EVENTS=false`, `CALENDAR_TEST_REAL_SEND=false`, `GOOGLE_CALENDAR_OAUTH_LOCAL=false`. |

En Render se usa raíz `backend`, Node 24, `npm ci` y `npm start`. Atlas debe admitir transacciones y el usuario de la API debe poder inicializar los índices requeridos. Un error en esa inicialización puede impedir el arranque. En Vercel se usa raíz `frontend`, preset Vite y salida `dist`, con reescritura para rutas SPA. Configura HTTPS y CORS con el origen exacto de la web. Los valores secretos permanecen en backend y fuera de Git. Consulta la [guía de despliegue](guia-ea3.md#despliegue-de-la-versión-ea3).

La [preparación del release IA](release-final-ia-ea3.md) especifica configuración futura, inventario explícito de commit, publicación y rollback. No se modificó ninguna plataforma. Las credenciales anteriormente expuestas siguen sin rotación acreditada: bloqueo de producción.

Evidencia pública de lectura del 29 de noviembre de 2026. [Login en Vercel](capturas/ea3-final/18-vercel-login-publico.png) · [Salud en Render](capturas/ea3-final/19-render-health-publico.png). Las capturas no identifican la revisión publicada.

## Testing, límites y cierre

Backend usa `node:test`, Express en loopback, MongoDB efímero y proveedores simulados. Frontend usa Vitest, React Testing Library y `user-event`. El [informe de pruebas](cobertura-testing.md) documenta cobertura por capa, comandos y límites.

Última validación funcional completa: **backend 229/229 y 94,46 % de líneas; frontend 444/444 y 96,63 %**. No se repitieron las suites al consolidar sólo documentación/evidencias; se verificaron integridad y `git diff --check`. No se atribuye generación remota a esas suites.

La autorización de expedientes y el guardado transaccional sostienen la trazabilidad del flujo. Los JWT se guardan en `localStorage`, por lo que la seguridad del origen frontend importa. Los servicios remotos pueden tener latencia, límites o fallos. La auditoría no valida la configuración alojada. El [inventario de evidencias](evidencias-pendientes-ea3.md) separa las pruebas locales de las lecturas públicas y las evidencias pendientes para la entrega.


## Presentacion integrada AquaChile Talent

React conserva los servicios Axios y contratos REST existentes. La interfaz organiza rutas publicas y protegidas. JWT, permisos, persistencia, almacenamiento privado y validaciones permanecen en los servicios originales. El backend no se modifico durante la integracion.

La validacion local se documenta en validacion-final-ui-talent-ea3.md. Gemini real sigue sin acreditacion. Calendar y Resend se probaron en simulacion. La version desplegada no se confirmo.
