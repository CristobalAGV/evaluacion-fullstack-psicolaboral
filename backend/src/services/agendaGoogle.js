import Solicitud from "../models/Solicitud.js";
import { crearGoogleCalendar, ErrorCalendario } from "./googleCalendar.js";
import { crearTokenGoogle } from "./tokenGoogle.js";

// Agenda real con Google Calendar y Meet. Se activa con GOOGLE_CALENDAR_MODE=google; sin esa
// variable la agenda sigue en simulación (pruebas, demo aislada y desarrollo sin credenciales).
//
// Solo se invita a correos autorizados en CALENDAR_INVITADOS_PERMITIDOS (lista separada por comas),
// igual que MAIL_TEST_RECIPIENT para Resend: en el prototipo no se invita a personas reales.
export function configuracionCalendario(entorno = process.env) {
  if (entorno.GOOGLE_CALENDAR_MODE?.trim() !== "google") return null;
  const clientId = entorno.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = entorno.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = entorno.GOOGLE_REFRESH_TOKEN?.trim();
  const calendarId = entorno.GOOGLE_CALENDAR_ID?.trim() || "primary";
  const permitidos = (entorno.CALENDAR_INVITADOS_PERMITIDOS ?? "")
    // Acepta "correo", "<correo>" y "Nombre <correo>".
    .split(",").map((entrada) => (entrada.match(/<([^>]*)>/)?.[1] ?? entrada).replace(/[<>"']/g, "").trim().toLowerCase())
    .filter(Boolean);
  if (!clientId || !clientSecret || !refreshToken) return { error: "CONFIGURACION_INCOMPLETA" };
  return { clientId, clientSecret, refreshToken, calendarId, permitidos };
}

export const modoCalendario = (entorno = process.env) => (configuracionCalendario(entorno) ? "google" : "simulation");

// Un cliente por configuración, para reutilizar el token de acceso entre peticiones.
let cliente;
function obtenerGoogle(config, peticion) {
  const clave = [config.clientId, config.refreshToken, config.calendarId].join("|");
  if (cliente?.clave !== clave || cliente.peticion !== peticion) {
    const obtenerToken = crearTokenGoogle({ ...config, peticion });
    cliente = { clave, peticion, google: crearGoogleCalendar({ peticion, obtenerToken, calendarId: config.calendarId }) };
  }
  return cliente.google;
}

const peticionGlobal = (...args) => fetch(...args);
// El identificador de evento admite solo a-v y 0-9 (base32hex): el ObjectId hexadecimal cumple.
const idEvento = (solicitud, version) => `ea3${String(solicitud._id).toLowerCase()}v${version}`;

function invitadosDe(solicitud, permitidos) {
  const posibles = [
    { rol: "candidato", email: solicitud.candidato?.correo, nombre: solicitud.candidato?.nombre },
    { rol: "evaluador", email: solicitud.profesionalResponsable?.correo, nombre: solicitud.profesionalResponsable?.nombre },
  ].map((invitado) => ({ ...invitado, email: invitado.email?.trim().toLowerCase() }));
  return {
    invitados: posibles.filter(({ email }) => email && permitidos.includes(email)),
    omitidos: posibles.filter(({ email }) => !email || !permitidos.includes(email)).map(({ rol }) => rol),
  };
}

async function cargar(solicitudId) {
  return Solicitud.findById(solicitudId).select("+eventoCalendario")
    .populate("candidato", "nombre correo")
    .populate("profesionalResponsable", "nombre correo");
}

// Solo escribe si nadie reprogramó mientras se hablaba con Google (misma versión).
function guardar(solicitud, version, cambios) {
  return Solicitud.updateOne(
    { _id: solicitud._id, "eventoCalendario.versionProgramacion": version },
    { $set: Object.fromEntries(Object.entries(cambios).map(([campo, valor]) => [`eventoCalendario.${campo}`, valor])) },
  );
}

// Lleva a Google la programación vigente de la solicitud: crea, actualiza o cancela el evento.
export async function sincronizarAgenda(solicitudId, { entorno = process.env, peticion = peticionGlobal } = {}) {
  const config = configuracionCalendario(entorno);
  if (!config) return;
  const solicitud = await cargar(solicitudId);
  const evento = solicitud?.eventoCalendario;
  if (!evento) return;
  const version = evento.versionProgramacion;
  if (evento.sincronizadoVersion === version && evento.estado !== "error") return;
  if (config.error) {
    await guardar(solicitud, version, { estado: "error", ultimoErrorSanitizado: config.error });
    return;
  }
  const google = obtenerGoogle(config, peticion);

  try {
    if (!solicitud.fechaEvaluacion) {
      if (evento.externalEventId) {
        try { await google.cancelarReunion(evento.externalEventId); }
        catch (error) { if (error.codigo !== "NO_ENCONTRADO") throw error; }
      }
      await guardar(solicitud, version, {
        estado: "cancelado", externalEventId: null, meetUrl: null, htmlLink: null,
        ultimoErrorSanitizado: null, sincronizadoVersion: version, fechaSincronizacion: new Date(),
      });
      return;
    }

    const { invitados, omitidos } = invitadosDe(solicitud, config.permitidos);
    const datos = { cargo: solicitud.cargo, inicio: evento.inicio, termino: evento.termino, invitados };
    let resultado;
    if (evento.externalEventId) {
      try { resultado = await google.actualizarReunion(evento.externalEventId, datos); }
      catch (error) { if (error.codigo !== "NO_ENCONTRADO") throw error; }
    }
    if (!resultado) {
      const nuevo = idEvento(solicitud, version);
      try { resultado = await google.crearReunion(nuevo, datos); }
      catch (error) {
        // Un intento anterior pudo crearlo sin recibir respuesta: se actualiza el mismo evento.
        if (error.codigo !== "CONFLICTO") throw error;
        resultado = await google.actualizarReunion(nuevo, datos);
      }
    }
    await guardar(solicitud, version, {
      estado: "sincronizado", calendarId: config.calendarId, externalEventId: resultado.externalEventId,
      meetUrl: resultado.meetUrl, htmlLink: resultado.htmlLink,
      invitados: invitados.map(({ rol, email }) => ({ rol, email })), invitadosOmitidos: omitidos,
      ultimoErrorSanitizado: null, sincronizadoVersion: version, fechaSincronizacion: new Date(),
    });
  } catch (error) {
    await guardar(solicitud, version, {
      estado: "error", ultimoErrorSanitizado: error instanceof ErrorCalendario ? error.codigo : "ERROR_INTERNO",
    });
  }
}

// "Consultar estado": comprueba en Google que el evento siga existiendo y trae el enlace de Meet.
export async function verificarAgenda(solicitudId, { entorno = process.env, peticion = peticionGlobal } = {}) {
  const config = configuracionCalendario(entorno);
  if (!config || config.error) return;
  const solicitud = await cargar(solicitudId);
  const evento = solicitud?.eventoCalendario;
  if (!evento?.externalEventId || evento.estado !== "sincronizado") return;
  const version = evento.versionProgramacion;
  try {
    const remoto = await obtenerGoogle(config, peticion).consultarReunion(evento.externalEventId);
    await guardar(solicitud, version, remoto.cancelado
      ? { estado: "error", ultimoErrorSanitizado: "CANCELADO_EN_GOOGLE" }
      : { meetUrl: remoto.meetUrl, htmlLink: remoto.htmlLink, fechaSincronizacion: new Date() });
  } catch (error) {
    await guardar(solicitud, version, {
      estado: "error", ultimoErrorSanitizado: error instanceof ErrorCalendario ? error.codigo : "ERROR_INTERNO",
    });
  }
}
