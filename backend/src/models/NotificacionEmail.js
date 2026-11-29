import mongoose from "mongoose";

const esquema = new mongoose.Schema({
  tipo: { type: String, enum: ["postulacion", "asignacion", "entrevista_programada", "entrevista_reprogramada", "entrevista_cancelada"], required: true },
  solicitud: { type: mongoose.Schema.Types.ObjectId, ref: "Solicitud", required: true },
  evaluadorId: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  destinatario: { type: String, required: true },
  estado: { type: String, enum: ["simulada", "pendiente", "enviada", "fallida"], required: true },
  proveedorId: String,
  motivoError: String,
  claveIdempotencia: { type: String, unique: true, required: true },
}, { timestamps: true });
esquema.index({ solicitud: 1, createdAt: -1 });

export default mongoose.model("NotificacionEmail", esquema);
