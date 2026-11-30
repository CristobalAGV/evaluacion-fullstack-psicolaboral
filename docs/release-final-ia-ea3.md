# AquaChile Talent EA3 — preparación del release IA

30 de noviembre de 2026. Preparación **local**, sin commit, staging, push, merge, cambio de rama ni despliegue. No se modificó Render/Vercel ni se accedió a Atlas. Cero llamadas nuevas a IA y cero HTTP externos durante esta consolidación. No se abrieron `.env` reales, no se leyeron credenciales del entorno ni se agregaron secretos.

## Resultado y alcance académico

Groq tiene [generación real acreditada](evidencia-groq-real-ea3.md) para el **borrador del servicio aislado**: `openai/gpt-oss-20b`, HTTP 200, TLS verificado, un despacho y 572 ms. Se conservaron originales y registros fallidos/prechecks; se copiaron sólo archivos ya depurados y datos ficticios a `docs/evidencias/groq-real-2026-11-30/`. El hash registrado de la respuesta remota se distingue del hash calculado de cada archivo de evidencia. Falta el cuerpo HTTP completo; no se reconstruyó.

Gemini permanece como alternativa exclusiva, sin generación remota exitosa EA3 acreditada. Preguntas y evaluación de apoyo Groq se probaron con mocks, no con esta llamada remota. La demo UI sin red es simulada. No se acredita despliegue de la nueva revisión ni el recorrido REST/JWT/UI conectado a Groq real.

El borrador tiene estructura válida, pero convierte ausencia de evidencia sobre infraestructura en un área de mejora. Esa inferencia no está justificada. También debe limitarse la mención de React/consultas a lo descrito en un ejercicio, sin inferir desempeño práctico. Las [observaciones técnicas](evidencias/groq-real-2026-11-30/observaciones-revision.md) y [plantilla académica manual](evidencias/groq-real-2026-11-30/revision-academica-pendiente.md) están separadas del original. **Revisión humana pendiente; no existe aprobación profesional.**

La [matriz EA3](matriz-cumplimiento-rubrica-ea3.md) registra el apoyo IA remoto y cobertura superior al 85 %. Eso aporta evidencia al indicador IA, sin atribuir una nota o el cumplimiento total: quedan exposición individual, revisión, paquete final y despliegue verificable.

## Inventario para el futuro commit

El manifiesto [release-ia-archivos.txt](release-ia-archivos.txt) contiene **rutas exactas relativas a la raíz**, una por línea. Incluye los cambios locales acumulados de Gemini/Groq, transporte/diagnóstico, tests, configuración de ejemplo, frontend IA, aislamiento de demo y documentación/evidencias. No es un resultado de `git add` ni un archivo de autorización.

Selección actual: **66 archivos: 26 modificados y 40 nuevos respecto de HEAD**. Además permanecen los ocho archivos ajenos excluidos. Es un inventario acumulado de la integración, no 66 modificaciones realizadas en esta consolidación. Se verificó la conservación de los 58 archivos con cambios/sin seguimiento presentes al iniciar; el código funcional y las pruebas conservan sus hashes iniciales.

Quedan expresamente **fuera de ese commit** estos ocho archivos preexistentes sin seguimiento, que se preservan intactos:

```text
frontend/src/config/estadosSolicitud.js
frontend/src/pages/Dashboard.css
frontend/src/pages/GestionOfertas.css
frontend/src/pages/Login.css
frontend/src/pages/OfertasPublicas.css
frontend/src/pages/Panel.css
frontend/src/pages/Postular.css
frontend/src/pages/SolicitudDetalle.css
```

No tienen referencias por sus rutas/nombres en el código frontend inspeccionado; no se añaden por pertenecer al directorio. No se alteraron ni eliminaron. Todos los demás archivos preexistentes sin seguimiento se conservan; los que corresponden a IA figuran explícitamente en el manifiesto.

Excluir siempre `.env` reales, claves, expedientes, CV privados, `node_modules`, `coverage`, `dist`, `.tmp`, respaldos y paquetes académicos anteriores. El inventario incluye sólo `.env.example` con valores ficticios. Las copias de evidencia son JSON/texto ficticio y una reserva vacía; no se agregan binarios de postulantes. Los artefactos temporales de auditoría no se incluyen.

