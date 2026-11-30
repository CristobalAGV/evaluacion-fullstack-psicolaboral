# AquaChile EA3 — revisión humana editable de resultados IA

Implementación y validación local sobre `cc3989ed7dfda537cc9649a8ac2aedd9313036df`, rama `feat/redisenio-visual-aquachile`. La implementación inicial no hizo commit, push ni despliegue; la publicación posterior fue autorizada por separado y no constituye una validación funcional de IA en producción. No se hicieron llamadas reales a IA ni conexiones directas a Atlas, no se abrió ningún `.env` real ni se tocó el expediente productivo mencionado por el titular. Se conservaron los ocho archivos ajenos sin seguimiento y las evidencias anteriores.

## Diagnóstico comprobado

`frontend/src/components/EvaluacionIa.jsx` sólo mostraba el resultado mediante párrafos, listas y barras en `VistaEvaluacion`. No existían entradas ni `onChange` para resumen, justificaciones o recomendaciones. **Era una vista intencionalmente estática, no un bloqueo causado por campos disabled/readOnly.** Confirmar enviaba el objeto generado sin un paso de edición textual.

`InformePsicolaboral.jsx` ya cargaba las secciones en textareas con `onChange` y guardaba el estado React corregido. Las restricciones de permiso, petición en curso y solicitud finalizada eran válidas. Las pruebas del recorrido editable anterior y nuevas pruebas de tres secciones confirman su funcionamiento. No se accedió al caso productivo ni se puede atribuir su situación concreta a un permiso o estado sin inspeccionarlo. Se conserva ese editor y se añade trazabilidad y protección explícita del borrador.

La persistencia anterior almacenaba contenido/modelo y la última persona/fecha de guardado, pero no separaba de forma fiable resultado original y revisión. Además, la normalización de generación infiere `puntaje:null` desde el texto «Sin evidencia suficiente»; reutilizarla para toda edición impediría corregir libremente justificaciones de competencias con puntaje null o cambiaría los puntajes según la redacción. La revisión textual tiene ahora una validación separada.

## Flujo implementado

1. Generar conserva los contratos estructurados Groq/Gemini y devuelve el contenido normalizado existente más un `generacionIa` opcional. No guarda un informe/evaluación ni lo marca revisado.
2. El informe carga sus secciones directamente en campos editables. La evaluación de apoyo ofrece **Editar borrador** para resumen, justificaciones, fortalezas, áreas y recomendaciones; **Ver borrador** permite comprobar el resultado sin perder la edición.
3. Los puntajes global y por competencia permanecen identificados como originales orientativos e inmutables. La valoración propia utiliza la evaluación humana existente. Una justificación corregida no recalcula el puntaje, incluido null.
4. **Confirmar y guardar revisión** guarda el texto revisado de la evaluación. En el informe se mantienen **Guardar informe / Guardar cambios**. El guardado es explícito y registra revisor/fecha; no contrata, descarta ni finaliza solicitudes.
5. Se puede **Descartar borrador**, editar un resultado guardado activo o **Cancelar edición** para volver a lo persistido, sin generar nuevamente. La evaluación guardada sólo se modifica En proceso, conforme a la regla previa. El informe conserva sus reglas existentes para solicitudes activas.
6. **Comparar con el contenido original conservado** muestra el original por separado. El texto actual y sus metadatos de revisión siguen distinguiéndose de él. Los originales históricos no disponibles se indican expresamente.
7. `FormularioProtegido` recibe una opción aditiva `cambiosPendientes`, usada únicamente por IA. Protege salida/recarga incluso si un borrador generado aún no se editó. El comportamiento predeterminado de otros formularios se mantiene. Descartar explícitamente retira el borrador y su protección.

La tarjeta de evaluación se reinicia por identificador de solicitud, evitando conservar el borrador de otra ficha. Los controles siguen las tarjetas, botones, tipografía y colores existentes; no se añadieron hojas CSS ni se rediseñó la navegación.

## Integridad, procedencia y persistencia

`backend/src/services/revisionIa.js` emite un comprobante HMAC-SHA256 con el secreto backend ya usado para JWT, con un prefijo de propósito independiente. **No es un JWT de autenticación**, no contiene la clave ni requiere nuevas credenciales/dependencias. Cubre original normalizado, modelo/proveedor, identificador de generación, fecha, usuario, solicitud y tipo de resultado. Una firma alterada, un cambio de usuario/solicitud/tipo o un original modificado se rechazan. No se registran comprobantes o contenidos en logs.

