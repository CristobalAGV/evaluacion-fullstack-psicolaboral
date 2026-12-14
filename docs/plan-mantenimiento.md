# Plan de mantenimiento y actualización de seguridad

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)  
**Versión:** 1.0 · 13 de diciembre de 2026  
**Alcance:** frontend (Vercel), backend (Render), base de datos (MongoDB Atlas) e integraciones
(Resend, Google Calendar y Meet, Groq o Gemini).

---

## 1. Objetivo

Mantener el sistema disponible, seguro y fácil de reproducir después de la entrega. El plan define
qué se revisa, con qué frecuencia, quién lo hace y cómo se aplica y verifica cada cambio, sobre
todo los parches de seguridad de las dependencias.

## 2. Inventario de componentes

| Componente | Tecnología | Dónde corre | Qué vigilar |
|---|---|---|---|
| Frontend | React 19, Vite 8, Bootstrap 5, axios, React Router 7 | Vercel (despliegue automático desde `main`) | Dependencias, build, variables `VITE_*`. |
| Backend | Node 24, Express 5, Mongoose 9, JWT, multer | Render (despliegue automático desde `main`) | Dependencias, variables de entorno, arranque en frío del plan gratuito. |
| Base de datos | MongoDB Atlas | Nube de Atlas | Respaldos, espacio usado, acceso por IP y usuario. Los CV, informes y transcripciones se guardan dentro de la base (colección `archivos`). |
| Correo | Resend | Externo | Vigencia de la API key; solo entrega a `MAIL_TEST_RECIPIENT`. |
| Agenda | Google Calendar API con OAuth | Externo | **El refresh token vence cerca del 20-12-2026.** Se renueva con `npm run calendar:token`. |
| IA | Groq o Gemini (según `IA_PROVEEDOR`) | Externo | Vigencia de las claves, límites de uso y cambios de modelo. |
| Identidad | Entra ID simulado (`ENTRA_MODO=simulado`) | Backend | Paso a Entra ID real según `docs/migracion-entra-id.md`. |

## 3. Tareas periódicas

| Frecuencia | Tarea | Comando o lugar | Responsable |
|---|---|---|---|
| Cada cambio (push a `main`) | Ejecutar las pruebas con cobertura (≥ 85 % de líneas por capa), lint y build antes de subir | `npm run test:cobertura` (backend y frontend), `npm run lint`, `npm run build` | Quien hace el cambio |
| Cada cambio | Revisar que el despliegue terminó: Render publica la ruta nueva en `/api/docs` y Vercel informa `success` | Panel de Render y Vercel, o `gh api .../commits/<sha>/status` | Quien hace el cambio |
| Semanal | Auditoría de seguridad de dependencias | `npm audit` y `npm audit --omit=dev` en cada carpeta | Responsable de mantenimiento |
| Semanal | Revisar que el servicio responde y que no hay errores repetidos | `GET /api/health`, registros de Render | Responsable de mantenimiento |
| Semanal | Respaldo de la base de datos (sección 5) | `mongodump` | Responsable de datos |
| Mensual | Actualizar dependencias compatibles (parches y versiones menores) | `npm outdated`, `npm update`, pruebas | Responsable de mantenimiento |
| Mensual | Probar la restauración de un respaldo en una base de prueba | `mongorestore` hacia una base temporal | Responsable de datos |
| Mensual | Revisar las cuentas internas: desactivar las que ya no se usan | Pantalla **Usuarios** (admin) | Administrador |
| Trimestral | Rotar secretos: `JWT_SECRET`, API keys de Resend, Groq y Gemini, y usuario de Atlas | Paneles de cada servicio y variables de Render | Responsable de mantenimiento |
| Trimestral | Evaluar versiones mayores (Node LTS, Express, Mongoose, React, Vite) en una rama aparte | Rama `actualizacion/<paquete>` | Equipo |
| Según vencimiento | Renovar el refresh token de Google Calendar (vence cerca del 20-12-2026) | `npm run calendar:token` y actualizar `GOOGLE_REFRESH_TOKEN` en Render | Responsable de integraciones |

## 4. Actualizaciones de seguridad (parches)

### 4.1 Procedimiento

1. **Detectar.** Ejecutar `npm audit` cada semana, y también cuando GitHub o npm publiquen una
   alerta.