Antes de crear el commit, revisar el manifiesto contra el estado vigente y no incorporar cambios adicionales por accidente. En la revisión futura autorizada puede usarse una selección explícita basada en ese manifiesto; **en esta sesión no se ejecutó ningún comando de staging**. No usar selección global ni limpieza destructiva.

## Auditoría de contratos y reglas conservadas

| Área | Resultado de inspección y evidencia local |
|---|---|
| REST | Mismos endpoints y cuerpos. Preguntas: `preguntas`, `modelo`, `preguntasVerificacion`; borrador: `secciones`, `modeloIa`, `generadoEn`; apoyo: campos normalizados existentes. No se expone `choices` ni la respuesta cruda. |
| JWT/roles | Router exige JWT y rol interno. Generar/guardar requiere evaluador responsable o admin; analista puede revisar según sus permisos y autorizar continuidad, sin recibir permiso nuevo de generación. |
| Reglas | Se mantienen continuidad manual ante excluyentes, bloqueo al finalizar, asignación y guardado separado. La IA no cambia preselección, estado, resultado final ni contratación/descartes. |
| Revisión | Avisos y edición/descarte/confirmación permanecen visibles. Una etiqueta de modelo no demuestra por sí sola autenticidad ni aprobación. |
| Transporte | Servicio selecciona proveedor explícito; sin selector conserva Gemini. No existe fallback cruzado. Guardias del ejecutor aislado no se instalan en el servidor normal. |
| Seguridad | Claves sólo backend; sin credenciales o endpoints directos de proveedor en frontend/bundle. Los errores se depuran y no devuelven cabeceras ni cuerpos externos crudos. |

La garantía **un POST, 40 s, sin reintentos** pertenece al ejecutor aislado. El adaptador normal usa fetch con presupuesto de 90 s y hasta dos reintentos explícitos configurables (45 s por intento), ruta 140 s y cliente 145 s. El [caso 421 observado en Node](revision-transporte-groq-ea3.md) muestra por qué una llamada a fetch no equivale siempre a un único POST: no atribuir al flujo productivo la exclusividad del ejecutor. No se cambió código funcional en esta consolidación.

## Validación aplicable

| Comprobación | Último resultado funcional completo |
|---|---|
| Backend | **229/229**, líneas **94,46 %**, ramas 85,29 %, funciones 95,97 % |
| Frontend | **444/444**, líneas **96,63 %**, ramas 89,75 %, funciones 94,83 % |
| Transporte/diagnóstico/loopback pertinentes | **48/48** |
| Lint | Archivos backend modificados sin incidencias; frontend sin errores y dos avisos Fast Refresh previos |
| Build y sintaxis | Build de 146 módulos y `node --check` correctos |

Son ejecuciones anteriores inmediatas del árbol funcional actual, con bloqueo externo, proveedores simulados y MongoDB efímero local verificado, sin Atlas. La repetición frontend completa usó un worker y timeout de pruebas de 15 s tras el timeout inicial de un caso a 5 s; sin alterar aserciones o umbrales. No se presentan como ejecución nueva de esta consolidación.

Esta fase sólo cambia documentación/evidencias. Se comprobaron JSON/estructura/coherencia, hashes de copias, integridad de originales y archivos preexistentes, referencias documentales, selección del futuro commit, frontend/bundle sin claves de proveedor y `git diff --check`. No se repiten innecesariamente suites o build. Si se cambia código después, validar el árbol exacto que se vaya a publicar.

Resultado del cierre documental: **tres originales del éxito y dos del fallo anterior intactos** por tamaño/hash/fecha; ocho archivos ajenos intactos; cero referencias locales a archivos faltantes en la selección; cero patrones sensibles detectados en el inventario; verificador de código frontend/bundle correcto; diff sin errores. El escaneo dirigido no abrió `.env` reales ni imprimió coincidencias/valores y no certifica la ausencia de secretos en toda la historia o plataformas remotas. Índice vacío, solicitudes nuevas cero.

## Configuración futura de Render — manual por el titular

**Procedimiento preparado, no aplicado.** Antes de guardar variables o publicar, cerrar los bloqueos de seguridad, identificar servicio/repo/rama y comprobar si guardar ajustes, un push o una acción del panel iniciará un deploy. No usar ese cambio como prueba de IA ni ejecutar el script real dentro del servicio productivo.

