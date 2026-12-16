import mongoose from "mongoose";
import Solicitud from "../models/Solicitud.js";
import Usuario from "../models/Usuario.js";
import NotificacionEmail from "../models/NotificacionEmail.js";
import { registrarNotificacion } from "../services/notificacionesEmail.js";
import { puedeConsultarSolicitud } from "../middleware/auth.js";
import { DURACION_ENTREVISTA, ZONA_ENTREVISTA, interpretarHoraEntrevista } from "../utils/fechaEntrevista.js";
import { textoEntrevista } from "../services/googleCalendar.js";
import { modoCalendario, sincronizarAgenda, verificarAgenda } from "../services/agendaGoogle.js";
import { fechaChile as fechaBitacora, registrarBitacora } from "../services/bitacora.js";

const noEncontrada = [404, { mensaje: "Solicitud no encontrada" }];
const error = (codigo, mensaje) => [codigo, { mensaje }];
const responsableId = (solicitud) => solicitud.profesionalResponsable?._id ?? solicitud.profesionalResponsable;
const duracion = (solicitud) => solicitud.duracionEntrevista ?? DURACION_ENTREVISTA;

function coincideProgramacion(solicitud, evento) {
  return +evento.inicio === +solicitud.fechaEvaluacion
    && +evento.termino - +evento.inicio === duracion(solicitud) * 60000
    && String(evento.evaluadorId) === String(responsableId(solicitud)) && evento.cargo === solicitud.cargo;
}

const claveCorreo = (id, version) => `entrevista/${id}/${version}`;
const fechaChile = new Intl.DateTimeFormat("es-CL", {
  timeZone: ZONA_ENTREVISTA, dateStyle: "medium", timeStyle: "short",
});

export async function resumenCalendario(solicitud, session = null) {
  const evento = solicitud.eventoCalendario;
  const confirmacion = evento?.ultimaConfirmacion;
  const vigente = confirmacion?.accion && confirmacion.version === evento.versionProgramacion
    && (confirmacion.accion === "cancelada" ? !solicitud.fechaEvaluacion : coincideProgramacion(solicitud, evento));
  const notificacion = vigente ? await NotificacionEmail.findOne({
    solicitud: solicitud._id, claveIdempotencia: claveCorreo(solicitud._id, confirmacion.version),
  }, "tipo estado -_id").session(session).lean() : null;
  return {
    modo: modoCalendario(),
    fechaEvaluacion: solicitud.fechaEvaluacion ?? null,
    duracion: duracion(solicitud),
    timeZone: ZONA_ENTREVISTA,
    estadoEntrevista: vigente ? confirmacion.accion : solicitud.fechaEvaluacion ? "programada"
      : evento?.estado === "cancelado" ? "cancelada" : "no_programada",
    notificacion,
    evento: evento ? {
      ...textoEntrevista(evento.cargo),
      identificador: evento.identificador, proveedor: evento.proveedor, inicio: evento.inicio,
      termino: evento.termino, timeZone: evento.timeZone,
      estado: evento.estado === "simulado" && !coincideProgramacion(solicitud, evento) ? "pendiente" : evento.estado,
      versionProgramacion: evento.versionProgramacion, fechaCreacion: evento.fechaCreacion,
      fechaActualizacion: evento.fechaActualizacion, ultimaCancelacion: evento.ultimaCancelacion?.fecha,
      ...(evento.externalEventId && { externalEventId: evento.externalEventId }),
      ...(evento.meetUrl && { meetUrl: evento.meetUrl }),
      ...(evento.htmlLink && { htmlLink: evento.htmlLink }),
      ...(evento.invitados && { invitados: evento.invitados.map(({ rol, email }) => ({ rol, email })) }),
      ...(evento.invitadosOmitidos?.length && { invitadosOmitidos: evento.invitadosOmitidos }),
      ...(evento.estado === "error" && evento.ultimoErrorSanitizado && { ultimoError: evento.ultimoErrorSanitizado }),
      ...(evento.fechaSincronizacion && { fechaSincronizacion: evento.fechaSincronizacion }),
    } : null,
  };
}

