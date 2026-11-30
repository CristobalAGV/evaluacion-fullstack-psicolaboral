import mongoose from "mongoose";

// Opcional: los registros históricos no se migran ni se marcan revisados al leerlos.
export default new mongoose.Schema({
  original: { type: mongoose.Schema.Types.Mixed, required: true },
  originalVerificado: { type: Boolean, required: true },
  revisadoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
  revisadoEn: { type: Date, required: true },
}, { _id: false });
