# Migración del acceso interno a Microsoft Entra ID

**Proyecto:** Sistema de evaluación psicolaboral AquaChile (MVP académico, DSY1104)
**Versión:** 1.0 · diciembre de 2026
**Estado actual:** acceso con Entra ID **simulado** (`ENTRA_MODO=simulado`)

---

## 1. Objetivo

Este documento explica cómo funciona hoy el **inicio de sesión corporativo simulado** y qué
cambia para conectarlo al Microsoft Entra ID real de AquaChile.

El MVP no tiene autorización para registrar una aplicación en el inquilino de AquaChile ni para
usar cuentas reales. Por eso el flujo se **simula dentro del propio backend**, con el mismo
protocolo que usaría la integración real: OpenID Connect con código de autorización y PKCE. Así,
la migración consiste en **cambiar el proveedor, no el diseño**.

## 2. Situación actual

| Elemento | Hoy (MVP) |
|---|---|
| Acceso local | Correo y contraseña propios (`POST /api/auth/login`), con hash bcrypt. |
| Restricción de dominio | `DOMINIO_CORPORATIVO=aquachile.cl`. Las cuentas de demostración autorizadas van en `CUENTAS_PRUEBA_INTERNAS`. |
| Sesión | JWT HS256 propio (`{ id, rol, nombre }`), válido por 1 día. |
| Roles | Campo `rol` del usuario: `admin`, `analista`, `evaluador` o `jefatura`. |
| Entra ID | Simulado con `ENTRA_MODO=simulado`. Botón **Ingresar con Microsoft Entra ID** en el acceso interno. |

## 3. Cómo funciona la simulación

```
Navegador                         Proveedor simulado (backend)          API AquaChile
   |  1. genera code_verifier y state (PKCE)                                 |
   |  2. /entra/simulado?code_challenge=S256(verifier)&state=...             |
   |------------------------------->|                                       |
   |  3. correo + contraseña        |                                       |
   |  POST /auth/entra/simulado/autorizar                                   |
   |<-------- code (un solo uso, 2 min, atado al desafío) ----------------- |
   |  4. /auth/entra/callback?code&state  (verifica que state coincida)      |
   |  5. POST /auth/entra/token { code, codeVerifier } ------------------->  |
   |<----------- JWT de sesión + claims (oid, tid, preferred_username,      |
   |             name, roles)                                               |
```

Qué comprueba cada paso:

1. **PKCE (RFC 7636).** El navegador genera un `code_verifier` aleatorio y envía solo su resumen
   SHA-256 (`code_challenge`). El verificador y el `state` quedan en `sessionStorage`, solo en esa
   pestaña.
2. **Pantalla del proveedor** (`/entra/simulado`). Lleva un aviso visible de que es una
   simulación y de que no es una página de Microsoft. Autentica con las **mismas reglas que el
   login**: dominio corporativo, contraseña y cuenta activa.
3. **Código de autorización.** Vale una sola vez, dura 2 minutos y queda atado al desafío PKCE.
   Va firmado con una audiencia distinta a la del JWT de sesión, así que ninguno de los dos sirve
   como el otro.
4. **Callback.** Rechaza la respuesta si el `state` no coincide (protección contra CSRF) y borra
   el verificador.
5. **Canje.** El backend comprueba la firma, la vigencia, que el código no se haya usado y que
   `SHA-256(code_verifier)` sea igual al desafío. También vuelve a revisar que la cuenta siga
   activa. Devuelve el mismo JWT de sesión que el login local, junto con los claims que entregaría
   Entra ID.

Código involucrado:

| Capa | Archivo |
|---|---|
| Backend | `backend/src/controllers/entraSimuladoController.js`, `authController.js` (`autenticarCredenciales`, `respuestaSesion`), `routes/authRoutes.js` |
| Frontend | `components/AccesoEntra.jsx`, `pages/EntraSimulado.jsx`, `pages/EntraCallback.jsx`, `utils/pkce.js` |
| Pruebas | `backend/test/ea3.test.js` ("Entra ID simulado…"), `frontend/src/pruebas/entra.spec.jsx` |

## 4. Migración a Entra ID real

### 4.1 Requisitos previos (TI de AquaChile)

1. Registrar la aplicación en **Entra ID → Registros de aplicaciones**, como inquilino único
   (solo cuentas de AquaChile).
2. Plataforma **Aplicación de página única (SPA)** con las URI de redirección
   `https://<frontend>/auth/entra/callback` y `http://localhost:5173/auth/entra/callback`.
