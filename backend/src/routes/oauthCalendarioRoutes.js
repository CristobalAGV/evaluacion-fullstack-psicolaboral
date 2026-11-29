import { Router } from "express";
import { permitirRoles, verificarToken } from "../middleware/auth.js";
import { crearOAuthCalendario, ErrorOAuth } from "../services/oauthCalendario.js";
import { ErrorCalendario } from "../services/googleCalendar.js";
import { crearPruebaGoogleCalendar } from "../services/pruebaGoogleCalendar.js";

export function crearRouterOAuthCalendario({ rutaRegistro } = {}) {
  const router = Router();
  const oauth = crearOAuthCalendario();
  const prueba = crearPruebaGoogleCalendar({ oauth, rutaRegistro });
  const COOKIE = "ea3_calendar_oauth";
  const opcionesCookie = { httpOnly: true, sameSite: "lax", path: "/api/calendario/oauth/callback" };
  const soloAdmin = [verificarToken, permitirRoles("admin")];

  router.use((req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    if (process.env.NODE_ENV === "production" || process.env.GOOGLE_CALENDAR_OAUTH_LOCAL !== "true"
      || req.headers.host !== "localhost:4000" || !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) {
      return res.status(404).json({ mensaje: "OAuth Calendar no disponible." });
    }
    return next();
  });

  const responder = (operacion) => async (req, res) => {
    try {
      return await operacion(req, res);
    } catch (error) {
      if (error instanceof ErrorOAuth) return res.status(error.http).json({ mensaje: error.codigo });
      if (error instanceof ErrorCalendario) return res.status(502).json({ mensaje: error.codigo, googleHttp: error.http });
      return res.status(500).json({ mensaje: "OAUTH_ERROR_INTERNO" });
    }
  };

  router.post("/iniciar", ...soloAdmin, responder((req, res) => {
    const { url, navegador } = oauth.iniciar(req.usuario.id);
    res.cookie(COOKIE, navegador, { ...opcionesCookie, maxAge: 300_000 });
    return res.json({ url });
  }));

  router.get("/callback", async (req, res) => {
    const navegador = req.headers.cookie?.match(/(?:^|;\s*)ea3_calendar_oauth=([A-Za-z0-9_-]+)(?:;|$)/)?.[1];
    let estado = "conectada";
    try {
      await oauth.completar({
        navegador, state: req.query.state, code: req.query.code, denegado: req.query.error !== undefined,
      });
    } catch (error) {
      estado = error instanceof ErrorOAuth ? error.codigo : "OAUTH_ERROR_INTERNO";
    }
    if (estado !== "STATE_INVALIDO") res.clearCookie(COOKIE, opcionesCookie);
    return res.redirect(303, `http://localhost:5173/?calendarOAuth=${estado}`);
  });

  router.get("/estado", ...soloAdmin, responder((req, res) => res.json(oauth.estado(req.usuario.id))));
  router.delete("/conexion", ...soloAdmin, responder(async (req, res) => res.json(await oauth.desconectar(req.usuario.id))));

  const soloCli = (req, res, next) => {
    if (req.get("X-EA3-Calendar-Test") !== "cli" || req.get("Origin")
      || Object.keys(req.headers).some((nombre) => nombre.startsWith("sec-fetch-")) || Object.keys(req.query).length) {
      return res.status(403).json({ mensaje: "PRUEBA_SOLO_CLI" });
    }
    return next();
  };

  router.get("/prueba/verificar", soloCli, ...soloAdmin, responder(async (req, res) => res.json(await prueba.verificar(req.usuario.id))));
  router.post("/prueba/crear", soloCli, ...soloAdmin, responder(async (req, res) => {
    if (!req.body || Object.keys(req.body).some((campo) => !["fechaLocal", "confirmacion"].includes(campo))) {
      return res.status(400).json({ mensaje: "DATOS_DE_PRUEBA_INVALIDOS" });
    }
    return res.json(await prueba.crear(req.usuario.id, req.body));
  }));
  router.get("/prueba/resultado", soloCli, ...soloAdmin, responder(async (req, res) => res.json(await prueba.consultar(req.usuario.id))));
  return router;
}

export default crearRouterOAuthCalendario();
