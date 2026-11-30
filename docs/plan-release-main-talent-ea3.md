# Plan de release a main · AquaChile Talent EA3

**Registro histórico del 29-11-2026.** Los SHA y comandos propuestos de este informe no son el plan vigente ni deben ejecutarse para publicar el árbol actual. El [release IA consolidado del 30-11-2026](release-final-ia-ea3.md) incorpora Groq real, la validación completa posterior, inventario exacto y controles de configuración/publicación/rollback. Se conserva este informe para no borrar la auditoría anterior. No se consultaron remotos ni plataformas al añadir esta referencia.

Preparación local del 29 de noviembre de 2026. Esta revisión autoriza auditoría y respaldos. Publicar main y activar despliegues requiere una instrucción posterior.

## A. Git y GitHub

Directorio verificado: C:\Users\PC GAMER\Desktop\Proyecto fullstack 2. Rama actual: feat/redisenio-visual-aquachile. HEAD: c52e095d405c39fe9af8015447157918743baff2. Índice vacío, sin cambios versionados al iniciar esta revisión y sin operaciones Git pendientes conocidas. Se conservan los ocho archivos sin seguimiento, sin agregarlos ni eliminarlos.

La conexión inicial desde el sandbox falló. La consulta autorizada fuera de él mediante git ls-remote sí respondió. El remoto origin corresponde a https://github.com/CristobalAGV/evaluacion-fullstack-psicolaboral.git. Main remoto y main local señalan a 850ba1036a436c8fc5a3aa9824f1a88362f935cd. No se anunció una rama remota feat/redisenio-visual-aquachile.

Git merge-base --is-ancestor confirmó que el main observado es ancestro de Talent. Hay siete commits locales posteriores, sin divergencia respecto de ese main. No se requiere fetch para estos objetos, ya disponibles localmente.

1. 037fcde · identidad visual.
2. b088788 · interfaz pública y administrativa.
3. 4abf771 · expedientes y evaluación.
4. c3739e9 · regresiones frontend.
5. 7bd97ca · demo local aislada.
6. 1be9d94 · evidencias y documentación.
7. c52e095 · cierre local v3.

La API de GitHub confirmó el repositorio y main, protected=false, cero workflows y ninguna ruleset visible. La sesión de GitHub CLI dispone de pull=true y push=false, admin=false. Esto describe esa identidad API y no demuestra cuáles son los permisos de una identidad Git distinta. La consulta de webhooks devolvió HTTP 404 y falta de alcance admin:repo_hook. No acredita ausencia de hooks. No se cambió autenticación ni permisos.

Fuentes consultadas por GET mediante gh api:
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral/branches/main
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral/actions/workflows
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral/rulesets
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral/hooks
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral/deployments?per_page=5
- repos/CristobalAGV/evaluacion-fullstack-psicolaboral/commits/850ba1036a436c8fc5a3aa9824f1a88362f935cd/status

## B. Respaldos e integridad

El respaldo Etapa 1 sigue disponible. Se verificaron el SHA-256 indicado por su inventario y la integridad del ZIP de 206 archivos. Las seis sumas del paquete v3 también coinciden.

Nuevo respaldo local:
C:\Users\PC GAMER\Desktop\AquaChile-EA3-Respaldo-Release-20261129-152744

Contiene:
- talent-incremental.bundle, verificado con git bundle verify.
- referencias.json, con SHA observado de main remoto, Talent, fecha UTC y requisito del bundle.
- inventario-critico.json, con SHA-256 de 195 archivos frontend/backend sin configuraciones de entorno ni expedientes.
- RECUPERACION.md.

SHA-256 del bundle: 8696ef3ef2e59794cdbedda5a27c74b2ca05a8c2282b4c96115a4ae363c96a86.

El bundle es incremental y requiere el objeto base 850ba10, retenido por main local y actualmente por main remoto. Conserva los siete commits nuevos. Para recuperación local, conservar también este repositorio y el respaldo Etapa 1. El bundle no es una copia autónoma de toda la historia anterior. No se copiaron .env ni carpetas de candidatos.

