# Especificación de Requisitos de Software (ERS)

**MVP de Reclutamiento y Evaluación Psicolaboral · AquaChile**

DSY1104 · Desarrollo Fullstack II · Evaluación Final Transversal 2026

| Campo | Valor |
|---|---|
| Versión del documento | 1.0 |
| Fecha | 13 de diciembre de 2026 |
| Repositorio | `CristobalAGV/evaluacion-fullstack-psicolaboral` (monorepositorio `backend/` y `frontend/`) |
| Frontend publicado | <https://evaluacion-fullstack-psicolaboral.vercel.app> |
| API publicada | <https://evaluacion-fullstack-psicolaboral.onrender.com/api> (Swagger en `/api/docs`) |
| Base | Estructura adaptada de IEEE 830 |

---

## 1. Introducción

### 1.1 Propósito

Este documento especifica los requisitos funcionales y no funcionales del MVP que centraliza el
proceso de reclutamiento y evaluación psicolaboral de AquaChile. Está dirigido a la contraparte de
AquaChile, al docente evaluador y al equipo de desarrollo, y sirve de base para la validación, las
pruebas y el mantenimiento del sistema.

### 1.2 Alcance

El sistema cubre el proceso completo: publicación de ofertas, postulación pública con CV, creación
automática de una carpeta privada por postulante, preselección por requisitos, solicitud de
evaluación psicolaboral, asignación de evaluador, agenda de entrevista en Google Calendar con
Google Meet, informe psicolaboral con apoyo de IA bajo revisión humana, notificaciones por correo
con Resend, tablero Kanban, indicadores para jefatura y administración de cuentas internas.

Quedan fuera del alcance: la integración real con los sistemas corporativos de AquaChile
(Microsoft Entra ID, almacenamiento corporativo), la firma de contratos, la gestión de nómina y el
uso de datos personales reales. Todos los datos del MVP son ficticios.

### 1.3 Definiciones y abreviaturas

| Término | Definición |
|---|---|
| Oferta | Vacante laboral con cargo, familia, ubicación, modalidad, cupos, requisitos, funciones, beneficios y sueldo. |
| Postulación | Envío del formulario público con datos de contacto, respuestas de requisitos y CV. |
| Solicitud | Ficha interna que vincula a un candidato con su proceso de evaluación; tiene estado, responsable y resultado. |
| Carpeta privada | Contenedor de archivos de una solicitud (CV, informe de entrevista, transcripción, pauta), identificado por nombre del postulante y código único. |
| Preselección | Comparación automática de lo declarado por el candidato con los requisitos estructurados de la oferta. Resultado: Cumple, Requiere revisión o No cumple, con un porcentaje. |
| Evaluador | Profesional (psicólogo/a) que entrevista y redacta el informe. |
| Jefatura | Rol de consulta que supervisa el avance y la carga de trabajo. |
| JWT | JSON Web Token, credencial firmada que acredita la sesión. |
| IA de apoyo | Modelo de lenguaje que propone borradores, preguntas y una nota orientativa; nunca decide. |
| Modo simulación | Configuración en que correo y calendario se registran sin contactar al proveedor. |

### 1.4 Referencias

- Encargo `DSY1104_EFT_AquaChile_2026.pdf` (requerimientos 1 a 19 y entregables).
- Caso semestral `Caso_DSY1104_FullStackII_MVP_Evaluacion_Psicolaboral_AquaChile.docx`.
- [Documento técnico](documento-tecnico-ea3.md), [manual de usuario](manual-usuario-ea3.md),
  [informe de pruebas](cobertura-testing.md) y `README.md`.
- Especificación OpenAPI viva en `/api/docs/openapi.json`.

---

## 2. Descripción general

### 2.1 Perspectiva del producto

Aplicación web de tres capas:

