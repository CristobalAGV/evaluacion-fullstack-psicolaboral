# Guion del video de presentación EFT (máximo 15 minutos)

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)  
**Formato:** video de hasta 15 minutos, entregado en AVA junto con el repositorio  
**Fecha límite:** miércoles 16 de diciembre de 2026, 23:59  
**Debe mostrar:** demostración funcional, cumplimiento de la rúbrica, mejoras desde EA3,
explicación técnica y aportes individuales.

Como no hay preguntas en vivo, el video incluye las explicaciones técnicas que antes iban a quedar
para la defensa: arquitectura, seguridad, IA y sus sesgos, pruebas, mantenimiento y Entra ID.

**Duración objetivo: 14 minutos**, para dejar margen bajo el máximo de 15.

---

## 1. Lámina inicial: el flujo completo

```
 Candidato                Analista                       Evaluador                    Jefatura
 ─────────                ────────                       ─────────                    ────────
 Portal de ofertas  ──►   Panel Kanban                   Expediente privado           Dashboard
 (sin iniciar sesión)     Preselección por criterios ──► (CV, pauta, transcripción)   (solo consulta)
 Postula con su CV        Asigna evaluador               Entrevista (Calendar + Meet)
        │                 Agenda la entrevista           Informe con apoyo de IA
        ▼                        │                       (revisión humana obligatoria)
 Correo de confirmación   Correo al evaluador ◄──────────┘          │
                                 └──────────── Bitácora de todo el proceso ───────────┘
          React (Vercel) ── API REST + JWT (Render) ── MongoDB Atlas · Resend · Google Calendar · IA
```

Título de la lámina: "Aplicación web para centralizar las evaluaciones psicolaborales de
AquaChile".

## 2. Guion por bloques

Cada bloque indica qué se muestra en pantalla y qué se dice. El texto es una guía: conviene
decirlo con palabras propias y no leerlo.

### Bloque 1 · Presentación y problema (0:00–1:00)

**Pantalla:** cámara encendida (presentación personal, vestimenta semiformal) y luego la lámina.

> "Hola, soy Cristóbal y desarrollé este proyecto de forma individual para el caso AquaChile.
> AquaChile necesita centralizar sus solicitudes y evaluaciones psicolaborales, con trazabilidad y
> con los CV protegidos. Construí una **aplicación web** que lleva el proceso completo: el candidato
> postula en un portal público, el analista revisa y asigna, el evaluador entrevista y redacta el
> informe, y la jefatura supervisa. El portal es solo la puerta de entrada: el centro del sistema
> es la evaluación."

### Bloque 2 · Mejoras desde EA3 (1:00–2:15)

**Pantalla:** `docs/registro-correcciones.md` en GitHub y, de pasada, el logo y el Panel.

> "En EA3 recibí ocho observaciones. Agregué el logo de AquaChile y unifiqué la paleta de colores;
> en el Panel reduje las insignias a dos por tarjeta. Corregí las tres pruebas que fallaban: el
> resultado dependía del archivo .env local y algunas pruebas eran lentas. Hoy pasan todas. También
> completé lo que pedía la EFT: jefatura, correos reales con Resend, agenda con Google Calendar y
> Meet, bitácora, transcripción con autorización, Entra ID simulado y un tutorial guiado. Todo está
> en el registro de correcciones, con el commit que respalda cada cambio."

### Bloque 3 · Portal público y postulación (2:15–3:45)

**Pantalla:** sesión cerrada → **Ofertas laborales** → filtro por región → detalle → **Postular**
con datos y CV ficticios → confirmación → bandeja de prueba con el correo recibido.

> "Sin iniciar sesión, el candidato busca y filtra las ofertas, ve el detalle y la fecha límite, y
> postula con su CV. El sistema valida el formato y el contenido del archivo, crea la carpeta
> privada del candidato y calcula una preselección con los criterios de la oferta. Aquí llega el
> correo real de confirmación, enviado con Resend. Por seguridad, en este proyecto los correos solo
> se entregan a una casilla de prueba autorizada."

### Bloque 4 · Analista: revisión, asignación y agenda (3:45–5:45)

**Pantalla:** perfil analista → **Panel** → la nueva solicitud → detalle → preselección →
expediente (descargar CV) → asignar evaluador → **Agendar** entrevista → Google Calendar con el
evento y el enlace de Meet.