El comprobante acredita integridad del resultado conservado por el backend, **no certifica la validez profesional ni una respuesta remota por sí solo**: también puede emitirse para mocks y simulación. Los modelos `simulador-*` se identifican como proveedor simulado. La evidencia auténtica anterior sigue siendo un artefacto distinto y no se modifica.

Al guardar se valida el comprobante de una generación nueva o se reutiliza el original ya persistido. Modelo y puntajes deben coincidir con ese original. El servidor construye `revisionIa` con `original`, `originalVerificado`, `revisadoPor` y `revisadoEn`; no confía en revisor/fecha enviados por el navegador. El contenido de primer nivel es el texto humano actual y los puntajes originales, conservando los campos REST anteriores.

Los modelos `Informe` y `Solicitud.evaluacionIa` incorporan un subdocumento **opcional**, sin migración obligatoria. Los registros anteriores se leen sin modificación. Al revisarlos, se conserva el contenido existente como referencia histórica con `originalVerificado:false`: no se reconstruye o inventa el resultado IA perdido. Las altas desde clientes antiguos sin comprobante también quedan sin procedencia acreditada, nunca convertidas en generación autenticada. La interfaz muestra modelo informado/procedencia no acreditada cuando esa marca existe.

Cada reemplazo conserva la versión previa en `Informe.historialIa` o `Solicitud.historialEvaluacionesIa`, incluyendo contenido y metadatos. Son campos privados con `select:false`; no se añaden endpoints públicos ni se expone el historial por defecto. La UI compara el original de la generación actual; el historial completo queda conservado para una consulta autorizada posterior.

El informe usa la transacción existente `conEvaluacionActiva`, leyendo la versión previa dentro de ella. La evaluación mantiene filtros atómicos de estado/continuidad y añade comprobación de `__v` para detectar una actualización concurrente. Un conflicto no descarta el borrador local. JWT, asignación, roles y bloqueo al finalizar permanecen aplicados en backend. No se modifican evaluaciones humanas definitivas.

## Validación del contenido

- Informe: 1–20 secciones, títulos de hasta 150 caracteres y contenido de hasta 10000 por sección; al menos una sección con contenido. Los títulos de un original acreditado se conservan. Apuntes e instrucciones mantienen límites de 20000/2000.
- Revisión de apoyo: resumen no vacío de hasta 800 caracteres; justificaciones no vacías de hasta 400; hasta ocho textos de 400 caracteres por lista. Se eliminan líneas vacías, sin truncar silenciosamente texto humano que exceda límites.
- Se rechazan cambios de puntajes/nombres de competencias y de modelo original. Los errores mantienen el borrador y no disparan nuevas generaciones.
- Los prompts diferencian experiencia declarada, evidencia disponible, competencias verificadas e información insuficiente. Prohíben convertir falta de evidencia en déficit acuícola o de liderazgo. Se mantienen prohibiciones de diagnósticos, inferencias sensibles y decisiones automáticas. Son instrucciones al modelo, no una garantía de cumplimiento semántico: la revisión humana sigue siendo necesaria.

## Pruebas locales y resultados

Backend completo: **251/251**, líneas **94,58 %**, ramas 86,18 %, funciones 96,16 %. Son 22 pruebas unitarias nuevas además de ampliar la prueba HTTP Groq existente. La nueva validación cubre firma/modelo/puntajes manipulados, tipos/límites, legacy, null, procedencia y metadatos. La prueba HTTP recorre generación mock, JWT/roles, revisión/recarga, archivo de versiones, revisor autenticado, continuidad/cierre y ausencia de cambios de decisión o llamadas adicionales al proveedor. Tras revisar compatibilidad se repitió backend completo con cobertura, conservando `contenido` opcional/vacío por sección si otra tiene texto, como permite el contrato existente.

Frontend pertinente: las 48 pruebas existentes de informe/evaluación/marcado pasaron; las 19 de revisión nueva y procedencia Groq también. La prueba nueva comprueba todos los campos de texto, originales separados, puntajes, guardado/recarga, cancelación, guardias de salida/recarga, permisos, finalización, legacy y cambio de solicitud. Sólo se actualizaron seis expectativas del texto del botón de confirmación; no se eliminaron aserciones.

Frontend completo: **454/454**, 29 archivos, sin fallos, en 189,35 s. Líneas **96,69 %** (1260/1303), ramas 89,98 %, funciones 95,01 %. Son diez casos nuevos sobre la referencia de 444. Los patrones de cobertura y el umbral de líneas del 85 % no se modifican. La ejecución usó un worker y un límite de pruebas acotado de 15 s, como la validación previa, sin cambiar timeouts de la aplicación.

