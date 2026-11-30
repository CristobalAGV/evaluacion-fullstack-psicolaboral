# AquaChile EA3 · Guion operativo de la demostración

Usa la demo aislada del [escenario ficticio](escenario-demo-ficticio-ea3.md) y perfiles separados para público, administración y evaluación. Los ejemplos usan `http://127.0.0.1:5178`. Conserva el identificador de una misma solicitud desde la postulación hasta el cierre.

## Evidencia real IA conservada — bloque de exposición sin red

Antes del recorrido UI, abrir el [registro auténtico Groq](evidencia-groq-real-ea3.md) y sus [archivos depurados](evidencias/groq-real-2026-11-30/README.md). Explicar: Groq 20B respondió HTTP 200 en 572 ms, con TLS verificado y un despacho, el 30-11-2026 a las 08:42:30 UTC−03. Mostrar el caso ficticio y las tres secciones del borrador. Distinguir el hash de respuesta registrado de los hashes de los archivos JSON.

Contrastar el texto con los apuntes mediante las [observaciones](evidencias/groq-real-2026-11-30/observaciones-revision.md): falta de evidencia de infraestructura no demuestra una carencia. Mostrar la [plantilla manual pendiente](evidencias/groq-real-2026-11-30/revision-academica-pendiente.md). El estudiante puede completarla después de revisar personalmente; no afirmar validación profesional. Aclarar que fue una prueba aislada del servicio compartido y no el recorrido UI/producción.

**No ejecutar nuevamente el modo real ni usar botones conectados a una clave real para repetir la demostración.** El recorrido siguiente usa exclusivamente la demo sin red. Sus preguntas son simuladas; el borrador auténtico se muestra desde los archivos conservados, sin insertarlo como si lo hubiera generado esa sesión UI. Gemini se conserva como alternativa sin generación remota exitosa EA3 acreditada.

## Recorrido funcional

