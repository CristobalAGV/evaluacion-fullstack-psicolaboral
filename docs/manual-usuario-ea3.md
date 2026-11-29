# AquaChile EA3 · Manual de usuario

**DSY1104 · Desarrollo Fullstack II · Evaluación Parcial N.º 3**

Sistema académico de reclutamiento y evaluación psicolaboral.

Este manual cubre el portal de postulaciones y el trabajo de analistas, administradores y evaluadores. Para practicar, utiliza cuentas ficticias y archivos de prueba en un entorno aislado.

## 1. Acceso y roles

Abre el [portal publicado](https://evaluacion-fullstack-psicolaboral.vercel.app). **Ofertas laborales** se puede consultar sin cuenta. Para el panel interno, abre [Inicio de sesión](https://evaluacion-fullstack-psicolaboral.vercel.app/login), completa **Correo** y contraseña y pulsa **Ingresar**. Usa **Cerrar sesión** al terminar.

| Usuario | Acciones principales |
|---|---|
| Postulante | Consultar ofertas publicadas y postular con un CV. |
| Analista | Gestionar ofertas y solicitudes, asignar evaluadores, gestionar la agenda, autorizar continuidad y registrar el resultado final. |
| Administrador | Gestionar el flujo, crear cuentas de analista o evaluador y ejercer los permisos administrativos adicionales. |
| Evaluador | Consultar solicitudes asignadas y sus adjuntos, registrar evaluaciones y usar el apoyo IA cuando corresponda. Puede consultar la agenda. |

[Pantalla de inicio de sesión EA3](capturas/ea3-final/01-inicio-sesion.png).

## 2. Portal público y postulación

1. En [Ofertas laborales](https://evaluacion-fullstack-psicolaboral.vercel.app/ofertas), busca por cargo o palabra clave. Puedes combinar filtros por área, familia, región y modalidad. Pulsa **Buscar**.
2. En la tarjeta de una vacante, pulsa **Ver oferta**. Revisa ubicación, modalidad, perfil, funciones y requisitos. El detalle muestra los datos publicados de la oferta.
3. Pulsa **Postular**, completa los datos de contacto y declara los antecedentes que correspondan a los requisitos. Adjunta un CV de prueba en PDF, DOC o DOCX de hasta 5 MB.
4. Pulsa **Enviar postulación** y espera la confirmación. El aviso de correo se registra en simulación; la confirmación en pantalla acredita la recepción de la postulación.

[Portal con filtros](capturas/ea3-final/05-portal-filtros.png) · [Detalle de oferta](capturas/ea3-final/06-detalle-oferta.png) · [Formulario de postulación](capturas/ea3-final/07-formulario-postulacion.png) · [CV adjunto](capturas/ea3-final/21-postulacion-cv-adjunto.png) · [Postulación recibida](capturas/ea3-final/22-postulacion-confirmada.png).

## 3. Gestión de ofertas y solicitudes

1. En **Gestionar ofertas**, abre **Nueva oferta**. Completa la ficha o usa **Cargar ejemplo ficticio** en una demostración aislada. Revisa los requisitos estructurados si se usará preselección.
2. Pulsa **Guardar oferta** y vuelve al listado. Desde ahí puedes **Publicar**, **Despublicar** o **Archivar**. Solo las ofertas publicadas aparecen en el portal.
3. En **Inicio** consulta los indicadores del dashboard. En **Panel** busca, filtra y abre una solicitud con **Ver detalle**. Las columnas son **Pendiente**, **En proceso** y **Finalizada**.
4. Para crear una ficha manual, usa **Nueva solicitud**. Para asignar o cambiar al evaluador de una ficha existente, usa la acción junto a **Profesional responsable** y guarda los cambios. Programa la entrevista después, desde el detalle.

[Dashboard EA3](capturas/ea3-final/02-dashboard.png) · [Creación de oferta](capturas/ea3-final/03-crear-oferta.png) · [Oferta publicada](capturas/ea3-final/04-oferta-publicada.png) · [Solicitud en proceso](capturas/ea3-final/09-solicitud-en-proceso.png). El [panel EP2](capturas/panel-kanban.png) se conserva como referencia histórica.

## 4. Expediente y preselección

En **Expediente del postulante** se muestran el contenedor lógico y los archivos asociados. Pulsa **Descargar** junto al CV o el informe Word, o **Descargar pauta de entrevista** para la pauta de la familia, cuando estén disponibles. El sistema valida la sesión y los permisos para cada descarga. Si un archivo histórico aparece sin disponibilidad, informa al equipo responsable.

En **Preselección de requisitos**, revisa la clasificación, el porcentaje y lo cumplido, incumplido o pendiente de información. **Revisión** puede indicar un antecedente sin declarar. Analista y administrador pueden usar **Continuar a evaluación** y justificarlo cuando corresponda. La preselección orienta la revisión humana.

![Expediente con contenedor privado y CV ficticio](capturas/ea3-final/08-expediente-cv.png)

[Descarga del CV autorizada en el navegador](capturas/ea3-final/15-descarga-cv.png).

## 5. Evaluaciones, informes e IA

- **Evaluación humana.** El evaluador asignado o el administrador registra una evaluación desde **Nueva evaluación**, revisa el estado y confirma el registro. El resultado final pertenece al flujo de gestión.
- **Informe de entrevista Word.** Descarga la pauta si existe, complétala y usa **Subir informe de entrevista**. El adjunto y el informe psicológico del sistema se guardan por separado.
- **Informe psicolaboral.** Completa los apuntes y, si corresponde, usa **Generar borrador con IA**. Revisa los textos antes de pulsar **Guardar informe**. En una solicitud activa, **Editar informe** permite editar una versión guardada de acuerdo con tus permisos.
- **Preguntas y evaluación de apoyo.** **Sugerir preguntas** muestra preguntas generales y verificaciones de requisitos, cuando corresponda. Para **Generar evaluación con IA**, verifica que existan el CV y el informe Word requeridos. Revisa el borrador antes de **Confirmar y guardar**. El profesional verifica toda propuesta de Gemini y la decisión final es humana.

[Informe psicolaboral guardado](capturas/ea3-final/10-informe-psicolaboral.png) · [Preguntas con Gemini simulado](capturas/ea3-final/11-gemini-simulado.png).

## 6. Agenda y cierre

1. En una solicitud activa con evaluador asignado, pulsa **Programar fecha**. Selecciona fecha, hora y duración en **America/Santiago**.
2. Pulsa **Revisar programación** y comprueba los datos. Usa **Confirmar programación** para guardar la fecha, el evento simulado y el aviso simulado cuando corresponda.
3. Para reprogramar, usa **Cambiar fecha** y repite la revisión. Para cancelar, pulsa **Cancelar programación** y **Confirmar cancelación**.
4. Usa **Consultar estado del calendario** para ver el estado guardado. Si la consulta responde, aparece **Estado del calendario actualizado.** Una consulta fallida conserva el último resumen visible y muestra el error.
5. En una solicitud **Finalizada**, la agenda y las evaluaciones cerradas se consultan en lectura. Administrador y analista mantienen las correcciones autorizadas de gestión y pueden registrar el resultado humano desde **Marcar aprobada** o **Marcar rechazada**.

![Confirmación de agenda con datos ficticios](capturas/agenda/revision-390.png)

La [cancelación simulada](capturas/agenda/cancelada-390.png) corresponde a la demo anterior. La revisión actual muestra la [confirmación al consultar](capturas/ea3-final/12-consulta-agenda.png) y la [agenda finalizada en lectura](capturas/ea3-final/13-agenda-finalizada.png).

## 7. Errores frecuentes

| Situación | Acción |
|---|---|
| No aparece una oferta | Limpia filtros y comprueba si sigue publicada. |
| El CV se rechaza | Verifica formato, tamaño y que el archivo se pueda abrir. |
| Caducó la sesión o falta permiso | Ingresa nuevamente si caducó. Para una solicitud ajena, consulta con el equipo de gestión sobre la asignación. |
| La fecha es inválida | Usa una fecha futura y una hora válida para Santiago. Las horas ambiguas o inexistentes durante un cambio de horario se rechazan. |
| Falla Gemini | Conserva tus apuntes, revisa los requisitos y continúa con criterio profesional. |
| Falla la consulta de agenda | Lee el error, conserva el resumen visible y vuelve a consultar cuando la conexión se recupere. |

## Glosario

- **Solicitud** · Ficha que vincula al postulante con su proceso y evaluador.
- **Expediente** · Referencias a documentos privados y a la pauta de entrevista.
- **Preselección** · Comparación de los antecedentes declarados con requisitos de la oferta.
- **Simulación** · Registro interno de un evento o aviso sin comunicación al proveedor.
- **Apoyo IA** · Propuesta orientativa que requiere revisión profesional.


## Interfaz AquaChile Talent

La interfaz integrada usa navegacion lateral para el area privada y navegacion publica para las ofertas. El dashboard limita los accesos de gestion segun rol. Las tarjetas permiten abrir el detalle o comenzar una postulacion.

En la solicitud, el selector contextual permite recorrer resumen, preseleccion, documentos, agenda, Preguntas IA y evaluaciones autorizadas. La IA es apoyo y requiere revision humana. Agenda, correo y Calendar pueden aparecer simulados. Las capturas EA3 originales se conservan como evidencia historica.
