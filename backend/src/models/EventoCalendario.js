import mongoose from "mongoose";
import { ZONA_ENTREVISTA } from "../utils/fechaEntrevista.js";

// Subdocumento único por solicitud. La programación y el evento simulado se actualizan juntos.
export default new mongoose.Schema({
  identificador: { type: String, required: true },
  proveedor: { type: String, enum: ["google_calendar"], default: "google_calendar" },
  calendarId: String,
  externalEventId: String,
  inicio: { type: Date, required: true },
  termino: { type: Date, required: true },
  timeZone: { type: String, default: ZONA_ENTREVISTA },
  cargo: String,
  evaluadorId: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  estado: { type: String, enum: ["simulado", "pendiente", "sincronizado", "error", "cancelado"], required: true },
  ultimoErrorSanitizado: String,
  // Agenda real (GOOGLE_CALENDAR_MODE=google): reunión de Meet, invitados y última versión enviada a Google.
  meetUrl: String,
  htmlLink: String,
  invitados: { type: [{ _id: false, rol: String, email: String }], default: undefined },
  invitadosOmitidos: { type: [String], default: undefined },
  sincronizadoVersion: Number,
  fechaSincronizacion: Date,
  creadoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  actualizadoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  ultimaCancelacion: {
    fecha: Date,
    inicio: Date,
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  },
  versionProgramacion: { type: Number, default: 1 },
  ultimaConfirmacion: {
    accion: { type: String, enum: ["programada", "reprogramada", "cancelada"] },
    version: Number,
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
    fecha: Date,
  },
}, { _id: false, timestamps: { createdAt: "fechaCreacion", updatedAt: "fechaActualizacion" } });