1. En el servicio web correcto, revisar configuración: raíz `backend`, Node compatible con el validado **24.19.0**, instalación reproducible `npm ci` y arranque `npm start` (equivale a `node src/server.js`). Son valores propuestos desde el repositorio, no ajustes remotos verificados. Render proporciona `PORT`.
2. En **Environment** del backend, el titular configurará estos valores. El texto entre ángulos es un marcador documental, **no una credencial utilizable**:

   ```dotenv
   IA_PROVEEDOR=groq
   GROQ_MODEL=openai/gpt-oss-20b
   GROQ_API_KEY=<secreto configurado manualmente por el titular>
   IA_HABILITADA=true
   GROQ_MAX_COMPLETION_TOKENS=4096
   GROQ_ESPERAS_REINTENTO_MS=
   ```

   El valor vacío del último ajuste desactiva los reintentos explícitos del adaptador; omitirlo utiliza `1000,2000`. Confirmar que el entorno conserva la variable definida vacía. Esto no promete eliminar reenvíos internos de fetch. Una operación normal del sistema no debe tratarse como la prueba autorizada de un POST.
3. Verificar sólo presencia/ámbito y configuración autorizada de `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` si se usa, y `CORS_ORIGIN` con el origen exacto de la web. No volcar secretos a logs, capturas o documentación ni consultar Atlas en esta preparación. La base debe soportar las transacciones/índices existentes; no hay migración nueva de IA.
4. Mantener `MAIL_MODE=simulation`, `MAIL_ENABLE_REAL_SEND=false`, `CALENDAR_MODE=simulation`, `CALENDAR_ENABLE_REAL_EVENTS=false`, `CALENDAR_TEST_REAL_SEND=false` y `GOOGLE_CALENDAR_OAUTH_LOCAL=false`. No activar correo o eventos por publicar IA.
5. Gemini no necesita clave para usar Groq. No reutilizar claves antiguas expuestas. Cambiar a Gemini requeriría selección explícita, clave vigente autorizada y comprobación propia de acceso/modelo. No hay respaldo automático desde Groq.
6. Guardar/aplicar sólo bajo autorización de despliegue. Registrar deploy ID, SHA y resultado del build sin valores secretos. No pulsar generación para comprobar la clave: cualquier prueba remota adicional requiere su autorización y alcance propios.

No se verificaron permisos, cuota vigente, secretos activos ni límites efectivos del hosting. El éxito local de 572 ms no elimina esos pendientes.

## Frontend equivalente — futura configuración Vercel

Raíz `frontend`, preset Vite o equivalente, instalación `npm ci`, build `npm run build`, salida `dist`; conservar rewrite SPA de `frontend/vercel.json`. En el ámbito del despliegue aprobado:

```dotenv
VITE_API_URL=https://<servicio-render-correcto>/api
VITE_IA_HABILITADA=true
```

Sustituir el marcador por el servicio confirmado; no publicar una URL de ejemplo ni dejar el fallback localhost. Vite lee estas variables **al compilar**: el cambio necesita build posterior autorizado. Confirmar que `CORS_ORIGIN` corresponde exactamente al origen Vercel. **No configurar `GROQ_API_KEY`, `GEMINI_API_KEY` ni variantes `VITE_*` de secretos en frontend**. El proveedor/modelo se elige exclusivamente en backend. No se modificó Vercel en esta fase.

## Git observado y plan posterior de publicación en main

Rama actual: `feat/redisenio-visual-aquachile`; HEAD `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`. Índice vacío. Referencias **locales almacenadas**, no consultas remotas: `main=850ba1036a436c8fc5a3aa9824f1a88362f935cd`, `origin/main=ae8a701a052c96031e3eed3b9b203c1eb8af54e4`; main local tiene 14 commits menos y cero exclusivos respecto de HEAD. No se deduce de ello el estado remoto actual ni permiso de publicación.

Plan, sin ejecutarlo:

