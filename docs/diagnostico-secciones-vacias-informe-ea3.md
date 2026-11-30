# EA3 — secciones vacías del borrador psicolaboral

Fecha: 30 de noviembre de 2026. Base inspeccionada: `5e39715bfe4082849600435e6df6a32c1196e256`, rama `feat/redisenio-visual-aquachile`. Corrección local; sin commit, publicación ni despliegue.

## Causa confirmada y límite de la investigación

El defecto está en la aceptación y normalización de `generarBorradorInforme`, en `backend/src/services/servicioIa.js`. El contrato remoto es `{"secciones":[{"titulo":"…","contenido":"…"}]}`. Los títulos se obtienen de la plantilla de la familia; la estructura predeterminada es Fortalezas, Areas de mejora y Conclusion. No se utilizan aquí los campos `fortalezas` y `areas_de_mejora` de la evaluación de apoyo.

El JSON Schema enviado a Groq exigía objetos con título enumerado y contenido string, pero no exigía que aparecieran **todos** los títulos ni que cada string contuviera texto. `strict: true`, las claves obligatorias y `additionalProperties: false` no garantizan esas dos condiciones. El validador del adaptador tampoco comprobaba completitud semántica.

Después, el servicio recorría las secciones solicitadas y convertía cada sección ausente en `contenido: ""`. Sólo rechazaba si **todas** quedaban vacías. Una conclusión no vacía bastaba para devolver éxito, emitir el comprobante del original y mostrar el aviso de borrador generado. El frontend sólo comprobaba que `secciones` fuera un array y cargaba sus strings directamente en las textareas y en la comparación con el original.

Se reprodujo el síntoma sobre el código anterior mediante el adaptador Groq real con `fetch` simulado en dos variantes: (1) respuesta con sólo Conclusion; (2) tres títulos correctos, con fortalezas y áreas vacías. Ambas devolvían las dos primeras secciones vacías y una conclusión con texto, sin excepción. Registro local de reproducción: `.tmp/informe-vacio-ea3/reproduccion-antes.json` (ignorado por Git; datos ficticios y cero solicitudes reales).

**No se inspeccionó el expediente productivo ni se obtuvo la respuesta cruda del incidente.** Está confirmada la causa de aplicación que permite exactamente el síntoma; no se puede afirmar cuál de las dos variantes devolvió Groq en esa ejecución ni por qué el modelo lo hizo. No hay evidencia para atribuirlo a una incompatibilidad entre arrays y strings: los contenidos de tipo array ya se rechazaban. Tampoco es un bloqueo de permisos ni una falta de `onChange`: el editor recibe los strings vacíos aceptados por backend.

## Corrección mínima

- El servicio compartido por Groq y Gemini exige la misma cantidad de secciones solicitadas, títulos únicos y pertenecientes a la plantilla, y contenido string no vacío tras `trim`. Se mantiene la validación de tipos y duplicados.
- Sólo después de validar se ordena el contenido por la plantilla y se recortan espacios. Se elimina la sustitución de secciones ausentes por cadenas vacías. No se inventan textos ni se usa contenido simulado como reemplazo.
- Un informe incompleto produce HTTP **502 local por respuesta inválida**, sin borrador válido, sin comprobante de generación, sin persistencia y sin reintento ni fallback debido a ese error. No debe interpretarse como un HTTP 502 emitido por Groq.
- El prompt exige cada sección exactamente una vez, con título exacto y texto. Si falta evidencia, debe expresarse esa limitación sin inferir ausencia de competencia. Se añaden descripciones al esquema existente; no se introducen parámetros de API ni tipos nuevos.
- El frontend rechaza listas vacías, secciones sin texto o con tipos/títulos inválidos y duplicados antes de reemplazar su estado. Muestra error, retira el aviso de éxito anterior y conserva apuntes, edición local, procedencia y comprobante anterior. No guarda ni vuelve a llamar automáticamente al proveedor.

La comprobación de los títulos completos de la plantilla corresponde al backend. El frontend no fija tres secciones, porque otras familias pueden tener estructuras distintas.

## Contratos, revisión humana e históricos

Sin cambios en rutas REST, roles/JWT, estados, modelos de persistencia, evaluación de apoyo, puntajes o decisiones humanas. Generación: `POST /api/solicitudes/:id/informe/revision/generar`; revisión: `PUT /api/solicitudes/:id/informe/revision`; lectura: `GET /api/solicitudes/:id/informe`.

Los informes completos conservan `secciones`, `modeloIa`, fecha y `generacionIa`. El original normalizado acreditado sigue separado del texto revisado; se conservan comprobante, responsable, fecha e historial al guardar explícitamente. Generar no acredita una revisión humana.

Los registros históricos con secciones vacías siguen siendo legibles y editables por los usuarios autorizados. No se rellenan, eliminan ni migran automáticamente. La validación de **guardado humano** permanece separada: puede conservar secciones individuales vacías de un registro previo, sin presentarlas como una generación nueva completa. El evaluador puede corregirlas manualmente preservando el original histórico. Las solicitudes finalizadas continúan en sólo lectura.

