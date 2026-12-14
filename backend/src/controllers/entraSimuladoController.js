import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import Usuario from "../models/Usuario.js";
import { autenticarCredenciales, respuestaSesion } from "./authController.js";
import { configuracionDominio, tipoAccesoInterno } from "../utils/dominioCorporativo.js";

// SIMULACIÓN del inicio de sesión corporativo con Microsoft Entra ID (OpenID Connect con código de
// autorización y PKCE). No se conecta a Microsoft: este backend hace de proveedor de identidad y
// autentica contra las cuentas locales, con las mismas reglas que el login normal. Sirve para
// demostrar el flujo y el mapeo de claims a roles; la integración real se describe en
// docs/migracion-entra-id.md. Se habilita con ENTRA_MODO=simulado.

const AUDIENCIA_CODIGO = "aquachile-entra-simulado:codigo";
const VIGENCIA_CODIGO_S = 120;
const INQUILINO = "aquachile.onmicrosoft.com";
// Códigos ya canjeados (un código de autorización se usa una sola vez). En memoria: basta para una
// instancia; una integración real delega esto en Entra ID.
const canjeados = new Map();

export const entraSimulado = (entorno = process.env) => entorno.ENTRA_MODO === "simulado";

const base64url = (buffer) => buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const desafioDe = (verificador) => base64url(createHash("sha256").update(verificador).digest());
const esTextoPkce = (valor) => typeof valor === "string" && /^[A-Za-z0-9\-._~]{43,128}$/.test(valor);

export function configuracionEntra(req, res) {
  return res.json(entraSimulado()
    ? { modo: "simulado", inquilino: INQUILINO, flujo: "OpenID Connect · código de autorización + PKCE (S256)" }
    : { modo: null });
}

function deshabilitado(res) {
  return res.status(404).json({ mensaje: "El acceso con Entra ID no está habilitado en este entorno." });
}

// Paso 1 (pantalla del proveedor simulado): autentica y entrega un código de un solo uso, atado al
// desafío PKCE y al "state" que generó el navegador.
export async function autorizar(req, res) {
  if (!entraSimulado()) return deshabilitado(res);
  try {
    const { correo, password, codeChallenge, codeChallengeMethod, state } = req.body ?? {};
    if (codeChallengeMethod !== "S256" || !esTextoPkce(codeChallenge) || !esTextoPkce(state)) {
      return res.status(400).json({ mensaje: "Solicitud de autorización inválida (PKCE S256 y state son obligatorios)." });
    }
    const resultado = await autenticarCredenciales(correo, password);
    if (resultado.estado) return res.status(resultado.estado).json({ mensaje: resultado.mensaje });
    const code = jwt.sign(
      { sub: String(resultado.usuario._id), challenge: codeChallenge },
      process.env.JWT_SECRET,
      { audience: AUDIENCIA_CODIGO, expiresIn: VIGENCIA_CODIGO_S, jwtid: randomUUID() },
    );
    return res.json({ code, state });
  } catch {
    return res.status(500).json({ mensaje: "Error en el proveedor de identidad simulado" });
  }
}

// Paso 2 (callback de la aplicación): canjea el código con el verificador PKCE y entrega la sesión
// de AquaChile, junto con los claims que entregaría Entra ID en el id_token.
export async function canjearCodigo(req, res) {
  if (!entraSimulado()) return deshabilitado(res);
  try {
    const { code, codeVerifier } = req.body ?? {};
    if (typeof code !== "string" || !esTextoPkce(codeVerifier)) {
      return res.status(400).json({ mensaje: "Faltan el código o el verificador PKCE." });
    }
    let datos;
    try {
      datos = jwt.verify(code, process.env.JWT_SECRET, { audience: AUDIENCIA_CODIGO, algorithms: ["HS256"] });
    } catch {
      return res.status(401).json({ mensaje: "El código de autorización no es válido o expiró. Vuelve a iniciar sesión." });
    }
    const ahora = Date.now();
    for (const [jti, vence] of canjeados) if (vence < ahora) canjeados.delete(jti);
    if (canjeados.has(datos.jti)) {
      return res.status(401).json({ mensaje: "El código de autorización ya fue usado. Vuelve a iniciar sesión." });
    }
    if (desafioDe(codeVerifier) !== datos.challenge) {
      return res.status(401).json({ mensaje: "El verificador PKCE no coincide con el desafío." });
    }
    canjeados.set(datos.jti, datos.exp * 1000);

    const usuario = await Usuario.findById(datos.sub);
    if (!usuario || usuario.activo === false) {
      return res.status(403).json({ mensaje: "La cuenta fue desactivada. Contacta al administrador." });
    }
    const acceso = tipoAccesoInterno(usuario.correo, configuracionDominio());
    if (!acceso) return res.status(403).json({ mensaje: "La cuenta no pertenece al dominio corporativo." });
    const claims = {
      iss: `https://login.microsoftonline.com/${INQUILINO}/v2.0 (simulado)`,
      tid: INQUILINO, oid: String(usuario._id), preferred_username: usuario.correo, name: usuario.nombre,
      roles: [usuario.rol],
    };
    return res.json({ ...respuestaSesion(usuario, acceso, { metodo: "entra_simulado" }), claims });
  } catch {
    return res.status(500).json({ mensaje: "Error al completar el inicio de sesión corporativo" });
  }
}
