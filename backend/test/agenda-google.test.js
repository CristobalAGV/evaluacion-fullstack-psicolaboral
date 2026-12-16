import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import Candidato from "../src/models/Candidato.js";
import Familia from "../src/models/FamiliaDeCargo.js";
import Solicitud from "../src/models/Solicitud.js";
import Usuario from "../src/models/Usuario.js";
import Bitacora from "../src/models/Bitacora.js";
import NotificacionEmail from "../src/models/NotificacionEmail.js";
import { configuracionCalendario, modoCalendario } from "../src/services/agendaGoogle.js";

// Agenda real con Google Calendar y Meet (GOOGLE_CALENDAR_MODE=google). Google se reemplaza por un
// doble local que registra cada petición; ninguna sale a la red.
const secreto = "jwt-exclusivo-agenda-google";
const correoCandidato = "candidata.agenda@example.invalid";
const correoEvaluador = "evaluador.agenda@example.invalid";
const mongoDisponible = { timeout: 240000 };
const realFetch = globalThis.fetch;
const VARIABLES = ["GOOGLE_CALENDAR_MODE", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN",
  "GOOGLE_CALENDAR_ID", "CALENDAR_INVITADOS_PERMITIDOS"];

let mongo, server, url, familia, evaluador, candidato;
const tokens = {};

before(async () => {
  process.env.JWT_SECRET = secreto;
  process.env.MAIL_MODE = "simulation";
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri(), { dbName: "agenda_google" });
  const app = (await import("../src/app.js")).default;
  await Promise.all(Object.values(mongoose.models).map((modelo) => modelo.init()));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${server.address().port}/api`;
  familia = await Familia.create({ nombre: "Operaciones agenda" });
  evaluador = await Usuario.create({ nombre: "Evaluador Agenda", correo: correoEvaluador, password: "password-ficticia", rol: "evaluador" });
  const [analista, jefatura] = await Promise.all(["analista", "jefatura"].map((rol) => Usuario.create({
    nombre: `Cuenta ${rol}`, correo: `${rol}.agenda@example.invalid`, password: "password-ficticia", rol,
  })));
  for (const usuario of [analista, jefatura, evaluador]) {
    tokens[usuario.rol] = jwt.sign({ id: usuario.id, rol: usuario.rol }, secreto, { expiresIn: "1h" });
  }
  candidato = await Candidato.create({ nombre: "Candidata Agenda", correo: correoCandidato, telefono: "+56 9 0000 0000" });
}, mongoDisponible);

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const variable of VARIABLES) delete process.env[variable];
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
});

function activarGoogle(cambios = {}) {
  Object.assign(process.env, {
    GOOGLE_CALENDAR_MODE: "google", GOOGLE_CLIENT_ID: "cliente-ficticio", GOOGLE_CLIENT_SECRET: "secreto-ficticio",
    GOOGLE_REFRESH_TOKEN: "refresh-ficticio", GOOGLE_CALENDAR_ID: "primary",
    CALENDAR_INVITADOS_PERMITIDOS: `${correoCandidato}, ${correoEvaluador.toUpperCase()}`,
    ...cambios,
  });
}

// Doble de Google: token OAuth + Calendar API. `fallar` permite forzar errores por método.
function simularGoogle({ fallar = {} } = {}) {
  const llamadas = [];
  const eventos = new Map();
  globalThis.fetch = async (destino, opciones = {}) => {
    const direccion = new URL(String(destino));
    if (direccion.hostname === "127.0.0.1") return realFetch(destino, opciones);
    const metodo = opciones.method ?? "GET";
    const cuerpo = opciones.body instanceof URLSearchParams ? Object.fromEntries(opciones.body)
      : opciones.body ? JSON.parse(opciones.body) : undefined;
    llamadas.push({ metodo, url: direccion, cuerpo, autorizacion: opciones.headers?.Authorization });
    const json = (estado, datos) => new Response(datos === undefined ? null : JSON.stringify(datos), {
      status: estado, headers: { "Content-Type": "application/json" },
    });
    if (direccion.hostname === "oauth2.googleapis.com") return json(200, { access_token: "acceso-ficticio", expires_in: 3600 });
    if (fallar[metodo]) return json(fallar[metodo], { error: { message: "fallo simulado" } });
    const id = decodeURIComponent(direccion.pathname.split("/events/")[1] ?? "");
    const conMeet = (evento) => ({
      ...evento, htmlLink: `https://calendar.google.com/event?eid=${evento.id}`,
      hangoutLink: `https://meet.google.com/abc-${evento.id.slice(-4)}`,
    });
    if (metodo === "POST") {
      if (eventos.has(cuerpo.id)) return json(409, { error: { message: "duplicado" } });
      eventos.set(cuerpo.id, conMeet({ ...cuerpo, status: "confirmed" }));
      return json(200, eventos.get(cuerpo.id));
    }
    if (!eventos.has(id)) return json(404, { error: { message: "no existe" } });
    if (metodo === "PATCH") eventos.set(id, { ...eventos.get(id), ...cuerpo });
    if (metodo === "DELETE") { eventos.delete(id); return new Response(null, { status: 204 }); }
    return json(200, eventos.get(id));
  };
  return { llamadas, eventos, deCalendar: () => llamadas.filter(({ url: u }) => u.hostname === "www.googleapis.com") };
}

