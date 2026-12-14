# Guion de la presentación EFT (10 minutos)

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)  
**Instancia:** 30 minutos: hasta 10 de exposición y el resto para preguntas, demostraciones y validaciones  
**Ante:** contraparte de AquaChile y docente. Lenguaje funcional y técnico.

---

## 1. Lámina introductoria: el flujo completo

La pauta pide abrir con una lámina que resuma el flujo. Contenido sugerido:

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

Debajo: "Aplicación web para el proceso de evaluación psicolaboral de AquaChile".

## 2. Guion minuto a minuto

| Tiempo | Bloque | Qué se muestra | Qué se dice (idea central) |
|---|---|---|---|
| 0:00–0:45 | Presentación y problema | Lámina del flujo | "Soy Cristóbal. AquaChile necesita **centralizar sus solicitudes y evaluaciones psicolaborales**, con trazabilidad y con los CV protegidos. Construí una **aplicación web** que lleva el proceso completo, desde la postulación hasta el informe, con cuatro perfiles internos. El portal de ofertas es solo la puerta de entrada: el centro es la evaluación." |
| 0:45–1:30 | Estrategia y correcciones | Lámina del flujo | "Prioricé el flujo principal: postular, evaluar y decidir. Después agregué las integraciones reales (correo y agenda) y el control de jefatura. Desde EA3 corregí lo que me observaron: el logo y la paleta de AquaChile, menos colores en el Panel y las pruebas que fallaban, que hoy pasan todas." |
| 1:30–2:45 | Portal público | Ofertas laborales → filtro → detalle → **Postular** con CV ficticio | "Sin iniciar sesión, el candidato busca, filtra y postula. El sistema valida el CV, crea su carpeta privada y calcula una preselección con los criterios de la oferta. Le llega un correo real de confirmación, enviado con Resend a la casilla de prueba." Mostrar la bandeja de prueba con el correo. |
| 2:45–4:15 | Analista | Panel Kanban → detalle → preselección → expediente → asignar evaluador → **Agendar** | "El analista ve las postulaciones por estado. La preselección explica qué requisitos se cumplen; no decide sola. Descarga el CV, que solo ven usuarios autorizados. Asigna al evaluador, que recibe un correo, y agenda la entrevista: se crea el evento real en Google Calendar con su enlace de Meet." Mostrar el evento en Calendar. |
| 4:15–5:30 | Evaluador | Detalle como evaluador → informe con IA → editar → guardar; transcripción con autorización; bitácora | "La IA redacta un borrador a partir de los apuntes del evaluador y la pauta de la familia de cargo. El evaluador lo corrige y lo aprueba: la decisión siempre es humana. La transcripción de la entrevista solo se guarda si el candidato la autorizó. Cada paso queda en la bitácora." |
| 5:30–6:15 | Jefatura | Dashboard de jefatura → detalle de solo consulta | "La jefatura ve indicadores, casos atrasados y la carga de cada evaluador, pero no puede editar ni descargar documentos privados." |
| 6:15–7:30 | Arquitectura y seguridad | Swagger (`/api/docs`) y la lámina | "React en Vercel, API REST en Express sobre Render y MongoDB Atlas. Son 69 operaciones documentadas en Swagger. La sesión usa JWT y cada ruta revisa el rol. Los CV se guardan en la base y se entregan solo con permiso. El acceso corporativo con Microsoft Entra ID está **simulado**, con el mismo protocolo que la integración real (OpenID Connect con PKCE); la migración está documentada." Mostrar el botón **Ingresar con Microsoft Entra ID** y aclarar que es una simulación. |
| 7:30–8:45 | Pruebas y mantenimiento | Reportes de cobertura y `docs/` | "Hay 290 pruebas de backend y 528 de frontend, todas en verde, con 95 % y 98 % de cobertura de líneas (la pauta pide 85 % por capa). Tengo ERS, manual, plan de mantenimiento con parches de seguridad y respaldos, y el registro de correcciones." |
| 8:45–10:00 | Conclusiones y límites | Lámina del flujo | "El sistema resuelve la trazabilidad, la privacidad de los CV y la coordinación entre roles. Sus límites: es un prototipo con datos ficticios; Entra ID está simulado; los correos y las invitaciones solo llegan a cuentas de prueba autorizadas; y el plan gratuito de Render tarda en despertar. Quedo atento a sus preguntas." |

**Regla de tiempo:** si en el minuto 5:30 aún no se llega a jefatura, se omite la transcripción y se
muestra solo en las preguntas.

## 3. Demostraciones de respaldo (en los 20 minutos de preguntas)

| Si piden… | Mostrar |
|---|---|
| Reprogramar la entrevista | **Reprogramar** en la agenda: el mismo evento cambia de hora en Calendar y se envía un correo. |
| Cambio de estado en Kanban | Mover una solicitud a **En proceso** o **Finalizada** y mostrar la bitácora. |
| Errores de la API | Swagger: un `GET /api/solicitudes` sin token devuelve 401; una ruta de otro rol devuelve 403. |
| Cerrar una oferta | **Gestionar ofertas** → **Cerrar** con motivo; el portal deja de recibir postulaciones. |
| Ejecutar las pruebas | `npm run test:cobertura` en `backend` y en `frontend` (cada una tarda unos minutos). |
| Aportes en Git | `git log --oneline` y `git show --stat <commit>`, cruzados con `docs/registro-correcciones.md`. |
| Tutorial | Botón **Tutorial** de la barra superior. |
| Usuarios | Pantalla **Usuarios** como administrador: crear, cambiar rol, desactivar. |