```
Navegador ── React 19 + Bootstrap 5 (Vercel)
   │ HTTPS + JWT (Authorization: Bearer)
   ▼
API REST monolítica ── Node.js 24 + Express 5 (Render)
   │                 ├── Resend (correo)
   │                 ├── Google Calendar API + Meet (OAuth 2.0)
   │                 └── Proveedor de IA (Groq u Gemini, seleccionable)
   ▼
MongoDB Atlas (Mongoose 9): entidades y archivos privados
```

### 2.2 Funciones principales

1. Portal público de ofertas con búsqueda y filtros.
2. Postulación con CV y creación automática de carpeta y solicitud.
3. Gestión de ofertas (borrador, publicación, despublicación, plazo, cierre con motivo y archivo).
4. Preselección automática por requisitos, con continuidad autorizada por una persona.
5. Flujo Kanban Pendiente → En proceso → Finalizada con trazabilidad.
6. Agenda de entrevistas en Google Calendar con enlace de Meet e invitaciones.
7. Informe psicolaboral, evaluación orientativa y preguntas con IA bajo revisión humana.
8. Correos transaccionales con Resend y registro de resultados.
9. Dashboard de indicadores con filtros por evaluador y fecha.
10. Administración de cuentas internas y validación del dominio corporativo.

### 2.3 Usuarios y roles

| Rol | Descripción | Permisos principales |
|---|---|---|
| Postulante | Persona externa, sin cuenta. | Ver ofertas publicadas y postular. |
| Analista | Gestiona el reclutamiento. | Ofertas, solicitudes, asignación, agenda, continuidad de preselección, cambio de estado y resultado. |
| Evaluador | Psicólogo/a asignado. | Solo sus solicitudes: carpeta, informe, IA, evaluaciones. Agenda en lectura. |
| Jefatura | Supervisión. | Solo lectura de indicadores, panel, detalle y agenda; sin documentos privados. |
| Administrador | Responsable del sistema. | Todo lo del analista más la administración de cuentas. |

### 2.4 Restricciones

- **R-01** Frontend en React con Bootstrap 5, respetando logotipo, paleta y tipografía de AquaChile.
- **R-02** Backend monolítico con base de datos persistente y API REST documentada en OpenAPI.
- **R-03** Autenticación con JWT; contraseñas con hash bcrypt.
- **R-04** Uso exclusivo de datos ficticios; las integraciones usan cuentas de demostración.
- **R-05** Servicios gratuitos de alojamiento (Vercel, Render, MongoDB Atlas M0).
- **R-06** Cobertura mínima de líneas del 85 % en frontend y en backend por separado.
- **R-07** Ninguna credencial en el repositorio; configuración por variables de entorno.

### 2.5 Supuestos y dependencias

- Resend sin dominio verificado solo entrega al titular de la cuenta; los demás destinatarios se
  redirigen a direcciones de prueba autorizadas.
- La aplicación OAuth de Google está en modo de prueba: el token de actualización caduca a los 7
  días y se renueva con `npm run calendar:token`.
- El plan gratuito de Render suspende el servicio tras 15 minutos sin tráfico; la primera
  solicitud puede tardar cerca de un minuto.
- El proveedor de IA puede limitar la cuota; el sistema funciona sin IA.

---

## 3. Requisitos funcionales

Prioridad: **A** (imprescindible para el MVP), **M** (importante), **B** (deseable).
Estado: **Implementado**, **Parcial** o **Pendiente** a la fecha de este documento.