2. **Clasificar.** Primero se revisan las dependencias de producción (`npm audit --omit=dev`),
   porque son las que corren en Render y Vercel. Las de desarrollo y pruebas tienen menor
   prioridad.
3. **Aplicar.** Usar `npm audit fix` **sin `--force`**: solo instala versiones compatibles, dentro
   del rango semver del `package.json`. Las correcciones que exigen una versión mayor se prueban en
   una rama aparte.
4. **Verificar.** Correr las pruebas con cobertura, lint y build en ambas capas. Si algo falla, no
   se sube el cambio.
5. **Desplegar y comprobar.** Hacer el commit (por ejemplo, "Actualizar dependencias con parches
   de seguridad"), subirlo a `main` y revisar el despliegue y `/api/health`.
6. **Registrar.** Anotar la fecha, los paquetes, la severidad y el resultado en la tabla 4.3.

### 4.2 Plazos según severidad (dependencias de producción)

| Severidad | Plazo para aplicar el parche |
|---|---|
| Crítica | 48 horas |
| Alta | 7 días |
| Moderada | En la revisión mensual |
| Baja | En la revisión trimestral |

Si no existe un parche, se evalúa si la falla afecta de verdad al sistema (qué función la usa y
con qué datos), se aplica una mitigación y se registra como **riesgo aceptado**, con una fecha de
revisión.

### 4.3 Registro de actualizaciones

**13-12-2026 · primera aplicación del plan.** `npm audit fix` (sin `--force`) en ambas capas.
Pruebas posteriores: backend 290/290 y frontend 528/528, cobertura mayor al 85 %, lint y build
correctos.

| Capa | Antes | Después | Paquetes corregidos |
|---|---|---|---|
| Backend | 19 (4 críticas, 5 altas, 10 moderadas) | 8 (2 altas, 6 moderadas) | `mongoose` 9.13.4 con su driver `mongodb` 7.9.1, `multer` 2.5.0, `proxy-addr`, `body-parser`, `qs`, `brace-expansion`, `ip-address`, `zip-stream`, `rimraf` |
| Frontend | 5 (4 altas, 1 moderada) | 0 | `vite` 8.4.2, `react-router-dom` 7.18.7, `follow-redirects`, `source-map-js` |

**Pendientes en el backend, con su justificación:**

| Paquete | Severidad | ¿Producción? | Decisión |
|---|---|---|---|
| `exceljs` y sus dependencias (`unzipper`, `archiver`, `uuid`, `glob`) | Alta / moderada | Sí | **Riesgo aceptado.** exceljs solo lee las plantillas `.xlsx` que vienen en el repositorio (`utils/estructuraInforme.js`) y las genera con un script (`seed/generarPlantillas.js`). Nunca procesa archivos subidos por usuarios, así que la falla "Zip Slip" de `unzipper` no se puede explotar. La única corrección que propone npm es instalar una versión antigua de exceljs, lo que no corresponde. Se revisa cada mes si hay una versión nueva de exceljs. |
| `mongodb` 7.5.0 dentro de `mongodb-memory-server-core` | Crítica | No (solo pruebas) | La base en memoria de las pruebas no está expuesta a la red. Se corrige al pasar a `mongodb-memory-server-core` 12 en la revisión trimestral. |
| `minimatch` dentro de `nodemon` | Moderada | No (solo desarrollo) | Se corrige al actualizar nodemon en la revisión trimestral. |

## 5. Respaldo y recuperación de la información

### 5.1 Qué se respalda

| Dato | Dónde está | Cómo se respalda |
|---|---|---|
| Usuarios, ofertas, solicitudes, evaluaciones, informes y bitácora | MongoDB Atlas | `mongodump` |
| CV, informes de entrevista y transcripciones | MongoDB Atlas (colección `archivos`, campo binario) | Se incluyen en el mismo `mongodump` |
| Código, documentación y plantillas | GitHub | Historial de Git; cada integrante mantiene un clon |
| Variables de entorno y secretos | Paneles de Render y Vercel | **No** se guardan en el repositorio. Los nombres están en `backend/.env.example` y los valores se guardan en un gestor de contraseñas del equipo |

### 5.2 Procedimiento de respaldo (semanal)

```bash
# MONGO_URI se toma del entorno y nunca se escribe en la terminal ni en archivos del repositorio.
mongodump --uri="$MONGO_URI" --archive="respaldo-$(date +%F).gz" --gzip
```

- El archivo se guarda **fuera del repositorio**, en una carpeta cifrada o en un almacenamiento
  con acceso restringido. Contiene datos de candidatos, aunque en este MVP todos son ficticios.
- Se conservan los **4 últimos respaldos semanales** y **1 mensual por 6 meses**.
- Si el clúster de Atlas tiene un plan con respaldos automáticos, se activan además de este
  procedimiento. El plan gratuito no los incluye.

### 5.3 Restauración

1. Restaurar primero en una base de prueba:
   `mongorestore --uri="$MONGO_URI_PRUEBA" --archive=respaldo-AAAA-MM-DD.gz --gzip`.
2. Revisar que las cantidades de solicitudes, usuarios y archivos coincidan, y que un CV se pueda
   descargar.
3. Si hay que restaurar producción, poner temporalmente el backend en mantenimiento (suspender el
   servicio en Render), restaurar con `--drop` y volver a activarlo.
4. Anotar la causa, la hora y los datos recuperados en el registro de incidentes.

**Objetivos:** pérdida máxima de datos (RPO) de 7 días con el respaldo semanal, y tiempo de
recuperación (RTO) de 2 horas.

## 6. Manejo de fallos

| Falla | Señal | Acción |
|---|---|---|
| Backend caído o en arranque en frío | `/api/health` no responde; el frontend muestra errores de red | Esperar hasta 1 minuto (Render gratuito se "despierta" con la primera visita). Si sigue caído, revisar los registros de Render y volver a desplegar el último commit que funcionaba. |
| Despliegue que rompe algo | Pruebas en rojo o error tras publicar | Revertir el commit con `git revert <sha>` y subirlo. Render y Vercel vuelven a desplegar solos. |
| Base de datos no disponible | Errores 500 al leer o guardar | Revisar el estado de Atlas y el acceso por IP. Si hay pérdida de datos, restaurar (sección 5.3). |
| Correo no enviado | La solicitud funciona, pero no llega el correo | El envío es posterior al guardado y no bloquea el proceso. Revisar la API key y el panel de Resend. |
| Calendar no crea el evento | Mensaje de error en la agenda | Revisar el refresh token y renovarlo con `npm run calendar:token`. La entrevista se puede coordinar a mano mientras tanto. |
| IA no responde | Mensaje de error al generar el borrador | El evaluador redacta el informe sin IA, que es solo de apoyo. Revisar la clave, el límite de uso o el modelo. |
| Secreto expuesto por error | Aviso de GitHub o revisión del diff | Rotar el secreto **de inmediato** en el servicio y en Render, y eliminarlo del historial si llegó a subirse. |

## 7. Reglas para cada cambio

- Cada cambio se hace con un commit descriptivo en español y con autor identificable.
- Antes de cada commit se revisa el diff para que no incluya secretos, correos reales ni datos
  personales.
- Ninguna funcionalidad nueva sin pruebas. La cobertura de líneas se mantiene sobre el 85 % por
  capa.
- Toda ruta nueva de la API se documenta en Swagger (`backend/src/openapi.js`). Una prueba
  automática falla si falta.
- Se actualizan el manual, el ERS y el README cuando cambia lo que ve el usuario o un requisito.

## 8. Mejoras previstas

| Mejora | Motivo | Prioridad |
|---|---|---|
| Integración continua en GitHub Actions (pruebas, lint, build y `npm audit` en cada push) | Hoy las verificaciones se ejecutan a mano antes de subir | Alta |
| Dependabot o Renovate para avisos de dependencias | Detectar parches sin esperar la revisión semanal | Alta |
| Respaldo automático programado de Atlas | Bajar el RPO de 7 días a 1 día | Media |
| Migración a Microsoft Entra ID real | Acceso corporativo sin contraseñas propias (`docs/migracion-entra-id.md`) | Media |
| Sesión en cookie `HttpOnly` en lugar de `localStorage` | Reducir el impacto de un posible XSS | Media |
| Límite de solicitudes en el login | Hoy el límite solo cubre la postulación pública | Media |
