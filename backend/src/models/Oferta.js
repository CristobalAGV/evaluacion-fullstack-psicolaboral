import mongoose from "mongoose";

export const MODALIDADES = ["presencial", "híbrida", "remota"];
export const MOTIVOS_CIERRE = ["cupos_completos", "decision_administrativa"];

// Día de hoy en Chile como "AAAA-MM-DD" (las fechas límite se comparan como texto).
export const hoyEnChile = (fecha = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(fecha);

// Filtro de las ofertas abiertas a postulación: publicadas y con plazo vigente (o sin plazo).
export const filtroOfertaAbierta = () => ({
  estado: "publicada",
  $or: [{ fechaLimitePostulacion: null }, { fechaLimitePostulacion: { $gte: hoyEnChile() } }],
});
export const CAMPOS_OFERTA = {
  cargo: 100, ubicacion: 160, descripcion: 4000, funciones: 4000,
  requisitos: 4000, beneficios: 4000, sueldo: 160,
};
export const CAMPOS_PROFESIONALES = {
  area: 100, region: 100, objetivo: 4000, experiencia: 1000, estudios: 1000, conocimientos: 2000,
};

const schema = new mongoose.Schema({
  requisitosEstructurados: mongoose.Schema.Types.Mixed,
  requisitosDeseables: mongoose.Schema.Types.Mixed,
  ...Object.fromEntries(Object.entries(CAMPOS_OFERTA).map(([campo, maxlength]) => [
    campo, { type: String, required: true, trim: true, maxlength },
  ])),
  ...Object.fromEntries(Object.entries(CAMPOS_PROFESIONALES).map(([campo, maxlength]) => [
    campo, { type: String, default: "", trim: true, maxlength },
  ])),
  familiaDeCargo: { type: mongoose.Schema.Types.ObjectId, ref: "FamiliaDeCargo", required: true },
  modalidad: { type: String, required: true, enum: MODALIDADES },
  cupos: { type: Number, required: true, min: 1, max: 10000, validate: Number.isInteger },
  estado: { type: String, enum: ["borrador", "publicada", "cerrada", "archivada"], default: "borrador" },
  fechaPublicacion: { type: Date, default: null },
  // Último día para postular ("AAAA-MM-DD", hora de Chile). null: sin plazo.
  fechaLimitePostulacion: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
  // Cierre definitivo de la oferta: por cupos completos o por decisión administrativa.
  cierre: {
    type: new mongoose.Schema({
      motivo: { type: String, enum: MOTIVOS_CIERRE, required: true },
      detalle: { type: String, default: "", trim: true, maxlength: 500 },
      fecha: { type: Date, required: true },
      usuario: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    }, { _id: false }),
    default: null,
  },
}, { timestamps: true });

schema.index({ estado: 1, fechaPublicacion: -1 });
export default mongoose.model("Oferta", schema);