### 3.1 Acceso y seguridad

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-01 | El sistema permitirá iniciar sesión con correo y contraseña y entregará un JWT con el id y el rol. | A | Implementado |
| RF-02 | El acceso interno solo aceptará correos del dominio `@aquachile.cl`, salvo las cuentas de prueba autorizadas por configuración. El mensaje de rechazo indicará el motivo. | A | Implementado |
| RF-03 | El sistema permitirá cerrar sesión, borrando la credencial del navegador. Un token vencido o inválido redirigirá al inicio de sesión. | A | Implementado |
| RF-04 | Cada ruta del frontend y de la API verificará el rol del usuario; una acción no permitida responderá 401 o 403. | A | Implementado |
| RF-05 | El administrador podrá crear cuentas internas con rol analista, evaluador, jefatura o administrador. | A | Implementado |
| RF-06 | El administrador podrá desactivar y reactivar cuentas. Una cuenta desactivada no podrá iniciar sesión y su token dejará de servir de inmediato. | M | Implementado |
| RF-07 | El administrador podrá eliminar solo cuentas sin historial. No podrá desactivarse a sí mismo, dejar el sistema sin administrador activo ni desactivar a un evaluador con solicitudes abiertas. | M | Implementado |
| RF-08 | El sistema ofrecerá una simulación funcional del acceso con Microsoft Entra ID (OpenID Connect con código de autorización y PKCE, código de un solo uso) y documentará la migración real (`docs/migracion-entra-id.md`). | M | Implementado |

### 3.2 Ofertas y portal público

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-10 | Analista y administrador podrán crear y editar ofertas con cargo, familia, área, región, ubicación, modalidad, cupos, descripción, funciones, requisitos, beneficios y sueldo o rango. | A | Implementado |
| RF-11 | Cada oferta podrá definir requisitos estructurados (experiencia, formación, licencia, disponibilidad, etc.) marcando los obligatorios. | A | Implementado |
| RF-12 | Una oferta podrá estar en borrador, publicada, cerrada o archivada; podrá publicarse y despublicarse. | A | Implementado |
| RF-13 | El personal podrá cerrar una oferta indicando el motivo (cupos completos o decisión administrativa) y la fecha de cierre. | A | Implementado |
| RF-16 | Una oferta podrá tener una fecha límite de postulación; vencida, sale del portal y rechaza postulaciones (410). | M | Implementado |
| RF-14 | El portal público, sin sesión, permitirá buscar por palabra clave y filtrar por familia, área, región y modalidad. | A | Implementado |
| RF-15 | El detalle público mostrará cargo, familia, ubicación, modalidad, fechas (publicación y límite), cupos, requisitos, funciones, beneficios y remuneración. | A | Implementado |

### 3.3 Postulación y carpeta privada

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-20 | El postulante completará un formulario validado (nombre, correo, teléfono, respuestas de requisitos) y adjuntará un CV PDF, DOC o DOCX de hasta 5 MB. | A | Implementado |
| RF-21 | Al postular, el sistema creará en una transacción el candidato, la solicitud asociada a la oferta y la carpeta privada identificada por nombre y código único. | A | Implementado |
| RF-22 | El sistema impedirá postulaciones duplicadas del mismo correo a la misma oferta. | M | Implementado |
| RF-23 | La carpeta guardará el CV, el informe de entrevista (Word) y el informe psicolaboral. | A | Implementado |
| RF-24 | La carpeta guardará el archivo de anotaciones o transcripción de la entrevista (TXT, PDF o Word), solo con la autorización del candidato declarada (medio, fecha y usuario), y permitirá eliminarlo si se retira. | A | Implementado |
| RF-25 | La consulta y descarga de archivos estarán restringidas a analista, administrador y al evaluador asignado; se validarán formato y tamaño. | A | Implementado |
| RF-26 | La carpeta entregará la pauta de entrevista según la familia del cargo. | M | Implementado |

