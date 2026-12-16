import { randomUUID } from "node:crypto";
import NotificacionEmail from "../models/NotificacionEmail.js";
import Usuario from "../models/Usuario.js";
import { registro as bitacora } from "../utils/registro.js";
import { crearTransporteResend } from "./transporteResend.js";
export { crearTransporteResend };

const emailValido = (valor) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(valor);
const correo = (valor) => String(valor ?? "").trim().toLowerCase();
const escapar = (valor) => String(valor).replace(/[&<>"']/g, (simbolo) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[simbolo]);

const titulosEntrevista = {
  entrevista_programada: "Entrevista psicolaboral programada",
  entrevista_reprogramada: "Entrevista psicolaboral reprogramada",
  entrevista_cancelada: "Entrevista psicolaboral cancelada",
};

// Correos al postulante sobre su proceso: lenguaje respetuoso y solo la información necesaria.
const correosPostulante = {
  avance: (cargo) => ({
    subject: `Tu postulación avanza — ${cargo}`,
    parrafos: [
      `Te contamos que tu postulación al cargo ${cargo} avanzó a la etapa de evaluación psicolaboral.`,
      "Un profesional del equipo coordinará contigo los próximos pasos, incluida la entrevista cuando corresponda.",
      "Gracias por tu tiempo y disposición.",
    ],
  }),
  cierre: (cargo) => ({
    subject: `Proceso de evaluación finalizado — ${cargo}`,
    parrafos: [
      `Te informamos que concluyó la etapa de evaluación psicolaboral de tu postulación al cargo ${cargo}.`,
      "El equipo de reclutamiento se comunicará contigo para informarte los siguientes pasos del proceso.",
      "Agradecemos tu participación.",
    ],
  }),
  rechazo: (cargo) => ({
    subject: `Resultado de tu postulación — ${cargo}`,
    parrafos: [
      `Agradecemos sinceramente tu interés y el tiempo que dedicaste al proceso para el cargo ${cargo}.`,
      "Luego de revisar con cuidado los antecedentes, en esta oportunidad no continuarás en el proceso de selección.",
      "Esta decisión se refiere solo a este cargo. Te invitamos a seguir atento a nuevas oportunidades y a postular nuevamente.",
      "Te deseamos mucho éxito.",
    ],
  }),
};

export function construirCorreo({ tipo, nombre, cargo, ubicacion, postulante, estadoSolicitud, fechaEntrevista, duracion }) {
  if (correosPostulante[tipo] || tipo === "nueva_postulacion") {
    const { subject, parrafos } = tipo === "nueva_postulacion" ? {
      subject: `Nueva postulación recibida — ${cargo}`,
      parrafos: [
        "Se recibió una nueva postulación desde el portal de empleos.",
        `Postulante: ${postulante}\nCargo: ${cargo}`,
        "Ingresa a AquaChile Talent para revisar los antecedentes y asignar un evaluador. El CV no se adjunta: solo puede consultarse dentro de la aplicación.",
      ],
    } : correosPostulante[tipo](cargo);
    return plantilla({
      subject: subject.replace(/[\r\n]+/g, " "), nombre, parrafos,
      firma: tipo === "nueva_postulacion" ? "Sistema de Evaluación Psicolaboral — AquaChile Talent" : "Equipo de Reclutamiento AquaChile Talent",
      pie: "Este es un correo generado por una demostración académica y no constituye una comunicación oficial de AquaChile.",
    });
  }
  const postulacion = tipo === "postulacion";
  const tituloEntrevista = titulosEntrevista[tipo];
  const subject = tituloEntrevista ?? (postulacion ? `Confirmación de postulación — ${cargo}`.replace(/[\r\n]+/g, " ") : "Nueva evaluación psicolaboral asignada");
  const parrafos = tituloEntrevista ? [
    `Cargo: ${cargo}`,
    `Horario ${tipo === "entrevista_cancelada" ? "cancelado" : "confirmado"}: ${fechaEntrevista} (America/Santiago), ${duracion} minutos.`,
    "Consulta la agenda en AquaChile Talent con tu sesión de evaluador.",
  ] : postulacion ? [
    `Hemos recibido correctamente tu postulación para el cargo ${cargo}, ubicado en ${ubicacion}.`,
    "Tu currículum y antecedentes quedaron registrados en el sistema.",
    "El equipo de reclutamiento revisará tu información y te informará si existen nuevas etapas en el proceso.",
    "Gracias por tu interés.",
  ] : [
    "Se te ha asignado una nueva solicitud de evaluación psicolaboral.",
    `Postulante: ${postulante}\nCargo: ${cargo}\nEstado: ${estadoSolicitud}`,
    "Ingresa al sistema AquaChile Talent para revisar los antecedentes disponibles y gestionar la evaluación.",
    "Por seguridad, los documentos e informes solo pueden consultarse dentro de la aplicación mediante inicio de sesión.",
  ];
  const firma = postulacion ? "Sistema de Reclutamiento AquaChile Talent" : "Sistema de Evaluación Psicolaboral — AquaChile Talent";
  const pie = postulacion
    ? "Este es un correo generado por una demostración académica y no constituye una comunicación oficial de AquaChile."
    : "Notificación automática de un proyecto académico.";
  return plantilla({ subject, nombre, parrafos, firma, pie });
}

function plantilla({ subject, nombre, parrafos, firma, pie }) {
  const cuerpo = [`Hola, ${nombre}:`, ...parrafos, firma];
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
    <body style="margin:0;background:#eef2f5;color:#172b3a;font:16px/1.55 Arial,sans-serif">
    <main style="max-width:600px;margin:0 auto;background:#fff;overflow-wrap:anywhere">
    <header style="padding:20px;background:#12384f;color:#fff"><strong>AquaChile Talent</strong></header>
    <div style="padding:20px"><h1 style="font-size:22px">${escapar(subject)}</h1>
    ${cuerpo.map((p) => `<p>${escapar(p).replace(/\n/g, "<br>")}</p>`).join("")}
    <p style="font-size:14px;color:#465966">${escapar(pie)}</p></div></main></body></html>`;
  return { subject, html, text: [...cuerpo, pie].join("\n\n") };
}

const transporteGlobal = crearTransporteResend((...args) => fetch(...args));

// Configuración de envío. Sin MAIL_MODE=resend y MAIL_ENABLE_REAL_SEND=true todo queda simulado.
// Solo se envía a MAIL_TEST_RECIPIENT (lista separada por comas). Con MAIL_TEST_REDIRECT, los
// correos para otras direcciones se redirigen a esa bandeja de prueba indicando el destinatario
// original: así cada evento es verificable aunque Resend solo entregue a la cuenta de prueba.
export function configuracionCorreo(entorno = process.env) {
  const modo = entorno.MAIL_MODE?.trim() || "simulation";
  const apiKey = entorno.RESEND_API_KEY?.trim();
  const from = entorno.MAIL_FROM?.trim() ?? "";
  const permitidos = (entorno.MAIL_TEST_RECIPIENT ?? "").split(",").map(correo).filter(emailValido);
  const redireccion = correo(entorno.MAIL_TEST_REDIRECT);
  // MAIL_FROM admite "correo" o "Nombre <correo>", como acepta Resend.
  const remitente = from.match(/^[^<>\r\n]*<([^<>]+)>$/)?.[1] ?? from;
  const habilitado = modo === "resend" && entorno.MAIL_ENABLE_REAL_SEND === "true" && !!apiKey && emailValido(remitente);
  return { modo, apiKey, from, permitidos, redireccion: emailValido(redireccion) ? redireccion : null, habilitado };
}

// Decide el estado inicial y a quién se entrega realmente el correo.
function planEnvio(config, destinatario, transporte) {
  if (config.modo === "simulation") return { estado: "simulada" };
  if (!config.habilitado || typeof transporte !== "function") return { estado: "fallida", motivoError: "ENVIO_NO_HABILITADO" };
  if (config.permitidos.includes(destinatario)) return { estado: "pendiente", entregarA: destinatario };
  if (config.redireccion) return { estado: "pendiente", entregarA: config.redireccion, redirigidoA: config.redireccion };
  return { estado: "fallida", motivoError: "DESTINATARIO_NO_AUTORIZADO" };
}

function mensajeRedirigido(mensaje, destinatario) {
  const aviso = `Correo de prueba redirigido. Destinatario original: ${destinatario}`;
  return {
    subject: `[Prueba para ${destinatario}] ${mensaje.subject}`.replace(/[\r\n]+/g, " "),
    html: mensaje.html.replace("<main", `<p style="margin:0;padding:10px 20px;background:#fff4d6;font-size:14px">${escapar(aviso)}</p><main`),
    text: `${aviso}\n\n${mensaje.text}`,
  };
}

async function despachar(registro, plan, config, transporte, mensaje, claveIdempotencia) {
  let proveedorId;
  try {
    proveedorId = await transporte({
      apiKey: config.apiKey, from: config.from, to: plan.entregarA, claveIdempotencia,
      mensaje: plan.redirigidoA ? mensajeRedirigido(mensaje, registro.destinatario) : mensaje,
    });
  } catch (error) {
    await NotificacionEmail.updateOne({ _id: registro._id }, { estado: "fallida", motivoError: "ERROR_PROVEEDOR" });
    bitacora.warn(`Resend rechazó un correo (${error.codigo ?? "ERROR_PROVEEDOR"}${error.estado ? ` ${error.estado}` : ""}).`);
    return;
  }
  await NotificacionEmail.updateOne({ _id: registro._id }, { estado: "enviada", proveedorId });
}

// Registra la notificación (resultado y errores quedan en NotificacionEmail) y la envía por Resend
// cuando corresponde. Dentro de una transacción (session) solo se registra: devuelve una función
// que envía el correo y que se debe llamar después de confirmar la transacción.
export async function registrarNotificacion(evento, { entorno = process.env, transporte = transporteGlobal, session } = {}) {
  const { tipo, solicitud, evaluadorId, claveIdempotencia } = evento;
  const destinatario = correo(evento.destinatario);
  if (!emailValido(destinatario)) return;
  const config = configuracionCorreo(entorno);
  const plan = planEnvio(config, destinatario, transporte);
  const datos = {
    tipo, solicitud, evaluadorId, destinatario, claveIdempotencia, estado: plan.estado,
    ...(plan.motivoError && { motivoError: plan.motivoError }), ...(plan.redirigidoA && { redirigidoA: plan.redirigidoA }),
  };
  const mensaje = construirCorreo(evento);
  if (session) {
    const [registro] = await NotificacionEmail.create([datos], { session });
    if (plan.estado !== "pendiente") return;
    return () => despachar(registro, plan, config, transporte, mensaje, claveIdempotencia)
      .catch(() => bitacora.warn("No se pudo enviar una notificación de correo."));
  }
  try {
    let registro;
    try {
      registro = await NotificacionEmail.create(datos);
    } catch (error) {
      if (error.code === 11000) return;
      throw error;
    }
    if (plan.estado === "pendiente") await despachar(registro, plan, config, transporte, mensaje, claveIdempotencia);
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

// Aviso de nueva postulación a cada analista activo.
export async function notificarNuevaPostulacion({ solicitud, cargo, postulante }) {
  const analistas = await Usuario.find({ rol: "analista" }, "nombre correo").lean();
  await Promise.all(analistas.map((analista) => registrarNotificacion({
    tipo: "nueva_postulacion", solicitud, evaluadorId: analista._id, destinatario: analista.correo,
    nombre: analista.nombre, cargo, postulante,
    claveIdempotencia: `nueva-postulacion/${solicitud}/${analista._id}`,
  })));
}

// Avance (En proceso), cierre (Finalizada) o rechazo (Finalizada con resultado Rechazada) al postulante.
export function tipoCorreoEstado(estado, resultado) {
  if (estado === "En proceso") return "avance";
  if (estado === "Finalizada") return resultado === "Rechazada" ? "rechazo" : "cierre";
  return null;
}

export function notificarEstadoPostulante(solicitud, candidato, tipo) {
  return registrarNotificacion({
    tipo, solicitud: solicitud._id, destinatario: candidato?.correo, nombre: candidato?.nombre, cargo: solicitud.cargo,
    claveIdempotencia: `${tipo}/${solicitud._id}/${randomUUID()}`,
  });
}

const TIPOS_RESUMEN = ["postulacion", "nueva_postulacion", "asignacion", "avance", "rechazo", "cierre"];

export async function resumenNotificaciones(solicitud, usuario) {
  try {
    const filtro = { solicitud };
    if (usuario.rol === "evaluador") Object.assign(filtro, { tipo: "asignacion", evaluadorId: usuario.id });
    const resumen = await Promise.all(
      (usuario.rol === "evaluador" ? ["asignacion"] : TIPOS_RESUMEN).map((tipo) =>
        NotificacionEmail.findOne({ ...filtro, tipo }, "tipo estado motivoError redirigidoA -_id").sort({ createdAt: -1, _id: -1 }).lean()),
    );
    return resumen.filter(Boolean);
  } catch {
    bitacora.warn("No se pudo consultar el estado de notificaciones.");
    return [];
  }
}
