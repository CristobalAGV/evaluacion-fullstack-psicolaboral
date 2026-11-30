# AquaChile · Guía EA3

**Actualización IA y release del 30-11-2026:** [Groq 20B tiene generación auténtica acreditada](evidencia-groq-real-ea3.md) para un borrador ficticio aislado; revisión humana y despliegue pendientes. Gemini es alternativa configurable. Para configuración vigente de Render/Vercel y publicación/rollback, seguir [release IA](release-final-ia-ea3.md). Las capturas y comandos históricos de simulación conservan ese alcance; no autorizan llamadas nuevas.

## Arquitectura y datos

React, Vite y Bootstrap construyen el portal público y el panel. Axios conecta el frontend de Vercel con la API Express de Render. Mongoose guarda el flujo y los archivos en MongoDB Atlas. El proveedor seleccionado en Express mediante `IA_PROVEEDOR` recibe las peticiones IA: Groq o Gemini, sin fallback cruzado. La clave permanece sólo en backend.

### Referencia profesional AquaChile

El portal de empleo de AquaChile organiza las vacantes por área, ofrece búsqueda por palabra clave y presenta título, área, región y fecha. Sus fichas separan objetivo, funciones, requisitos y beneficios. Esta demo adopta esa jerarquía con componentes Bootstrap propios y descripciones, condiciones y remuneraciones redactadas para la evaluación. [Portal de empleos](https://trabajos.aquachile.com/content?locale=es_ES) · [Listado por área](https://trabajos.aquachile.com/go/ADMINISTRACI%C3%93N-Y-FINANZAS/4643319/) · [Ejemplo de ficha oficial](https://trabajos.aquachile.com/job/LOS-LAGOS-Asistente-Laboratorio-Planta-Alimentos%2C-Pargua_-LOS/1337605762/).

En **Gestionar ofertas → Nueva oferta → Cargar ejemplo ficticio** puedes cargar Analista de Operaciones, Técnico de Mantención, Analista de Abastecimiento o Práctica Profesional en Administración. Revisa y edita el formulario antes de guardar. Si la familia sugerida no existe en tu base, elige una equivalente. Para demostrar filtros combinados, guarda y publica Analista de Operaciones y Técnico de Mantención. Las dos usan la familia Operaciones y se distinguen por área, región y modalidad. El portal obtiene los avisos publicados desde la API.

| Modelo | Relación en el flujo |
| --- | --- |
| `Oferta` | Pertenece a una `FamiliaDeCargo`. Admite área, región, ciudad o ubicación, objetivo, experiencia, estudios y conocimientos. Los campos nuevos son opcionales para las ofertas existentes. Maneja borrador, publicada y archivada. La API fija la fecha al publicar. Archivar conserva la referencia histórica. |
| `Candidato` | Se busca por correo normalizado. El formulario público reutiliza un candidato existente y conserva sus datos de contacto. El índice de identidad controla altas simultáneas del portal. |
| `Solicitud` | Representa la postulación y su evaluación psicolaboral desde el estado Pendiente. Guarda oferta, candidato, CV, adjunto de entrevista, mensaje adicional, familia y cargo registrados al postular. El índice único por oferta y correo evita duplicados. |
| `Archivo` | Conserva binario, metadatos, clave privada y referencia a la solicitud para adjuntos asociados a ofertas. |
| `Evaluacion`, `Informe` | Asociados a la solicitud. El informe y la evaluación de apoyo conservan sus mecanismos de revisión y guardado. |
| `Usuario` | Tiene rol interno. La solicitud enlaza al usuario evaluador responsable. |

El formulario general `/postular` y la creación manual del panel siguen disponibles. Las solicitudes de esos flujos conservan los archivos asociados al candidato.

## Preselección objetiva

**Oferta → requisitos estructurados → postulación → preselección objetiva → revisión humana → evaluación psicolaboral → IA como apoyo → decisión final humana.**

La preselección no toma decisiones automáticas de contratación. Solo contrasta los antecedentes declarados con requisitos explícitos de la oferta y ayuda a priorizar la revisión humana. Utiliza exclusivamente campos laborales. La persona postulante recibe una confirmación y los resultados se consultan en el panel interno.

- En la oferta, `requisitosEstructurados` incluye nivel mínimo, carreras aceptadas, experiencia mínima, conocimientos, certificaciones, licencia, disponibilidad y modalidades. `requisitosDeseables` incluye conocimientos e industrias. Ambos complementan el texto narrativo.
- La postulación con oferta admite nivel, carrera, experiencia, conocimientos, certificaciones, licencia, disponibilidad, modalidades e industrias. Cada solicitud conserva sus propios antecedentes, aunque el candidato postule a otra oferta. Un campo omitido se distingue de un cero, de un «No» y de una lista declarada vacía.
- El motor v1 compara niveles en orden Media → Técnico → Profesional → Postgrado. La experiencia declarada debe alcanzar el mínimo. Basta una carrera o modalidad admitida. Cada conocimiento y certificación configurados cuenta como un criterio independiente. Las coincidencias de texto ignoran mayúsculas, tildes y espacios repetidos. Emplea coincidencias exactas tras esa normalización, de modo que equivalencias como «Ingeniero industrial» e «Ingeniería industrial» requieren revisión y corrección documentada.
- Un excluyente incumplido produce **No cumple**. Si ninguno se incumple, pero falta algún dato excluyente, produce **Revisión**. En los demás casos produce **Cumple**. Un deseable puede afectar el porcentaje sin cambiar el estado. Cuando hay ambos grupos, la fórmula es `redondear(80 × excluyentes cumplidos/configurados + 20 × deseables cumplidos/configurados)`. Si se configura un único grupo, representa todo el porcentaje. Los faltantes aportan cero y figuran por separado. Las ofertas sin criterios y las solicitudes antiguas conservan el flujo habitual.
- La solicitud conserva criterios aplicados, fecha, versión, porcentaje y el resultado de cada comparación. Una edición de oferta no cambia la preselección existente. **Recalcular preselección** usa los criterios vigentes y conserva los antecedentes, el resultado anterior y la continuidad anterior en el historial. Puede incorporar correcciones de antecedentes con un motivo. **Continuar a evaluación** registra motivo, usuario y fecha, y mantiene el resultado objetivo. Un recálculo puede requerir una nueva autorización.
- Consulta autenticada en `GET /api/solicitudes/{id}/preseleccion`. Analista y administrador pueden consultar y usar `POST .../recalcular` y `POST .../continuar`. El evaluador puede consultar las solicitudes asignadas. Una solicitud finalizada conserva la consulta en solo lectura. Las rutas de IA requieren continuidad cuando corresponda y conservan sus permisos previos.
- Para demostrarlo, carga **Analista de Operaciones** como oferta ficticia y publícala. Postula con datos ficticios, título «Ingeniería industrial», nivel Técnico o Profesional, 1 año, «Excel intermedio» y «SAP». Usa otra postulación ficticia con 0 años, o deja la experiencia en blanco para revisar el caso de información pendiente. En Pendientes compara las tarjetas, activa el orden por coincidencia y registra la continuidad desde el detalle. Las ofertas de ejemplo son material académico.

## CV privado

Para una oferta, el backend valida extensión, tipo MIME, firma inicial y tamaño máximo de 5 MB. Guarda los bytes en `Archivo.datos` en la base privada. La transacción crea o reutiliza el candidato, persiste el CV y registra la solicitud. Un error al guardar revierte la operación. Se requiere MongoDB con replica set. Atlas ya ofrece esa topología.

Al registrar la primera postulación se fija el contenedor lógico del candidato. Ejemplo con datos ficticios:

```text
postulantes/camila-ficticia-<id-candidato>/cv/<id-solicitud>/<uuid>-CV_Ficticio.pdf
```

La clave vive en MongoDB. El ID identifica al candidato, el subdirectorio identifica la solicitud y el UUID distingue cada archivo. Dos ofertas pueden compartir candidato y contenedor con CV distintos. El archivo original se puede descargar desde el detalle de solicitud. También puedes consultar el nombre del contenedor desde Swagger con `GET /api/solicitudes/{id}/carpeta` y JWT.

## HTTP, JWT y roles

Swagger UI abre en `http://localhost:4000/api/docs`. El contrato JSON se sirve en `/api/docs/openapi.json`. Inicia sesión con `POST /api/auth/login` y usa **Authorize** para pegar el token. El frontend restaura el token desde `localStorage` y lo elimina al cerrar sesión o cuando la API devuelve 401 en una ruta privada. El token caduca según `JWT_EXPIRES_IN`.

| Operación | Acceso |
| --- | --- |
| Buscar y ver ofertas publicadas, enviar postulación | Público. El servidor resuelve el cargo y la familia desde la oferta y el envío tiene límite por IP. |
| Crear, editar, publicar, despublicar y archivar ofertas | Analista y administrador. |
| Gestionar solicitudes, responsable, fechas y resultado final | Analista y administrador. El administrador puede eliminar solicitudes. |
| Consultar solicitudes, evaluaciones, dashboard y adjuntos | Analista y administrador. El evaluador solo accede a solicitudes asignadas y a sus adjuntos. |
| Registrar evaluación y solicitar preguntas con IA | Evaluador responsable y administrador. |
| Crear usuarios internos | Administrador. |

La descarga `GET /api/archivos/{id}` entrega un adjunto privado con JWT. El navegador público recibe solo una confirmación textual de la postulación. El backend comprueba la asignación antes de autorizar una descarga para un evaluador, incluso si este conoce el ID del archivo.

Las llamadas al portal público, al formulario de postulación y al login omiten el JWT incluso cuando hay sesión. Un 401 privado limpia la sesión local y un 403 conserva la sesión. El token de `localStorage` puede ser leído por código que se ejecute en el origen del frontend. Usa HTTPS, mantén acotada la vigencia con `JWT_EXPIRES_IN` y evita inyectar HTML o scripts de terceros. Cerrar sesión elimina la copia del navegador. El token emitido conserva su vigencia hasta expirar.

### Solicitudes finalizadas

| Operación | Regla vigente |
| --- | --- |
| Consultar y descargar expediente, informe y evaluaciones | Administrador, analista y evaluador actualmente asignado. |
| Generar preguntas, generar o guardar el informe y el apoyo IA, crear o editar evaluación humana | Solo administrador o evaluador asignado en una solicitud activa, con los requisitos de continuidad que correspondan. La API rechaza las escrituras sobre una solicitud finalizada con 409. |
| Consultar la fecha y el estado del calendario | Administrador, analista y evaluador asignado. La agenda finalizada es de solo lectura. |
| Corregir responsable, observaciones o resultado humano | Administrador y analista. Una corrección puede conservar `Finalizada`. La reapertura elimina el resultado vigente y puede habilitar otra vez la edición. |
| Reemplazar CV | Administrador y analista, también después del cierre. |
| Reemplazar Word de entrevista | Administrador, analista y evaluador asignado, también después del cierre. Es un adjunto independiente del informe psicolaboral. |

Estas correcciones conservan las evaluaciones e informes guardados. Si el responsable cambia, el acceso del evaluador al expediente sigue la asignación vigente. La fecha programada en la solicitud es una fecha con hora. La fecha de una evaluación humana representa un día de calendario. Antes de fijar una política de expediente inmutable, conviene decidir quién puede corregir anexos y si esas correcciones deben guardar un motivo e historial. Los archivos antiguos que solo existan en el disco efímero de Render podrían quedar indisponibles después de un reinicio o despliegue.

Swagger incluye ejemplos ficticios de login, oferta, postulación, preselección, resultado humano e informes. El candidato se consulta como parte del detalle autorizado de la solicitud y los metadatos del expediente. Las operaciones de IA requieren `IA_HABILITADA=true` en el backend.

La validación de accesibilidad de esta revisión fue estática y con el DOM de las pruebas. El modal mantiene el foco, excluye los campos ocultos y controles con tabulación negativa, y devuelve el foco al botón que lo abrió. Queda por comprobar el renderizado a 390, 768 y 1440 px. En el navegador, revisa primero el menú privado, el Kanban y los formularios largos, y luego confirma foco visible, contraste, ausencia de desbordamiento y uso por teclado en los formularios, adjuntos y barras de IA.

## Notificaciones por correo

La aplicación registra notificaciones simuladas en MongoDB, incluso si el proceso recibe variables de Resend. No requiere una clave ni realiza llamadas externas. La prueba técnica de un solo correo se ejecuta desde un script independiente.

- La postulación **a una oferta** registra una confirmación al correo del formulario después de confirmar la transacción de solicitud y CV. El formulario general conserva su flujo previo.
- La creación manual con evaluador y un cambio efectivo de responsable registran una notificación al correo de la cuenta asignada. Guardar otra vez el mismo responsable no crea un evento. Volver a asignar a una persona que estuvo a cargo antes cuenta como una transición nueva.
- MongoDB impone una clave única por evento. Para la postulación, la clave deriva del ID de la solicitud. En una edición, la asignación se identifica mediante una actualización condicional o mediante el estado leído dentro de la transacción que reemplaza el adjunto. El registro de correo se realiza después de la escritura principal.
- El registro guarda tipo, solicitud, destinatario, fecha, estado y, según corresponda, identificador del proveedor o código de error sanitizado. El cuerpo HTML y de texto se prepara en memoria. El detalle autenticado solo devuelve tipo y estado. El evaluador asignado ve las notificaciones de su propia asignación.
- `simulada` indica registro sin red. `pendiente` indica un intento registrado antes de llamar al proveedor. `enviada` significa aceptación por el proveedor y `fallida` indica rechazo o configuración insuficiente. La API no declara entrega confirmada. Los errores de correo no revierten una postulación o asignación ya guardada. En esta etapa no hay reintentos automáticos ni reproducción histórica.

| Variable backend | Uso |
| --- | --- |
| `MAIL_MODE` | `simulation` por defecto. Solo el script independiente usa `resend` para una prueba explícita. |
| `MAIL_ENABLE_REAL_SEND` | `false` por defecto. La prueba autorizada exige `true`. |
| `RESEND_API_KEY` | Vacía en simulación. Una futura clave de envío se configura solo en el backend. |
| `MAIL_FROM` | Dirección simple de un dominio verificado y autorizado para la prueba futura. |
| `MAIL_TEST_RECIPIENT` | Una única dirección de prueba. Debe coincidir exactamente con la indicada en el comando de envío. |

### Prueba técnica de Resend

Desde la raíz, ejecuta estos comandos sin red ni base de datos. La simulación funciona sin configuración. La verificación muestra el remitente, el destinatario enmascarado y los controles que falten.

```powershell
node backend/scripts/prueba-correo-resend.js --simular
node backend/scripts/prueba-correo-resend.js --verificar
```

Para una futura prueba autorizada, usa un dominio propio verificado en Resend y crea una clave restringida al envío desde ese dominio. Usa un buzón de pruebas bajo control del equipo. Configura en el proceso local las cinco variables de la tabla, con modo `resend` y habilitación `true`. Introduce la clave sin dejarla en el historial ni en argumentos, por ejemplo con `$env:RESEND_API_KEY = Read-Host -MaskInput 'API key de Resend'`. Ejecuta primero `--verificar`. Tras aprobar su salida, el único comando de envío se ejecuta así:

```powershell
node backend/scripts/prueba-correo-resend.js --enviar --destinatario $env:MAIL_TEST_RECIPIENT
```

El script prepara solo la plantilla técnica ficticia y reserva el intento en `backend/scripts/.prueba-correo-resend.log`, ignorado por Git. Conserva ese archivo. La reserva exclusiva evita una segunda petición, también concurrente y tras un fallo. No se hacen reintentos automáticos. El timeout es de cuatro segundos y deja el resultado indeterminado. Antes de considerar otra autorización, comprueba el estado en Resend. La clave de idempotencia del proveedor es estable para la prueba y tiene una ventana de 24 horas. El registro local no se comparte entre copias del repositorio. El ID que devuelve Resend acredita aceptación, y la entrega requiere evidencia del proveedor o un webhook verificado en una fase futura. Tras la prueba retira las variables de envío del proceso. [API de correo de Resend](https://resend.com/docs/api-reference/emails/send-email) · [Idempotencia de Resend](https://resend.com/docs/dashboard/emails/idempotency-keys).

Las plantillas tienen versión HTML y texto. Llevan un pie académico y omiten adjuntos, puntajes y resultados de selección. La decisión de selección permanece en el sistema y es humana.

## Agenda de entrevistas

En una solicitud activa, un analista o administrador asigna un evaluador y usa **Programar fecha**. La agenda toma la hora de `America/Santiago`. La duración inicial es 60 minutos y se puede ajustar entre 15 y 240. Por ejemplo, para una entrevista ficticia de Operaciones elige un día futuro a las 10:00 en Chile. El backend rechaza fechas pasadas, horas omitidas y horas que no existen o se repiten durante un cambio de horario.

**Revisar programación** muestra la solicitud, el horario, el evaluador, el usuario que confirma y los estados de Calendar y correo. **Confirmar programación** guarda `Solicitud.fechaEvaluacion` y el evento simulado y registra el aviso simulado para el evaluador. **Cambiar fecha** sigue la misma revisión. **Cancelar programación** pide una confirmación independiente. Los registros anteriores se leen con duración inicial de 60 minutos. **Crear evento de calendario** sigue disponible para fechas históricas sin evento.

MongoDB conserva un único subdocumento `eventoCalendario` por solicitud, con identificador estable, intervalo, zona, evaluador, estado, autoría, marcas de tiempo y versión. Una transacción en el mismo documento evita duplicados concurrentes. Reprogramar mediante la agenda actualiza el mismo evento simulado si ya existe. Una discrepancia histórica o un cambio de cargo o responsable puede dejar el evento **pendiente**. En una solicitud activa se concilia con **Actualizar evento**. **Cancelar programación** limpia la fecha y conserva el registro cancelado. Los informes, evaluaciones, resultados y preselección siguen asociados a la solicitud.

Admin y analista administran la agenda de solicitudes activas. El evaluador asignado solo consulta. En solicitudes finalizadas la agenda es de lectura para todos los roles. El formulario general conserva las correcciones permitidas de otros campos. Las rutas de agenda se documentan en Swagger bajo **Agenda**.

`GET /api/solicitudes/:id/calendario` devuelve el estado de la entrevista y el aviso registrado. La interfaz confirma la consulta aunque el estado siga igual. `PATCH` y `DELETE` requieren `confirmarEntrevista: true`. Primero se crea la ficha y luego se programa desde su detalle. El formulario general rechaza cambios de fecha. `POST /api/solicitudes/:id/calendario/simular` sigue disponible en solicitudes activas para conciliar eventos históricos sin cambiar la fecha.

La agenda y el aviso se guardan en una transacción. Si falla la escritura, revisa el estado antes de reintentar. Cada aviso usa la solicitud y la versión del evento como clave de idempotencia; los avisos anteriores se conservan. **Simulada** indica que existe un registro de correo. **Sin registro** también es posible, por ejemplo si el evaluador carece de una dirección válida. El aviso contiene cargo e intervalo de entrevista y se dirige al evaluador asignado. Las rutas normales operan en simulación y funcionan sin credenciales de Google o Resend.

Para la demo interactiva, ejecuta `node backend/scripts/demo-agenda.js` desde la raíz con las dependencias de ambos proyectos. El script inicia un replica set efímero, Express y Vite en loopback, sin cargar los archivos `.env`. Si ya tienes un binario de MongoDB en caché, apunta `MONGOMS_DOWNLOAD_DIR` a su carpeta y fija `MONGOMS_RUNTIME_DOWNLOAD=false` para impedir descargas. Abre `http://127.0.0.1:5178/login` e inicia sesión como `analista@example.invalid`, `admin@example.invalid` o `evaluador@example.invalid` con la contraseña ficticia `agenda-academica-ficticia`. El panel contiene una solicitud activa con evaluador asignado. Abre **Programar fecha**, elige una fecha futura y pulsa **Revisar programación**. Confirma, recarga y comprueba **Evento simulado** y **Notificación de entrevista · Simulada**. Repite con **Cambiar fecha** y **Cancelar programación**. Pulsa Ctrl+C para cerrar la instancia y descartar los datos ficticios.

Evidencia de la demo aislada en Edge con datos ficticios. [Vista previa a 1440 px](capturas/agenda/revision-1440.png), [vista previa a 768 px](capturas/agenda/revision-768.png), [vista previa a 390 px](capturas/agenda/revision-390.png) y [cancelación a 390 px](capturas/agenda/cancelada-390.png).

### Conexión futura autorizada

El adaptador REST de backend prepara crear, consultar, actualizar, cancelar y conciliar un evento usando un ID determinístico. Envía fechas ISO en UTC con zona `America/Santiago` explícita. Las escrituras de la prueba usarían `sendUpdates=none` y la plantilla omite asistentes y datos de conferencia. Resend y la agenda son flujos independientes. Ante timeout o resultado incierto de una escritura, consulta primero el ID estable. Los 401 requieren recuperar o renovar la autorización y los 403 requieren verificar el consentimiento y los permisos del calendario. [Crear eventos](https://developers.google.com/workspace/calendar/api/guides/create-events) · [Actualizar](https://developers.google.com/workspace/calendar/api/v3/reference/events/update) · [Eliminar](https://developers.google.com/workspace/calendar/api/v3/reference/events/delete).

### Autorización OAuth local

El backend admite Authorization Code con PKCE S256 y `state` aleatorio de cinco minutos y de un solo uso. Empareja el retorno con una cookie HttpOnly y SameSite=Lax del mismo navegador. Inicio, estado y desconexión requieren JWT de administrador. La conexión pertenece al administrador que la inició. Los tokens se intercambian, conservan y renuevan en memoria del backend. Un reinicio elimina la conexión local. Al desconectar, Express elimina los tokens de memoria e informa si Google confirmó la revocación. Si no se pudo confirmar, revoca el acceso desde la cuenta Google de pruebas. [OAuth para aplicaciones web](https://developers.google.com/identity/protocols/oauth2/web-server).

Para la futura autorización, en Google Cloud crea un **ID de cliente OAuth → Aplicación web** en el proyecto de pruebas con Calendar API habilitada y la cuenta de prueba en la pantalla de consentimiento. En **URI de redireccionamiento autorizados**, registra exactamente `http://localhost:4000/api/calendario/oauth/callback`. Deja vacío **Orígenes autorizados de JavaScript** para este flujo gestionado por Express. El navegador recibe una URL de consentimiento y el retorno redirige a `http://localhost:5173/` con un indicador de resultado, sin reenviar el código ni los tokens. [Registro del cliente web](https://developers.google.com/identity/protocols/oauth2/web-server).

Configura solo el proceso backend local, con una base aislada. Guarda los secretos fuera del repositorio.

| Variable | Valor para una futura autorización |
| --- | --- |
| `GOOGLE_CALENDAR_OAUTH_LOCAL` | `true` solo durante la prueba autorizada. Predeterminado `false`. La ruta rechaza producción y conexiones que no llegan desde loopback con host `localhost:4000`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Credenciales del cliente web. El secreto permanece en Express. |
| `GOOGLE_CALENDAR_ID` | ID exacto del calendario secundario dedicado. Se exige terminación `@group.calendar.google.com`. |
| `GOOGLE_REDIRECT_URI` | `http://localhost:4000/api/calendario/oauth/callback` |
| `CALENDAR_MODE`, `CALENDAR_ENABLE_REAL_EVENTS` | Mantener `simulation` y `false`. El adaptador real de eventos sigue desconectado de las rutas. |

El scope solicitado es `https://www.googleapis.com/auth/calendar.events.owned`. Antes de usar el adaptador con un token real, verifica que el calendario secundario pertenezca a la cuenta de prueba. [Scopes de Calendar](https://developers.google.com/workspace/calendar/api/auth).

En el mismo navegador, abre Swagger en `http://localhost:4000/api/docs`, autoriza el JWT de un administrador local y ejecuta `POST /api/calendario/oauth/iniciar`. Abre la URL devuelta en otra pestaña del mismo navegador para conservar la cookie. Después del retorno, consulta `GET /api/calendario/oauth/estado`. **Conectada** indica un intercambio OAuth exitoso. Para desconectar, usa `DELETE /api/calendario/oauth/conexion`. Este procedimiento queda para una autorización posterior.

Si alguna fase necesita persistir tokens o compartirlos entre procesos, implementa cifrado con una clave separada y gestión de revocación antes de activar esa fase.

### Prueba controlada de Google Calendar

Desde la raíz, la simulación prepara la plantilla sin usar red, OAuth ni MongoDB. Usa la fecha de ejemplo solo si sigue siendo futura, o reemplázala por otra hora local de Santiago. Si el proceso de la consola tiene `GOOGLE_CALENDAR_ID`, la vista previa lo enmascara.

```powershell
node backend/scripts/prueba-google-calendar.js --simular
node backend/scripts/prueba-google-calendar.js --simular --fecha 2027-07-11T10:00
```

Para una prueba posterior autorizada, configura `CALENDAR_TEST_REAL_SEND=true` **en el proceso de Express local antes de iniciarlo**, junto con la configuración OAuth y el ID del calendario secundario dedicado. Mantén `CALENDAR_MODE=simulation`, `CALENDAR_ENABLE_REAL_EVENTS=false`, `MAIL_MODE=simulation` y `MAIL_ENABLE_REAL_SEND=false`. El ensayo tiene sus propias rutas de CLI y no cambia el modo de las solicitudes. Las rutas rechazan producción, peticiones que no proceden de loopback con host `localhost:4000`, peticiones de navegador y roles distintos de administrador.

Si Nodemon reinicia Express, la autorización en memoria se pierde. En ese caso repite el flujo desde Swagger y conserva ese proceso abierto mientras dure la comprobación. Los tokens OAuth no se escriben en disco. La CLI usa el JWT de administrador autenticado en AquaChile, que debe obtenerse de la base de pruebas aislada. En PowerShell 7 puedes introducirlo sin mostrarlo ni dejarlo como argumento del proceso:

```powershell
$env:CALENDAR_TEST_ADMIN_JWT = Read-Host -MaskInput 'JWT de administrador local'
node backend/scripts/prueba-google-calendar.js --verificar
```

**Verificar** usa una lectura de Calendar API con el scope existente. Comprueba el nombre exacto **AquaChile EA3 - Pruebas** y el permiso de propietario sobre el ID secundario configurado. El CLI no acepta otro destino. Si falta algún requisito, completa la configuración y vuelve a verificar antes de decidir el envío. [Events: list y accessRole](https://developers.google.com/workspace/calendar/api/v3/reference/events/list).

Tras autorización expresa, el comando siguiente imprime inicio y término de la entrevista ficticia, con hora de Chile y UTC. Solo continúa si escribes `CREAR EVENTO FICTICIO` en la consola interactiva.

```powershell
node backend/scripts/prueba-google-calendar.js --crear --fecha 2027-07-11T10:00
node backend/scripts/prueba-google-calendar.js --consultar
```

La prueba reserva una sola operación en `backend/scripts/.prueba-google-calendar.log`, ignorado por Git. La reserva atómica conserva una huella del destino, fecha, identificador y estado técnico. Guarda el resultado en una segunda línea para conservar la reserva si se interrumpe esa escritura. Conserva el archivo y ejecuta la prueba desde una sola copia del proyecto. El `event.id` es determinístico y se verifica junto con una marca privada y el contenido esperado. El evento es privado y de 30 minutos. Usa `sendUpdates=none`, sin invitados, adjuntos ni Meet. [Events: insert e identificadores](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).

- **Creado** indica que Google devolvió el evento esperado. **Conciliado** indica que el ID ya existía y se comprobó que correspondía a la prueba. **Confirmado** se obtiene mediante la consulta de solo lectura.
- Ante **Indeterminado** por timeout o error de servidor, ejecuta `--consultar`. Un **No encontrado** en esa consulta no autoriza otro POST. Un **Conflicto** indica que lo encontrado no coincide con la prueba y se conserva sin modificaciones.
- Un HTTP 401/403 requiere revisar OAuth o permisos. Un 429 indica límite del proveedor. La herramienta registra el código y mantiene la reserva, sin reintentos automáticos.
- Para comprobarlo en Google Calendar, abre manualmente **AquaChile EA3 - Pruebas** y busca el título académico en la fecha reservada. Puedes detenerte antes de confirmar con Ctrl+C. Si ya confirmaste y tu consola se interrumpe, consulta el resultado antes de interpretar el fallo. Al terminar, deshabilita la bandera en el próximo inicio y retira el JWT de la consola con `Remove-Item Env:CALENDAR_TEST_ADMIN_JWT`. Puedes desconectar OAuth en Swagger con `DELETE /api/calendario/oauth/conexion`. La desconexión revoca OAuth y conserva el evento.

## Ejecución local

Usa Node.js 24 y npm. En PowerShell puedes usar `npm.cmd` si la política de ejecución bloquea `npm.ps1`. Crea una base académica separada en Atlas o inicia un replica set local. Ejemplo en Docker, con el puerto publicado para uso local.

```powershell
docker run -d --name aquachile-ea3-mongo -p 127.0.0.1:27017:27017 -v aquachile-ea3-db:/data/db mongo:8.0 --replSet rs0 --bind_ip_all
'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})' | docker exec -i aquachile-ea3-mongo mongosh --quiet
```

Después de que MongoDB elija un nodo primario, copia `backend/.env.example` y `frontend/.env.example` a `.env` dentro de sus directorios. Si usas Atlas, apunta `MONGO_URI` a la base de la demo y autoriza la IP del entorno que ejecuta la API. Configura un JWT secreto propio para esa base.

En `backend` ejecuta `npm ci`. Para inicializar **solo la base académica**, configura `SEED_PASSWORD` en el `.env` local, ejecuta `npm run seed` para cargar familias y `npm run seed-usuarios` para crear los usuarios de demostración. Inicia con `npm run dev`.

En `frontend` ejecuta `npm ci` y `npm run dev`. Abre `http://localhost:5173/ofertas`.

### Variables

| Entorno | Variable | Configuración para EA3 |
| --- | --- | --- |
| API | `MONGO_URI` | Base privada Atlas o réplica local. Usa un usuario con permisos sobre la base, sus colecciones e índices. |
| API | `PORT` | 4000 en local. Render asigna el puerto de servicio. |
| API | `JWT_SECRET`, `JWT_EXPIRES_IN` | Secreto privado propio y caducidad, por defecto `1d`. |
| Seed académico | `SEED_PASSWORD` | Contraseña local elegida para las cuentas del seed. El script requiere este valor y lo mantiene fuera de su salida. |
| API | `CORS_ORIGIN` | Orígenes exactos separados por coma, sin rutas ni barra final. En Render usa el origen HTTPS definitivo de Vercel, por ejemplo `https://frontend.example.invalid`. Sin configuración, producción omite el permiso CORS y desarrollo admite `http://localhost:5173` y `http://127.0.0.1:5173`. Para otro puerto de Vite, configura su origen explícitamente. |
| API | `NODE_ENV` | Usa `production` en Render. Esto también aplica el comportamiento restrictivo de CORS cuando se omite su lista de orígenes. |
| API | `IA_HABILITADA`, `IA_PROVEEDOR` | `true` y `groq` para el release propuesto. Sin selector se conserva Gemini por compatibilidad; no hay fallback cruzado. |
| API | `GROQ_API_KEY`, `GROQ_MODEL` | Clave segura sólo backend, configurada por el titular; modelo `openai/gpt-oss-20b`. El borrador ficticio tiene generación real acreditada. Sin clave, error 503 sin contactar al proveedor. |
| API | `GROQ_MAX_COMPLETION_TOKENS`, `GROQ_ESPERAS_REINTENTO_MS` | 4096 por defecto; hasta dos reintentos explícitos configurables. Vacío desactiva las esperas/reintentos Groq; el ejecutor aislado siempre los desactiva. |
| API alternativa | `GEMINI_API_KEY`, `GEMINI_MODEL` | Sólo si se selecciona expresamente `gemini`, con clave vigente autorizada y acceso/modelo por comprobar. El predeterminado en código es `gemini-3.8-flash`; esta evidencia no acredita generación Gemini. |
| API | `GEMINI_MODEL_RESPALDO`, `GEMINI_NIVEL_RAZONAMIENTO`, `GEMINI_ESPERAS_REINTENTO_MS` | Opcionales. El ejemplo describe ajustes de modelo, razonamiento y esperas ante 503. |
| Web | `VITE_API_URL` | Origen de Express más `/api`. |
| Web | `VITE_IA_HABILITADA` | `true` para mostrar los controles EA3. Se lee al compilar. |

El CV reutiliza `MONGO_URI`. Las claves y credenciales se configuran fuera del repositorio, exclusivamente en backend. La cuenta/modelo deben estar autorizados para el uso previsto; el éxito Groq puntual no acredita acceso futuro ni disponibilidad Gemini. [Configuración futura de Render/Vercel](release-final-ia-ea3.md).

## IA en la demostración

**Oferta → Postulación → Preselección → Revisión humana → Preguntas generales y de verificación → Entrevista → Evaluación psicolaboral → Decisión humana.**

Después de asignar un evaluador, entra con esa cuenta y elige **Sugerir preguntas**. Para una solicitud en **Revisión** o **No cumple**, primero se necesita una autorización de continuidad registrada por analista o administrador. En solicitudes finalizadas la generación está bloqueada en la API y el botón no aparece.

El proveedor seleccionado sugiere hasta cinco preguntas generales sobre el cargo. Con cinco o más verificaciones la solicitud IA se limita a tres preguntas generales. Desde la comparación guardada, el backend agrega una pregunta local por cada excluyente pertinente pendiente o incumplido. El detalle muestra el requisito y el motivo **Pendiente** o **No cumple**. Un año de experiencia sin declarar se verifica preguntando por trabajos, prácticas o proyectos, su duración y las responsabilidades. El evaluador verifica la respuesta durante la entrevista.

El endpoint conserva `preguntas` y `modelo` y agrega `preguntasVerificacion`. Si el proveedor falla y hay verificaciones, devuelve un aviso y las preguntas locales, sin presentarlas como generación IA. Ante un fallo sin verificaciones, mantiene el error habitual de la API. Las sugerencias se mantienen temporalmente en la pantalla. Generar preguntas no cambia la solicitud, la preselección, su porcentaje ni el resultado final.

La [evidencia real Groq](evidencia-groq-real-ea3.md) se presenta desde los archivos conservados, sin repetir llamadas. El [guion](guion-demo-paso-a-paso-ea3.md) separa ese bloque de la demo UI simulada. Revisión académica manual y profesional pendientes.

Para esta demo utiliza cargos, archivos y apuntes ficticios. La función de preguntas envía el cargo, la familia y, si corresponde, los tipos de requisitos por verificar, sus motivos y el indicador booleano de continuidad. Los antecedentes declarados, las etiquetas libres de requisitos, el motivo escrito de continuidad, los datos de contacto y los documentos quedan fuera de esta llamada. Las funciones preexistentes de borrador de informe y evaluación de apoyo usan los apuntes o documentos que selecciona el evaluador.

## Pruebas y cobertura

- En `frontend`, fija `$env:VITE_IA_HABILITADA='false'` en PowerShell antes de `npm run test:cobertura`. Las pruebas EA3 que necesitan IA simulan la bandera y las pruebas EP2 comprueban que esté desactivada. Ejecuta `npm run lint` y fija `$env:VITE_IA_HABILITADA='true'` para `npm run build` con IA. El informe HTML queda en `frontend/coverage/index.html`. React Testing Library y `user-event` prueban la UI con respuestas HTTP simuladas.
- En `backend`, ejecuta `npm run test:cobertura`. El conjunto usa `node:test` y un replica set MongoDB temporal iniciado por `mongodb-memory-server-core`. La primera ejecución baja un binario de MongoDB y requiere conexión y espacio para extraerlo. Si el binario ya existe, puedes indicar su ruta en `MONGOMS_SYSTEM_BINARY` o fijar `MONGOMS_DOWNLOAD_DIR` para el caché. La suite usa datos inventados y un servidor HTTP local. Las respuestas de Gemini son simuladas. La cobertura reportada aplica al código de la API cargado por las suites bajo `backend/src`.
- Para resultados medidos y comparativa EP2 consulta [Cobertura](cobertura-testing.md).

## Despliegue de la versión EA3

1. En el servicio de Render configura `backend` como directorio raíz. Usa Node 24, `npm ci` como build y `npm start` como comando de inicio. Configura las variables de API de la tabla. Usa un entorno de demostración con usuarios y datos ficticios.
2. Confirma el acceso de red y los permisos del usuario de Atlas sobre la base configurada. La agenda requiere transacciones en un replica set o clúster compatible. Los modelos de EA3 se inicializan antes de aceptar peticiones y el registro de avisos requiere su índice único. Revisa `/api/health` y `/api/docs` en el origen de Render. Mantén `MAIL_MODE=simulation`, `CALENDAR_MODE=simulation`, `MAIL_ENABLE_REAL_SEND=false`, `CALENDAR_ENABLE_REAL_EVENTS=false`, `CALENDAR_TEST_REAL_SEND=false` y `GOOGLE_CALENDAR_OAUTH_LOCAL=false`.
3. En Vercel configura `frontend` como raíz, Vite como preset, `npm run build` y `dist` como salida. Mantén el rewrite SPA de `frontend/vercel.json`. Configura `VITE_API_URL=https://<servicio-render>/api` y `VITE_IA_HABILITADA=true`. Recompila al cambiar variables `VITE_*`.
4. Valida el flujo en una vista previa con la base académica antes de promover esa versión. Conserva los despliegues previos y deja fuera los archivos `.env`.

## Pauta de entrevista por familia

Desde **Ver detalle**, la tarjeta **Expediente del postulante** muestra el contenedor lógico, los identificadores, la oferta vinculada, la familia y el estado. Consulta `GET /api/solicitudes/{id}/carpeta` con JWT. Este endpoint conserva `carpeta` y `archivos` y añade metadatos del expediente y la disponibilidad de CV, informe y pauta. Los botones usan las rutas privadas de descarga. Si un documento falta, la tarjeta muestra **No disponible**.

En el detalle de la solicitud, sobre **Subir informe de entrevista**, el analista, el administrador o el evaluador asignado puede pulsar **Descargar pauta de entrevista**. La pantalla indica la familia de cargo. `GET /api/solicitudes/{id}/pauta-entrevista` requiere Bearer JWT, verifica el acceso a esa solicitud y descarga el DOCX maestro de la familia desde `backend/plantillas/`. Las pautas están versionadas con el backend y la descarga funciona sin las copias locales de candidatos. Ante una familia sin pauta disponible, el servicio responde 404 y la carga sigue habilitada.

1. Abre la solicitud y descarga la pauta específica de su familia.
2. Durante o después de la entrevista, registra respuestas, ejemplos observables y observaciones. Guarda el documento completado en Word.
3. Súbelo como DOC o DOCX de hasta 5 MB mediante **Subir informe de entrevista**. El adjunto queda privado en MongoDB.
4. Como evaluador asignado o administrador, usa **Generar evaluación con IA** con el CV y el informe. Revisa el apoyo generado y registra las decisiones de forma manual.

## Guion de presentación

1. Entra como analista o admin. En **Gestionar ofertas** crea un cargo ficticio o precarga **Analista de Operaciones**, revisa su objetivo y perfil, y guarda el borrador. Verifica que aún no figure en el portal público.
2. Publica la oferta. Abre **Ofertas laborales** en una ventana privada, busca por cargo o palabra clave, filtra por familia, área, región o modalidad y elige **Ver oferta**. Muestra la misión, las funciones y los requisitos de la ficha.
3. Pulsa **Postular**. Usa el nombre **Camila Ficticia**, `camila@example.invalid`, `+56 9 0000 0000` y un PDF o DOCX inventado. Envía el formulario.
4. Vuelve al **Panel** como analista. Abre la solicitud nueva en **Pendiente** y muestra el contenedor lógico en **Expediente del postulante**. Descarga el CV y la pauta desde la tarjeta. Cuando el informe esté cargado, vuelve a la tarjeta para mostrar su descarga.
5. Asigna al evaluador y registra una fecha y observaciones ficticias. Mueve la solicitud a **En proceso**.
6. Entra como ese evaluador, abre su solicitud, registra una evaluación y pulsa **Sugerir preguntas**. Revisa el resultado como apoyo a la entrevista.
7. Regresa a la sesión de analista o administrador. Cambia a **Finalizada** y, si corresponde, registra manualmente el resultado.
8. Despublica la oferta. Comprueba que deja de aparecer en el portal y que la solicitud histórica sigue en el Panel.

## Inventario de entrega

La documentación final reúne el [manual de usuario](manual-usuario-ea3.md), el [documento técnico](documento-tecnico-ea3.md), el [informe de pruebas](cobertura-testing.md) y el [inventario de evidencias](evidencias-pendientes-ea3.md). El listado siguiente corresponde a la incorporación inicial de EA3.

### Archivos nuevos

- `backend/README.md`
- `backend/src/models/Oferta.js`
- `backend/src/openapi.js`
- `backend/src/routes/docsRoutes.js`
- `backend/src/routes/ofertaRoutes.js`
- `backend/src/services/postulacionOferta.js`
- `backend/test/ea3.test.js`
- `docs/guia-ea3.md`
- `frontend/src/components/PreguntasEntrevista.jsx`
- `frontend/src/config/ofertasDemostracion.js`
- `frontend/src/pages/GestionOfertas.jsx`
- `frontend/src/pages/OfertasPublicas.jsx`
- `frontend/src/pruebas/ea3.spec.jsx`
- `frontend/src/services/ofertaService.js`

### Archivos modificados

- `README.md`
- `backend/.env.example`
- `backend/package-lock.json`
- `backend/package.json`
- `backend/src/app.js`
- `backend/src/config/db.js`
- `backend/src/controllers/archivoController.js`
- `backend/src/controllers/authController.js`
- `backend/src/controllers/dashboardController.js`
- `backend/src/controllers/evaluacionController.js`
- `backend/src/controllers/informeController.js`
- `backend/src/controllers/postulacionController.js`
- `backend/src/controllers/solicitudController.js`
- `backend/src/middleware/auth.js`
- `backend/src/models/Archivo.js`
- `backend/src/models/Candidato.js`
- `backend/src/models/Solicitud.js`
- `backend/src/routes/dashboardRoutes.js`
- `backend/src/routes/postulacionRoutes.js`
- `backend/src/routes/solicitudRoutes.js`
- `backend/src/seed/seedUsuarios.js`
- `backend/src/server.js`
- `backend/src/services/servicioIa.js`
- `backend/src/utils/validarArchivo.js`
- `docs/cobertura-testing.md`
- `docs/guia-testing.md`
- `frontend/.env.example`
- `frontend/README.md`
- `frontend/package-lock.json`
- `frontend/package.json`
- `frontend/src/App.jsx`
- `frontend/src/components/EtiquetaPostulacionPublica.jsx`
- `frontend/src/components/NavbarPublico.jsx`
- `frontend/src/components/SolicitudFormulario.jsx`
- `frontend/src/hooks/useValidacionFormulario.js`
- `frontend/src/layouts/enlaces.js`
- `frontend/src/pages/Postular.jsx`
- `frontend/src/pages/SolicitudDetalle.jsx`
- `frontend/src/pruebas/layouts.spec.jsx`
- `frontend/src/services/informeService.js`
- `frontend/src/services/postulacionService.js`
- `frontend/vite.config.js`