> "El analista ve las solicitudes en un tablero por estado. La preselección explica qué requisitos
> se cumplen y cuáles faltan, pero no decide: si hay requisitos pendientes, el analista autoriza la
> continuidad con un motivo. Descarga el CV, que solo ven los usuarios autorizados. Asigna al
> evaluador, que recibe un correo, y agenda la entrevista: se crea un evento real en Google
> Calendar con su enlace de Meet. Si se reprograma, se actualiza el mismo evento."

### Bloque 5 · Evaluador: entrevista, informe con IA y cierre (5:45–7:45)

**Pantalla:** perfil evaluador → la solicitud → pauta de entrevista → subir transcripción
(medio de autorización y casilla de confirmación) → informe: generar borrador con IA → editar →
guardar → registrar la evaluación y finalizar → bitácora.

> "El evaluador descarga la pauta de su familia de cargo. La transcripción de la entrevista solo
> se guarda si el candidato la autorizó, y queda registrado cómo, cuándo y quién lo registró. La IA
> redacta un borrador a partir de los apuntes del evaluador y la pauta. Puede reproducir sesgos
> del lenguaje o inventar datos, por eso es solo un borrador: el evaluador lo corrige y lo aprueba,
> y queda la trazabilidad de su revisión. La decisión final siempre es humana. Al finalizar, el
> postulante recibe un correo y todo queda en la bitácora, con fecha, autor y rol."

### Bloque 6 · Jefatura, administración y tutorial (7:45–8:45)

**Pantalla:** perfil jefatura → dashboard (indicadores, carga por evaluador, casos atrasados) →
detalle de solo consulta → botón **Tutorial** (dos pasos) → perfil admin → **Usuarios**.

> "La jefatura ve los indicadores, la carga de cada evaluador y los casos atrasados, pero no puede
> editar ni descargar documentos privados. Cada perfil interno tiene un tutorial guiado que se abre
> la primera vez y se puede repetir. El administrador crea cuentas, cambia roles y desactiva
> usuarios, siempre con correos del dominio corporativo."

### Bloque 7 · Arquitectura y seguridad (8:45–10:45)

**Pantalla:** lámina del flujo → Swagger (`/api/docs`): un `GET /api/solicitudes` sin token
devuelve 401 → login con **Ingresar con Microsoft Entra ID** (indicar que es simulado) →
`docs/migracion-entra-id.md`.

> "La arquitectura tiene tres capas: React en Vercel, una API REST en Express sobre Render y
> MongoDB Atlas. La API tiene 69 operaciones documentadas en Swagger; una prueba automática falla
> si alguna ruta no está documentada. La sesión usa JWT y cada ruta revisa el rol: sin token, la
> API responde 401, y con otro rol, 403. Los CV se guardan dentro de la base, no en una URL pública,
> y se entregan solo a quien tiene permiso. El acceso corporativo con Microsoft Entra ID está
> **simulado**: usa el mismo protocolo que la integración real, OpenID Connect con PKCE, pero no se
> conecta a Microsoft. El documento de migración explica cómo pasar al Entra ID real de AquaChile.
> Todos los datos son ficticios y ningún secreto está en el repositorio."

### Bloque 8 · Pruebas y mantenimiento (10:45–12:15)

**Pantalla:** terminal con el resultado final de `npm run test:cobertura` en backend y frontend
(grabado antes; las suites tardan varios minutos) → `docs/plan-mantenimiento.md`.

> "El backend tiene 291 pruebas y el frontend 528, todas en verde, con 95 % y 98 % de cobertura
> de líneas; la pauta pide 85 % por capa. Las pruebas usan una base de datos en memoria y
> proveedores simulados, así que no envían correos reales. El plan de mantenimiento define
> auditorías de seguridad semanales, plazos para aplicar parches según la severidad, respaldos con
> mongodump y qué hacer ante cada falla. Ya apliqué la primera ronda de parches: el frontend quedó
> sin vulnerabilidades y las que quedan en el backend están justificadas."

### Bloque 9 · Aportes individuales y entregables (12:15–13:15)

**Pantalla:** GitHub → historial de commits → `git show --stat` de un commit → carpeta `docs/`.

> "Desarrollé el proyecto completo de forma individual: frontend, backend, integraciones, pruebas
> y documentación. El historial de commits lo respalda, con mensajes descriptivos que explican cada
> cambio. En la carpeta docs están la especificación de requisitos, el manual de usuario con
> capturas, el informe técnico, el informe de pruebas, el plan de mantenimiento, la migración a
> Entra ID y el registro de correcciones."