Para recuperar en una copia independiente que ya contenga la base, después de autorización:

```powershell
git bundle verify 'C:\Users\PC GAMER\Desktop\AquaChile-EA3-Respaldo-Release-20261129-152744\talent-incremental.bundle'
git fetch 'C:\Users\PC GAMER\Desktop\AquaChile-EA3-Respaldo-Release-20261129-152744\talent-incremental.bundle' refs/heads/feat/redisenio-visual-aquachile:refs/heads/recuperacion-talent
```

## C. Vercel

No hay conector autorizado ni acceso a las configuraciones efectivas de la cuenta Vercel en esta sesión. Los valores previamente observados —root frontend, preset Other, ignored build Automatic— siguen pendientes de confirmación.

GitHub registra un deployment Production 8140980460 asociado a 850ba10, creado el 2026-11-29T05:58:12Z, y un check Vercel success para ese commit. También registra deployments Preview anteriores, incluido 8140958422 asociado a 6365ae6. Son metadatos históricos de GitHub. No identifican de forma suficiente el proyecto Vercel actual, alias de producción activo, permisos de rollback, Production Branch ni política efectiva de previews.

La revisión local confirma:
- frontend/package.json usa vite build, vite preview y oxlint.
- frontend/vite.config.js aplica React y no sobrescribe build.outDir. La salida esperada es frontend/dist.
- frontend/vercel.json reescribe /(.*) a /index.html para React Router.
- Frontend consume VITE_API_URL y VITE_IA_HABILITADA.
- Si falta VITE_API_URL, Axios usa localhost:4000/api, incompatible con clientes del sitio público.
- El package.json no fija engines. Las pruebas históricas utilizaron Node 24.19.0.

El propietario debe comprobar en el proyecto vinculado:
1. Git repository exacto, Production Branch main, root frontend y política para otras ramas.
2. Framework Vite, o un preset Other con comandos equivalentes comprobados.
3. Build Command npm run build, Output Directory dist relativo al root e Install Command compatible con package-lock, por ejemplo npm ci.
4. Versión Node compatible con el lockfile y la versión validada.
5. Presencia y ámbito Production de VITE_API_URL y VITE_IA_HABILITADA. La URL pública esperada es https://evaluacion-fullstack-psicolaboral.onrender.com/api, pendiente de confirmar contra el servicio correcto.
6. Deploy ID/commit del alias activo, dominio, Ignored Build Step y reglas de Preview.
7. Disponibilidad del deployment anterior y permiso para promoverlo o hacer rollback.

No se consultaron valores secretos ni se modificaron ajustes. No se inició un deploy.

## D. Render

No hay acceso autorizado a la cuenta Render en esta sesión. Deben confirmarse en Settings del servicio los valores observados por el usuario: repositorio correcto, branch main, root backend, Build Command npm install, Start Command node src/server.js y Auto-Deploy On Commit. No se ha confirmado el servicio activo, sus filtros de build, hooks, versión Node, deploy ID ni commit.

El código local confirma:
- npm start ejecuta node src/server.js.
- El servidor requiere JWT_SECRET y usa MONGO_URI para Mongoose.
- PORT es configurable y usa 4000 como alternativa.
- CORS_ORIGIN es una lista separada por comas. Con NODE_ENV=production y sin lista, se rechazan orígenes de navegador.
- Debe estar autorizada la URL exacta del frontend publicado, previsiblemente https://evaluacion-fullstack-psicolaboral.vercel.app, pendiente de confirmar.
- No se fija engines en package.json.

Revisar solo nombres/presencia/ámbito, sin mostrar valores: NODE_ENV, PORT, MONGO_URI, JWT_SECRET, JWT_EXPIRES_IN, CORS_ORIGIN, IA_HABILITADA, GEMINI_API_KEY y los ajustes de modelo si se usa IA; MAIL_MODE, MAIL_ENABLE_REAL_SEND, MAIL_FROM, RESEND_API_KEY; CALENDAR_MODE, CALENDAR_ENABLE_REAL_EVENTS, GOOGLE_CALENDAR_ID y parámetros OAuth únicamente si esa función se habilita. Su existencia remota no se acreditó.