// En modo Google el evento queda "pendiente" hasta que sincronizarAgenda lo confirma en Calendar.
function guardarEvento(solicitud, usuario, estado = modoCalendario() === "google" ? "pendiente" : "simulado") {
  const anterior = solicitud.eventoCalendario;
  if (estado === "simulado" && anterior?.estado === "simulado" && coincideProgramacion(solicitud, anterior)) return;
  solicitud.eventoCalendario = {
    identificador: anterior?.identificador ?? `sim-${solicitud.id}`, proveedor: "google_calendar",
    inicio: solicitud.fechaEvaluacion, termino: new Date(+solicitud.fechaEvaluacion + duracion(solicitud) * 60000),
    timeZone: ZONA_ENTREVISTA, cargo: solicitud.cargo, evaluadorId: responsableId(solicitud),
    estado, creadoPor: anterior?.creadoPor ?? usuario.id, actualizadoPor: usuario.id,
    fechaCreacion: anterior?.fechaCreacion ?? new Date(),
    ultimaConfirmacion: anterior?.ultimaConfirmacion,
    // Datos del evento en Google: se conservan para actualizar el mismo evento al reprogramar.
    ...Object.fromEntries(["calendarId", "externalEventId", "meetUrl", "htmlLink", "invitados", "invitadosOmitidos",
      "sincronizadoVersion", "fechaSincronizacion"].filter((campo) => anterior?.[campo] != null).map((campo) => [campo, anterior[campo]])),
    ultimaCancelacion: estado === "cancelado" ? { fecha: new Date(), inicio: solicitud.fechaEvaluacion, usuario: usuario.id }
      : anterior?.ultimaCancelacion,
    versionProgramacion: (anterior?.versionProgramacion ?? 0) + 1,
  };
}

async function registrarConfirmacion(solicitud, accion, usuario, session, inicio) {
  const evento = solicitud.eventoCalendario;
  evento.ultimaConfirmacion = { accion, version: evento.versionProgramacion, usuario: usuario.id, fecha: new Date() };
  const evaluadorId = responsableId(solicitud);
  if (!evaluadorId) return;
  const evaluador = await Usuario.findById(evaluadorId, "nombre correo").session(session).lean();
  if (!evaluador) return;
  // Devuelve el envío pendiente: se ejecuta solo después de confirmar la transacción.
  return registrarNotificacion({
    tipo: `entrevista_${accion}`, solicitud: solicitud._id, evaluadorId,
    destinatario: evaluador.correo, nombre: evaluador.nombre, cargo: solicitud.cargo,
    fechaEntrevista: fechaChile.format(inicio), duracion: duracion(solicitud),
    claveIdempotencia: claveCorreo(solicitud._id, evento.versionProgramacion),
  }, { session });
}

export async function consultarCalendario(req, res) {
  try {
    let solicitud = await Solicitud.findById(req.params.id).select("+eventoCalendario");
    if (!solicitud) return res.status(404).json(noEncontrada[1]);
    if (!puedeConsultarSolicitud(req.usuario, solicitud)) return res.status(403).json({ mensaje: "Solicitud no asignada" });
    if (solicitud.eventoCalendario?.externalEventId && modoCalendario() === "google") {
      await verificarAgenda(solicitud._id);
      solicitud = await Solicitud.findById(req.params.id).select("+eventoCalendario");
    }
    return res.json(await resumenCalendario(solicitud));
  } catch {
    return res.status(500).json({ mensaje: "No se pudo consultar la agenda." });
  }
}

