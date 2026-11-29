# AquaChile EA3 · Presentación de 30 minutos

**DSY1104 · Presentación individual · Situación 2 (60 %)**

Usa un replica set local aislado con datos ficticios, Calendar y Resend en simulación y Gemini simulado para la demostración sin red. Prepara perfiles de navegador para analista, evaluador y público. Mantén Swagger, las evidencias y la cobertura abiertos como respaldo. La [matriz](matriz-cumplimiento-rubrica-ea3.md) registra el alcance de cada prueba.

La demo incluida prepara una solicitud ficticia para la agenda y deja la IA deshabilitada. Para repetir la demostración completa, prepara una base desechable con usuarios, familia y oferta de prueba, e inyecta un proveedor simulado antes de iniciar la API si vas a mostrar Gemini. Si solo dispones de la demo de agenda, usa las capturas de IA y del flujo de ofertas como respaldo y di cuáles pasos se muestran con evidencia grabada.

Consulta el [ensayo cronometrado](ensayo-presentacion-ea3.md), el [recorrido paso a paso](guion-demo-paso-a-paso-ea3.md), los [datos de prueba](escenario-demo-ficticio-ea3.md) y la [defensa técnica](preguntas-defensa-tecnica-ea3.md).

| Minutos | Pantallas y demostración | Indicador y evidencia |
|---|---|---|
| 00–03 | Presentar problema, arquitectura y recorrido de una solicitud. Mostrar React → Express → Atlas y distinguir almacenamiento de adjuntos y proveedores. | IE3.1.2 · [Arquitectura y modelo](documento-tecnico-ea3.md#arquitectura-y-repositorio). |
| 03–07 | Abrir Swagger local. Mostrar un GET público y un 401 de agenda sin sesión. Ingresar con una cuenta local, recargar y contrastar permisos de analista y evaluador. Cerrar sesión al terminar el bloque o usar perfiles separados. | IE3.2.3 + IE3.3.4 · [OpenAPI](../backend/src/openapi.js) y pruebas JWT. |
| 07–12 | Crear y publicar una oferta ficticia. Ir a **Ofertas laborales** sin sesión, filtrar, abrir el detalle y completar **Postular** con CV de prueba. | IE3.2.4 · Portal, gestión, ficha de oferta y confirmación. |
| 12–17 | Abrir **Panel → Ver detalle**, ver expediente y descargar el CV como usuario autorizado. Explicar el contenedor, la preselección y la asignación. Cambiar a **En proceso**. | IE3.2.4 y arquitectura · [Modelo](documento-tecnico-ea3.md#modelo-de-datos) y [manual](manual-usuario-ea3.md). |
| 17–21 | Programar con revisión explícita, consultar estado y mostrar los avisos simulados. Mostrar las diferencias entre el Word y el informe narrativo. Usar **Sugerir preguntas** con respuesta simulada y explicar quién decide. | IE3.2.4 e IA · Evidencia de agenda, informe y advertencias. |
| 21–24 | Finalizar y mostrar el resultado humano y la agenda de lectura. Abrir los dos reportes de cobertura y explicar un caso funcional y uno de API. | IA y pruebas · [Informe](cobertura-testing.md). |
| 24–27 | Mostrar manual, documento técnico, configuración y enlaces de entrega. Explicar cómo reproducir localmente sin Atlas. | Documentación y puesta en marcha · [Guía EA3](guia-ea3.md). |
| 27–30 | Relacionar commits verificados con cambios mostrados y responder preguntas técnicas. | Lenguaje técnico, participación y aportes Git. |

## Preguntas probables

| Pregunta | Respuesta sustentada |
|---|---|
| ¿Por qué un monolito? | Express concentra autenticación, negocio y persistencia en una API. React consume el contrato por HTTP. Ver `backend/src/app.js` y `frontend/src/services`. |
| ¿Cómo se evita un CV público? | El binario nuevo se guarda en MongoDB; la descarga valida JWT, rol y acceso al expediente. Ver `archivoRoutes.js` y `archivoController.js`. |
| ¿Qué evita una duplicación al confirmar la agenda? | Una transacción conserva la consistencia de solicitud, evento y aviso. El aviso usa una clave única de idempotencia. Ver `calendarioController.js` y `NotificacionEmail.js`. |
| ¿Puede un administrador editar el horario finalizado? | La API bloquea la edición de agenda en solicitudes finalizadas. Las correcciones autorizadas de otros campos siguen un circuito distinto. Ver `solicitudController.js` y `calendarioController.js`. |
| ¿Qué hace Gemini? | Sugiere contenido que el profesional revisa. Las verificaciones de preselección tienen respaldo determinístico y la decisión final permanece humana. Ver `servicioIa.js` e `informeController.js`. |
| ¿Qué acredita 85 %? | Se mide cobertura de líneas por capa. Las suites prueban reglas e interacciones; los proveedores simulados mantienen la reproducibilidad sin envíos reales. Ver [informe](cobertura-testing.md). |

## Aportes Git y tiempos individuales

Referencias locales comprobables. `7b986b3` estabiliza EA3, `2abeb54` integra agenda y avisos simulados, y `aa9396a` protege la agenda finalizada. Antes de atribuir un aporte, confirmar autoría y cambios con `git show --stat <hash>` y `git log --format="%h %an %s"`.

| Intervención | Responsable | Commit o evidencia |
|---|---|---|
| Arquitectura, API y seguridad | Por asignar | |
| Recorrido funcional, agenda y cierre | Por asignar | |
| IA, pruebas, documentación y preguntas | Por asignar | |
