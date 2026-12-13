import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Usuario from "../models/Usuario.js";

export const ROLES = ["admin", "analista", "evaluador", "jefatura"];

export async function verificarToken(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ mensaje: "Token no proporcionado" });
  }

  const token = header.split(" ")[1];

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ mensaje: "Token inválido o expirado" });
  }
  if (!payload?.id || !ROLES.includes(payload.rol)) {
    return res.status(401).json({ mensaje: "Token inválido o expirado" });
  }
  // Una cuenta desactivada pierde el acceso de inmediato, aunque su token siga vigente.
  // Sin conexión a la base (pruebas de rutas aisladas) no hay cuentas que revisar.
  try {
    if (mongoose.connection.readyState === 1 && await Usuario.exists({ _id: payload.id, activo: false })) {
      return res.status(401).json({ mensaje: "La cuenta fue desactivada. Contacta al administrador." });
    }
  } catch {
    return res.status(401).json({ mensaje: "Token inválido o expirado" });
  }
  req.usuario = payload;
  next();
}

// true si el usuario es el evaluador responsable de la solicitud (poblada o no).
export function esEvaluadorResponsable(usuario, solicitud) {
  const responsable = solicitud.profesionalResponsable?._id ?? solicitud.profesionalResponsable;
  return usuario?.rol === "evaluador" && Boolean(responsable) && String(responsable) === String(usuario.id);
}

// Jefatura consulta el avance de todas las solicitudes, pero no sus documentos privados
// (ver puedeVerDocumentosPrivados) ni puede modificar nada.
export function puedeConsultarSolicitud(usuario, solicitud) {
  return ["analista", "admin", "jefatura"].includes(usuario.rol) || esEvaluadorResponsable(usuario, solicitud);
}

export function permitirRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({ mensaje: "No tiene permisos para realizar esta acción" });
    }
    next();
  };
}