Compatibilidad durante un futuro despliegue: un frontend anterior recibe el error de generación controlado del backend nuevo; un frontend nuevo bloquea las secciones vacías que devolvería el backend anterior. No hay migración de datos ni cambio de formato exitoso.

## Pruebas y validación local

Toda prueba se ejecuta con `backend/scripts/ia/bloqueo-red.cjs` precargado: sólo loopback; proveedores sustituidos por mocks. MongoDB efímero local 8.0.38, binario verificado SHA-256 `33f04b3c295ba02d39683507c39132a27d38d2d19e5d0711971f3cb2569bca68`, descarga automática deshabilitada. Vite usa configuración local con `envDir: false`, sin cargar `.env`.

Regresiones backend para **ambos proveedores**: sólo conclusión, secciones vacías, espacios/saltos, array vacío, títulos adicionales o sustituidos, contenido array, nombres de campos de otro contrato, duplicados, orden y recorte de un informe completo, límites de evidencia y plantillas dinámicas. Cada respuesta inválida consume un único mock; no produce un resultado parcial exitoso.

La prueba integrada de rutas comprueba HTTP 502 y ausencia de comprobante/persistencia al rechazar el informe, conservando el estado de selección. El mock de éxito Gemini se completa con todas las secciones reales de la plantilla; se conservan sus aserciones de permisos, guardado y decisión exclusivamente humana. Las pruebas existentes verifican el original, correcciones persistidas/recargadas, firma, roles e históricos.

Regresiones frontend: resultado incompleto/inválido sin aviso de éxito ni guardado, conservación de apuntes, regeneración fallida sin reemplazar correcciones/original/modelo, protección de cambios sin guardar y guardado posterior de la revisión válida anterior sin otra generación.

Resultados de esta ejecución:

| Validación | Resultado |
| --- | --- |
| Backend pertinente: servicio, adaptadores y regresión de completitud | 126/126 |
| Frontend pertinente: informe y revisión humana | 44/44 |
| Backend completo con cobertura estándar | **273/273; 94,31 % de líneas** |
| Frontend completo con cobertura estándar | **469/469; 96,71 % de líneas**; 29 archivos de pruebas |
| Build de producción | Correcto; 148 módulos |
| Verificación de secretos en código frontend y bundle | Correcta, incluidos canarios exclusivamente ficticios |
| Lint frontend completo | Sin errores; dos avisos preexistentes de Fast Refresh |
| Lint de los tres archivos backend modificados/nuevos | Sin errores; un aviso preexistente por el import `Oferta` en `ea3.test.js` |
| Lint ampliado de `backend/src` y pruebas backend cambiadas | Sin errores; 29 avisos preexistentes, todos fuera de las líneas cambiadas |
| Sintaxis de los tres archivos backend | Correcta |
| `git diff --check` y comprobación de espacios de los dos archivos nuevos | Correctos |
| Ocho archivos excluidos | SHA-256, tamaño y fecha de modificación coinciden con el inventario previo |

Se agregan 22 casos backend y nueve frontend; también se amplían las aserciones de integración existentes. Frente a la referencia 251/460 y 94,27 %/96,69 %, los conteos aumentan por las regresiones y las coberturas por las nuevas validaciones ejercitadas. No se eliminan aserciones ni se reducen umbrales. Los cuatro avisos backend de la validación histórica correspondían a un alcance de lint menor; el barrido ampliado aquí incluye otros controladores, middleware y utilidades sin modificar.

La cobertura usa los scripts y exclusiones estándar; frontend limita la concurrencia a un worker y el timeout por prueba a 15 s para una ejecución estable en este entorno, sin cambiar archivos de configuración versionados. Umbral de líneas de ambas capas: **85 %**, sin modificaciones. Logs y auditoría con hashes de los seis archivos de esta corrección: `.tmp/informe-vacio-ea3/` (no versionados).

## Verificación manual futura

Después de una publicación autorizada, usar únicamente un caso ficticio activo y un evaluador autorizado. Ante una respuesta incompleta debe verse un error, sin aviso de generación exitosa ni sustitución del borrador anterior. Un resultado completo debe cargar todas las secciones editables; comparar el original, corregir, guardar explícitamente y recargar para verificar texto y trazabilidad. Esta sesión no autoriza ni ejecuta una nueva generación remota.

Las secciones vacías ya guardadas no se reparan automáticamente: deben revisarse manualmente, sin alterar su original. No se tocó el caso productivo mencionado por el titular. La rotación pendiente de credenciales antiguas continúa fuera del alcance y no se declara resuelta.

## Archivos de esta corrección

1. `backend/src/services/servicioIa.js`.
2. `backend/test/ea3.test.js`.
3. `backend/test/informe-completo.test.js` (nuevo).
4. `frontend/src/components/InformePsicolaboral.jsx`.
5. `frontend/src/pruebas/informe-psicolaboral.spec.jsx`.
6. Este documento (nuevo).

No se modifican las evidencias académicas previas ni los ocho archivos excluidos sin seguimiento. No se realizan llamadas reales a Groq/Gemini, accesos a Atlas, lecturas de `.env`, escrituras productivas, cambios de credenciales, commits, push ni despliegues.
