# AquaChile EA3 · Diagnóstico offline del timeout de Gemini

Complemento posterior: la [preparación local de la integración](integracion-gemini-preparacion-ea3.md) documenta los límites corregidos, pruebas y ejecutor futuro. Se mantiene este diagnóstico histórico: el límite conocido fue local y la causa de fondo de la demora sigue sin determinarse. No se ejecutó otra llamada real.

**Estado de la evidencia · generación real pendiente de acreditar.** La autorización anterior se consumió al iniciar el único despacho. Este diagnóstico es de solo lectura sobre el código y la evidencia local. Se efectuaron **cero peticiones nuevas a Gemini**.

## Qué se pudo establecer

| Pregunta | Resultado sustentado |
|---|---|
| ¿Dónde venció el tiempo? | En el **transportador temporal de la prueba**, que combinó la señal del servicio con un plazo de 35 segundos. El servicio, al reconocer la cancelación como timeout, devolvió un error de aplicación **504 local**. Su presupuesto habitual para el principal es de 90 segundos; el plazo de prueba era más corto. |
| ¿Se inició la petición? | El registro local muestra `despachoIniciado=true` y un intento reservado antes de invocar el transportador HTTPS. Se inició un despacho local. Ese registro no acredita que se completara el envío de los bytes ni que Google recibiera la petición. |
| ¿Qué efecto tuvo la cancelación? | El transportador terminó localmente con `timeout_o_abortado`. No se registró un callback de respuesta ni cabeceras HTTP. El temporizador aborta la solicitud del cliente. No existe telemetría que confirme el cierre del socket ni la detención de un procesamiento remoto, si lo hubo. |
| ¿Hubo error de red, credencial o modelo? | No hay código DNS, TCP o TLS registrado, ni HTTP 401, 403, 404, 429 o 503 del proveedor. Se confirmó localmente la presencia de una clave y el modelo solicitado `gemini-3.8-flash`. Eso no valida acceso, disponibilidad ni cuota. |
| ¿El contrato devolvió datos útiles? | Se verificó offline el contrato de entrada del borrador y el manejo de un 503 simulado. No hubo JSON remoto que validar. Los indicadores de contrato del registro quedaron sin acreditar, no representan una respuesta malformada observada. |

Fuentes: [registro académico del intento](evidencia-gemini-real-ea3.md), [implementación del servicio](../backend/src/services/servicioIa.js) y [controlador de informes](../backend/src/controllers/informeController.js). El archivo temporal de resultado conserva solo modelo, hora, contador, estados y resultado del transporte.

## Hipótesis que siguen abiertas

- El tiempo consumido pudo corresponder a resolución DNS, conexión TCP, negociación TLS, envío o espera del primer byte. No se midieron esas fases.
- Una ruta de red lenta o filtrada, o una espera remota mayor a 35 segundos, son compatibles con los datos. Ninguna quedó confirmada.
- La compatibilidad del modelo, su acceso para la clave y la cuota siguen sin confirmar. El intento no devolvió una respuesta que permita atribuirles el fallo.

En la ejecución anterior, el servicio normalizó el error a 504. Su lógica habitual puede tratar 429, 503 y 504 con reintentos según configuración y usar un modelo de respaldo. Para ese intento se vaciaron las esperas y el respaldo, y el guardia local impidió una segunda solicitud. Se mantuvo el prompt real y se acotó la salida a 900 tokens.

## Procedimiento preparado para una futura autorización

1. **Autorización nueva y explícita.** Acordar modelo, titular de la cuota, datos ficticios y un máximo de **un solo POST**. El diagnóstico actual no habilita su ejecución.
2. **Aislamiento previo.** Ejecutar solo `generarBorradorInforme` en un proceso temporal. Leer únicamente la clave local autorizada en memoria; no cargar la configuración completa del servidor, iniciar Express, importar persistencia ni habilitar otros proveedores. Usar cargo, familia y apuntes ficticios sin adjuntos.
3. **Límite verificable.** Establecer `GEMINI_ESPERAS_REINTENTO_MS` y `GEMINI_MODEL_RESPALDO` vacíos. Inyectar un transportador de un solo uso, sin redirecciones y sin reintentos implícitos. Restringirlo al endpoint de generación del modelo aprobado. Adquirir una reserva local exclusiva antes de despachar y considerar consumida la autorización en ese momento. Verificar el guardia con dobles sin red antes del intento. Evitar consultas de descubrimiento.
4. **Presupuesto propuesto.** Limitar a **75 segundos** desde el despacho, por debajo de los 90 segundos del servicio para el principal sin respaldo. El aumento frente a 35 segundos deja más margen para conexión y generación. No garantiza que responda. Mantener un esquema de tres secciones breves, tope de 900 tokens y un límite de tamaño de respuesta.
5. **Observación por fase.** Usar un reloj monotónico para marcar creación del request, DNS del socket cuando corresponda, conexión TCP, TLS, `finish` de escritura local, cabeceras, fin de cuerpo, abort y cierre. `finish` no equivale a recepción remota. Registrar código de transporte y fase alcanzada, estado HTTP si existe, tiempo y contador. Omitir IP, identificadores de cuenta, encabezados, clave y cuerpos completos.
6. **Criterio de éxito.** Distinguir cabeceras HTTP, cuerpo completo, generación y validez. Exigir JSON con `secciones`, títulos esperados una sola vez y contenido utilizable en cada una; comprobar además la salida normalizada por el servicio. Revisar el texto: debe ceñirse a los apuntes, declarar falta de evidencia, omitir diagnósticos y evitar una decisión automática. Conservar un extracto depurado solo si pasa la revisión. No guardar informes ni decisiones.
7. **Cierre.** Con error, HTTP no exitoso o timeout, registrar el resultado disponible y detenerse. Para la presentación, usar el [recorrido sin red](escenario-demo-ficticio-ea3.md#ensayo-con-preguntas-simuladas-en-vivo).
