import { ZONA_ENTREVISTA } from "../utils/fechaEntrevista.js";
import { ID_EVENTO_PRUEBA, OPERACION_CALENDAR } from "../utils/pruebaGoogleCalendar.js";

export class ErrorCalendario extends Error {
  constructor(codigo, http) {
    super(codigo);
    this.codigo = codigo;
    this.http = http;
  }
}

export const textoEntrevista = (cargo) => ({
  titulo: `Entrevista psicolaboral — ${cargo}`,
  descripcion: `Entrevista programada mediante AquaChile Talent.\n\nCargo: ${cargo}\n\nEl detalle del expediente está disponible exclusivamente para usuarios autorizados dentro del sistema.\n\nProyecto académico de demostración. No representa una convocatoria oficial de AquaChile.`,
});

// Se comparte entre el ensayo controlado y la futura agenda sincronizada.
export function crearGoogleCalendar({ peticion, obtenerToken, calendarId }) {
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const id = (solicitudId) => {
    if (!/^[a-f0-9]{24}$/i.test(solicitudId)) throw new ErrorCalendario("ID_INVALIDO");
    return `ea3${solicitudId.toLowerCase()}`;
  };
  const cuerpo = ({ cargo, inicio, termino }) => {
    const { titulo, descripcion } = textoEntrevista(cargo);
    return {
      summary: titulo, description: descripcion,
      start: { dateTime: new Date(inicio).toISOString(), timeZone: ZONA_ENTREVISTA },
      end: { dateTime: new Date(termino).toISOString(), timeZone: ZONA_ENTREVISTA },
      visibility: "private", reminders: { useDefault: false },
    };
  };

  async function ejecutar(metodo, ruta, datos, { consulta, leer } = {}) {
    let token;
    try { token = await obtenerToken(); } catch { throw new ErrorCalendario("OAUTH_REQUERIDO"); }
    if (!token) throw new ErrorCalendario("OAUTH_REQUERIDO");
    const signal = AbortSignal.timeout(5000);
    try {
      const respuesta = await peticion(`${base}${ruta}${consulta ?? (metodo === "GET" ? "" : "?sendUpdates=none")}`, {
        method: metodo, signal, redirect: "error",
        headers: { Authorization: `Bearer ${token}`, ...(datos && { "Content-Type": "application/json" }) },
        ...(datos && { body: JSON.stringify(datos) }),
      });
      if (!respuesta.ok) {
        const codigo = { 400: "SOLICITUD_RECHAZADA", 401: "OAUTH_REQUERIDO", 403: "ACCESO_DENEGADO", 404: "NO_ENCONTRADO",
          410: "NO_ENCONTRADO", 409: "CONFLICTO", 429: "LIMITE_PROVEEDOR" }[respuesta.status];
        throw new ErrorCalendario(codigo ?? (metodo !== "GET" && respuesta.status >= 500
          ? "RESPUESTA_INDETERMINADA" : "ERROR_PROVEEDOR"), respuesta.status);
      }
      if (metodo === "DELETE") return null;
      const evento = await respuesta.json();
      if (leer) return leer(evento);
      if (evento?.id !== (datos?.id ?? ruta.slice(1))) throw new ErrorCalendario("RESPUESTA_INDETERMINADA");
      return { externalEventId: evento.id, cancelado: evento.status === "cancelled" };
    } catch (error) {
      if (error instanceof ErrorCalendario) throw error;
      throw new ErrorCalendario("RESPUESTA_INDETERMINADA");
    }
  }

  const consultar = (solicitudId) => ejecutar("GET", `/${id(solicitudId)}`);
  const camposPrueba = "id,status,summary,description,start,end,extendedProperties(private),attendees(responseStatus),conferenceData,attachments";
  const leerPrueba = (evento) => {
    if (evento?.id !== ID_EVENTO_PRUEBA) throw new ErrorCalendario("RESPUESTA_INDETERMINADA");
    return {
      titulo: evento.summary, descripcion: evento.description, inicio: evento.start?.dateTime, termino: evento.end?.dateTime,
      marca: evento.extendedProperties?.private?.ea3Prueba, cancelado: evento.status === "cancelled",
      incluyeExtras: Boolean(evento.attendees?.length || evento.conferenceData || evento.attachments?.length),
    };
  };
  return {
    verificarDestino: () => ejecutar("GET", "", undefined, {
      consulta: `?${new URLSearchParams({ fields: "summary,accessRole", maxResults: "1" })}`,
      leer: (datos) => ({ nombre: datos.summary, rol: datos.accessRole }),
    }),
    consultarPrueba: () => ejecutar("GET", `/${ID_EVENTO_PRUEBA}`, undefined, {
      consulta: `?${new URLSearchParams({ fields: camposPrueba })}`, leer: leerPrueba,
    }),
    crearPrueba: (evento) => ejecutar("POST", "", {
      id: ID_EVENTO_PRUEBA, summary: evento.titulo, description: evento.descripcion,
      start: { dateTime: evento.inicio, timeZone: ZONA_ENTREVISTA }, end: { dateTime: evento.termino, timeZone: ZONA_ENTREVISTA },
      visibility: "private", reminders: { useDefault: false },
      extendedProperties: { private: { ea3Prueba: OPERACION_CALENDAR } },
    }, { consulta: `?${new URLSearchParams({ sendUpdates: "none", fields: camposPrueba })}`, leer: leerPrueba }),
    crear: (solicitudId, evento) => ejecutar("POST", "", { id: id(solicitudId), ...cuerpo(evento) }),
    consultar,
    actualizar: (solicitudId, evento) => ejecutar("PUT", `/${id(solicitudId)}`, cuerpo(evento)),
    cancelar: (solicitudId) => ejecutar("DELETE", `/${id(solicitudId)}`),
    async conciliar(solicitudId) {
      try { return await consultar(solicitudId); }
      catch (error) { if (error.codigo === "NO_ENCONTRADO") return null; throw error; }
    },
    // Agenda real: evento con invitados y enlace de Google Meet. Google envía las invitaciones
    // (sendUpdates=all) y conferenceDataVersion=1 permite crear la reunión de Meet.
    crearReunion: (eventId, evento) => ejecutar("POST", "", {
      id: eventId, ...cuerpoReunion(evento),
      conferenceData: { createRequest: { requestId: eventId, conferenceSolutionKey: { type: "hangoutsMeet" } } },
    }, { consulta: CONSULTA_REUNION, leer: leerReunion(eventId) }),
    actualizarReunion: (eventId, evento) => ejecutar("PATCH", `/${eventId}`, cuerpoReunion(evento), {
      consulta: CONSULTA_REUNION, leer: leerReunion(eventId),
    }),
    consultarReunion: (eventId) => ejecutar("GET", `/${eventId}`, undefined, { consulta: "", leer: leerReunion(eventId) }),
    cancelarReunion: (eventId) => ejecutar("DELETE", `/${eventId}`, undefined, { consulta: "?sendUpdates=all" }),
  };
}

const CONSULTA_REUNION = `?${new URLSearchParams({ conferenceDataVersion: "1", sendUpdates: "all" })}`;

function cuerpoReunion({ cargo, inicio, termino, invitados }) {
  const { titulo, descripcion } = textoEntrevista(cargo);
  return {
    summary: titulo, description: descripcion, status: "confirmed",
    start: { dateTime: new Date(inicio).toISOString(), timeZone: ZONA_ENTREVISTA },
    end: { dateTime: new Date(termino).toISOString(), timeZone: ZONA_ENTREVISTA },
    attendees: invitados.map(({ email, nombre }) => ({ email, ...(nombre && { displayName: nombre }) })),
    guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false,
    visibility: "private", reminders: { useDefault: true },
  };
}

const leerReunion = (eventId) => (evento) => {
  if (evento?.id !== eventId) throw new ErrorCalendario("RESPUESTA_INDETERMINADA");
  const video = evento.conferenceData?.entryPoints?.find((entrada) => entrada.entryPointType === "video")?.uri;
  return {
    externalEventId: evento.id,
    cancelado: evento.status === "cancelled",
    meetUrl: evento.hangoutLink ?? video ?? null,
    htmlLink: evento.htmlLink ?? null,
  };
};