1. El titular completa la revisión académica y decide sobre las correcciones propuestas en un archivo separado; para uso profesional, obtener la revisión real correspondiente. Resolver exposición previa de credenciales y permisos/configuración de plataformas.
2. Revisar el inventario y el diff final. Crear, sólo con autorización posterior, un commit en **esta rama** con esa selección explícita; revisar también el diff del índice antes del commit. Conservar los ocho archivos ajenos sin seguimiento, sin limpieza global. Registrar el SHA nuevo.
3. Bajo autorización de acceso remoto/publicación, consultar el main remoto vigente, comparar historia y políticas de PR/protección, y confirmar identidad con permiso de push. No reutilizar SHA/órdenes del plan histórico del 29-11 ni asumir fast-forward por las referencias locales.
4. Publicar la rama de trabajo y abrir una PR hacia main con alcance, evidencia auténtica y límites, pruebas referenciadas, bloqueos y rollback. Revisar cualquier Preview/Auto-Deploy que esa publicación pueda disparar. No actualizar main por fuerza ni incluir modificaciones ajenas a IA.
5. Tras aprobación y autorización explícita que abarque los despliegues automáticos, integrar conforme a las reglas del repositorio. Si main avanzó, revisar diferencias/conflictos y repetir los checks necesarios del árbol resultante. No hacer merge/rebase en esta preparación.
6. Verificar SHA de main y los deploy IDs/builds de Render y Vercel; evitar despliegues duplicados. Luego, dentro de un alcance de comprobación autorizado, comprobar salud, rutas públicas, CORS y acceso por roles con datos ficticios. No enviar datos reales a IA ni producir nuevas generaciones sin autorización independiente.
7. Registrar la revisión publicada y preparar, en un paquete **nuevo**, los entregables académicos requeridos. No modificar ni sobrescribir los ZIP/respaldos anteriores. Excluir secretos, dependencias y expedientes, y verificar hashes/extracción/instalación del paquete nuevo.

## Rollback preparado, no ejecutado

Antes de publicar, identificar y guardar de forma depurada el **último deployment sano de cada plataforma**, su SHA, deploy ID y compatibilidad frontend/API, además de presencia/nombres de configuración. No se conocen aquí los IDs activos ni permisos efectivos de rollback.

Ante una regresión, el titular debe detener nuevas generaciones y escrituras de demo. Bajo autorización operativa, deshabilitar IA con `IA_HABILITADA=false` y reinicio/redeploy correspondiente; recompilar frontend con `VITE_IA_HABILITADA=false` si se retiran controles. No altera expedientes, pero es una modificación productiva que no se realiza ahora.

Restaurar el deployment backend y frontend sano previamente identificado mediante el mecanismo disponible y autorizado de cada plataforma. Confirmar salud/CORS y compatibilidad de ambos. Un rollback de código **no restaura variables, cuotas, reservas ni datos**; nunca borrar reservas para repetir un intento. No revertir a credenciales expuestas ni restaurar datos de Atlas como parte del rollback de IA.

Si hay que corregir el repositorio, preparar una PR con reversión del commit o conjunto realmente publicado, según la estrategia de integración elegida y los commits posteriores. Revisarla y publicarla normalmente; sin reset destructivo, force push ni hashes históricos adivinados. Un revert también puede activar Auto-Deploy. Mantener la evidencia histórica del éxito y del incidente de rollback.

## Bloqueos y decisión

| Pendiente | Consecuencia |
|---|---|
| Rotación/revocación de credenciales previamente expuestas, todavía sin evidencia administrativa | **Bloquea producción.** Una clave nueva Groq no acredita revocación de secretos Gemini/Atlas/JWT/Resend/Calendar expuestos anteriormente. No se inspeccionaron ni modificaron. |
| Revisión humana del borrador y corrección/aceptación/rechazo explícitos | Pendiente para usarlo como contenido revisado; la generación técnica ya está acreditada. No bloquear falsamente el registro del original por no estar aprobado. |
| Permisos GitHub, main vigente, políticas de Preview/Auto-Deploy, configuración y rollback remoto | Sin comprobar en esta sesión; bloquean publicación automática. |
| Árbol/commit final, build publicado y recorrido con permisos en el entorno destino | Pendientes de la fase de publicación autorizada; una prueba aislada no los acredita. |
| Entregable nuevo y exposición individual de rúbrica | Pendientes de preparación/ejecución final; no se adjudica una nota. |

**Preparado localmente para revisión y futuro commit con el inventario explícito. Publicación en main y producción pendientes de cerrar estos bloqueos y de autorización posterior.** No se ejecutaron acciones productivas ni nuevas solicitudes de proveedores para preparar este release.
