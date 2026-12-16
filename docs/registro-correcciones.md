# Registro de correcciones

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)  
**Versión:** 1.0 · 13 de diciembre de 2026  
**Responsable de todas las correcciones:** Cristóbal (autor único del proyecto; commits como
`Cristobal` y `CristobalAGV`)

Este registro reúne las observaciones recibidas en la evaluación anterior, la corrección aplicada
a cada una, el responsable y la evidencia que se puede verificar en la versión final (commits del
repositorio, archivos, pruebas y capturas). La sección 2 agrega las mejoras incorporadas después
de EA3 para cumplir la pauta de la EFT.

---

## 1. Observaciones recibidas y su corrección

Origen: retroalimentación de la presentación EA3 (docente y contraparte AquaChile).

| # | Observación | Tipo | Corrección aplicada | Evidencia en la versión final | Estado |
|---|---|---|---|---|---|
| O-1 | Poner el logo de AquaChile en la plataforma. | Mejora visual | Se incorporó el logo de AquaChile en la barra superior de todas las pantallas, públicas e internas, mediante el componente `Marca`. Después se quitó un logo repetido en el login, la postulación y el registro, para que aparezca una sola vez por pantalla. | Commits `e899b8d` (identidad visual de AquaChile) y `58c2b04` (logo repetido). Archivos `frontend/src/assets/aquachile-logo.png` y `frontend/src/components/Marca.jsx`. Capturas del manual (`docs/capturas/manual/`). | Corregida |
| O-2 | No es una página web, es una **aplicación web**. | Lenguaje | La documentación y la presentación describen el sistema como aplicación web: el README la presenta como "Aplicación web (MVP)", el ERS describe una "aplicación web de tres capas" y el guion de la defensa usa el mismo término. Se revisó que ni la interfaz ni los documentos de entrega digan "página web" para referirse al sistema. | `README.md` (línea 5), `docs/ers-aquachile.md` (sección 2.1). Búsqueda de "página web" sin resultados en `frontend/src` y en `docs/`. | Corregida |
| O-3 | La vestimenta debe ser al menos semiformal, no informal. | Presentación | Para la defensa de la EFT se usará vestimenta semiformal o formal, acorde a una reunión profesional con la contraparte, como exige la pauta. | Guion de la presentación (lista de preparación). Se verifica el día de la defensa. | Aplicada en la defensa |
| O-4 | En la página del Panel hay demasiados colores: revisarlos o ajustarlos a la paleta. | Diseño | Se definió una paleta única basada en la identidad de AquaChile (variables `--aq-*` en `styles/tema.css`) y se aplicó a toda la aplicación. En el Panel, cada tarjeta muestra como máximo dos insignias suaves (preselección y resultado). El origen de la postulación pasó a texto neutro, el estado ya no se repite porque lo indica la columna, y los filtros de preselección se agruparon con los demás filtros. | Commits `e899b8d` (paleta unificada) y `24a7eb9` (menos insignias y colores en Panel y detalle). Archivos `frontend/src/styles/tema.css`, `pages/Panel.jsx` y `config/estadosSolicitud.js`. Captura `docs/capturas/manual/06-panel-kanban.png`. Prueba `panel.spec.jsx`. | Corregida |
| O-5 | Buen trabajo: se puede editar el apoyo de la IA. | Fortaleza | Se mantuvo y se reforzó: el borrador de la IA es solo de apoyo, el evaluador lo edita y lo aprueba, y queda la trazabilidad de la revisión humana. | Commit `5e39715` (revisión humana editable con trazabilidad). Pruebas `revision-humana-ia.spec.jsx` y `revisionIa.test.js`. Manual, sección 10. | Se mantiene |
| O-6 | Aplicación bastante completa para un solo alumno. | Fortaleza | Se completaron los requisitos de la EFT que faltaban (sección 2). El ERS ya no tiene requisitos pendientes. | `docs/ers-aquachile.md`, sección 10. | Se mantiene |
| O-7 | Las pruebas pasan, pero fallan 3: revisar por qué. | Calidad | Las 3 pruebas fallaban por motivos del entorno, no por errores de la aplicación. El resultado dependía del archivo `.env` local (con la IA activada, el frontend mostraba otra interfaz que la esperada) y había pruebas lentas de `ea3.spec.jsx` que podían superar el tiempo límite. Se fijaron las variables de las pruebas en `vite.config.js` (las que necesitan la IA activa la habilitan explícitamente con `vi.stubEnv`) y se aceleraron las pruebas lentas. También se ordenó la salida de las pruebas del backend. | Commits `5c04346` (pruebas independientes del `.env` y más rápidas) y `3b6404b` (salida limpia del backend). Resultado actual: **backend 291/291** y **frontend 528/528**, sin fallos, con cobertura de líneas de 95,2 % y 98,1 % (medición del 14-12-2026 en `docs/informe-pruebas-eft.md`). | Corregida |
| O-8 | Despliega todo en la nube, muy bien. | Fortaleza | Se mantiene el despliegue automático: frontend en Vercel, backend en Render y base de datos en MongoDB Atlas. Cada commit de esta entrega se verificó después del despliegue. | Enlaces en el README. Procedimiento de verificación en `docs/plan-mantenimiento.md`, sección 3. | Se mantiene |