### 3.4 Preselección y flujo interno

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-30 | El sistema calculará la preselección comparando las respuestas con los requisitos: Cumple, Requiere revisión o No cumple, con porcentaje y detalle. | A | Implementado |
| RF-31 | Ningún candidato será descartado automáticamente: analista o administrador podrán continuar a evaluación con un motivo registrado. | A | Implementado |
| RF-32 | El personal podrá crear solicitudes internas para candidatos que no llegaron por el portal. | A | Implementado |
| RF-33 | Analista y administrador podrán asignar o cambiar el evaluador responsable. | A | Implementado |
| RF-34 | Las solicitudes seguirán los estados Pendiente → En proceso → Finalizada en un tablero Kanban, con persistencia del estado y del responsable. | A | Implementado |
| RF-38 | Cada solicitud mantendrá una bitácora con la fecha, el usuario y el detalle de cada cambio de estado, asignación y observación. | A | Implementado |
| RF-35 | Al finalizar, se registrará el resultado (aprobada o rechazada) y la solicitud quedará en modo lectura. | A | Implementado |
| RF-36 | El panel permitirá buscar y filtrar por área, responsable, origen, preselección y coincidencia, y ordenar por coincidencia. | M | Implementado |
| RF-37 | El evaluador podrá registrar evaluaciones con fecha y estado. | A | Implementado |

### 3.5 Agenda de entrevista

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-40 | El usuario autorizado seleccionará fecha, hora (America/Santiago) y duración, con revisión previa a la confirmación. | A | Implementado |
| RF-41 | El sistema creará un evento en Google Calendar con enlace de Google Meet e invitará al candidato y al evaluador de prueba. | A | Implementado |
| RF-42 | Se guardarán en la base de datos el identificador del evento, la fecha, el estado, la URL de Meet, el enlace al calendario y los invitados. | A | Implementado |
| RF-43 | La reserva podrá consultarse, reprogramarse (mismo evento) y cancelarse, manteniendo la consistencia con Google Calendar. | A | Implementado |
| RF-44 | Si Google falla, la fecha quedará guardada, se mostrará el error y se ofrecerá reintentar la sincronización sin duplicar el evento. | M | Implementado |

### 3.6 Notificaciones

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-50 | El backend enviará correos con Resend: confirmación al postulante, aviso al analista, asignación al evaluador, entrevista programada, reprogramada o cancelada, avance, aprobación y rechazo. | A | Implementado |
| RF-51 | Cada envío quedará registrado con estado (enviado, simulado, fallido), motivo de error y destinatario de redirección. | A | Implementado |
| RF-52 | Los correos usarán plantillas profesionales, sin adjuntar CV ni exponer claves; un fallo de correo no bloqueará el proceso. | A | Implementado |

### 3.7 Inteligencia artificial

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-60 | El evaluador podrá generar un borrador de informe psicolaboral a partir de sus apuntes, con instrucciones de estilo opcionales. | A | Implementado |
| RF-61 | El sistema podrá generar una evaluación orientativa de ajuste al cargo a partir del CV y del informe de entrevista. | M | Implementado |
| RF-62 | El sistema sugerirá preguntas de entrevista y verificaciones de requisitos pendientes. | M | Implementado |
| RF-63 | Toda salida de IA se mostrará como borrador marcado, deberá ser revisada y confirmada por una persona y registrará quién la revisó. | A | Implementado |
| RF-64 | Se limitará la frecuencia de generación por usuario. | M | Implementado |

### 3.8 Dashboard y jefatura

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-70 | El dashboard mostrará postulaciones, solicitudes pendientes, en proceso y finalizadas, entrevistas agendadas y casos atrasados, calculados con datos reales. | A | Implementado |
| RF-71 | Se podrá filtrar por evaluador y rango de fechas, con la carga de trabajo por evaluador y la lista de casos atrasados (más de 15 días). | A | Implementado |
| RF-72 | La jefatura tendrá acceso de solo consulta, sin documentos privados ni acciones de modificación. | A | Implementado |
| RF-73 | El evaluador verá los indicadores limitados a sus solicitudes. | M | Implementado |

### 3.9 Ayuda al usuario

| ID | Requisito | Prioridad | Estado |
|---|---|---|---|
| RF-80 | El sistema incluirá un tutorial guiado para los perfiles internos que explique navegación, funciones y acciones básicas. Se abre la primera vez que cada usuario entra, sus pasos dependen del rol y se puede repetir desde la barra superior. | A | Implementado |
| RF-81 | Se entregará un manual de usuario con capturas y procedimientos para cada rol. | A | Implementado |

