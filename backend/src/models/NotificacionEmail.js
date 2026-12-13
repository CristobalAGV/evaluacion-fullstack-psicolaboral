import mongoose from "mongoose";

const esquema = new mongoose.Schema({
  tipo: { type: String, enum: ["postulacion", "nueva_postulacion", "asignacion", "avance", "rechazo", "cierre",
    "entrevista_programada", "entrevista_reprogramada", "entrevista_cancelada"], required: true },
  solicitud: { type: mongoose.Schema.Types.ObjectId, ref: "Solicitud", required: true },
  evaluadorId: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  destinatario: { type: String, required: true },
  estado: { type: String, enum: ["simulada", "pendiente", "enviada", "fallida"], required: true },
  proveedorId: String,
  motivoError: String,
  // Correo de prueba entregado a otra bandeja (MAIL_TEST_REDIRECT) en vez del destinatario original.
  redirigidoA: String,
  claveIdempotencia: { type: String, unique: true, required: true },
}, { timestamps: true });
esquema.index({ solicitud: 1, createdAt: -1 });

export default mongoose.model("NotificacionEmail", esquema);