Lint frontend sin errores, con los dos avisos Fast Refresh preexistentes. Lint de los archivos backend cambiados sin errores, con cuatro avisos preexistentes (tres parámetros catch sin usar y un import sin usar). Sintaxis JS/MJS verificada. Build final con `NODE_ENV=production`: **148 módulos, JS 428,33 kB**, correcto. Se repitió el build con ese entorno explícito después de detectar que el entorno test incluía React de desarrollo; no se cambió el código ni se elevó el límite de chunks. El verificador de código/bundle no encontró referencias a claves/canarios de Groq/Gemini.

Todas las pruebas usan el bloqueo externo `backend/scripts/ia/bloqueo-red.cjs`, proveedores mock y MongoDB efímero local cuando corresponde. Binario MongoDB 8.0.38 con SHA-256 `33F04B3C295BA02D39683507C39132A27D38D2D19E5D0711971F3CB2569BCA68`, versión comprobada y descargas automáticas desactivadas. Vite usa la configuración temporal con `envDir:false`; no carga `.env` reales. Reportes ignorados: `.tmp/revision-humana-ia/`.

## Limitaciones y comprobación manual posterior

### Defecto crítico reproducido antes de publicar

La comprobación offline contra el controlador original de `cc3989e` confirmó que un frontend nuevo puede recibir HTTP 200 al guardar contra ese backend, pero una justificación revisada que empieza por «Sin evidencia suficiente» convierte un puntaje original 70 en null y no se guarda la trazabilidad. También el frontend anterior descarta el comprobante nuevo al construir el PUT, por lo que el original generado no puede reconstruirse desde el texto ya editado. No se usó ninguna base ni proveedor en esa reproducción; registro local en `.tmp/publicar-revision-humana/incompatibilidad-reproducida.json`.

Se corrige antes de publicar mediante rutas explícitas del protocolo de revisión. Generar y guardar desde el frontend nuevo utilizarán `/informe/revision[/generar]` y `/informe/evaluacion/revision[/generar]`. Los GET existentes se conservan. El backend anterior no tiene las rutas nuevas y responde 404 sin escribir; el backend nuevo rechaza los POST/PUT antiguos con 426 y un mensaje de recarga, sin ejecutar generación ni guardado. Los controles existentes conservan sus borradores ante esos errores y no hay fallback automático a rutas antiguas. Se trata de una incompatibilidad **controlada de escritura**, necesaria para impedir corrupción; una pestaña antigua debe recargarse.

Así, si Vercel termina primero, no se escribe contra el backend anterior; si Render termina primero, las pestañas antiguas no pueden modificar registros mediante el contrato previo. Después de ambos despliegues se recarga la interfaz. La protección se validó con mocks y MongoDB efímero, sin pausar servicios ni cambiar variables o configuración de plataformas. El inventario ampliado identifica cada archivo necesario.

### Validación final de transición, previa al commit autorizado

Se repitieron suites completas y cobertura porque hubo un cambio funcional crítico: **backend 251/251, líneas 94,27 %, ramas 86,19 %, funciones 94,96 %; frontend 460/460, líneas 96,69 %, ramas 90,05 %, funciones 95,01 %**. Total **711** casos, ninguno fallido u omitido. Los seis nuevos casos frontend verifican las cuatro URLs del protocolo sin fallback y la conservación de la edición de informe/apoyo ante un backend anterior. La prueba HTTP existente exige 426 y ausencia de escrituras/generaciones para clientes anteriores, incluso con trazabilidad ya guardada.

Las cifras anteriores de 251/454 y 94,58/96,69 pertenecen a la implementación previa a esta protección. La cobertura final se recalculó sobre el árbol ampliado; no se cambiaron patrones, exclusiones ni el umbral de líneas del 85 %. La prueba OpenAPI fue adaptada para verificar los cuatro rechazos intencionales sin eliminar las comprobaciones de las operaciones activas.

Build final correcto: 148 módulos y JS 428,36 kB; lint sin errores, mismos cuatro avisos backend y dos frontend previos. Sintaxis, `git diff --check` y verificación de código/bundle sin secretos correctos. Logs de esta ronda: `.tmp/publicar-revision-humana/`. No se reutilizan cifras antiguas como una ejecución nueva.

