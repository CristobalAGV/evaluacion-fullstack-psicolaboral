import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const CALLBACK_CALENDARIO = "http://localhost:4000/api/calendario/oauth/callback";
export const SCOPE_CALENDARIO = "https://www.googleapis.com/auth/calendar.events.owned";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOCAR_URL = "https://oauth2.googleapis.com/revoke";
const ALEATORIO = () => randomBytes(32).toString("base64url");
const igual = (a, b) => typeof a === "string" && a.length === b.length
  && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class ErrorOAuth extends Error {
  constructor(codigo, http) {
    super(codigo);
    this.codigo = codigo;
    this.http = http;
  }
}
const fallar = (codigo, http) => { throw new ErrorOAuth(codigo, http); };

export function crearOAuthCalendario({ entorno = process.env, peticion = (...args) => fetch(...args), ahora = Date.now } = {}) {
  let intento;
  let conexion;
  let ocupado = false;

  function configurar() {
    if (entorno.NODE_ENV === "production" || entorno.GOOGLE_CALENDAR_OAUTH_LOCAL !== "true") fallar("OAUTH_DESHABILITADO", 404);
    const clientId = entorno.GOOGLE_CLIENT_ID?.trim();
    const secreto = entorno.GOOGLE_CLIENT_SECRET?.trim();
    const calendario = entorno.GOOGLE_CALENDAR_ID?.trim();
    if (!clientId || !secreto || entorno.GOOGLE_REDIRECT_URI !== CALLBACK_CALENDARIO
      || !/^[a-z0-9._-]+@group\.calendar\.google\.com$/i.test(calendario ?? "")) {
      fallar("CONFIGURACION_INCOMPLETA", 503);
    }
    return { clientId, secreto, calendario };
  }

  async function solicitar(url, params, leerToken) {
    try {
      const respuesta = await peticion(url, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
        body: new URLSearchParams(params),
      });
      if (!respuesta.ok) fallar("OAUTH_RECHAZADO", 502);
      return leerToken ? await respuesta.json() : undefined;
    } catch (error) {
      if (error instanceof ErrorOAuth) throw error;
      fallar("OAUTH_NO_DISPONIBLE", 502);
    }
  }

  function interpretarTokens(datos, anterior) {
    const refreshToken = datos?.refresh_token ?? anterior?.refreshToken;
    if (typeof datos?.access_token !== "string" || !datos.access_token || typeof refreshToken !== "string" || !refreshToken
      || !Number.isFinite(datos.expires_in) || datos.expires_in <= 0
      || (datos.scope !== undefined && datos.scope !== SCOPE_CALENDARIO)) fallar("TOKEN_INVALIDO", 502);
    return { accessToken: datos.access_token, refreshToken, vence: ahora() + datos.expires_in * 1000 };
  }

  function verificarTitular(usuario) {
    const config = configurar();
    if (conexion && (conexion.usuario !== usuario || conexion.calendario !== config.calendario)) fallar("CONEXION_RESTRINGIDA", 403);
    return config;
  }

  return {
    iniciar(usuario) {
      const { clientId, calendario } = verificarTitular(usuario);
      if (ocupado || conexion || intento?.vence > ahora()) fallar("OAUTH_OCUPADO", 409);
      const state = ALEATORIO();
      const navegador = ALEATORIO();
      const verifier = ALEATORIO();
      intento = { usuario, calendario, state, navegador, verifier, vence: ahora() + 5 * 60_000 };
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: clientId, redirect_uri: CALLBACK_CALENDARIO, response_type: "code",
        scope: SCOPE_CALENDARIO, access_type: "offline", prompt: "consent", state,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
      });
      return { url: url.href, navegador };
    },
    async completar({ state, navegador, code, denegado }) {
      const { clientId, secreto, calendario } = configurar();
      if (!intento || intento.vence <= ahora() || !igual(state, intento.state) || !igual(navegador, intento.navegador)) {
        fallar("STATE_INVALIDO", 400);
      }
      const actual = intento;
      intento = undefined;
      if (denegado || typeof code !== "string" || !code || code.length > 4096) fallar("AUTORIZACION_INCOMPLETA", 400);
      if (ocupado || conexion || actual.calendario !== calendario) fallar("OAUTH_OCUPADO", 409);
      ocupado = true;
      try {
        const datos = await solicitar(TOKEN_URL, {
          grant_type: "authorization_code", code, code_verifier: actual.verifier,
          client_id: clientId, client_secret: secreto, redirect_uri: CALLBACK_CALENDARIO,
        }, true);
        conexion = { ...interpretarTokens(datos), usuario: actual.usuario, calendario };
      } finally { ocupado = false; }
    },
    estado(usuario) {
      verificarTitular(usuario);
      return { conectada: Boolean(conexion), modo: "simulation" };
    },
    async obtenerAcceso(usuario) {
      const { clientId, secreto } = verificarTitular(usuario);
      if (!conexion) fallar("CUENTA_NO_CONECTADA", 409);
      if (ocupado) fallar("OAUTH_OCUPADO", 409);
      if (conexion.vence <= ahora() + 30_000) {
        ocupado = true;
        try {
          const datos = await solicitar(TOKEN_URL, {
            grant_type: "refresh_token", refresh_token: conexion.refreshToken,
            client_id: clientId, client_secret: secreto,
          }, true);
          conexion = { ...conexion, ...interpretarTokens(datos, conexion) };
        } finally { ocupado = false; }
      }
      return { accessToken: conexion.accessToken, calendarId: conexion.calendario };
    },
    async desconectar(usuario) {
      verificarTitular(usuario);
      if (ocupado) fallar("OAUTH_OCUPADO", 409);
      if (intento?.usuario === usuario) intento = undefined;
      if (!conexion) return { conectada: false };
      const { refreshToken } = conexion;
      conexion = undefined;
      ocupado = true;
      try {
        await solicitar(REVOCAR_URL, { token: refreshToken }, false);
        return { conectada: false, revocada: true };
      } catch {
        return { conectada: false, revocada: false };
      } finally { ocupado = false; }
    },
  };
}
