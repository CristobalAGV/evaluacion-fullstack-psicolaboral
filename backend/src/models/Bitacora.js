import mongoose from "mongoose";

// Bitácora de una solicitud: quién hizo qué y cuándo. Solo se agregan registros; nunca se editan.
export const ACCIONES_BITACORA = [
  "postulacion", "creacion", "asignacion", "estado", "resultado", "observaciones", "datos",
  "preseleccion", "agenda", "archivo", "evaluacion", "informe",
];

const schema = new mongoose.Schema({
  solicitud: { type: mongoose.Schema.Types.ObjectId, ref: "Solicitud", required: true },
  fecha: { type: Date, default: Date.now },
  // null cuando la acción la hizo el postulante desde el portal.
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", default: null },
  // Copia del nombre y el rol al momento de la acción: el registro no cambia si la cuenta cambia.
  autor: { type: String, required: true, maxlength: 120 },
  rol: { type: String, default: "", maxlength: 20 },
  accion: { type: String, enum: ACCIONES_BITACORA, required: true },
  detalle: { type: String, required: true, maxlength: 600 },
}, { versionKey: false });

schema.index({ solicitud: 1, fecha: -1 });
export default mongoose.model("Bitacora", schema);