No es posible recuperar originales IA que nunca se guardaron en registros antiguos. Rotar `JWT_SECRET` invalida comprobantes de borradores todavía sin guardar; la edición se conserva en frontend y el servidor devuelve error controlado. Los originales ya persistidos no dependen de volver a verificar ese comprobante. El historial crece con las revisiones y requiere una política de archivo para un uso prolongado; no se borran versiones para acotarlo silenciosamente.

Con la protección de protocolo añadida, los despliegues pueden terminar en cualquier orden: las combinaciones no compatibles fallan sin escribir ni volver automáticamente a la API antigua. Las pestañas anteriores deben recargarse después del despliegue. Un rollback completo de backend/frontend a `cc3989e` vuelve a habilitar sus escrituras antiguas y requiere detener las revisiones para no descartar metadatos nuevos. No se ejecutó ese rollback.

Estas pruebas locales no acreditan una revisión autenticada ni una generación nueva en producción. El estado de publicación y los smoke tests públicos se registran separadamente; no sustituyen esa comprobación funcional. Las credenciales antiguas siguen con rotación pendiente por decisión del titular; no se modificaron ni se declara resuelto ese riesgo.

Para revisar localmente, con datos ficticios y proveedor interceptado:

1. Usar un evaluador responsable/admin y una solicitud activa; En proceso para editar apoyo ya guardado. Mantener continuidad autorizada cuando corresponda. No utilizar el expediente productivo citado por el titular.
2. Generar un borrador con el mock. En informe, cambiar las tres secciones y guardar. Recargar: debe mantenerse el texto corregido y poder compararse con el original.
3. En apoyo, pulsar Editar borrador y modificar resumen, justificaciones y listas. Comprobar que no hay inputs de puntajes y que null permanece null. Confirmar y guardar revisión; recargar y comparar texto/modelo/original/revisor/fecha.
4. Editar una revisión guardada y cancelar; debe reaparecer lo guardado. Con un borrador pendiente, intentar salir/recargar y cancelar la salida; el contenido debe conservarse.
5. Con rol no autorizado o solicitud Finalizada, comprobar sólo lectura. Revisar un registro anterior: debe explicar la falta de un original acreditado.
6. Verificar que editar/guardar realiza PUT y no un nuevo POST de generación. No probarlo con claves reales ni usar producción antes de una autorización específica de publicación y prueba.

## Archivos del cambio

- Backend: controlador de informes, modelos Informe/Solicitud, nuevo esquema RevisionIa, nuevo servicio revisionIa, prompts de servicioIa y OpenAPI.
- Frontend: EvaluacionIa, InformePsicolaboral, FormularioProtegido, OrigenIa, servicio informeService y nuevos EditorEvaluacionIa/RevisionIa.
- Pruebas: nuevo revisionIa.test.js, ampliación de ea3.test.js, nueva revision-humana-ia.spec.jsx y ajuste de nombres de botón en las dos pruebas de evaluación existentes.
- Documentación: este informe. Sin cambios de dependencias, secretos, CSS, funcionalidades ajenas a IA o archivos académicos anteriores.

Inventario exacto de los **24 archivos de esta corrección**, sin incluir los ocho archivos preexistentes ajenos. Los cuatro adicionales al inventario inicial son necesarios para la protección de transición: rutas backend y las pruebas EP2, OpenAPI e informe afectadas. OpenAPI exige 426 y ausencia de éxito 2xx exactamente en las cuatro operaciones antiguas; conserva las aserciones de éxito para todas las demás y verifica también seguridad/parámetros/referencias. No hay otros cambios funcionales:

```text
backend/src/controllers/informeController.js
backend/src/models/Informe.js
backend/src/models/RevisionIa.js
backend/src/models/Solicitud.js
backend/src/openapi.js
backend/src/routes/solicitudRoutes.js
backend/src/services/revisionIa.js
backend/src/services/servicioIa.js
backend/test/ea3.test.js
backend/test/ep2.test.js
backend/test/openapi.test.js
backend/test/revisionIa.test.js
docs/revision-humana-editable-ea3.md
frontend/src/components/EditorEvaluacionIa.jsx
frontend/src/components/EvaluacionIa.jsx
frontend/src/components/FormularioProtegido.jsx
frontend/src/components/InformePsicolaboral.jsx
frontend/src/components/OrigenIa.jsx
frontend/src/components/RevisionIa.jsx
frontend/src/pruebas/evaluacion-ia-marcado.spec.jsx
frontend/src/pruebas/evaluacion-ia.spec.jsx
frontend/src/pruebas/informe-psicolaboral.spec.jsx
frontend/src/pruebas/revision-humana-ia.spec.jsx
frontend/src/services/informeService.js
```