## 4. Preguntas probables y respuestas

| Pregunta | Respuesta |
|---|---|
| ¿Por qué MongoDB? | Las solicitudes, ofertas e informes tienen estructuras que cambian por familia de cargo. Mongoose agrega validación de esquemas y las transacciones mantienen la consistencia entre candidato, solicitud y CV. |
| ¿Cómo se protege un CV? | Se guarda dentro de la base, no en una URL pública. La descarga exige JWT y revisa el rol y la asignación: un evaluador solo descarga los CV de sus solicitudes y la jefatura no descarga documentos. |
| ¿Qué pasa si Resend o Google fallan? | El correo y el evento se envían después de guardar los datos, así que el proceso no se detiene. El error queda registrado y se puede reintentar o coordinar a mano. |
| ¿Qué criterios usa la IA y qué sesgos puede tener? | Redacta a partir de los apuntes del evaluador y las secciones de la pauta de la familia. Puede reproducir sesgos del lenguaje o inventar datos, por eso es solo un borrador: el evaluador revisa, edita y aprueba, y queda la trazabilidad. La preselección no usa IA: compara criterios objetivos configurados en la oferta. |
| ¿Cómo se integraría Entra ID real? | Se registra la aplicación en el inquilino de AquaChile, los roles salen del claim `roles` y el backend valida el `id_token` con las claves públicas de Microsoft. El resto (JWT de sesión y permisos) no cambia. Ver `docs/migracion-entra-id.md`. |
| ¿Cómo se respalda la información? | `mongodump` semanal, que incluye los CV porque están en la base. Se guarda fuera del repositorio y la restauración se prueba cada mes. Ver `docs/plan-mantenimiento.md`. |
| ¿Cómo se mantienen las dependencias seguras? | `npm audit` semanal y parches con plazos según la severidad. El 13-12 se aplicó la primera ronda: el frontend quedó sin vulnerabilidades y las que quedan en el backend están justificadas. |
| ¿Por qué el token va en `localStorage`? | Es lo más simple para una SPA con una API en otro dominio. El riesgo es un ataque XSS: React escapa el contenido y la sesión dura un día. Como mejora está prevista una cookie `HttpOnly`. |
| ¿Qué datos ven los correos? | Solo lo necesario: nombre, cargo y el evento. Ningún correo lleva el CV ni datos de la evaluación. |
| ¿Por qué el backend tarda al inicio? | El plan gratuito de Render suspende el servicio tras un rato sin uso. La primera visita lo despierta (cerca de 1 minuto). En producción se usaría un plan sin suspensión. |
| ¿Qué falta para producción? | Entra ID real, integración continua, respaldo automático, cookie `HttpOnly` y una infraestructura privada aprobada por TI de AquaChile. |

## 5. Lista de preparación

**El día anterior**

- [ ] Renovar el token de Google Calendar (`npm run calendar:token`) y actualizar `GOOGLE_REFRESH_TOKEN` en Render. **Vence cerca del 20-12-2026.**
- [ ] Crear una postulación de prueba completa en producción y confirmar que llegan el correo y el evento.
- [ ] Tener a mano un CV ficticio en PDF y una oferta publicada.
- [ ] Ensayar con cronómetro: 10 minutos como máximo.
- [ ] Preparar la vestimenta: **semiformal o formal** (observación de EA3).

**30 minutos antes**

- [ ] Abrir `https://evaluacion-fullstack-psicolaboral.onrender.com/api/health` para despertar el backend.
- [ ] Iniciar sesión en perfiles de navegador separados: público (sin sesión), analista, evaluador y jefatura.
- [ ] Dejar abiertas estas pestañas: la bandeja de prueba de Resend, Google Calendar de la cuenta de prueba, Swagger, los reportes de cobertura, el repositorio en GitHub y la carpeta `docs/`.
- [ ] Revisar el audio, el video y la pantalla compartida.

**Plan B si algo falla**

- Si Render no responde: iniciar la demo aislada (`node demo-aislada/iniciar-demo.mjs`) y **decir que es el entorno local con integraciones simuladas**.
- Si no llega un correo o no se crea el evento: explicar el estado real y la causa (por ejemplo, el token vencido), y mostrar el registro de la notificación y el commit `54e8d0b` o `be53f23` como evidencia técnica. La pauta prohíbe presentar una simulación como integración real.
- Si falla la IA: el evaluador redacta el informe sin IA; mostrar la captura del informe del manual.
- Las capturas del manual (`docs/capturas/manual/`) sirven de respaldo para cualquier pantalla.

**Recordar durante la defensa**

- Decir **aplicación web**, no "página web".
- No mostrar contraseñas, tokens ni datos personales reales.