---

## 4. Requisitos no funcionales

| ID | Categoría | Requisito | Verificación |
|---|---|---|---|
| RNF-01 | Seguridad | Contraseñas con hash bcrypt (10 rondas); nunca se devuelven en la API. | Modelo `Usuario`, pruebas de autenticación. |
| RNF-02 | Seguridad | JWT firmado HS256 con secreto en variable de entorno y expiración configurable (por defecto 1 día). | `authController`, middleware `auth`. |
| RNF-03 | Seguridad | Los archivos privados solo se sirven tras verificar sesión y permiso sobre la solicitud. | Pruebas de control de acceso en `ea3.test.js`. |
| RNF-04 | Seguridad | CORS restringido a los orígenes configurados; ninguna credencial en el repositorio. | `app.js`, `.gitignore`, `.env.example`. |
| RNF-05 | Privacidad | Solo datos ficticios; los correos y las invitaciones a destinatarios no autorizados se redirigen u omiten. | Listas `MAIL_TEST_RECIPIENT` y `CALENDAR_INVITADOS_PERMITIDOS`. |
| RNF-06 | Usabilidad | Diseño adaptable a escritorio y celular; navegación lateral por rol; migas de pan y botón de regreso. | Capturas del manual, pruebas de layout. |
| RNF-07 | Usabilidad | Validación en frontend y backend con mensajes junto a cada campo y errores de API comprensibles. | Pruebas de formularios. |
| RNF-08 | Accesibilidad | Controles con etiqueta, roles ARIA en avisos (`status`, `alert`) y contraste suficiente. | Pruebas con Testing Library por rol accesible. |
| RNF-09 | Fiabilidad | La postulación y el cambio de agenda usan transacciones; los envíos externos ocurren después del commit. | `postulacionOferta.js`, `calendarioController.js`. |
| RNF-10 | Fiabilidad | Un fallo de Resend, Google o IA no interrumpe el flujo principal y queda registrado. | Pruebas con transportes simulados que fallan. |
| RNF-11 | Mantenibilidad | Cobertura de líneas ≥ 85 % por capa (actual: backend 94,8 %, frontend 97,6 %). | `npm run test:cobertura` en cada carpeta. |
| RNF-12 | Mantenibilidad | Toda ruta de Express documentada en OpenAPI; una prueba falla si falta alguna. | `openapi.test.js`. |
| RNF-13 | Portabilidad | Ejecución local reproducible y una demo aislada que no usa `.env` ni red externa. | `demo-aislada/iniciar-demo.mjs`. |
| RNF-14 | Rendimiento | Respuestas de la API bajo 2 s en operaciones comunes (excepto IA y el arranque en frío de Render). | Observación en despliegue. |
| RNF-15 | Ética | La IA no descarta candidatos; su salida se etiqueta como borrador y requiere revisión humana. | RF-31, RF-63. |

---

## 5. Requisitos de datos

| Entidad | Campos principales | Relaciones |
|---|---|---|
| Usuario | nombre, correo (único), password (hash), rol, activo | Responsable de solicitudes, autor de archivos e informes. |
| Bitacora | solicitud, fecha, usuario, autor y rol (copia), acción, detalle | N registros por solicitud; solo se agregan. |
| FamiliaDeCargo | nombre, pauta de entrevista | Agrupa ofertas. |
| Oferta | cargo, familia, área, región, ubicación, modalidad, cupos, textos, requisitos estructurados, estado, fecha de publicación, fecha límite, cierre (motivo, detalle, fecha, usuario) | 1 oferta → N solicitudes. |
| Candidato | nombre, correo, teléfono | 1 candidato → N solicitudes. |
| Solicitud | candidato, oferta, estado, responsable, analista, preselección, evento de calendario, resultado, historial | Núcleo del proceso. |
| Archivo | solicitud, tipo (CV, informe de entrevista, transcripción), nombre, contenido binario, subidoPor | Carpeta privada de la solicitud. |
| Entrevista / Evaluacion | solicitud, psicólogo, fecha, estado | Registro del evaluador. |
| Informe | solicitud, contenido, generadoPor, revisión IA | Informe psicolaboral. |
| EventoCalendario | solicitud, id de Google, inicio, fin, estado, meetUrl, htmlLink, invitados, versión | Reserva sincronizada. |
| NotificacionEmail | solicitud, tipo, destinatario, estado, motivo de error, redirigidoA | Bitácora de correos. |
| RevisionIa | solicitud, tipo, salida, revisor, fecha | Trazabilidad de la IA. |

