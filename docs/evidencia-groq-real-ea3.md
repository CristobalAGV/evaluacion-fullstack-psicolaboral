# AquaChile EA3 — generación real acreditada con Groq

Consolidación offline del 30 de noviembre de 2026. Se inspeccionaron los originales entregados por el titular, sin modificarlos y sin nuevas llamadas. Rama `feat/redisenio-visual-aquachile`, HEAD `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`, con cambios locales sin commit. No se atribuye la ejecución al árbol publicado de ese HEAD.

## Resultado y procedencia

| Dato | Evidencia |
|---|---|
| Inicio UTC registrado por el ejecutor | `2026-11-30T11:42:30.224Z` |
| Inicio local, America/Santiago | `2026-11-30T08:42:30.224-03:00` |
| Proveedor | Groq |
| Modelo solicitado / respondiente | `openai/gpt-oss-20b` / `openai/gpt-oss-20b` |
| HTTP remoto | **200** |
| Despachos reservados | **1** |
| Duración total observada | **572 ms**; no es un promedio ni garantía de latencia |
| TLS verificado por el transporte | **true** |
| Codificación / bytes de transporte / bytes decodificados | `identity` / **1338** / **1338** |
| Límite de transporte / máximo de tokens configurado | 40000 ms / 4096; no acredita tokens consumidos |
| Estado técnico | `respuesta_real_groq_valida_pendiente_revision_humana` |
| Código de salida | **0 informado por el usuario**; no se almacena en el JSON original |

