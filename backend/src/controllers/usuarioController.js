import mongoose from "mongoose";
import Usuario from "../models/Usuario.js";
import Solicitud from "../models/Solicitud.js";
import Archivo from "../models/Archivo.js";
import Entrevista from "../models/Entrevista.js";
import Informe from "../models/Informe.js";
import NotificacionEmail from "../models/NotificacionEmail.js";

// Selectores (evaluador al asignar, filtro de jefatura): solo cuentas activas.
export async function listarUsuarios(req, res) {
  try {
    const filtro = { activo: { $ne: false } };
    if (req.query.rol) filtro.rol = req.query.rol;

    const usuarios = await Usuario.find(filtro).select("nombre correo rol").sort({ nombre: 1 });
    return res.json(usuarios);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al listar usuarios" });
  }
}

const ESTADOS_ABIERTOS = ["Pendiente", "En proceso"];

// Registros del historial que mencionan a la cuenta. Algunos guardan el id como texto.
async function contarUso(id) {
  const ids = [new mongoose.Types.ObjectId(String(id)), String(id)];
  const en = (campos) => ({ $or: campos.map((campo) => ({ [campo]: { $in: ids } })) });
  const conteos = await Promise.all([
    Solicitud.countDocuments(en([
      "profesionalResponsable", "analistaId", "eventoCalendario.evaluadorId", "eventoCalendario.creadoPor",
      "eventoCalendario.actualizadoPor", "eventoCalendario.ultimaConfirmacion.usuario", "eventoCalendario.ultimaCancelacion.usuario",
      "evaluacionIa.generadoPor", "evaluacionIa.revisionIa.revisadoPor", "preseleccion.continuidad.usuario", "preseleccion.recalculo.usuario",
    ])),
    Archivo.countDocuments({ subidoPor: { $in: ids } }),
    Entrevista.countDocuments({ psicologoId: { $in: ids } }),
    Informe.countDocuments(en(["generadoPor", "revisionIa.revisadoPor"])),
    NotificacionEmail.countDocuments({ evaluadorId: { $in: ids } }),
  ]);
  return conteos.reduce((total, n) => total + n, 0);
}

// Pantalla de administración: todas las cuentas, con su estado y carga abierta.
export async function listarGestionUsuarios(req, res) {
  try {
    const usuarios = await Usuario.find().select("nombre correo rol activo desactivadoEn createdAt").sort({ activo: -1, nombre: 1 }).lean();
    const abiertas = await Solicitud.aggregate([
      { $match: { estado: { $in: ESTADOS_ABIERTOS }, profesionalResponsable: { $ne: null } } },
      { $group: { _id: "$profesionalResponsable", total: { $sum: 1 } } },
    ]);
    const carga = new Map(abiertas.map(({ _id, total }) => [String(_id), total]));
    const conUso = await Promise.all(usuarios.map(async (usuario) => ({
      ...usuario,
      activo: usuario.activo !== false,
      solicitudesAbiertas: carga.get(String(usuario._id)) ?? 0,
      registrosHistorial: await contarUso(usuario._id),
    })));
    return res.json(conUso.map(({ registrosHistorial, ...usuario }) => ({
      ...usuario, registrosHistorial, eliminable: registrosHistorial === 0,
    })));
  } catch {
    return res.status(500).json({ mensaje: "Error al listar usuarios" });
  }
}

async function validarCambio(req, usuario, { eliminar = false } = {}) {
  if (String(usuario._id) === String(req.usuario.id)) {
    return eliminar ? "No puedes eliminar tu propia cuenta." : "No puedes desactivar tu propia cuenta.";
  }
  if (usuario.rol === "admin" && usuario.activo !== false) {
    const otros = await Usuario.countDocuments({ rol: "admin", activo: { $ne: false }, _id: { $ne: usuario._id } });
    if (!otros) return "Debe quedar al menos un administrador activo.";
  }
  const abiertas = await Solicitud.countDocuments({ profesionalResponsable: usuario._id, estado: { $in: ESTADOS_ABIERTOS } });
  if (abiertas) {
    return `Tiene ${abiertas} solicitud${abiertas === 1 ? "" : "es"} abierta${abiertas === 1 ? "" : "s"} asignada${abiertas === 1 ? "" : "s"}. Reasígnala${abiertas === 1 ? "" : "s"} antes de continuar.`;
  }
  return null;
}

const resumen = (usuario) => ({
  _id: usuario._id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol,
  activo: usuario.activo !== false, desactivadoEn: usuario.desactivadoEn ?? null,
});

export async function cambiarEstadoUsuario(req, res) {
  try {
    const { activo } = req.body ?? {};
    if (typeof activo !== "boolean") return res.status(400).json({ mensaje: "activo debe ser true o false." });
    const usuario = await Usuario.findById(req.params.id);
    if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });
    if (!activo) {
      const problema = await validarCambio(req, usuario);
      if (problema) return res.status(409).json({ mensaje: problema });
    }
    usuario.activo = activo;
    usuario.desactivadoEn = activo ? null : new Date();
    await usuario.save();
    return res.json(resumen(usuario));
  } catch {
    return res.status(500).json({ mensaje: "Error al actualizar el usuario" });
  }
}

// Eliminar solo cuentas sin historial: las demás se desactivan para no perder la trazabilidad.
export async function eliminarUsuario(req, res) {
  try {
    const usuario = await Usuario.findById(req.params.id);
    if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });
    const problema = await validarCambio(req, usuario, { eliminar: true });
    if (problema) return res.status(409).json({ mensaje: problema });
    if (await contarUso(usuario._id)) {
      return res.status(409).json({ mensaje: "La cuenta aparece en el historial de solicitudes. Desactívala en lugar de eliminarla." });
    }
    await usuario.deleteOne();
    return res.json({ mensaje: "Usuario eliminado" });
  } catch {
    return res.status(500).json({ mensaje: "Error al eliminar el usuario" });
  }
}
