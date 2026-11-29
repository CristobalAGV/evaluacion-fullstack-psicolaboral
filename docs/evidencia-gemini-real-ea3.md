# AquaChile EA3 · Intento único de verificación real de Gemini

**Resultado académico · VERIFICACIÓN NO COMPLETADA**

## Objetivo y entorno

El 29 de noviembre de 2026 a las 05:37:51 UTC se inició una prueba para verificar si el servicio de AquaChile podía obtener y validar un borrador de informe de Gemini. Se usó Node.js 24.19.0 desde la rama `docs/ea3-cierre-entrega` y la referencia `0406588`.

El ejecutor temporal importó **`generarBorradorInforme`** en [servicioIa.js](../backend/src/services/servicioIa.js), la función que invoca el controlador de informes. Usó el prompt y el esquema de AquaChile, con las tres secciones de respaldo del [esquema de familia](../backend/src/utils/estructuraInforme.js). La clave local se leyó en memoria y quedó fuera de los archivos de evidencia. La ejecución no inició Express, no importó modelos ni abrió conexiones a MongoDB. Calendar y correo quedaron en simulación, sin ejecutar ninguno de esos servicios.

## Datos enviados al transportador

- **Cargo y familia** · Analista de Sistemas, Tecnología.
- **Identidad** · El cuerpo omitió datos de identificación, contactos, CV y adjuntos.
- **Apuntes ficticios** · «Durante una entrevista académica simulada, la persona describió experiencia práctica en React, Node.js y consultas de bases de datos. Explicó cómo organizaría una API REST sencilla y cómo validaría formularios. Mostró conocimientos básicos de pruebas automatizadas, pero no se obtuvo evidencia suficiente sobre administración de infraestructura en producción.»
- **Indicación de estilo** · «Generar un borrador profesional por secciones, destacando fortalezas, aspectos por profundizar y ausencia de evidencia cuando corresponda. No emitir decisiones automáticas de contratación.»
- **Contrato solicitado** · JSON con `secciones`, cada una con `titulo` y `contenido`. Títulos exactos del servicio: `Fortalezas`, `Areas de mejora`, `Conclusion`.

## Resultado del único intento

| Comprobación | Resultado |
|---|---|
| Modelo solicitado | `gemini-3.8-flash` |
| Límite del ejecutor | 35 segundos, 900 tokens de salida, un POST, sin redirecciones |
| Peticiones externas | **Un intento de despacho** registrado antes de usar el transportador. Ningún reintento ni modelo de respaldo. La autorización quedó consumida. |
| Comunicación HTTP | El reloj de 35 segundos expiró antes de recibir cabeceras. No se obtuvo un estado HTTP del proveedor y no se pudo confirmar recepción remota. |
| Clasificación de AquaChile | **504 local** por tiempo de espera. |
| Generación y validación de respuesta | Sin borrador devuelto. El contrato de salida y el contenido quedan sin verificar. |
| Extracto | No disponible. |
| Persistencia | No hubo escritura de informe, evaluación, estado ni decisión. |

La comprobación previa **sin red** validó el prompt de borrador, el esquema solicitado y la ausencia de reintentos ante un 503 simulado. El transporte real usó una única solicitud HTTPS y un bloqueo local reservado antes del despacho. La comprobación simulada no consumió cuota real.

## Salvaguardas y alcance académico

El prompt exige basarse exclusivamente en los apuntes, declarar la ausencia de evidencia y omitir diagnósticos clínicos o recomendaciones de contratación. El [controlador](../backend/src/controllers/informeController.js) devuelve un borrador para revisión; guardar es una operación separada. La ejecución directa del servicio usó únicamente texto ficticio y carecía de acceso a expedientes.

El tiempo de espera impide observar si una respuesta real habría respetado esas salvaguardas o cumplido el esquema. La evidencia simulada sigue respaldando la lógica y el tratamiento de fallos. La generación con el proveedor real queda **pendiente**, al igual que su disponibilidad en Render. Esta autorización se agotó con el primer intento.

El [diagnóstico offline](diagnostico-timeout-gemini-ea3.md) identifica qué comprobó el registro y qué seguiría pendiente ante una nueva autorización.
