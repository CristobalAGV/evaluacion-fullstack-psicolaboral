# Groq EA3 — precheck bloqueado por credencial no disponible

**Resultado: PRUEBA BLOQUEADA — NO SE REALIZARON SOLICITUDES.** Este registro no acredita una generación real ni contiene una respuesta simulada presentada como auténtica.

## Fecha y alcance

- Inicio del dry-run: `2026-11-30T00:55:02.7081899-03:00` (America/Santiago).
- Fin del dry-run: `2026-11-30T00:55:02.9415023-03:00`.
- Rama: `feat/redisenio-visual-aquachile`.
- HEAD: `ae8a701a052c96031e3eed3b9b203c1eb8af54e4`.
- Se conservaron todos los cambios locales existentes. No se modificó código funcional.

El usuario autorizó condicionalmente un único POST real a Groq. La comprobación booleana de presencia de `GROQ_API_KEY` en el proceso devolvió **no disponible**. No se imprimieron valor, prefijo, sufijo, longitud ni hash. No se abrieron `.env` reales ni se buscaron credenciales en archivos. No se intentó obtener otra clave ni usar claves anteriores.

## Controles inspeccionados

Se revisaron `prueba-groq-controlada.mjs`, `transporte-unico.mjs`, el adaptador/selector, el caso ficticio fijo y la documentación de ejecución.

| Control | Resultado de inspección |
|---|---|
| Interfaz documentada | `--dry-run`; `--real` reservado para ejecución autorizada con credencial disponible. No se ejecutó `--real`. |
| Máximo de POST | Un solo uso por transportador y reserva exclusiva antes del despacho; sin redirecciones ni agente reutilizado. |
| Proveedor y destino | Groq, host fijo `api.groq.com`, ruta `/openai/v1/chat/completions`. |
| Modelo previsto para esta prueba | `openai/gpt-oss-20b`; no fue utilizado remotamente. |
| Tokens previstos | 4096; la implementación admite únicamente el rango acotado 128–8192. |
| Timeout del ejecutor real | 40 segundos absolutos de transporte, con cancelación y destrucción de solicitud. |
| Reintentos y fallback | El ejecutor fuerza esperas vacías y selección Groq; no hay fallback a Gemini. |
| Datos | Cargo/familia y apuntes académicos ficticios fijos; tres secciones: Fortalezas, Areas de mejora y Conclusion. |
| CV, base de datos y producción | No importa servidor, dotenv, persistencia ni datos de candidatos. No utiliza adjuntos. |
| Validación prevista | JSON y esquema estricto, HTTP 200, TLS verificado, modelo informado y tres secciones no vacías antes de declarar una respuesta válida. |
| Evidencia prevista del ejecutor real | `<reserva>.resultado.json`; sólo con éxito estructural, `<reserva>.borrador-ficticio.json`, pendiente de revisión humana. No se crearon estos archivos porque no hubo despacho. |
| Decisiones | Sólo borrador orientativo; no guarda informes, modifica estados ni toma decisiones de selección. |

El ejecutor soporta también otro modelo compatible bajo otras configuraciones; para esta autorización se fijó explícitamente el modelo 20B en el entorno del dry-run. Eso no acredita acceso de cuenta ni disponibilidad remota.

## Dry-run efectuado

Se ejecutó la interfaz documentada:

```text
node backend/scripts/ia/prueba-groq-controlada.mjs --dry-run
```

Se precargó `backend/scripts/ia/bloqueo-red.cjs`, que bloquea red externa. Se fijaron únicamente configuración pública de modelo/tokens y esperas vacías. La salida identificó `DRY-RUN GROQ SIN RED` y el proceso terminó con código **0**. Duración local aproximada: **0,23 segundos**, incluyendo arranque; **no es un tiempo de respuesta de Groq**.

Este modo retorna antes de leer la clave o construir una petición remota. Por ello, los datos y guardias se validan aquí por inspección del código y por la evidencia de mocks previa; no se afirma haber recibido o validado JSON remoto ni se repitieron las suites.

| Evidencia de proveedor | Resultado |
|---|---|
| POST reales a Groq | **0** |
| Solicitudes reales a Gemini u otros proveedores | **0** |
| Modelo utilizado remotamente | No aplica |
| Resultado HTTP | No disponible: no hubo solicitud |
| Tiempo de respuesta remoto | No disponible |
| Contenido generado por Groq | Ninguno |
| JSON remoto y contrato de salida | No evaluables en esta ejecución |
| Revisión profesional de contenido remoto | Pendiente; no existe contenido que aprobar |
| Consumo de la autorización de un POST | No consumida: no hubo reserva ni despacho |

## Condición necesaria para continuar

Hace falta que `GROQ_API_KEY` esté disponible como variable no vacía en **el mismo proceso o terminal que ejecutará el script**. Crear la clave en la consola de Groq o definirla en otra terminal no demuestra que este proceso la reciba. No pegarla en el chat, no buscarla en archivos ni incluirla en argumentos o informes.

Una vez disponible de forma segura, deberán repetirse los prechecks y utilizar la autorización exclusivamente para un POST Groq con el modelo 20B, sin reintentos ni fallback. Este registro no permite inferir acceso, cuota, latencia, calidad ni disponibilidad de Groq y no demuestra funcionamiento de endpoints productivos. La [revisión humana](revision-humana-groq-ea3.md) continúa pendiente.

## Verificación final

No se modificó código funcional ni se ejecutaron suites adicionales. El dry-run terminó con salida 0 y no inicia procesos en segundo plano; no quedaron sesiones de ejecución propias abiertas ni se inició un proceso de prueba real. La consulta global de procesos mediante CIM devolvió acceso denegado: **no se acredita el estado de procesos ajenos o preexistentes del equipo**. No se solicitaron privilegios adicionales para ese diagnóstico accesorio ante la ausencia de credencial.

`git diff --check` fue correcto y los documentos de esta ejecución pasaron una revisión de patrones de credenciales sin imprimir coincidencias. Sólo se creó este registro y se añadieron notas de estado a la integración y plantilla de revisión Groq. No se añadieron CV, archivos de reserva ni resultados remotos. Se mantienen HEAD, rama, cambios locales previos y archivos sin seguimiento. No hubo staging, commit, push, despliegue, envío de correos, creación de eventos ni modificaciones productivas.