function cambiarCalendario(accion) {
  return async (req, res) => {
    try {
      let despachos = [];
      const [codigo, cuerpo] = await mongoose.connection.transaction(async (session) => {
        despachos = [];
        const anotar = (despacho) => { if (despacho) despachos.push(despacho); };
        const solicitud = await Solicitud.findById(req.params.id).select("+eventoCalendario").session(session);
        if (!solicitud) return noEncontrada;
        if (solicitud.estado === "Finalizada") return error(409, "La agenda de una solicitud finalizada es de solo lectura.");
        const google = modoCalendario() === "google";
        if (!google && solicitud.eventoCalendario?.externalEventId) {
          return error(409, "El evento externo requiere conciliación antes de modificar la agenda.");
        }

        if (accion !== "simular" && req.body?.confirmarEntrevista !== true) {
          return error(400, "Confirma explícitamente la operación desde la agenda.");
        }
        const fechaAnterior = solicitud.fechaEvaluacion;
        const duracionAnterior = duracion(solicitud);
        if (accion === "cancelar") {
          if (fechaAnterior) {
            guardarEvento(solicitud, req.usuario, "cancelado");
          } else if (solicitud.eventoCalendario && solicitud.eventoCalendario.estado !== "cancelado") {
            solicitud.eventoCalendario.estado = "cancelado";
            solicitud.eventoCalendario.ultimaCancelacion = {
              fecha: new Date(), inicio: solicitud.eventoCalendario.inicio, usuario: req.usuario.id,
            };
            solicitud.eventoCalendario.actualizadoPor = req.usuario.id;
            solicitud.eventoCalendario.versionProgramacion += 1;
          }
          solicitud.fechaEvaluacion = null;
          if (fechaAnterior) {
            anotar(await registrarConfirmacion(solicitud, "cancelada", req.usuario, session, fechaAnterior));
            await registrarBitacora({
              solicitud: solicitud._id, usuario: req.usuario, accion: "agenda", session,
              detalle: `Entrevista del ${fechaBitacora(fechaAnterior)} cancelada.`,
            });
          }
        } else {
          if (!responsableId(solicitud)) return error(409, "Asigna un evaluador antes de programar la entrevista.");
          if (accion === "programar") {
            const { fechaLocal, duracion: minutos = DURACION_ENTREVISTA } = req.body ?? {};
            const interpretada = interpretarHoraEntrevista(fechaLocal);
            if (interpretada.error) return error(400, interpretada.error);
            if (!Number.isInteger(minutos) || minutos < 15 || minutos > 240) return error(400, "La duración debe ser de 15 a 240 minutos.");
            if (+interpretada.fecha <= Date.now()) return error(400, "La entrevista debe programarse para una fecha y hora futuras.");
            solicitud.fechaEvaluacion = interpretada.fecha;
            solicitud.duracionEntrevista = minutos;
          }
          if (!solicitud.fechaEvaluacion) return error(409, "Programa la fecha y hora antes de crear el evento.");
          if (+solicitud.fechaEvaluacion <= Date.now()) return error(400, "La entrevista debe programarse para una fecha y hora futuras.");
          // En modo Google, "simular" reintenta la sincronización sin abrir una nueva versión.
          const reintento = google && accion === "simular" && solicitud.eventoCalendario
            && solicitud.eventoCalendario.estado !== "cancelado" && coincideProgramacion(solicitud, solicitud.eventoCalendario);
          if (!reintento) guardarEvento(solicitud, req.usuario);
          if (accion === "programar") {
            const evento = solicitud.eventoCalendario;
            if (evento.ultimaConfirmacion?.version !== evento.versionProgramacion) {
              const cambio = fechaAnterior && (+fechaAnterior !== +solicitud.fechaEvaluacion || duracionAnterior !== duracion(solicitud));
              anotar(await registrarConfirmacion(solicitud, cambio ? "reprogramada" : "programada", req.usuario, session, solicitud.fechaEvaluacion));
              await registrarBitacora({
                solicitud: solicitud._id, usuario: req.usuario, accion: "agenda", session,
                detalle: cambio
                  ? `Entrevista reprogramada: ${fechaBitacora(fechaAnterior)} → ${fechaBitacora(solicitud.fechaEvaluacion)} (${duracion(solicitud)} min).`
                  : `Entrevista programada para el ${fechaBitacora(solicitud.fechaEvaluacion)} (${duracion(solicitud)} min).`,
              });
            }
          }
        }
        if (solicitud.isModified()) await solicitud.save({ session });
        return [200, await resumenCalendario(solicitud, session)];
      });
      if (codigo === 200) await Promise.all(despachos.map((despachar) => despachar()));
      // Google se llama fuera de la transacción: si falla, la programación queda guardada con el
      // evento en estado "error" y se puede reintentar desde la agenda.
      if (codigo === 200 && (modoCalendario() === "google" || despachos.length)) {
        if (modoCalendario() === "google") await sincronizarAgenda(req.params.id);
        const actualizada = await Solicitud.findById(req.params.id).select("+eventoCalendario");
        return res.status(200).json(await resumenCalendario(actualizada));
      }
      return res.status(codigo).json(cuerpo);
    } catch {
      return res.status(500).json({ mensaje: "No se pudo guardar la agenda. Consulta su estado antes de volver a intentarlo." });
    }
  };
}

// Al cambiar de evaluador con una entrevista vigente, el evento pasa al nuevo evaluador: se crea
// una nueva versión (Google actualiza la invitación) y se le avisa por correo. Sin entrevista
// vigente, o si el evento ya es del evaluador actual, no hace nada.
export async function reasignarAgenda(solicitudId, usuario) {
  let despachos = [];
  const cambio = await mongoose.connection.transaction(async (session) => {
    despachos = [];
    const solicitud = await Solicitud.findById(solicitudId).select("+eventoCalendario").session(session);
    const evento = solicitud?.eventoCalendario;
    if (!solicitud?.fechaEvaluacion || !evento || evento.estado === "cancelado" || solicitud.estado === "Finalizada") return false;
    if (String(evento.evaluadorId) === String(responsableId(solicitud))) return false;
    guardarEvento(solicitud, usuario);
    const despacho = await registrarConfirmacion(solicitud, "programada", usuario, session, solicitud.fechaEvaluacion);
    if (despacho) despachos.push(despacho);
    await registrarBitacora({
      solicitud: solicitud._id, usuario, accion: "agenda", session,
      detalle: `Entrevista del ${fechaBitacora(solicitud.fechaEvaluacion)} traspasada al nuevo evaluador.`,
    });
    await solicitud.save({ session });
    return true;
  });
  if (!cambio) return;
  await Promise.all(despachos.map((despachar) => despachar()));
  if (modoCalendario() === "google") await sincronizarAgenda(solicitudId);
}

export const programarEntrevista = cambiarCalendario("programar");
export const simularCalendario = cambiarCalendario("simular");
export const cancelarEntrevista = cambiarCalendario("cancelar");
