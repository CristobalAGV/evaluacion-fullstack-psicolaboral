# AquaChile EA3 · Inventario de evidencias

**DSY1104 · Evaluación Parcial N.º 3**

Inventario basado en el código, los indicadores oficiales facilitados y la [matriz de rúbrica](matriz-cumplimiento-rubrica-ea3.md). Las capturas de flujo interno se obtuvieron en Edge con un replica set efímero, cuentas ficticias y Gemini simulado. Las pantallas públicas de Vercel y Render se consultaron únicamente en lectura.

Actualización offline del 30-11-2026: se consolidó [una generación auténtica de borrador Groq](evidencia-groq-real-ea3.md), conservando originales y hashes. Esto no convierte las capturas simuladas en evidencia real ni acredita revisión humana o despliegue.

| Requisito | Evidencia disponible | Evidencia pendiente y cómo obtenerla | Prioridad |
|---|---|---|---|
| Login, roles y autorización | [Login local](capturas/ea3-final/01-inicio-sesion.png) y suites de autenticación y permisos. | Demostrar el rechazo de un rol sin permiso y cierre de sesión, sin exponer tokens. | Alta |
| Dashboard y panel | [Dashboard EA3](capturas/ea3-final/02-dashboard.png), [Kanban EP2](capturas/panel-kanban.png). | Capturar filtros y columnas de un Kanban EA3 poblado en local. | Media |
| Ofertas | [Creación](capturas/ea3-final/03-crear-oferta.png), [publicación](capturas/ea3-final/04-oferta-publicada.png) y pruebas de edición y archivo. | Mostrar edición y despublicación durante la presentación. | Alta |
| Portal público y postulación | [Filtros](capturas/ea3-final/05-portal-filtros.png), [detalle](capturas/ea3-final/06-detalle-oferta.png), [formulario](capturas/ea3-final/07-formulario-postulacion.png), [CV adjunto](capturas/ea3-final/21-postulacion-cv-adjunto.png) y [confirmación](capturas/ea3-final/22-postulacion-confirmada.png). | Repetir el recorrido continuo desde una sesión pública durante la defensa. | Alta |
| CV privado y expediente | [Contenedor](capturas/ea3-final/08-expediente-cv.png) y [descarga desde la interfaz](capturas/ea3-final/15-descarga-cv.png). Se verificó el PDF descargado byte a byte. | Mostrar acceso denegado de un rol ajeno en la demo. | Alta |
| Solicitudes y evaluadores | [Solicitud en proceso](capturas/ea3-final/09-solicitud-en-proceso.png) y pruebas HTTP de asignación. | Mostrar el contraste con la sesión del evaluador asignado. | Alta |
| Preselección | [Criterios, porcentaje y continuidad](capturas/ea3-final/13-agenda-finalizada.png) y pruebas de las tres clasificaciones. | Para el máximo, explicar el cálculo y qué hace la autorización de continuidad. | Alta |
| Informe y evaluación humana | [Informe psicolaboral guardado](capturas/ea3-final/10-informe-psicolaboral.png) y pruebas de guardado, cancelación, lectura y cierre. | Capturar también un Word de prueba y el formulario de evaluación humana si se requieren ambas evidencias. | Media |
| Gemini | Implementación de borrador y pruebas simuladas; [preguntas con proveedor simulado](capturas/ea3-final/11-gemini-simulado.png) y [registro del intento real](evidencia-gemini-real-ea3.md). El [diagnóstico offline](diagnostico-timeout-gemini-ea3.md) confirma un timeout local sin respuesta HTTP. | La generación real y la conectividad en Render siguen pendientes. En la defensa mostrar la simulación y explicar la revisión humana y la diferencia entre ambos entornos. | Alta |
| Groq real | [Registro y hashes](evidencia-groq-real-ea3.md), [copias depuradas](evidencias/groq-real-2026-11-30/README.md): HTTP 200, 20B, un despacho, 572 ms, TLS y tres secciones ficticias. | Completar la [revisión académica manual](evidencias/groq-real-2026-11-30/revision-academica-pendiente.md); revisión profesional pendiente. Preguntas/análisis remotos y flujo productivo no acreditados. No repetir la llamada para exponer esta evidencia. | Alta |
| Agenda y avisos | [Vista previa 1440](capturas/agenda/revision-1440.png), [768](capturas/agenda/revision-768.png), [390](capturas/agenda/revision-390.png), [cancelación](capturas/agenda/cancelada-390.png), [consulta](capturas/ea3-final/12-consulta-agenda.png) y [agenda finalizada](capturas/ea3-final/13-agenda-finalizada.png). | Ensayar el flujo en vivo y explicar que el aviso y el evento se simulan. | Alta |
| Swagger | [Swagger local](capturas/ea3-final/14-swagger-local.png) y prueba del contrato. | Mostrar un 401 y un caso exitoso en vivo sin publicar el JWT. | Media |
| Pruebas | Última validación: backend 229/229, 94,46 % líneas; frontend 444/444, 96,63 % ([informe](cobertura-testing.md)). Las capturas [frontend](capturas/ea3-final/16-cobertura-frontend.png) y [backend](capturas/ea3-final/17-cobertura-backend.png) son históricas. | Llevar los reportes actuales; no atribuir cifras nuevas a capturas antiguas ni a llamadas remotas. | Alta |
| Despliegues | [Login público en Vercel](capturas/ea3-final/18-vercel-login-publico.png) y [salud pública en Render](capturas/ea3-final/19-render-health-publico.png). | Corroborar el commit publicado y su estado a partir de evidencia autorizada. Las capturas prueban disponibilidad de esas rutas. | Alta |
| Entrega y aportes | [Repositorio público](capturas/ea3-final/20-repositorio-publico.png), historial Git local y documentos. | Preparar el comprimido requerido de frontend y backend. Excluir `.env`, respaldos, expedientes, dependencias y directorios generados. | Alta |

Para las nuevas capturas, guarda solo datos ficticios en un replica set local desechable. La demo incluida prepara la agenda; para otros flujos utiliza una base aislada con sus propios datos de muestra. Conserva las capturas bajo `docs/capturas/` con nombres descriptivos y sin sobrescribir evidencia anterior.

Las capturas están enlazadas en el [manual](manual-usuario-ea3.md), el [documento técnico](documento-tecnico-ea3.md) y el [informe de pruebas](cobertura-testing.md).