## 2. Mejoras incorporadas desde EA3 para la EFT

| Requisito de la EFT | Cambio implementado | Commit | Evidencia |
|---|---|---|---|
| Perfil de jefatura | Rol de jefatura de solo consulta, con dashboard de gestión y sin acceso a documentos privados. | `8029381`, `7e926d6`, `b4fa762` | `ea3.test.js`, `registro-dashboard.spec.jsx`, manual sección 13 |
| Agenda con Google Calendar y Meet | Creación real de eventos con enlace de Meet e invitaciones a cuentas autorizadas; reprogramación y cancelación. | `54e8d0b` | `agenda-google.test.js`, manual sección 9 |
| Notificaciones con Resend | Correos reales en cada evento del proceso, solo a la casilla de prueba autorizada. | `be53f23` | `prueba-correo-resend.test.js`, manual sección 12 |
| Dominio corporativo | Acceso interno solo con correos `@aquachile.cl` o cuentas de prueba autorizadas. | `6b66843` | `ea3.test.js` (dominio corporativo) |
| Administración de usuarios | El administrador crea cuentas, cambia roles y desactiva o reactiva usuarios. | `8d7e858` | `usuarios.spec.jsx`, manual sección 14 |
| Bitácora del proceso | Registro de cada acción sobre una solicitud, con fecha, autor y rol. | `70a26b8` | `bitacora.spec.jsx`, manual sección 11 |
| Ciclo de vida de ofertas | Cierre de ofertas con motivo y fecha, y fecha límite de postulación. | `9cfac88`, `09f6078` | `cierre-oferta.spec.jsx`, manual sección 6 |
| Transcripción de la entrevista | Archivo de anotaciones o transcripción con autorización del candidato, en la carpeta privada. | `9243da2` | `transcripcion.spec.jsx`, manual sección 8 |
| Microsoft Entra ID | Simulación funcional del acceso corporativo (OIDC con PKCE) y documento de migración. | `4171166` | `entra.spec.jsx`, `docs/migracion-entra-id.md` |
| Tutorial guiado | Recorrido introductorio por rol para los perfiles internos. | `bb16466` | `tutorial.spec.jsx`, manual sección 3 |
| Preselección comprensible | Motivo de la preselección visible en el Panel y el detalle, con etiquetas legibles. | `61f626f`, `c2ba50c`, `9dcf937` | `panel.spec.jsx` |
| Documentación | ERS, manual con capturas de todos los roles, plan de mantenimiento y este registro. | `278e05a`, `dd71c67`, `ec9aca5` | Carpeta `docs/` |
| Seguridad de dependencias | Parches de seguridad: el frontend queda sin vulnerabilidades y el backend pasa de 19 a 8, todas justificadas. | `ec9aca5` | `docs/plan-mantenimiento.md`, sección 4.3 |
| Demo reproducible | Demo aislada con datos ficticios y cuentas de todos los roles. | `7272ef8` | `demo-aislada/iniciar-demo.mjs`, README |

## 3. Cómo verificar este registro

```bash
git show --stat <commit>            # qué archivos cambió cada corrección
cd backend && npm run test:cobertura
cd frontend && npm run test:cobertura
```