3. Crear los **roles de aplicación** `admin`, `analista`, `evaluador` y `jefatura`, y asignarlos a
   grupos de seguridad en **Aplicaciones empresariales → Usuarios y grupos**.
4. Exponer una API (`api://<client-id>/acceso`) si el backend validará tokens de acceso.
5. Entregar al equipo el **ID de inquilino** y el **ID de cliente**. Con PKCE una SPA no necesita
   secreto de cliente.

### 4.2 Cambios en la aplicación

| # | Cambio | Detalle |
|---|---|---|
| 1 | Variables nuevas | `ENTRA_MODO=real`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` en el backend; `VITE_ENTRA_CLIENT_ID` y `VITE_ENTRA_TENANT_ID` en el frontend. |
| 2 | Frontend | `AccesoEntra` redirige a `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize` con `response_type=code`, `scope=openid profile email`, `code_challenge` y `state`. Se puede usar `@azure/msal-browser`, que ya implementa PKCE. `EntraSimulado.jsx` deja de usarse. |
| 3 | Callback | `EntraCallback` canjea el código en el endpoint `/token` de Microsoft (o mediante MSAL) y envía el **id_token** al backend. |
| 4 | Backend | `POST /auth/entra/token` pasa a recibir el `id_token`. Se valida la firma con las claves públicas del inquilino (JWKS en `https://login.microsoftonline.com/<tenant>/discovery/v2.0/keys`, por ejemplo con la librería `jose`), además de `iss`, `aud = client-id`, `tid`, `exp` y `nonce`. |
| 5 | Usuarios | Se busca al usuario por `oid` (nuevo campo `entraOid`). La primera vez se enlaza por `preferred_username` y, si no existe, se crea con el rol del claim `roles`. El campo `password` pasa a ser opcional para estas cuentas. |
| 6 | Roles | El rol sale del claim `roles` de Entra ID. Así, desactivar a una persona o cambiarla de grupo en Entra ID se aplica en su siguiente inicio de sesión. La pantalla **Usuarios** queda para consulta y para casos especiales. |
| 7 | Sesión | Se mantiene el JWT propio de la aplicación, por lo que no cambian ni el middleware `verificarToken` ni los permisos por ruta. |
| 8 | Login local | Se desactiva en producción (o se deja solo para una cuenta de emergencia). `DOMINIO_CORPORATIVO` deja de ser necesario, porque Entra ID ya restringe al inquilino. |
| 9 | Retiro de la simulación | Se eliminan la ruta `/auth/entra/simulado/autorizar` y la página `/entra/simulado`, y `ENTRA_MODO=simulado` no se usa en producción. |

### 4.3 Plan de transición

1. **Piloto.** Se activa Entra ID real en un entorno de pruebas, con un grupo reducido (por
   ejemplo, dos analistas y un evaluador). El login local sigue disponible.
2. **Enlace de cuentas.** Cada usuario existente inicia sesión una vez con Entra ID y su cuenta
   queda enlazada por `oid`. Se revisan los roles comparando la pantalla **Usuarios** con los
   grupos de Entra ID.
3. **Corte.** Se desactiva el login con contraseña y se comunica la fecha a los usuarios.
4. **Limpieza.** Se borran los hash de contraseña de las cuentas enlazadas y se retiran el código
   y la documentación de la simulación.

### 4.4 Pruebas de aceptación de la migración

- Una cuenta del inquilino con el rol asignado entra y ve su dashboard.
- Una cuenta sin rol asignado recibe 403 con un mensaje claro.
- Una cuenta de otro inquilino es rechazada (`tid` distinto).
- Un `id_token` alterado, vencido o con otra audiencia es rechazado.
- Al quitar a una persona del grupo, pierde el acceso en su siguiente inicio de sesión.
- Las pruebas automáticas siguen pasando, con el proveedor de identidad reemplazado por un doble
  de prueba que firma tokens con una clave local.

## 5. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Que la simulación quede activa en producción | `ENTRA_MODO` está apagado por defecto, la pantalla advierte que es una simulación y el paso 9 la retira. |
| Que los roles de Entra ID no coincidan con los de la aplicación | Se mapean de forma explícita, se rechaza cualquier rol desconocido y se revisa durante el piloto. |
| Perder el acceso si Entra ID no está disponible | Se mantiene una cuenta de emergencia local con una contraseña robusta, guardada fuera del repositorio. |
| Robo de tokens en el navegador | Se usa PKCE sin secreto en la SPA y el JWT de sesión dura poco. Como mejora futura, la sesión podría pasar a una cookie `HttpOnly`. |
