# Evidencia académica Groq — 30 de noviembre de 2026

Inicio registrado: **08:42:30.224 America/Santiago (UTC−03)**, equivalente a **11:42:30.224 UTC**. HTTP remoto 200, modelo `openai/gpt-oss-20b`, un despacho, 572 ms, TLS verificado.

Los tres archivos `un-post.reserva*` son copias binarias de los originales depurados entregados por el titular desde `TEMP/ea3-groq-autorizacion-02-despacho`. No contienen credenciales ni datos personales. La copia de una reserva **es sólo un artefacto académico**: no otorga autorización ni debe usarse como ruta de un intento futuro.

| Archivo | Propósito |
|---|---|
| `un-post.reserva` | Marca vacía de exclusividad del intento |
| `un-post.reserva.resultado.json` | Métricas y validación técnica originales |
| `un-post.reserva.borrador-ficticio.json` | Borrador original, pendiente de revisión humana |
| `caso-ficticio.json` | Caso fijo exportado del ejecutor inspeccionado al consolidar |
| `manifiesto-sha256.json` | Tamaños, hashes y procedencia de esos archivos |
| `observaciones-revision.md` | Contraste técnico automatizado; propuestas separadas del original |
| `revision-academica-pendiente.md` | Plantilla manual sin completar; no acredita aprobación |

El [informe principal](../../evidencia-groq-real-ea3.md) distingue el hash remoto registrado de los hashes de estos JSON. No se conservó el cuerpo HTTP completo y no se puede recalcular su hash desde el borrador. No se agregó una respuesta remota reconstruida ni una captura inventada.

Comprobación local, sin red ni claves, desde la raíz del repositorio:

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath 'docs/evidencias/groq-real-2026-11-30/un-post.reserva.resultado.json'
Get-FileHash -Algorithm SHA256 -LiteralPath 'docs/evidencias/groq-real-2026-11-30/un-post.reserva.borrador-ficticio.json'
```

La estructura es técnicamente válida. La revisión académica y profesional permanecen pendientes; no se adoptó ninguna decisión laboral. Esta carpeta acredita la ejecución aislada del servicio, no el despliegue ni todos los flujos de IA.
