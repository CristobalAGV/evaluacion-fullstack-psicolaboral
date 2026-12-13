import jwt from "jsonwebtoken";

export const ROLES = ["admin", "analista", "evaluador", "jefatura"];

export function verificarToken(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ mensaje: "Token no proporcionado" });
  }

  const token = header.split(" ")[1];

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (!payload?.id || !ROLES.includes(payload.rol)) {
      return res.status(401).json({ mensaje: "Token inválido o expirado" });
    }
    req.usuario = payload;
    next();
  } catch (error) {
    return res.status(401).json({ mensaje: "Token inválido o expirado" });
  }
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