| Paso | Ruta y rol | Control y resultado esperado | Requisito previo | Riesgo y alternativa segura |
|---|---|---|---|---|
| 1. Portal | `/ofertas` · público | **Ofertas laborales** muestra vacantes publicadas. | Una oferta ficticia publicada en la réplica local. | Si está vacío, publica el ejemplo antes de iniciar o abre la [captura](capturas/ea3-final/05-portal-filtros.png). |
| 2. Buscar | `/ofertas` · público | Escribe en **Cargo o palabra clave**, selecciona **Familia de cargo**, **Área**, **Región** o **Modalidad**, y pulsa **Buscar**. | Vacante con atributos coherentes. | Usa **Limpiar filtros** y aplica uno por vez. |
| 3. Detalle | `/ofertas/:id` · público | **Ver oferta** muestra cargo, ubicación, modalidad y perfil. | Resultado asociado a una oferta vigente. | Usa la [ficha capturada](capturas/ea3-final/06-detalle-oferta.png) si la oferta quedó despublicada. |
| 4. Formulario | `/ofertas/:id/postular` · público | **Postular** abre el formulario. Completa contacto y antecedentes ficticios. | Correo ficticio y filtro de oferta correcto. | Con un correo ya usado en la misma oferta, reinicia la base desechable o usa otra dirección `.invalid` de prueba. |
| 5. CV | Misma ruta · público | En **CV**, usa **Elegir archivo** y **Enviar postulación**. Espera **Postulación recibida**. | [PDF ficticio](demo-ea3/CV_Ficticio_EA3.pdf) de hasta 5 MB. | Al fallar formato o carga, conserva el formulario y reintenta con el PDF. Como respaldo, usa la [confirmación capturada](capturas/ea3-final/22-postulacion-confirmada.png). |
| 6. Panel | `/login` → `/panel` · admin o analista | **Ingresar**, luego **Buscar** y **Ver detalle**. La postulación aparece en **Pendiente**. | Sesión de gestión y mismo nombre del formulario. | Limpia los filtros o busca por el nombre ficticio completo. |
| 7. Expediente | `/solicitudes/:id` · admin, analista o evaluador asignado | En **Expediente del postulante**, muestra contenedor, CV y **Descargar**. | CV asociado y sesión autorizada. | Revisa la asignación. Evidencias de [contenedor](capturas/ea3-final/08-expediente-cv.png) y [descarga](capturas/ea3-final/15-descarga-cv.png). |
| 8. Solicitud | `/solicitudes/:id` · gestión | Abre la solicitud creada por la postulación. **Nueva solicitud** en `/solicitudes/nueva` es la vía manual para un caso distinto. | Candidato y oferta guardados. | Si falla la postulación en vivo, usa la solicitud ficticia precargada en la demo y explica el cambio de caso. |
| 9. Asignar | `/solicitudes/:id` · admin o analista | En **Profesional responsable**, usa **Asignar** o **Cambiar** y **Guardar cambios**. | Cuenta con rol evaluador disponible. | Usa el evaluador local de la demo y revisa el nombre antes de cambiar de perfil. |
| 10. Estado activo | `/panel` · admin o analista | **Mover a En proceso**. En el detalle, revisa preselección y usa **Continuar a evaluación** con motivo si corresponde. | Evaluador asignado. | Sin evaluador la API rechaza la transición. Si falta continuidad, regístrala antes de IA. |
| 11. Informe | `/solicitudes/:id` · evaluador asignado o admin para el informe narrativo | **Subir informe de entrevista** guarda el Word. En el informe psicológico guarda el contenido revisado con **Guardar informe** o abre uno ya **Guardado**. | [DOCX ficticio](demo-ea3/Entrevista_Ficticia_EA3.docx), solicitud activa y permisos. | Si el Word o la IA fallan, explica los dos documentos y abre la [captura del informe guardado](capturas/ea3-final/10-informe-psicolaboral.png). |
| 12. IA | `/solicitudes/:id` · evaluador asignado o admin | Pulsa **Sugerir preguntas** en la [demo sin red](escenario-demo-ficticio-ea3.md#ensayo-con-preguntas-simuladas-en-vivo). Señala las preguntas generales simuladas y las verificaciones de requisitos. Explica que **Confirmar y guardar** pertenece al borrador de evaluación de apoyo. | Simulador activo y continuidad autorizada si corresponde. | Este simulador solo devuelve preguntas. Usa la [captura](capturas/ea3-final/11-gemini-simulado.png) si falla la demo y el [informe guardado](capturas/ea3-final/10-informe-psicolaboral.png) para explicar revisión humana. |
| 13. Agenda | `/solicitudes/:id` · gestión para escribir; asignado también consulta | **Programar fecha → Revisar programación → Confirmar programación**. Luego **Consultar estado del calendario**. | Fecha futura válida en Santiago y evaluador asignado. | Evita la hora de cambio de estación. [Confirmación de consulta](capturas/ea3-final/12-consulta-agenda.png) como respaldo. |
| 14. Finalizada | `/panel` y `/solicitudes/:id` · gestión para cerrar | **Marcar finalizada**. En el detalle permanece **Consultar estado del calendario** y desaparecen las acciones de horario. | Solicitud asignada y evaluación revisada. | Si el UI no se actualiza, recarga y muestra el [cierre en lectura](capturas/ea3-final/13-agenda-finalizada.png). |
| 15. Decisión | `/solicitudes/:id` · admin o analista | **Marcar aprobada** o **Marcar rechazada**, según la revisión humana ficticia. | Solicitud finalizada. | Si hay bloqueo, muestra el resultado previamente registrado y explica por qué la IA no lo cambia. |

Para preparar la oferta, inicia como admin o analista y ve a **Gestionar ofertas → Nueva oferta → Cargar ejemplo ficticio → Guardar oferta**. En el listado pulsa **Publicar**. Si queda tiempo, demuestra **Despublicar** en la base descartable y comprueba que la solicitud histórica permanece en el panel.

## Swagger y ejemplos HTTP

Abre [Swagger de la demo](http://127.0.0.1:5178/api/docs/). Para CRUD de ofertas, usa el prefijo `/api` y las operaciones **POST** `/ofertas`, **GET** `/ofertas/{id}`, **PUT** `/ofertas/{id}`, **PATCH** `/ofertas/{id}/publicacion` y **DELETE** `/ofertas/{id}` para archivar. Para el GET público usa `/ofertas/publicas`. Si se ejecutan escrituras, usa la oferta descartable de la demo. El [contrato OpenAPI](../backend/src/openapi.js) incluye cuerpos y ejemplos.

| HTTP | Petición en la demo local | Condición |
|---|---|---|
| 200 | `GET /api/ofertas/publicas` o `GET /api/solicitudes/{id}/calendario` | Público para ofertas; JWT y autorización para agenda. |
| 401 | `GET /api/solicitudes/{id}/calendario` | Omite JWT. |
| 403 | `GET /api/archivos/{idArchivo}` o `GET /api/solicitudes/{id}/calendario` | JWT de otro evaluador sin acceso al expediente. |
| 409 | `PATCH /api/solicitudes/{id}/calendario` con `{"fechaLocal":"AAAA-MM-DDTHH:mm","confirmarEntrevista":true}` | Solicitud **Finalizada** de la réplica local y JWT de gestión. Es una petición de escritura que debe rechazarse. |

Para un **401** reproducible en PowerShell, con un ID de la demo y sin token:

```powershell
$idDemo = Read-Host 'ID de la solicitud ficticia local'
$baseDemo = 'http://127.0.0.1:5178/api'
curl.exe -sS -i "$baseDemo/solicitudes/$idDemo/calendario"
```

Para el **403**, prepara otra cuenta evaluadora desde **Crear usuario** en la copia local y usa una sesión separada. El JWT llega en el login, la interfaz lo conserva para peticiones privadas y Express decide acceso por rol y asignación. Para mostrar Swagger autenticado, mantén el token fuera de la proyección y de las capturas. Para el **409**, puedes usar Swagger local o mostrar la prueba reproducible del backend.
