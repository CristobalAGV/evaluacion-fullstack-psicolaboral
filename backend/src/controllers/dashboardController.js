import mongoose from "mongoose";
import Candidato from "../models/Candidato.js";
import Solicitud from "../models/Solicitud.js";
import Usuario from "../models/Usuario.js";

// Una solicitud abierta (Pendiente o En proceso) se considera atrasada cuando lleva más de
// PLAZO_DIAS desde que se registró. Es un plazo de referencia del prototipo, documentado en el
// dashboard, que AquaChile podría ajustar.
export const PLAZO_DIAS = 15;
const DIA_MS = 24 * 60 * 60 * 1000;
const MAX_CASOS_ATRASADOS = 10;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function leerFecha(valor) {
  if (valor === undefined || valor === "") return { fecha: null };
  if (typeof valor !== "string" || !FECHA.test(valor)) return { error: true };
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor ? { error: true } : { fecha };
}

// Filtros: el evaluador siempre ve solo lo suyo; jefatura, analista y admin pueden filtrar por
// evaluador. El período (desde/hasta, ambos incluidos) se aplica a la fecha de registro.
function construirFiltro(usuario, consulta) {
  const filtro = {};
  if (usuario.rol === "evaluador") {
    filtro.profesionalResponsable = new mongoose.Types.ObjectId(String(usuario.id));
  } else if (consulta.evaluador) {
    if (!mongoose.isObjectIdOrHexString(consulta.evaluador)) return { error: "Evaluador inválido" };
    filtro.profesionalResponsable = new mongoose.Types.ObjectId(String(consulta.evaluador));
  }
  const desde = leerFecha(consulta.desde);
  const hasta = leerFecha(consulta.hasta);
  if (desde.error || hasta.error) return { error: "Usa fechas con formato AAAA-MM-DD" };
  if (desde.fecha && hasta.fecha && desde.fecha > hasta.fecha) {
    return { error: "La fecha inicial no puede ser posterior a la final" };
  }
  if (desde.fecha || hasta.fecha) {
    filtro.createdAt = {
      ...(desde.fecha && { $gte: desde.fecha }),
      ...(hasta.fecha && { $lt: new Date(hasta.fecha.getTime() + DIA_MS) }),
    };
  }
  return { filtro };
}

export async function obtenerDashboard(req, res) {
  const { filtro, error } = construirFiltro(req.usuario, req.query ?? {});
  if (error) return res.status(400).json({ mensaje: error });

  try {
    const ahora = new Date();
    const limite = new Date(ahora.getTime() - PLAZO_DIAS * DIA_MS);
    const abierta = { estado: { $ne: "Finalizada" } };
    const atrasada = { $and: [filtro, abierta, { createdAt: { $lt: limite } }] };
    const sinFiltros = Object.keys(filtro).length === 0;

    const [
      totalCandidatos, solicitudesPendientes, solicitudesEnProceso, solicitudesFinalizadas,
      postulaciones, entrevistasAgendadas, solicitudesAtrasadas, cargas, atrasadas, evaluadores,
    ] = await Promise.all([
      sinFiltros ? Candidato.countDocuments() : Solicitud.distinct("candidato", filtro).then((ids) => ids.length),
      Solicitud.countDocuments({ ...filtro, estado: "Pendiente" }),
      Solicitud.countDocuments({ ...filtro, estado: "En proceso" }),
      Solicitud.countDocuments({ ...filtro, estado: "Finalizada" }),
      Solicitud.countDocuments({ ...filtro, oferta: { $ne: null } }),
      Solicitud.countDocuments({ ...filtro, ...abierta, fechaEvaluacion: { $gte: ahora } }),
      Solicitud.countDocuments(atrasada),
      Solicitud.aggregate([
        { $match: filtro },
        { $group: {
          _id: "$profesionalResponsable",
          pendientes: { $sum: { $cond: [{ $eq: ["$estado", "Pendiente"] }, 1, 0] } },
          enProceso: { $sum: { $cond: [{ $eq: ["$estado", "En proceso"] }, 1, 0] } },
          finalizadas: { $sum: { $cond: [{ $eq: ["$estado", "Finalizada"] }, 1, 0] } },
          atrasadas: { $sum: { $cond: [{ $and: [{ $ne: ["$estado", "Finalizada"] }, { $lt: ["$createdAt", limite] }] }, 1, 0] } },
          entrevistasAgendadas: { $sum: { $cond: [{ $and: [{ $ne: ["$estado", "Finalizada"] }, { $gte: ["$fechaEvaluacion", ahora] }] }, 1, 0] } },
        } },
        { $lookup: { from: "usuarios", localField: "_id", foreignField: "_id", as: "evaluador" } },
      ]),
      Solicitud.find(atrasada)
        .select("cargo estado createdAt candidato profesionalResponsable")
        .populate("candidato", "nombre")
        .populate("profesionalResponsable", "nombre")
        .sort({ createdAt: 1 })
        .limit(MAX_CASOS_ATRASADOS)
        .lean(),
      // Todos los evaluadores (o el filtrado), para mostrar también a quienes tienen carga 0.
      Usuario.find({ rol: "evaluador", ...(filtro.profesionalResponsable && { _id: filtro.profesionalResponsable }) }, "nombre").lean(),
    ]);

    // Carga activa = solicitudes abiertas (Pendiente + En proceso). Los evaluadores sin solicitudes
    // aparecen con carga 0: así jefatura ve quién está disponible. Las sin evaluador van al final.
    const conCarga = new Set(cargas.map(({ _id }) => String(_id)));
    const sinCarga = evaluadores
      .filter(({ _id }) => !conCarga.has(String(_id)))
      .map(({ _id, nombre }) => ({
        _id, evaluador: [{ nombre }], pendientes: 0, enProceso: 0, finalizadas: 0, atrasadas: 0, entrevistasAgendadas: 0,
      }));
    const porEvaluador = [...cargas, ...sinCarga]
      .map(({ _id, evaluador, ...conteos }) => ({
        evaluadorId: _id ? String(_id) : null,
        nombre: _id ? evaluador[0]?.nombre ?? "Usuario eliminado" : "Sin evaluador asignado",
        ...conteos,
        cargaActiva: conteos.pendientes + conteos.enProceso,
      }))
      .sort((a, b) => (a.evaluadorId === null) - (b.evaluadorId === null)
        || b.cargaActiva - a.cargaActiva || a.nombre.localeCompare(b.nombre, "es"));

    const casosAtrasados = atrasadas.map((solicitud) => ({
      _id: String(solicitud._id),
      candidato: solicitud.candidato?.nombre ?? "",
      cargo: solicitud.cargo,
      estado: solicitud.estado,
      evaluador: solicitud.profesionalResponsable?.nombre ?? null,
      diasAbierta: Math.floor((ahora - solicitud.createdAt) / DIA_MS),
    }));

    return res.json({
      totalCandidatos,
      solicitudesPendientes,
      solicitudesEnProceso,
      solicitudesFinalizadas,
      postulaciones,
      entrevistasAgendadas,
      solicitudesAtrasadas,
      plazoDias: PLAZO_DIAS,
      porEvaluador,
      casosAtrasados,
    });
  } catch {
    return res.status(500).json({ mensaje: "Error al calcular el dashboard" });
  }
}