async function pedir(ruta, { metodo = "GET", rol = "analista", datos, estado = 200 } = {}) {
  const respuesta = await realFetch(url + ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${tokens[rol]}`, ...(datos && { "Content-Type": "application/json" }) },
    body: datos && JSON.stringify(datos),
  });
  const cuerpo = await respuesta.json();
  assert.equal(respuesta.status, estado, `${metodo} ${ruta}: ${JSON.stringify(cuerpo).slice(0, 250)}`);
  return cuerpo;
}

const crearSolicitud = () => Solicitud.create({
  candidato: candidato.id, familiaDeCargo: familia.id, cargo: "Jefe/a de Turno", profesionalResponsable: evaluador.id,
  estado: "En proceso",
});
const programar = (id, fechaLocal, duracion = 45) => pedir(`/solicitudes/${id}/calendario`, {
  metodo: "PATCH", datos: { fechaLocal, duracion, confirmarEntrevista: true },
});

test("configuración: sin GOOGLE_CALENDAR_MODE=google la agenda sigue en simulación", () => {
  assert.equal(configuracionCalendario({}), null);
  assert.equal(modoCalendario({ GOOGLE_CALENDAR_MODE: "simulation" }), "simulation");
  assert.deepEqual(configuracionCalendario({ GOOGLE_CALENDAR_MODE: "google" }), { error: "CONFIGURACION_INCOMPLETA" });
  assert.deepEqual(configuracionCalendario({
    GOOGLE_CALENDAR_MODE: "google", GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", GOOGLE_REFRESH_TOKEN: "c",
    CALENDAR_INVITADOS_PERMITIDOS: " Uno@Example.invalid ,,<dos@example.invalid>, Tres Persona <tres@example.invalid>",
  }), { clientId: "a", clientSecret: "b", refreshToken: "c", calendarId: "primary",
    permitidos: ["uno@example.invalid", "dos@example.invalid", "tres@example.invalid"] });
});

test("programa, reprograma, consulta y cancela un evento real con Meet e invitaciones", async () => {
  activarGoogle();
  const google = simularGoogle();
  const solicitud = await crearSolicitud();
  const ruta = `/solicitudes/${solicitud.id}/calendario`;

  // Programar: crea el evento con Meet, invitados autorizados y envío de invitaciones.
  const programada = await programar(solicitud.id, "2031-03-10T10:00");
  assert.equal(programada.modo, "google");
  assert.equal(programada.evento.estado, "sincronizado");
  assert.match(programada.evento.meetUrl, /^https:\/\/meet\.google\.com\//);
  assert.match(programada.evento.htmlLink, /^https:\/\/calendar\.google\.com\//);
  assert.deepEqual(programada.evento.invitados, [
    { rol: "candidato", email: correoCandidato }, { rol: "evaluador", email: correoEvaluador },
  ]);
  const [creacion] = google.deCalendar();
  assert.equal(creacion.metodo, "POST");
  assert.equal(creacion.url.pathname, "/calendar/v3/calendars/primary/events");
  assert.equal(creacion.url.searchParams.get("conferenceDataVersion"), "1");
  assert.equal(creacion.url.searchParams.get("sendUpdates"), "all");
  assert.equal(creacion.autorizacion, "Bearer acceso-ficticio");
  assert.equal(creacion.cuerpo.id, `ea3${solicitud.id}v1`);
  assert.deepEqual(creacion.cuerpo.conferenceData.createRequest.conferenceSolutionKey, { type: "hangoutsMeet" });
  assert.deepEqual(creacion.cuerpo.attendees.map(({ email }) => email), [correoCandidato, correoEvaluador]);
  assert.equal(creacion.cuerpo.start.timeZone, "America/Santiago");
  assert.equal(new Date(creacion.cuerpo.end.dateTime) - new Date(creacion.cuerpo.start.dateTime), 45 * 60000);
  const guardada = await Solicitud.findById(solicitud.id).select("+eventoCalendario");
  assert.equal(guardada.eventoCalendario.externalEventId, `ea3${solicitud.id}v1`);
  assert.equal(guardada.eventoCalendario.sincronizadoVersion, guardada.eventoCalendario.versionProgramacion);

  // Reprogramar: actualiza el mismo evento (PATCH), sin pedir otra reunión de Meet.
  const reprogramada = await programar(solicitud.id, "2031-03-11T15:30", 60);
  assert.equal(reprogramada.estadoEntrevista, "reprogramada");
  assert.equal(reprogramada.evento.meetUrl, programada.evento.meetUrl);
  const actualizacion = google.deCalendar().at(-1);
  assert.equal(actualizacion.metodo, "PATCH");
  assert.equal(actualizacion.url.pathname, `/calendar/v3/calendars/primary/events/ea3${solicitud.id}v1`);
  assert.equal(actualizacion.url.searchParams.get("sendUpdates"), "all");
  assert.equal(actualizacion.cuerpo.conferenceData, undefined);
  assert.equal(new Date(actualizacion.cuerpo.start.dateTime).toISOString(), reprogramada.fechaEvaluacion);

  // Consultar (incluso jefatura, solo lectura): verifica el evento en Google.
  const consultada = await pedir(ruta, { rol: "jefatura" });
  assert.equal(consultada.evento.estado, "sincronizado");
  assert.equal(google.deCalendar().at(-1).metodo, "GET");

  // Cancelar: elimina el evento y Google avisa a los invitados.
  const cancelada = await pedir(ruta, { metodo: "DELETE", datos: { confirmarEntrevista: true } });
  assert.equal(cancelada.estadoEntrevista, "cancelada");
  assert.equal(cancelada.evento.estado, "cancelado");
  assert.equal(cancelada.evento.meetUrl, undefined);
  const borrado = google.deCalendar().at(-1);
  assert.equal(borrado.metodo, "DELETE");
  assert.equal(borrado.url.searchParams.get("sendUpdates"), "all");
  assert.equal(google.eventos.size, 0);

  // Volver a programar crea un evento nuevo con otro identificador.
  const nueva = await programar(solicitud.id, "2031-03-12T09:00");
  assert.equal(nueva.evento.estado, "sincronizado");
  assert.notEqual(nueva.evento.externalEventId, `ea3${solicitud.id}v1`);
  assert.equal(google.eventos.size, 1);
}, mongoDisponible);

test("solo invita correos autorizados e informa a quién omitió", async () => {
  activarGoogle({ CALENDAR_INVITADOS_PERMITIDOS: correoEvaluador });
  const google = simularGoogle();
  const solicitud = await crearSolicitud();
  const programada = await programar(solicitud.id, "2031-04-01T11:00");
  assert.deepEqual(programada.evento.invitados, [{ rol: "evaluador", email: correoEvaluador }]);
  assert.deepEqual(programada.evento.invitadosOmitidos, ["candidato"]);
  assert.deepEqual(google.deCalendar()[0].cuerpo.attendees.map(({ email }) => email), [correoEvaluador]);
}, mongoDisponible);

test("si Google falla, la programación se conserva con error y se puede reintentar sin duplicar", async () => {
  activarGoogle();
  const google = simularGoogle({ fallar: { POST: 503 } });
  const solicitud = await crearSolicitud();
  const fallida = await programar(solicitud.id, "2031-05-02T10:00");
  assert.equal(fallida.evento.estado, "error");
  assert.equal(fallida.evento.ultimoError, "RESPUESTA_INDETERMINADA");
  assert.ok(fallida.fechaEvaluacion, "la fecha queda guardada aunque Google falle");
  const version = (await Solicitud.findById(solicitud.id).select("+eventoCalendario")).eventoCalendario.versionProgramacion;

  // Reintento: mismo evento y misma versión; si un intento anterior sí lo creó, se actualiza.
  google.eventos.set(`ea3${solicitud.id}v${version}`, { id: `ea3${solicitud.id}v${version}`, status: "confirmed" });
  const doble = simularGoogle();
  for (const [id, evento] of google.eventos) doble.eventos.set(id, evento);
  const reintento = await pedir(`/solicitudes/${solicitud.id}/calendario/simular`, { metodo: "POST" });
  assert.equal(reintento.evento.estado, "sincronizado");
  assert.deepEqual(doble.deCalendar().map(({ metodo }) => metodo), ["POST", "PATCH"]);
  const despues = await Solicitud.findById(solicitud.id).select("+eventoCalendario");
  assert.equal(despues.eventoCalendario.versionProgramacion, version);
  assert.equal(doble.eventos.size, 1);
}, mongoDisponible);

test("modo google sin credenciales completas deja el evento en error sin llamar a Google", async () => {
  activarGoogle({ GOOGLE_REFRESH_TOKEN: "" });
  const google = simularGoogle();
  const solicitud = await crearSolicitud();
  const programada = await programar(solicitud.id, "2031-06-03T12:00");
  assert.equal(programada.evento.estado, "error");
  assert.equal(programada.evento.ultimoError, "CONFIGURACION_INCOMPLETA");
  assert.equal(google.llamadas.length, 0);
}, mongoDisponible);

test("cambiar de evaluador con la entrevista agendada traspasa el evento y avisa al nuevo evaluador", async () => {
  const correoNuevo = "evaluadora.nueva@example.invalid";
  activarGoogle({ CALENDAR_INVITADOS_PERMITIDOS: `${correoCandidato}, ${correoEvaluador}, ${correoNuevo}` });
  const google = simularGoogle();
  const nueva = await Usuario.create({ nombre: "Evaluadora Nueva", correo: correoNuevo, password: "password-ficticia", rol: "evaluador" });
  const solicitud = await crearSolicitud();
  const ruta = `/solicitudes/${solicitud.id}`;
  const programada = await programar(solicitud.id, "2031-07-01T10:00");
  const evento = programada.evento.externalEventId;

  // "Editar solicitud" cambia el evaluador sin tocar la fecha.
  await pedir(ruta, { metodo: "PUT", datos: {
    candidatoNombre: candidato.nombre, candidatoCorreo: candidato.correo, candidatoTelefono: candidato.telefono,
    familiaDeCargo: familia.id, cargo: "Jefe/a de Turno", profesionalResponsable: nueva.id,
  } });

  const agenda = (await pedir(ruta)).calendarioEntrevista;
  assert.equal(agenda.estadoEntrevista, "programada");
  assert.deepEqual(agenda.notificacion, { tipo: "entrevista_programada", estado: "simulada" });
  assert.equal(agenda.evento.versionProgramacion, 2);
  assert.equal(agenda.evento.estado, "sincronizado");
  assert.equal(agenda.evento.externalEventId, evento, "se actualiza el mismo evento");
  assert.equal(agenda.fechaEvaluacion, programada.fechaEvaluacion);
  assert.deepEqual(agenda.evento.invitados, [{ rol: "candidato", email: correoCandidato }, { rol: "evaluador", email: correoNuevo }]);
  const actualizacion = google.deCalendar().at(-1);
  assert.equal(actualizacion.metodo, "PATCH");
  assert.deepEqual(actualizacion.cuerpo.attendees.map(({ email }) => email), [correoCandidato, correoNuevo]);

  const avisos = await NotificacionEmail.find({ solicitud: solicitud.id, tipo: "entrevista_programada" }).sort({ _id: 1 }).lean();
  assert.deepEqual(avisos.map(({ destinatario }) => destinatario), [correoEvaluador, correoNuevo]);
  assert.ok(await Bitacora.exists({ solicitud: solicitud.id, accion: "agenda", detalle: /traspasada al nuevo evaluador/ }));

  // Guardar de nuevo sin cambiar el evaluador no crea otra versión ni otro aviso.
  await pedir(ruta, { metodo: "PUT", datos: {
    candidatoNombre: candidato.nombre, candidatoCorreo: candidato.correo, candidatoTelefono: candidato.telefono,
    familiaDeCargo: familia.id, cargo: "Jefe/a de Turno", profesionalResponsable: nueva.id, observaciones: "Sin cambios de agenda",
  } });
  assert.equal((await pedir(ruta)).calendarioEntrevista.evento.versionProgramacion, 2);
  assert.equal(await NotificacionEmail.countDocuments({ solicitud: solicitud.id, tipo: "entrevista_programada" }), 2);
}, mongoDisponible);