### Bloque 10 · Conclusiones y límites (13:15–14:00)

**Pantalla:** cámara o lámina del flujo.

> "La aplicación resuelve la trazabilidad del proceso, la privacidad de los CV y la coordinación
> entre los roles. Sus límites: es un prototipo con datos ficticios; Entra ID está simulado; los
> correos y las invitaciones solo llegan a cuentas de prueba autorizadas; y el plan gratuito de
> Render tarda cerca de un minuto en despertar. Para producción faltaría el Entra ID real,
> integración continua, respaldos automáticos y la infraestructura aprobada por TI de AquaChile.
> Gracias."

**Si el video se alarga:** acortar el bloque 6 (sin admin) y el bloque 9 (sin `git show`). No
recortar la demostración de Resend y Calendar ni la explicación de la IA.

## 3. Antes de grabar

**Preparación de datos (en producción)**

- [ ] Verificar que hay una oferta publicada para postular y otra solicitud avanzada para mostrar
      al evaluador y la jefatura sin esperar.
- [ ] Tener un CV ficticio en PDF y un archivo `.txt` con una transcripción ficticia.
- [ ] Hacer una postulación de prueba completa y confirmar que llegan el correo y el evento.
- [ ] Opcional: renovar el token de Google (`npm run calendar:token` y actualizar
      `GOOGLE_REFRESH_TOKEN` en Render). Vence cerca del 20-12, después de la fecha límite.

**Pantalla y navegador**

- [ ] Abrir `/api/health` del backend unos minutos antes, para despertar Render.
- [ ] Usar perfiles de navegador separados (público, analista, evaluador, jefatura y admin) con la
      sesión ya iniciada, y marcar el tutorial como visto donde no se va a mostrar.
- [ ] Zoom del navegador al 110–125 %, barra de marcadores oculta y notificaciones de Windows
      desactivadas (Asistente de concentración).
- [ ] Dejar abiertas las pestañas: bandeja de prueba de Resend, Google Calendar, Swagger, GitHub
      (registro de correcciones y commits) y la captura del resultado de las pruebas.

**Privacidad en el video**

- [ ] No mostrar las variables de entorno de Render o Vercel, tokens, contraseñas ni el `.env`.
- [ ] La bandeja de prueba muestra tu correo personal: abrir directamente el correo recibido o
      recortar esa parte en la edición.
- [ ] Usar solo candidatos y CV ficticios.

**Grabación**

- [ ] Herramienta: Clipchamp (viene en Windows 11), OBS Studio o la Barra de juegos (Win + G).
- [ ] Resolución 1080p y micrófono probado. Cámara encendida al menos en el bloque 1.
- [ ] Grabar por bloques y unirlos en la edición: si algo falla, se repite solo ese bloque.
- [ ] Vestimenta semiformal o formal (observación de EA3).
- [ ] Decir **aplicación web**, no "página web".

## 4. Entrega en AVA

- [ ] Subir el video a YouTube como **no listado** o a Google Drive con acceso **"Cualquier
      persona con el enlace"**.
- [ ] Abrir el enlace en una ventana de incógnito para comprobar que se ve sin iniciar sesión.
- [ ] Confirmar que dura 15 minutos o menos.
- [ ] Entregar en AVA el enlace del video y el del repositorio (público):
      `https://github.com/CristobalAGV/evaluacion-fullstack-psicolaboral`.
- [ ] Confirmar que el último commit está subido y que el despliegue responde.
- [ ] Entregar antes del **miércoles 16 de diciembre, 23:59**.

## 5. Plan B si algo falla al grabar

- **Render no responde:** esperar un minuto y recargar. Si sigue sin responder, grabar ese bloque
  con la demo aislada (`node demo-aislada/iniciar-demo.mjs`) y **decir en el video que es el
  entorno local con integraciones simuladas**.
- **No llega el correo o no se crea el evento:** revisar el token y la API key, y volver a grabar
  el bloque. Si no se resuelve a tiempo, explicar en el video el estado real y la causa, y mostrar
  la evidencia técnica (commits `be53f23` y `54e8d0b`). La pauta prohíbe presentar una simulación
  como integración real.
- **Falla la IA:** el evaluador puede redactar sin IA; explicar el flujo con la captura del manual.