Originales conservados en `$env:TEMP\ea3-groq-autorizacion-02-despacho\`: `un-post.reserva`, `un-post.reserva.resultado.json` y `un-post.reserva.borrador-ficticio.json`. La reserva mide cero bytes: es una marca exclusiva de uso, no una respuesta HTTP. Los otros dos archivos contienen únicamente métricas permitidas y texto ficticio. Tras validar sus campos y contenido se copiaron **sin alterar sus bytes** a [docs/evidencias/groq-real-2026-11-30](evidencias/groq-real-2026-11-30/README.md).

La evidencia registra fases coherentes: request creado a 19 ms, DNS a 29 ms, TCP a 51 ms, TLS a 78 ms, escritura local a 79 ms, cabeceras a 562 ms y cuerpo completo a 564 ms. Son tiempos relativos de instrumentación local, no registros independientes del proveedor. La duración total incluye trabajo adicional del servicio y ejecutor.

## Integridad: hashes distintos

**SHA-256 de la respuesta HTTP decodificada registrado durante la ejecución:**

```text
e93429d9fe103de57c0771c8e70b7d0059be812daa8390b5d9dda3969d13376b
```

No corresponde al hash del borrador normalizado ni al del archivo de métricas. El cuerpo HTTP crudo completo no se conservó; **no es posible recalcular ahora ese hash remoto** desde los dos JSON disponibles. Coincide con el valor informado por el titular. Es un registro local de integridad, no una firma criptográfica de Groq.

SHA-256 calculados sobre los archivos locales copiados y el caso exportado:

| Archivo | Bytes | SHA-256 |
|---|---:|---|
| [un-post.reserva](evidencias/groq-real-2026-11-30/un-post.reserva) | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| [un-post.reserva.resultado.json](evidencias/groq-real-2026-11-30/un-post.reserva.resultado.json) | 850 | `5c319ea8522dad0209cd7671095754c4bae99d7a1b7a40dfc368fec7bd74de06` |
| [un-post.reserva.borrador-ficticio.json](evidencias/groq-real-2026-11-30/un-post.reserva.borrador-ficticio.json) | 798 | `49ab2c023964c8b3c4a9a3c1f6a2d9496700e89a7e8d9eedbfb7141d978a4eb9` |
| [caso-ficticio.json](evidencias/groq-real-2026-11-30/caso-ficticio.json) | 605 | `b14d00e5da0f97d7d901a77b5f48dc8121f35053872eca69a0cebf8b9574be73` |
| [manifiesto-sha256.json](evidencias/groq-real-2026-11-30/manifiesto-sha256.json) | 1432 | `ad050bb0efe3c7a1cd86eecd8b077d9e38d886a7687823c77cd0da1c437944b4` |

El manifiesto lista archivos, procedencia, tamaños y hashes, sin incluirse a sí mismo. Los originales se compararon por hash, tamaño y fecha de modificación antes/después. El caso se exportó del ejecutor inspeccionado al consolidar; no se presenta como una captura histórica independiente del payload enviado.

## Servicio de AquaChile y contrato obtenido

`prueba-groq-controlada.mjs` invoca `generarBorradorInforme(casoFicticio)` del servicio de AquaChile. Reutiliza sus prompts, esquema, selector y adaptador `proveedores/groq.js`. Sólo sustituye temporalmente el transporte fetch por el transporte HTTPS reservado de un POST. No importa servidor, base de datos, expedientes, correo ni agenda.

El caso fijo contiene el cargo **Analista de Sistemas (caso académico ficticio)**, familia **Tecnología ficticia**, tres títulos y apuntes sobre un ejercicio académico: descripción de una API REST sencilla en Node.js, formularios React y consultas básicas de bases de datos; ausencia de evidencia sobre infraestructura en producción. Las indicaciones piden basarse sólo en esos apuntes, declarar falta de evidencia y omitir diagnósticos y decisiones de contratación. No hay identidad, contactos, CV, adjuntos ni datos reales.

El JSON normalizado tiene `secciones` con **Fortalezas**, **Areas de mejora** y **Conclusion**, todas no vacías; `modelo` coincide con el solicitado y `estado` es `pendiente_revision_humana`. Se verificó el contenido exacto informado por el usuario contra el archivo original. El ejecutor sólo marca éxito después de validar TLS, HTTP, modelo y contrato. El texto completo está en la copia original del borrador.

El script fija Groq, desactiva los reintentos del adaptador, reserva con apertura exclusiva y usa un solo `https.request`, sin redirecciones ni fallback. Las pruebas offline previas acreditan esas guardias. **No se volvió a ejecutarlo para consolidar esta evidencia.** El servidor normal utiliza fetch y presupuestos/reintentos configurables: no se le atribuye automáticamente la garantía de un único POST del ejecutor aislado.

## Calidad y revisión pendiente

El contrato técnico es válido; la calidad semántica requiere revisión. La frase que convierte falta de evidencia en un área de mejora excede lo que permiten concluir los apuntes. **La ausencia de evidencia sobre una competencia no permite concluir automáticamente que el candidato carezca de ella.** La mención del manejo de React/consultas también debe limitarse a lo descrito, sin afirmar ejecución práctica demostrada.

Se conservaron los originales y se prepararon [observaciones y correcciones propuestas](evidencias/groq-real-2026-11-30/observaciones-revision.md) y una [plantilla académica sin completar](evidencias/groq-real-2026-11-30/revision-academica-pendiente.md). Las observaciones son un contraste técnico automatizado; no acreditan revisión humana ni aprobación psicolaboral. No se modificó un informe guardado ni un resultado de candidato.

## Alcance y estados

| Alcance | Estado actual |
|---|---|
| Borrador del servicio con Groq 20B | **Generación remota auténtica acreditada por estos registros** |
| Preguntas y evaluación de apoyo con Groq | Implementadas y probadas con mocks/HTTP local; no acreditadas remotamente por esta llamada |
| Gemini alternativo | Conservado y probado con mocks; generación remota exitosa EA3 sin acreditar |
| Demo UI sin red | Simulada; no es una nueva generación real |
| Revisión académica manual / profesional | **Pendientes**, sin identidad ni aprobación inventadas |
| Persistencia del borrador real mediante REST/JWT/UI | No ejecutada en esta prueba aislada |
| Render/Vercel y todos los endpoints de producción | No comprobados por esta evidencia; sin cambios en esta consolidación |
| Cuenta, cuotas y calidad general del modelo | Una respuesta puntual no acredita disponibilidad futura ni validez profesional |

Se preservan el [precheck sin clave](evidencia-groq-precheck-ea3.md), el [primer fallo de transporte](diagnostico-transporte-groq-ea3.md), la [revisión offline del transporte](revision-transporte-groq-ea3.md) y el [intento histórico Gemini](evidencia-gemini-real-ea3.md). Este éxito no reinterpreta ni borra esos resultados.

La [matriz de rúbrica](matriz-cumplimiento-rubrica-ea3.md) incorpora la generación real, sin asignar una nota ni declarar el 100 % por una sola respuesta. La publicación sigue el [plan de release](release-final-ia-ea3.md), con bloqueos productivos explícitos.