El modelo Archivo conserva los bytes del CV e informe en MongoDB, con select:false y descarga autorizada. Las postulaciones usan transacciones y documentos ligados a la solicitud. Esto evita depender del disco efímero de Render para el CV privado. Deben comprobarse capacidad transaccional y permisos del entorno desplegado mediante evidencia administrativa, sin escribir en Atlas.

Si Auto-Deploy On Commit sigue activo para main, actualizar main puede iniciar un build y despliegue incluso con backend idéntico, según filtros efectivos. Debe revisarse el servicio, filtros, eventos de GitHub y deploy hooks. No se accederá a las URL secretas de hooks ni se invocarán.

La recuperación requiere identificar el deployment anterior, su SHA, disponibilidad y opción de rollback autorizada. Revertir código no revierte cambios de datos. No se proponen migraciones ni restauraciones de Atlas en este plan.

## E. Seguridad

El escaneo local dirigido del contenido versionado, excluyendo leer .env y datos privados, no detectó patrones de claves privadas, tokens GitHub, claves Gemini reconocibles ni URI Atlas con usuario y contraseña. Es una revisión estática acotada, no una garantía absoluta de ausencia de secretos históricos.

Los .env locales, dependencias, coverage y dist están ignorados. Las carpetas candidatos/uploads tienen datos locales ignorados y únicamente .gitkeep versionados. Los ZIP frontend y backend no contienen esos datos. El ZIP frontend coincide con el contenido versionado; el backend coincide salvo exclusión deliberada de los dos .gitkeep. No se expusieron ni utilizaron credenciales.

No se encontró evidencia verificable de revocación o rotación de las posibles credenciales expuestas anteriormente. Las instrucciones generales de revocación OAuth en la guía no prueban que se hayan aplicado. Esto BLOQUEA producción.

El propietario debe aportar evidencia administrativa saneada, con fecha y proveedor, que acredite revocación de accesos expuestos y configuración activa de reemplazos para Atlas, Gemini, Resend, JWT y Calendar cuando corresponda. Para JWT debe contemplarse la invalidación de sesiones anteriores. No aportar valores de claves ni tokens. Esta ejecución no los modifica.

## F. Validación y discrepancias

Resultados históricos del candidato aislado: frontend 373/373 y 97,23 % de líneas; backend 102/102 y 93,54 %. El informe anterior registra lint sin errores con dos avisos y build directo del original de 142 módulos. La API y recorridos con CV ficticio, agenda y proveedores simulados pertenecen al ensayo local. Gemini real no está acreditado.

La comparación completa de esta preparación encontró una limitación que corrige la conclusión de equivalencia total del informe anterior. Los 30 archivos seleccionados coinciden, pero siete archivos versionados adicionales difieren del candidato:
- frontend/src/components/ArchivoDescargable.jsx
- frontend/src/components/CampoPassword.jsx
- frontend/src/components/ExpedientePostulante.jsx
- frontend/src/components/InformePsicolaboral.jsx
- frontend/src/components/InsigniaResultado.jsx
- frontend/src/layouts/enlaces.js
- frontend/src/main.jsx

Hay además nueve módulos/hojas de estilo versionados ausentes del candidato, entre ellos components/ui y styles/tema.css. main.jsx importa tema.css. Por ello, las capturas y cobertura del candidato no acreditan por sí solas todo el árbol definitivo. Falta una validación aislada del HEAD completo, con todos sus archivos versionados y sin .env ni los ocho archivos sin seguimiento. No se atribuyen los resultados históricos a una ejecución nueva.

