# AquaChile EA3 · Preguntas de defensa técnica

| Pregunta | Respuesta breve y respaldo |
|---|---|
| ¿Por qué un monolito con frontend separado? | Una aplicación Express reúne rutas, middleware y servicios. React es una SPA que consume el contrato por HTTP y organiza vistas y sesión en cliente. [App Express](../backend/src/app.js) · [Rutas React](../frontend/src/App.jsx). |
| ¿Qué aporta Mongoose y cómo se relacionan los datos? | Valida esquemas, almacena referencias y permite recuperar los datos asociados. Una postulación por oferta queda representada en la solicitud vinculada al candidato, la oferta y el CV. [Solicitud](../backend/src/models/Solicitud.js) · [Postulación](../backend/src/services/postulacionOferta.js). |
| ¿Por qué se requiere un replica set en el ensayo? | Las operaciones que vinculan documentos y la agenda usan transacciones. El ensayo monta un replica set efímero para ejecutar esas garantías sin tocar Atlas. [Demo](../backend/scripts/demo-agenda.js) · [Agenda](../backend/src/controllers/calendarioController.js). |
| ¿Qué comprueba JWT? | Express verifica firma, vigencia y rol; la autorización sobre una solicitud revisa además al evaluador asignado. El frontend conserva la sesión local y limpia sus datos al cerrar sesión. [Auth](../backend/src/middleware/auth.js) · [Sesión](../frontend/src/context/AuthContext.jsx). |
| ¿En qué se diferencian 401, 403 y 409? | 401 indica sesión ausente o inválida. 403 indica identidad válida sin acceso. 409 indica conflicto con la regla vigente, como intentar cambiar la agenda de una solicitud finalizada. [OpenAPI](../backend/src/openapi.js) · [Casos HTTP](guion-demo-paso-a-paso-ea3.md#swagger-y-ejemplos-http). |
| ¿Cómo son REST y el CRUD de ofertas? | El recurso tiene operaciones de alta, consulta y edición, más cambios de publicación y archivo. El listado público aplica el filtro de publicación. Swagger describe el contrato. [Rutas de ofertas](../backend/src/routes/ofertaRoutes.js). |
| ¿Cómo se protege el CV? | Se valida formato y tamaño. El binario nuevo se guarda en MongoDB y la clave del contenedor es lógica. El endpoint de descarga exige JWT y acceso al expediente. [Archivo](../backend/src/models/Archivo.js) · [Descarga](../backend/src/controllers/archivoController.js). |
| ¿Qué diferencia hay entre preselección, IA y decisión? | La preselección es determinística con requisitos y antecedentes declarados. La continuidad se autoriza con motivo. Gemini propone preguntas o un borrador. El equipo registra manualmente el resultado final. [Reglas](../backend/src/utils/preseleccion.js) · [Controlador IA](../backend/src/controllers/informeController.js). |
| ¿Qué usa Gemini y cómo se revisa? | La ruta de preguntas toma cargo, familia y criterios; el informe usa apuntes y secciones. La evaluación de apoyo puede incluir texto extraído del CV y del Word y se estructura por competencias, puntaje orientativo y justificaciones. El profesional revisa el borrador y confirma el guardado. [Servicio](../backend/src/services/servicioIa.js) · [Componente de revisión](../frontend/src/components/EvaluacionIa.jsx). |
| ¿Cómo responde la IA ante un fallo? | Sin clave, el servicio informa que la generación no está configurada. El código trata cuota, indisponibilidad y timeout con presupuesto limitado y respaldo opcional. Las verificaciones determinísticas de requisitos pueden seguir disponibles. [Servicio y límites](../backend/src/services/servicioIa.js) · [Pruebas del proveedor](../backend/test/servicioIa.test.js). |
| ¿Qué diferencia hay entre el Word, el informe y la evaluación humana? | El Word es un adjunto. El informe narrativo se guarda en `Informe`. La evaluación humana es un documento `Evaluacion`. El apoyo IA se guarda en la solicitud con su propia acción. [Controlador de informes](../backend/src/controllers/informeController.js) · [Evaluaciones](../backend/src/controllers/evaluacionController.js). |
| ¿Por qué se bloquea la edición de fecha desde la ficha? | Evita una fecha sin evento ni aviso. La agenda activa exige confirmación y la finalizada es de lectura. La transacción y la clave única evitan avisos duplicados en confirmaciones repetidas. [Agenda](../backend/src/controllers/calendarioController.js) · [Avisos](../backend/src/models/NotificacionEmail.js). |
| ¿Qué se mide con la cobertura? | Líneas por capa. El backend prueba HTTP y persistencia efímera; el frontend prueba interacciones con React Testing Library y user-event. El umbral académico es 85 % en cada capa. [Informe](cobertura-testing.md). |
| ¿Cómo se despliega y qué queda privado? | Vercel compila la SPA y Render ejecuta Express. CORS usa el origen de la web y Atlas requiere red, transacciones e índices. Las credenciales son de backend; las variables Vite se publican en el bundle. Calendar y Resend operan simulados por defecto. [Configuración](documento-tecnico-ea3.md#configuración-despliegue-y-operación). |
| ¿Qué dificultad concreta resolviste? | El equipo pasó de una edición general de fecha a una agenda confirmada y protegida por estado. Explicar el cambio y su regresión en `aa9396a`. Para resiliencia del proveedor, revisar `db1c9be` y sus pruebas. |

## Aportes comprobables en Git

El historial registra las firmas de autor `Cristobal` y `CristobalAGV`. Esas etiquetas por sí solas no identifican a integrantes distintos ni acreditan quién hizo el trabajo fuera de Git. Los merges acreditan integración de ramas; atribuye aportes tras validar el diff y el relato de la persona.

| Commit | Cambio verificable y evidencia para proyectar |
|---|---|
| `6827df9` | Presentación profesional de ofertas y portal. Mostrar diff de páginas y vista filtrada. |
| `09f080b` | Expediente y descargas privadas. Mostrar controlador, componente y prueba de permisos. |
| `db1c9be` | Respaldo de Gemini ante timeout o demanda alta. Mostrar cambio del servicio y pruebas de fallback. |
| `2abeb54` | Agenda y notificaciones simuladas. Mostrar el controlador y pruebas de confirmación. |
| `aa9396a` | Bloqueo de edición de agenda finalizada y regresiones. Mostrar la diferencia entre consulta y escritura. |

```powershell
git log --format='%h %an %s'
git show --stat 09f080b db1c9be 2abeb54 aa9396a
git show aa9396a -- backend/src/controllers/calendarioController.js
```

| Bloque | Estudiante | Aporte y evidencia que defenderá |
|---|---|---|
| Arquitectura, MongoDB, REST y JWT | Por asignar | |
| Ofertas, expediente, agenda y evaluación humana | Por asignar | |
| Gemini, pruebas, despliegue y cierre | Por asignar | |
