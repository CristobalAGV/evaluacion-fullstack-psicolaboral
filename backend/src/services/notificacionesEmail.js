import { randomUUID } from "node:crypto";
import NotificacionEmail from "../models/NotificacionEmail.js";
import { registro as bitacora } from "../utils/registro.js";
export { crearTransporteResend } from "./transporteResend.js";

const emailValido = (valor) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(valor);
const correo = (valor) => String(valor ?? "").trim().toLowerCase();
const escapar = (valor) => String(valor).replace(/[&<>"']/g, (simbolo) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[simbolo]);

const titulosEntrevista = {
  entrevista_programada: "Entrevista psicolaboral programada",
  entrevista_reprogramada: "Entrevista psicolaboral reprogramada",
  entrevista_cancelada: "Entrevista psicolaboral cancelada",
};

export function construirCorreo({ tipo, nombre, cargo, ubicacion, postulante, estadoSolicitud, fechaEntrevista, duracion }) {
  const postulacion = tipo === "postulacion";
  const tituloEntrevista = titulosEntrevista[tipo];
  const subject = tituloEntrevista ?? (postulacion ? `Confirmación de postulación — ${cargo}`.replace(/[\r\n]+/g, " ") : "Nueva evaluación psicolaboral asignada");
  const parrafos = tituloEntrevista ? [
    `Cargo: ${cargo}`,
    `Horario ${tipo === "entrevista_cancelada" ? "cancelado" : "confirmado"}: ${fechaEntrevista} (America/Santiago), ${duracion} minutos.`,
    "Consulta la agenda en AquaChile EA3 con tu sesión de evaluador.",
  ] : postulacion ? [
    `Hemos recibido correctamente tu postulación para el cargo ${cargo}, ubicado en ${ubicacion}.`,
    "Tu currículum y antecedentes quedaron registrados en el sistema.",
    "El equipo de reclutamiento revisará tu información y te informará si existen nuevas etapas en el proceso.",
    "Gracias por tu interés.",
  ] : [
    "Se te ha asignado una nueva solicitud de evaluación psicolaboral.",
    `Postulante: ${postulante}\nCargo: ${cargo}\nEstado: ${estadoSolicitud}`,
    "Ingresa al sistema AquaChile EA3 para revisar los antecedentes disponibles y gestionar la evaluación.",
    "Por seguridad, los documentos e informes solo pueden consultarse dentro de la aplicación mediante inicio de sesión.",
  ];
  const firma = postulacion ? "Sistema de Reclutamiento AquaChile EA3" : "Sistema de Evaluación Psicolaboral — AquaChile EA3";
  const pie = postulacion
    ? "Este es un correo generado por una demostración académica y no constituye una comunicación oficial de AquaChile."
    : "Notificación automática de un proyecto académico.";
  const cuerpo = [`Hola, ${nombre}:`, ...parrafos, firma];
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
    <body style="margin:0;background:#eef2f5;color:#172b3a;font:16px/1.55 Arial,sans-serif">
    <main style="max-width:600px;margin:0 auto;background:#fff;overflow-wrap:anywhere">
    <header style="padding:20px;background:#12384f;color:#fff"><strong>AquaChile EA3</strong></header>
    <div style="padding:20px"><h1 style="font-size:22px">${escapar(subject)}</h1>
    ${cuerpo.map((p) => `<p>${escapar(p).replace(/\n/g, "<br>")}</p>`).join("")}
    <p style="font-size:14px;color:#465966">${escapar(pie)}</p></div></main></body></html>`;
  return { subject, html, text: [...cuerpo, pie].join("\n\n") };
}

// Las rutas de negocio no inyectan un transporte ni leen las variables del script real.
export async function registrarNotificacion(evento, { entorno = {}, transporte, session } = {}) {
  const { tipo, solicitud, evaluadorId, claveIdempotencia } = evento;
  const destinatario = correo(evento.destinatario);
  if (!emailValido(destinatario)) return;
  if (session) {
    construirCorreo(evento);
    await NotificacionEmail.create(
      [{ tipo, solicitud, evaluadorId, destinatario, claveIdempotencia, estado: "simulada" }],
      { session },
    );
    return;
  }
  const modo = entorno.MAIL_MODE?.trim() || "simulation";
  const apiKey = entorno.RESEND_API_KEY?.trim();
  const from = entorno.MAIL_FROM?.trim() ?? "";
  const permitidos = (entorno.MAIL_TEST_RECIPIENT ?? "").split(",").map(correo).filter(emailValido);
  const puedeEnviar = modo === "resend" && entorno.MAIL_ENABLE_REAL_SEND === "true" && apiKey
    && emailValido(from) && permitidos.includes(destinatario) && typeof transporte === "function";
  const estado = modo === "simulation" ? "simulada" : puedeEnviar ? "pendiente" : "fallida";
  try {
    const mensaje = construirCorreo(evento);
    let registro;
    try {
      registro = await NotificacionEmail.create({
        tipo, solicitud, evaluadorId, destinatario, claveIdempotencia, estado,
        ...(estado === "fallida" && { motivoError: "ENVIO_NO_HABILITADO" }),
      });
    } catch (error) {
      if (error.code === 11000) return;
      throw error;
    }
    if (!puedeEnviar) return;
    let proveedorId;
    try {
      proveedorId = await transporte({ apiKey, from, to: destinatario, mensaje, claveIdempotencia });
    } catch {
      await registro.updateOne({ estado: "fallida", motivoError: "ERROR_PROVEEDOR" });
      return;
    }
    await registro.updateOne({ estado: "enviada", proveedorId });
  } catch {
    bitacora.warn("No se pudo registrar o actualizar una notificación de correo.");
  }
}

export function notificarAsignacion(solicitud, candidato, evaluador, inicial = false) {
  return registrarNotificacion({
    tipo: "asignacion", solicitud: solicitud._id, evaluadorId: evaluador._id,
    destinatario: evaluador.correo, nombre: evaluador.nombre, postulante: candidato.nombre,
    cargo: solicitud.cargo, estadoSolicitud: solicitud.estado,
    claveIdempotencia: `asignacion/${solicitud._id}/${inicial ? "inicial" : randomUUID()}`,
  });
}

export async function resumenNotificaciones(solicitud, usuario) {
  try {
    const filtro = { solicitud };
    if (usuario.rol === "evaluador") Object.assign(filtro, { tipo: "asignacion", evaluadorId: usuario.id });
    const resumen = await Promise.all(
      (usuario.rol === "evaluador" ? ["asignacion"] : ["postulacion", "asignacion"]).map((tipo) =>
        NotificacionEmail.findOne({ ...filtro, tipo }, "tipo estado -_id").sort({ createdAt: -1, _id: -1 }).lean()),
    );
    return resumen.filter(Boolean);
  } catch {
    bitacora.warn("No se pudo consultar el estado de notificaciones.");
    return [];
  }
}