La inspección de imports detectó que frontend/src/components/ui/InsigniaEstado.jsx importa frontend/src/config/estadosSolicitud.js, que continúa sin seguimiento y está ausente del paquete. El componente no tiene un consumidor activo identificado, así que esto no demuestra que el bundle actual falle. Sí deja un módulo versionado incompleto. Revisar y resolver explícitamente antes de release, preservando el archivo local. Las siete hojas CSS sin seguimiento no tienen imports identificados.

No se modificó código de negocio ni se corrigió esta discrepancia durante la auditoría. Los ZIP conservan el código del HEAD. Se requiere resolver la dependencia y validar exactamente el árbol que se pretenda publicar antes de reutilizar cifras como aprobación de producción.

## G. Publicación propuesta y recuperación

Condiciones previas obligatorias:
- Cerrar los bloqueos de configuración, credenciales, permisos, dependencia y validación.
- Volver a consultar main remoto y comprobar que sigue en el SHA aprobado.
- Confirmar el SHA final de Talent y repetir la comprobación de ancestro si cambió.
- Confirmar que la cuenta autorizada puede publicar y que la política de GitHub lo permite.
- Obtener autorización expresa para publicar main y aceptar los despliegues automáticos identificados.

Comandos propuestos, sin ejecución en esta revisión:

```powershell
Set-Location -LiteralPath 'C:\Users\PC GAMER\Desktop\Proyecto fullstack 2'
git ls-remote --heads origin main
git merge-base --is-ancestor 850ba1036a436c8fc5a3aa9824f1a88362f935cd c52e095d405c39fe9af8015447157918743baff2
git push origin c52e095d405c39fe9af8015447157918743baff2:refs/heads/main
git ls-remote --heads origin main
```

El comando queda invalidado si el SHA definitivo cambia al corregir los pendientes. No se requiere cambiar de rama, merge, rebase ni force push en el escenario observado. Si main avanza, detener y comparar su historia antes de emitir otro plan.

Después de una publicación autorizada:
1. Verificar SHA remoto de main y resultado de la actualización fast-forward.
2. Observar si Vercel y Render iniciaron los builds automáticos esperados; registrar IDs y SHA.
3. Comprobar build y deploy por separado. No iniciar un despliegue manual duplicado.
4. Confirmar alias activo y servicio saludable. URLs públicas previstas: frontend /login y /ofertas; backend /api/health y /api/docs.
5. Revisar rutas internas, CORS y disponibilidad pública con consultas de lectura. Login autenticado o cualquier flujo que genere datos/correos/calendario requiere alcance autorizado específico y cuentas de prueba.
6. Verificar funcionalidad y almacenamiento mediante evidencia del entorno, sin usar producción como laboratorio ni modificar Atlas.

Recuperación de GitHub, solo con autorización: preparar en una copia independiente un commit de reversión de los siete commits, revisarlo y publicarlo normalmente sobre el main vigente, sin force push. Si aparecieron commits posteriores, conciliar la reversión. Esta operación puede activar nuevamente Auto-Deploy.

Recuperación de Vercel: promover o restaurar el deployment anterior previamente identificado, usando el mecanismo permitido de la cuenta. Recuperación de Render: rollback al deployment anterior aprobado si está disponible. Ambos procedimientos están pendientes de verificación en los paneles y autorización de ejecución. Variables y datos requieren su propio análisis; un rollback de aplicación no garantiza restaurarlos.

## Resultado

**RELEASE BLOQUEADA — EXISTEN CONDICIONES SIN VERIFICAR.**

Los bloqueos concretos son acceso insuficiente a webhooks y políticas efectivas de Vercel/Render, credenciales expuestas sin rotación acreditada, permisos de publicación no acreditados por la sesión CLI disponible y validación incompleta del árbol frontend definitivo. La rama y el historial permiten fast-forward respecto del main observado. Esa compatibilidad Git no sustituye los requisitos pendientes de producción.

Solo se crearon este informe y el respaldo incremental local. No se hizo push, merge, rebase, commit, cambio de rama, deploy ni operación sobre Atlas o proveedores.