Los archivos se guardan en MongoDB como documentos privados (máximo 5 MB, muy por debajo del
límite de 16 MB por documento). Una migración a almacenamiento corporativo (por ejemplo, Azure
Blob Storage privado) solo requiere cambiar el servicio de archivos.

---

## 6. Interfaces externas

| Interfaz | Uso | Configuración |
|---|---|---|
| API REST | 69 operaciones bajo `/api`, documentadas en Swagger (`/api/docs`). | — |
| Resend | Envío de correos transaccionales. | `MAIL_MODE`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TEST_RECIPIENT` |
| Google Calendar + Meet | Crear, actualizar, consultar y cancelar eventos con Meet. | `GOOGLE_CALENDAR_MODE`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` |
| IA (Groq / Gemini) | Borradores, evaluación orientativa y preguntas. | `IA_HABILITADA`, `IA_PROVEEDOR`, clave del proveedor |
| MongoDB Atlas | Persistencia. | `MONGO_URI` |
| Microsoft Entra ID | Acceso corporativo. En el MVP se simula con OIDC y PKCE (`ENTRA_MODO=simulado`); la migración real está en `docs/migracion-entra-id.md`. | Simulado (RF-08) |

---

## 7. Casos de uso principales

### CU-01 Postular a una oferta
**Actor:** Postulante. **Precondición:** oferta publicada.
1. Busca y abre una oferta en el portal.
2. Pulsa **Postular**, completa el formulario y adjunta su CV.
3. El sistema valida, crea candidato, solicitud y carpeta, y calcula la preselección.
4. El sistema confirma en pantalla y envía correos al postulante y al analista.
**Alternativas:** archivo inválido o mayor a 5 MB → error junto al campo; postulación duplicada →
aviso sin crear registros.

### CU-02 Gestionar una solicitud
**Actor:** Analista. **Precondición:** sesión iniciada.
1. Revisa la preselección en el detalle; si no cumple, puede continuar con un motivo.
2. Asigna un evaluador (se le envía un correo).
3. Mueve la solicitud a **En proceso** en el Kanban.
4. Al terminar, la marca **Finalizada** con resultado aprobada o rechazada (correo al candidato).

### CU-03 Programar una entrevista
**Actor:** Analista. **Precondición:** solicitud activa con evaluador.
1. Selecciona fecha, hora y duración y revisa los datos.
2. Confirma: se crea el evento con Meet e invitaciones y se guarda la reserva.
3. Puede reprogramar o cancelar; Google avisa a los invitados.
**Alternativa:** Google no responde → la fecha queda guardada y se ofrece reintentar.

### CU-04 Redactar el informe psicolaboral
**Actor:** Evaluador asignado.
1. Descarga el CV y la pauta, realiza la entrevista y sube el informe Word.
2. Escribe sus apuntes y genera un borrador con IA.
3. Revisa, corrige y guarda el informe; queda registrado como revisado por él.

### CU-05 Supervisar el proceso
**Actor:** Jefatura.
1. Consulta indicadores, carga por evaluador y casos atrasados, con filtros.
2. Abre el panel y el detalle de solicitudes en modo lectura.

