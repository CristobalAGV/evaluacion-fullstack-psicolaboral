# AquaChile EA3 · Manual de usuario

**DSY1104 · Desarrollo Fullstack II · Evaluación Final Transversal**

Sistema de reclutamiento y evaluación psicolaboral de AquaChile. El manual sigue el recorrido
completo de una postulación: desde que el candidato postula en el portal hasta que el equipo
registra el resultado. Todas las capturas se tomaron en la demo aislada, con datos ficticios.

- Sistema publicado: <https://evaluacion-fullstack-psicolaboral.vercel.app>
- Demo local con datos ficticios: `node demo-aislada/iniciar-demo.mjs` (ver README).

## Contenido

1. [Roles y permisos](#1-roles-y-permisos)
2. [Portal de empleos y postulación](#2-portal-de-empleos-y-postulación)
3. [Inicio de sesión](#3-inicio-de-sesión)
4. [Dashboard](#4-dashboard)
5. [Panel de solicitudes](#5-panel-de-solicitudes)
6. [Gestión de ofertas](#6-gestión-de-ofertas)
7. [Detalle de la solicitud y preselección](#7-detalle-de-la-solicitud-y-preselección)
8. [Expediente privado](#8-expediente-privado)
9. [Agenda de entrevista con Google Calendar y Meet](#9-agenda-de-entrevista-con-google-calendar-y-meet)
10. [Informe psicolaboral y apoyo de IA](#10-informe-psicolaboral-y-apoyo-de-ia)
11. [Evaluaciones y cierre del proceso](#11-evaluaciones-y-cierre-del-proceso)
12. [Correos automáticos](#12-correos-automáticos)
13. [Acceso de jefatura](#13-acceso-de-jefatura)
14. [Administración de usuarios](#14-administración-de-usuarios)
15. [Errores frecuentes](#15-errores-frecuentes)
16. [Glosario](#16-glosario)

## 1. Roles y permisos

| Rol | Qué puede hacer |
|---|---|
| **Postulante** (sin cuenta) | Ver las ofertas publicadas y postular con su CV. |
| **Analista** | Gestionar ofertas y solicitudes, asignar evaluadores, programar entrevistas, autorizar la continuidad de la preselección y registrar el resultado final. |
| **Evaluador** | Ver solo las solicitudes que tiene asignadas, descargar CV y pauta, subir el informe de entrevista, redactar el informe psicolaboral con apoyo de IA y registrar evaluaciones. |
| **Jefatura** | Consultar el avance, la agenda, la carga de los evaluadores y los resultados. Es un acceso de solo lectura: no ve documentos privados ni ejecuta acciones. |
| **Administrador** | Todo lo del analista, más crear, desactivar y eliminar cuentas internas. |

Cada rol ve en el menú lateral solo las secciones que le corresponden.

## 2. Portal de empleos y postulación

El portal es público. Abre **Ofertas laborales** desde la barra superior.

1. Escribe un cargo o palabra clave y combina los filtros de familia de cargo, área, región y
   modalidad. Pulsa **Buscar**; **Limpiar filtros** vuelve a mostrar todas las vacantes.
2. Si la oferta tiene plazo, la tarjeta indica **Postula hasta el** día límite.
3. En la tarjeta de una vacante, pulsa **Ver oferta** para leer ubicación, modalidad, funciones y
   requisitos, o **Postular** para ir directo al formulario.

![Portal de empleos con filtros y vacantes publicadas](capturas/manual/01-portal-ofertas.png)

![Detalle de una oferta publicada](capturas/manual/02-detalle-oferta.png)

4. Completa tus datos de contacto y responde las preguntas sobre los requisitos del cargo
   (experiencia, formación, licencias, disponibilidad). Estas respuestas alimentan la
   preselección automática.
5. Adjunta tu CV en PDF, DOC o DOCX de hasta 5 MB y pulsa **Enviar postulación**.
6. La pantalla confirma la recepción y llega un correo de confirmación. Si postulas de nuevo con
   el mismo correo a la misma oferta, el sistema lo avisa en vez de duplicar la postulación.

![Formulario de postulación con preguntas de requisitos y CV](capturas/manual/03-formulario-postulacion.png)

## 3. Inicio de sesión

El acceso interno está en **Iniciar sesión**. Ingresa tu **correo corporativo @aquachile.cl** y tu
contraseña, y pulsa **Ingresar**. El botón **Ver** muestra la contraseña mientras la escribes.

- Las cuentas con otro dominio se rechazan, salvo las cuentas de prueba que el administrador
  autorizó para la demostración.
- Si el administrador desactivó tu cuenta, verás "La cuenta fue desactivada. Contacta al
  administrador."
- La sesión caduca después de un día. Usa **Cerrar sesión** al terminar.

![Inicio de sesión con la indicación del dominio corporativo](capturas/manual/04-inicio-sesion.png)

### Ingresar con Microsoft Entra ID (simulado)

Bajo el formulario está el botón **Ingresar con Microsoft Entra ID**, que reproduce el inicio de
sesión único corporativo. En esta demostración es una **simulación**: no se conecta a Microsoft.

1. Pulsa **Ingresar con Microsoft Entra ID**. Se abre la pantalla del proveedor de identidad
   simulado, con un aviso amarillo que lo indica.
2. Ingresa tu correo corporativo y tu contraseña, y pulsa **Iniciar sesión**. Se aplican las
   mismas reglas que en el acceso normal (dominio, contraseña y cuenta activa).
3. La aplicación completa el inicio de sesión y te lleva a tu dashboard. **Cancelar y volver**
   regresa al acceso interno.

Si aparece "La respuesta del proveedor no corresponde a este inicio de sesión", vuelve a
**Iniciar sesión** y repite el proceso: cada intento sirve una sola vez.

![Proveedor de identidad simulado](capturas/manual/24-proveedor-entra.png)

### Tutorial guiado

La primera vez que entras con tu cuenta se abre un **tutorial guiado**. En cada paso destaca una
parte de la pantalla y explica para qué sirve. El recorrido se adapta a tu rol:

- **Todos:** menú lateral, Inicio (dashboard) y Panel.
- **Analista y administrador:** además, Gestionar ofertas y Nueva solicitud.
- **Administrador:** además, Usuarios.
- **Evaluador y jefatura:** un paso final que explica qué puede hacer cada uno en el detalle de
  una solicitud.

Usa **Siguiente** y **Anterior** para avanzar o retroceder. **Omitir tutorial** o la tecla Esc lo
cierran. No vuelve a abrirse solo, pero puedes repetirlo cuando quieras con el botón **Tutorial**
de la barra superior. En celular, los pasos del menú se muestran centrados, porque el menú está
dentro del botón de la barra.

![Tutorial guiado en el paso Gestionar ofertas](capturas/manual/25-tutorial.png)

## 4. Dashboard

**Inicio** muestra el estado general del proceso:

- Indicadores: total de candidatos, solicitudes pendientes, en proceso y finalizadas,
  postulaciones del portal, entrevistas agendadas y casos atrasados (más de 15 días abiertos).
- **Distribución por estado** con el porcentaje de cada etapa.
- **Carga de trabajo por evaluador**, incluidos los evaluadores sin solicitudes.
- **Casos atrasados**, con las 10 solicitudes abiertas más antiguas.
- Filtros por evaluador y por fecha de registro (**Aplicar** / **Limpiar**).

El evaluador ve los mismos indicadores, pero calculados solo sobre sus solicitudes.

![Dashboard del analista](capturas/manual/05-dashboard-analista.png)

![Dashboard del evaluador, limitado a sus solicitudes](capturas/manual/14-dashboard-evaluador.png)

## 5. Panel de solicitudes

**Panel** organiza las solicitudes en tres columnas: **Pendiente**, **En proceso** y **Finalizada**.

- Busca por candidato o cargo y filtra por área, responsable, origen (portal o registro interno),
  estado de preselección y nivel de coincidencia. **Ordenar por coincidencia** pone primero a los
  candidatos que más cumplen.
- Cada tarjeta muestra origen, cargo, área, fecha de evaluación, responsable y el resultado de la
  preselección (**Cumple**, **Requiere revisión** o **No cumple**, con su porcentaje).
- Acciones según el estado: **Asignar evaluador**, **Marcar finalizada**, **Editar** y
  **Ver detalle**.
- **Nueva solicitud** registra un candidato que no llegó por el portal.

![Panel de solicitudes por estado](capturas/manual/06-panel-kanban.png)

![Formulario de nueva solicitud interna](capturas/manual/09-nueva-solicitud.png)

## 6. Gestión de ofertas

Disponible para analista y administrador en **Gestionar ofertas**.

1. Pulsa **Nueva oferta** y completa cargo, área, familia, ubicación, modalidad, descripción,
   funciones y requisitos.
2. En **Requisitos para preselección** define lo que se usará en la preselección: años de
   experiencia, formación, licencia de conducir, disponibilidad, etc. Marca cuáles son
   obligatorios.
3. Opcional: indica una **Fecha límite de postulación**. Después de ese día la oferta sale del
   portal sola y no recibe más postulaciones.
4. Pulsa **Guardar oferta**. Queda como borrador hasta que la publiques.
5. En el listado usa **Publicar**, **Despublicar** o **Archivar**. Solo las ofertas publicadas y
   con plazo vigente aparecen en el portal.
6. **Cerrar oferta** termina la vacante. Elige el motivo, **Cupos completos** o **Decisión
   administrativa** (esta última exige una explicación), y pulsa **Confirmar cierre**. El sistema
   registra el motivo, la fecha y quién la cerró, y la oferta sale del portal. Las postulaciones ya
   recibidas siguen su proceso normal. Una oferta cerrada no se edita ni se vuelve a publicar;
   solo se puede archivar.

![Listado de ofertas con sus acciones, una con plazo y otra cerrada por cupos completos](capturas/manual/07-gestion-ofertas.png)

![Formulario de nueva oferta con requisitos estructurados](capturas/manual/08-nueva-oferta.png)

## 7. Detalle de la solicitud y preselección

**Ver detalle** abre el expediente del candidato. El encabezado muestra el nombre, el origen, el
estado y el resultado de la preselección. El índice **En este expediente** salta a cada sección.

- **Datos de la solicitud:** contacto, cargo, profesional responsable (con la acción
  **Asignar** o **Cambiar**), origen, observaciones y los correos enviados en el proceso.
- **Preselección de requisitos:** compara lo que el candidato declaró con los requisitos de la
  oferta y explica qué cumple, qué falta y qué está sin información. Si el resultado es
  **No cumple** o **Requiere revisión**, el analista puede usar **Continuar a evaluación**
  indicando un motivo. La preselección orienta; no descarta a nadie por sí sola.

![Detalle de una solicitud recibida desde el portal](capturas/manual/10-detalle-solicitud.png)

![Preselección con el detalle de los requisitos](capturas/manual/11-preseleccion.png)

## 8. Expediente privado

Cada candidato tiene una carpeta privada en el almacenamiento del sistema. Solo los usuarios
autorizados la ven, y cada descarga verifica la sesión y el permiso.

- **CV:** **Descargar** o **Reemplazar CV**.
- **Pauta de entrevista:** según la familia del cargo. Descárgala, complétala durante la
  entrevista y súbela de vuelta.
- **Subir informe de entrevista:** documento Word (DOC o DOCX, máximo 5 MB).

![Expediente privado con CV, pauta e informe de entrevista](capturas/manual/12-carpeta-privada.png)

### Transcripción o anotaciones de la entrevista

Al final del expediente, el evaluador asignado (o el analista) puede guardar la transcripción o
sus anotaciones de la entrevista en TXT, PDF o Word, de hasta 5 MB.

1. Selecciona el archivo.
2. Indica **cómo autorizó el candidato** el registro: verbal al inicio de la entrevista grabada,
   por escrito o por correo.
3. Marca **Confirmo que el candidato autorizó el registro y el uso de la transcripción** y pulsa
   **Guardar transcripción**. Sin esa confirmación el botón no se habilita y la API rechaza el
   archivo.

El expediente muestra el archivo, el medio de autorización, quién la registró y cuándo.
**Reemplazar** sube una nueva versión y **Eliminar** la borra, por ejemplo si el candidato retira
su autorización. Cada acción queda en la bitácora. La jefatura no puede ver ni descargar la
transcripción.

![Transcripción guardada con su autorización](capturas/manual/23-transcripcion.png)

## 9. Agenda de entrevista con Google Calendar y Meet

Requiere una solicitud activa con evaluador asignado.

1. En **Fecha y hora de evaluación**, pulsa **Programar fecha**. Elige fecha, hora y duración
   (hora de Santiago).
2. Pulsa **Revisar programación**, comprueba los datos y luego **Confirmar programación**.
3. El sistema crea el evento en Google Calendar con un enlace de **Google Meet** e invita al
   candidato y al evaluador. En la ficha aparecen **Unirse a Google Meet**, **Ver en Google
   Calendar** y la lista de invitados.
4. **Cambiar fecha** reprograma el mismo evento (Google avisa a los invitados).
   **Cancelar programación** lo elimina y envía el aviso de cancelación.
5. **Consultar estado del calendario** compara lo guardado con Google Calendar. Si la
   sincronización falla, aparece el error con **Reintentar sincronización**; la fecha queda
   guardada igual.

En la demo aislada el calendario funciona en simulación, por eso la captura muestra
**Evento simulado**.

![Entrevista programada en la ficha de la solicitud](capturas/manual/13-agenda-entrevista.png)

## 10. Informe psicolaboral y apoyo de IA

Lo usa el evaluador asignado (y el administrador).

1. Escribe en **Apuntes de la entrevista** tus observaciones.
2. Opcional: en **Instrucciones adicionales para la IA** indica el estilo ("más breve", "tono más
   formal"…).
3. Pulsa **Generar borrador con IA**. El borrador aparece marcado como generado por IA: revísalo,
   corrígelo y pulsa **Guardar informe**.
4. **Evaluación de apoyo con IA** calcula una nota de ajuste al cargo a partir del CV y del
   informe de entrevista. Necesita ambos documentos cargados. Revisa la propuesta antes de
   **Confirmar y guardar**.
5. **Sugerir preguntas** propone preguntas para la entrevista y verificaciones de los requisitos
   pendientes.

La IA es una herramienta de apoyo: la contratación o el descarte siempre es una decisión humana,
y el informe final es responsabilidad del profesional.

![Informe psicolaboral con borrador y evaluación de apoyo con IA](capturas/manual/15-informe-ia.png)

## 11. Evaluaciones y cierre del proceso

- **Nueva evaluación** registra la fecha y el estado de cada evaluación del evaluador.
- Cuando el proceso termina, el analista usa **Marcar finalizada** y registra el resultado con
  **Marcar aprobada** o **Marcar rechazada**. El candidato recibe el correo correspondiente.
- Una solicitud finalizada queda en modo lectura: la agenda y las evaluaciones se consultan, pero
  no se modifican.

![Evaluaciones del evaluador](capturas/manual/16-evaluaciones-humanas.png)

![Solicitud finalizada en modo lectura](capturas/manual/21-solicitud-finalizada.png)

### Bitácora del proceso

Al final del detalle, **Bitácora del proceso** muestra cada acción sobre la solicitud, de la más
reciente a la más antigua, con la fecha, quién la hizo y su rol: postulación, asignación o cambio
de evaluador, observaciones, cambios de estado y resultado, continuidad de la preselección,
entrevistas programadas, reprogramadas o canceladas, documentos subidos, evaluaciones e informe.
Se ven los 8 registros más recientes; **Ver los N registros** muestra el resto. Los registros no
se pueden editar ni borrar, y la jefatura también puede consultarlos.

![Bitácora del proceso con fecha, autor y acción](capturas/manual/22-bitacora.png)

## 12. Correos automáticos

El sistema envía correos reales con Resend en cada evento del proceso y los registra en
**Notificaciones por correo** del detalle:

| Evento | Destinatario |
|---|---|
| Postulación recibida | Candidato |
| Nueva postulación | Analista |
| Evaluador asignado | Evaluador |
| Entrevista programada, reprogramada o cancelada | Candidato y evaluador |
| Avance, aprobación o rechazo | Candidato |

Cada registro indica si fue **Enviado**, **Simulado** o si **falló**, con el motivo. Un error de
correo nunca bloquea el proceso.

## 13. Acceso de jefatura

La jefatura entra con su cuenta corporativa y ve **Inicio** y **Panel**. Un aviso recuerda que el
acceso es de solo consulta: puede revisar el avance, la agenda, la carga de los evaluadores y los
resultados, pero no ve CV ni informes y no tiene botones de acción.

![Dashboard de jefatura, solo consulta](capturas/manual/17-dashboard-jefatura.png)

![Detalle de solicitud visto por jefatura](capturas/manual/18-detalle-jefatura.png)

## 14. Administración de usuarios

Solo para el administrador, en **Usuarios**.

- La tabla muestra nombre, correo, rol, estado y uso de cada cuenta.
- **Crear usuario** registra una cuenta de analista, evaluador, jefatura o administrador con
  correo @aquachile.cl.
- **Desactivar** (con confirmación) impide iniciar sesión, corta la sesión abierta y quita la
  cuenta de los selectores, pero conserva su nombre en el historial. **Reactivar** la devuelve.
- **Eliminar** solo aparece en cuentas sin historial. Las que ya participaron en algún proceso
  se desactivan, para no perder la trazabilidad.
- Protecciones: no puedes desactivar tu propia cuenta, siempre queda un administrador activo, y
  un evaluador con solicitudes abiertas debe reasignarlas primero.

![Administración de usuarios](capturas/manual/19-usuarios-admin.png)

![Crear usuario interno](capturas/manual/20-crear-usuario.png)

## 15. Errores frecuentes

| Situación | Qué hacer |
|---|---|
| No aparece una oferta | Limpia los filtros. Puede haber vencido su plazo o haberse cerrado. |
| "Esta oferta ya no recibe postulaciones" | La oferta se cerró o venció su plazo mientras postulabas. |
| El CV se rechaza | Verifica que sea PDF, DOC o DOCX, de menos de 5 MB y que se pueda abrir. |
| "Usa tu correo corporativo @aquachile.cl" | Ingresa con tu correo corporativo o pide al administrador que autorice tu cuenta de prueba. |
| "La cuenta fue desactivada" | Contacta al administrador. |
| Caducó la sesión | Vuelve a iniciar sesión. |
| No ves una solicitud (evaluador) | Solo ves las que tienes asignadas; consulta al analista. |
| La fecha de la entrevista se rechaza | Usa una fecha futura y una hora válida en Santiago. |
| Falló la sincronización con Google Calendar | La fecha queda guardada; pulsa **Reintentar sincronización**. |
| Falla la IA | Tus apuntes se conservan; reintenta o redacta el informe manualmente. |
| No puedo desactivar a un evaluador | Tiene solicitudes abiertas: reasígnalas antes. |

## 16. Glosario

- **Solicitud:** ficha que vincula a un candidato con su proceso de evaluación.
- **Expediente:** carpeta privada con el CV, la pauta, el informe y la transcripción de la entrevista.
- **Preselección:** comparación automática de lo declarado por el candidato con los requisitos
  de la oferta.
- **Evaluador:** psicólogo o profesional que entrevista y redacta el informe.
- **Apoyo IA:** propuesta orientativa que el profesional revisa y corrige antes de guardar.
- **Simulación:** modo de la demo en que correo y calendario se registran sin enviarse.
