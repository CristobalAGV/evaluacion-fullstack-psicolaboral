import assert from "node:assert/strict";
import { test } from "node:test";
import { interpretarHoraEntrevista } from "../src/utils/fechaEntrevista.js";
import { crearGoogleCalendar } from "../src/services/googleCalendar.js";

const id = "000000000000000000000012";
const evento = { cargo: "Operaciones ficticias", candidato: "Persona privada", inicio: "2027-01-10T13:00:00Z", termino: "2027-01-10T14:00:00Z" };

test("Santiago aplica offsets de verano e invierno y rechaza horas omitidas, inexistentes y ambiguas", () => {
  assert.equal(interpretarHoraEntrevista("2026-01-10T10:00").fecha.toISOString(), "2026-01-10T13:00:00.000Z");
  assert.equal(interpretarHoraEntrevista("2026-07-10T10:00").fecha.toISOString(), "2026-07-10T14:00:00.000Z");
  assert.match(interpretarHoraEntrevista("2026-09-06T00:30").error, /no existe/);
  assert.match(interpretarHoraEntrevista("2026-04-04T23:30").error, /se repite/);
  for (const valor of [undefined, "2026-07-10", "2026-02-30T10:00"]) assert.ok(interpretarHoraEntrevista(valor).error);
});

test("adaptador REST usa el mismo ID, eventos privados y ninguna invitación ni Meet", async () => {
  const llamadas = [];
  const api = crearGoogleCalendar({ calendarId: "ensayo@example.invalid", obtenerToken: async () => "ficticio",
    peticion: async (url, config) => {
      llamadas.push({ url, config });
      return config.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ id: `ea3${id}` });
    } });
  assert.equal((await api.crear(id, evento)).externalEventId, `ea3${id}`);
  await api.actualizar(id, evento);
  await api.consultar(id);
  await api.cancelar(id);
  assert.deepEqual(llamadas.map(({ config }) => config.method), ["POST", "PUT", "GET", "DELETE"]);
  assert.ok(llamadas.every(({ url, config }) => config.method === "GET" ? !url.includes("?") : url.endsWith("?sendUpdates=none")));
  assert.ok(llamadas.slice(1).every(({ url }) => url.includes(`/ea3${id}`)));
  const cuerpo = JSON.parse(llamadas[0].config.body);
  assert.deepEqual(cuerpo.start, { dateTime: "2027-01-10T13:00:00.000Z", timeZone: "America/Santiago" });
  assert.equal(cuerpo.visibility, "private");
  assert.doesNotMatch(JSON.stringify(cuerpo), /Persona privada|attendees|conferenceData/);
});

test("un fallo incierto solo se concilia por GET, sin reintentar una escritura", async () => {
  const metodos = [];
  const api = crearGoogleCalendar({ calendarId: "ficticio", obtenerToken: async () => "ficticio",
    peticion: async (_url, { method }) => {
      metodos.push(method);
      if (method === "POST") throw new DOMException("detalle privado", "TimeoutError");
      return new Response(null, { status: 404 });
    } });
  await assert.rejects(api.crear(id, evento), { codigo: "RESPUESTA_INDETERMINADA" });
  assert.equal(await api.conciliar(id), null);
  assert.deepEqual(metodos, ["POST", "GET"]);
  for (const [http, codigo] of [[401, "OAUTH_REQUERIDO"], [403, "ACCESO_DENEGADO"], [409, "CONFLICTO"], [503, "ERROR_PROVEEDOR"]]) {
    const rechazo = crearGoogleCalendar({ calendarId: "ficticio", obtenerToken: async () => "ficticio",
      peticion: async () => new Response("mensaje reservado", { status: http }) });
    await assert.rejects(rechazo.consultar(id), { codigo, http });
  }
  const sinToken = crearGoogleCalendar({ calendarId: "ficticio", obtenerToken: async () => null, peticion: () => assert.fail("no debe llamar") });
  await assert.rejects(sinToken.consultar(id), { codigo: "OAUTH_REQUERIDO" });
});
