// Token de acceso de Google a partir de un refresh token guardado en el entorno (Render).
// El refresh token se obtiene una sola vez con `npm run calendar:token` y nunca se registra.
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function crearTokenGoogle({ clientId, clientSecret, refreshToken, peticion = (...args) => fetch(...args), ahora = Date.now }) {
  let cache;
  return async function obtenerToken() {
    if (cache && cache.vence > ahora() + 60_000) return cache.token;
    const respuesta = await peticion(TOKEN_URL, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({
        grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret,
      }),
    });
    if (!respuesta.ok) throw new Error("OAUTH_RECHAZADO");
    const datos = await respuesta.json();
    if (typeof datos?.access_token !== "string" || !datos.access_token || !Number.isFinite(datos.expires_in)) {
      throw new Error("TOKEN_INVALIDO");
    }
    cache = { token: datos.access_token, vence: ahora() + datos.expires_in * 1000 };
    return cache.token;
  };
}