### CU-06 Administrar cuentas
**Actor:** Administrador.
1. Crea una cuenta @aquachile.cl con su rol.
2. Desactiva o reactiva cuentas; elimina las que no tienen historial.

---

## 8. Trazabilidad

| Requisito | Implementación | Pruebas |
|---|---|---|
| RF-01 a RF-04 | `authController.js`, `middleware/auth.js`, `utils/dominioCorporativo.js`, `RutaProtegida` | `ea3.test.js`, `autenticacion.spec.jsx` |
| RF-08 | `entraSimuladoController.js`, `AccesoEntra.jsx`, `EntraSimulado.jsx`, `EntraCallback.jsx`, `utils/pkce.js` | `ea3.test.js` (Entra ID simulado), `entra.spec.jsx` |
| RF-05 a RF-07 | `usuarioController.js`, `pages/Usuarios.jsx`, `pages/Registro.jsx` | `ea3.test.js` (administración de cuentas), `usuarios.spec.jsx` |
| RF-10 a RF-16 | `ofertaRoutes.js`, `models/Oferta.js`, `GestionOfertas.jsx`, `OfertasPublicas.jsx` | `ea3.test.js` (incluye cierre y plazo), `ea3.spec.jsx`, `cierre-oferta.spec.jsx` |
| RF-20 a RF-26 | `postulacionOferta.js`, `archivoController.js`, `Postular.jsx`, `TranscripcionEntrevista.jsx` | `ea3.test.js` (incluye transcripción), `postular.spec.jsx`, `archivo-descargable.spec.jsx`, `transcripcion.spec.jsx` |
| RF-30 a RF-31 | `preseleccionController.js` | `preseleccion.test.js`, `postular-preseleccion.spec.jsx` |
| RF-32 a RF-37 | `solicitudController.js`, `evaluacionController.js`, `Panel.jsx` | `ep2.test.js`, `solicitud-campos.test.js`, `panel.spec.jsx` |
| RF-38 | `models/Bitacora.js`, `services/bitacora.js`, `BitacoraSolicitud.jsx` | `ea3.test.js` (bitácora), `bitacora.spec.jsx` |
| RF-40 a RF-44 | `calendarioController.js`, `agendaGoogle.js`, `googleCalendar.js`, `AgendaEntrevista.jsx` | `agenda-google.test.js`, `google-calendar.test.js`, `agenda-google.spec.jsx` |
| RF-50 a RF-52 | `notificacionesEmail.js`, `transporteResend.js` | `ea3.test.js`, `prueba-correo-resend.test.js` |
| RF-60 a RF-64 | `servicioIa.js`, `revisionIa.js`, `limiteGeneracionIa.js` | `servicioIa.test.js`, `revisionIa.test.js`, `revision-humana-ia.spec.jsx` |
| RF-70 a RF-73 | `dashboardController.js`, `Dashboard.jsx` | `ea3.test.js`, `registro-dashboard.spec.jsx` |
| RF-80 | `TutorialGuiado.jsx`, `config/tutorial.js`, `AppLayout.jsx` | `tutorial.spec.jsx` |
| RF-81 | `docs/manual-usuario-ea3.md` | — |

## 9. Criterios de aceptación generales

1. Todas las pruebas de ambas capas pasan y la cobertura de líneas es ≥ 85 % en cada una.
2. Swagger documenta todas las rutas y las respuestas de error.
3. El flujo CU-01 → CU-04 se demuestra en el sistema publicado con correos reales de Resend y un
   evento real de Google Calendar con Meet.
4. La jefatura no puede modificar datos ni descargar documentos privados (verificado por API).
5. Ningún secreto ni dato personal real aparece en el repositorio.

## 10. Requisitos pendientes

No quedan requisitos pendientes: todos los requisitos de las secciones 3 y 4 están implementados.
Las mejoras futuras (por ejemplo, la integración con el Entra ID real de AquaChile) se describen
en `docs/migracion-entra-id.md`.
