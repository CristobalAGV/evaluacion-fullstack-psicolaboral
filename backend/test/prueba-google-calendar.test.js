import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ejecutarPruebaGoogle } from "../scripts/prueba-google-calendar.js";
import { crearPruebaGoogleCalendar } from "../src/services/pruebaGoogleCalendar.js";
import { CONFIRMACION_CALENDAR, ID_EVENTO_PRUEBA, vistaPruebaGoogle } from "../src/utils/pruebaGoogleCalendar.js";

const calendario = "agenda-ficticia@group.calendar.google.com";
const ahora = () => Date.parse("2026-01-01T00:00:00Z");
const fechaLocal = "2026-07-11T10:00";
const datos = { fechaLocal, confirmacion: CONFIRMACION_CALENDAR };

async function escenario(t, cambio = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), "ea3-calendar-"));
  const rutaRegistro = join(carpeta, "intento.log");
  t.after(async () => { await rm(rutaRegistro, { force: true }); await rmdir(carpeta); });
  const llamadas = [];
  let remoto;
  const entorno = { GOOGLE_CALENDAR_ID: calendario, CALENDAR_TEST_REAL_SEND: "true", ...cambio.entorno };
  const oauth = {
    estado: () => ({ conectada: cambio.conectada ?? true, modo: "simulation" }),
    obtenerAcceso: async () => ({ accessToken: "acceso-ficticio", calendarId: cambio.destinoOAuth ?? calendario }),
  };
  const prueba = crearPruebaGoogleCalendar({ oauth, entorno, ahora, rutaRegistro, peticion: async (url, config) => {
    const destino = new URL(url);
    assert.equal(destino.origin, "https://www.googleapis.com");
    assert.match(destino.pathname, /agenda-ficticia%40group\.calendar\.google\.com/);
    llamadas.push({ destino, config });
    if (config.method === "POST") {
      remoto = JSON.parse(config.body);
      if (cambio.timeout) throw new DOMException("detalle privado", "TimeoutError");
      if (cambio.http === 409 && cambio.eventoAjeno) remoto.summary = "Contenido de tercero";
      return cambio.http ? new Response("detalle privado", { status: cambio.http }) : Response.json(remoto, { status: cambio.exito ?? 201 });
    }
    if (destino.pathname.endsWith("/events")) {
      return Response.json({ summary: cambio.nombre ?? "AquaChile EA3 - Pruebas", accessRole: cambio.rol ?? "owner" });
    }
    return remoto ? Response.json(remoto) : new Response(null, { status: 404 });
  } });
  return { prueba, llamadas, rutaRegistro };
}

test("simulación sin red usa Santiago, rechaza transiciones inválidas y enmascara el destino", async () => {
  const resultado = await ejecutarPruebaGoogle(["--simular", "--fecha", "2026-01-10T11:00"], {
    ahora, entorno: { GOOGLE_CALENDAR_ID: calendario }, peticion: () => assert.fail("No debería usar red"),
  });
  assert.equal(resultado.estado, "simulado");
  assert.equal(resultado.inicio, "2026-01-10T14:00:00.000Z");
  assert.equal(resultado.termino, "2026-01-10T14:30:00.000Z");
  assert.equal(resultado.calendario, "age…@group.calendar.google.com");
  assert.equal(vistaPruebaGoogle(fechaLocal, ahora()).inicio, "2026-07-11T14:00:00.000Z");
  for (const fecha of ["2025-12-31T10:00", "2026-09-06T00:30", "2026-04-04T23:30", "inválida"]) {
    assert.ok(vistaPruebaGoogle(fecha, ahora()).error);
  }
});

test("verificación de solo lectura informa desconexión y rechaza otro calendario", async (t) => {
  const sinOAuth = await escenario(t, { conectada: false });
  assert.ok((await sinOAuth.prueba.verificar("admin")).requisitos.includes("OAUTH_NO_CONECTADO"));
  assert.equal(sinOAuth.llamadas.length, 0);
  for (const cambio of [{ entorno: { GOOGLE_CALENDAR_ID: "" } }, { entorno: { GOOGLE_CALENDAR_ID: "primary" } }]) {
    const { prueba, llamadas } = await escenario(t, cambio);
    await assert.rejects(prueba.crear("admin", datos), { codigo: "CALENDARIO_INVALIDO" });
    assert.equal(llamadas.length, 0);
  }
  for (const cambio of [{ rol: "reader" }, { nombre: "Otro calendario" }, { destinoOAuth: "otro@group.calendar.google.com" }]) {
    const { prueba, llamadas } = await escenario(t, cambio);
    await assert.rejects(prueba.crear("admin", datos), { codigo: "CALENDARIO_NO_PERMITIDO" });
    assert.ok(llamadas.every(({ config }) => config.method === "GET"));
  }
  const { prueba, llamadas, rutaRegistro } = await escenario(t);
  assert.equal((await prueba.verificar("admin")).accesoComprobado, true);
  assert.deepEqual(llamadas.map(({ config }) => config.method), ["GET"]);
  await assert.rejects(readFile(rutaRegistro), { code: "ENOENT" });
});

test("confirmación y bandera bloquean por defecto; la consola no invoca creación sin confirmación", async (t) => {
  const { prueba, llamadas } = await escenario(t, { entorno: { CALENDAR_TEST_REAL_SEND: undefined } });
  await assert.rejects(prueba.crear("admin", datos), { codigo: "PRUEBA_REAL_BLOQUEADA" });
  assert.equal(llamadas.length, 0);
  const pasos = [];
  const opciones = {
    entorno: { CALENDAR_TEST_ADMIN_JWT: "a.b.c" }, ahora, mostrar: () => {},
    peticion: async (ruta, config) => {
      pasos.push({ ruta, datos: config.datos });
      return { http: 200, cuerpo: ruta === "verificar" ? { requisitos: [] } : { estado: "creado" } };
    },
  };
  const args = ["--crear", "--fecha", fechaLocal];
  assert.equal((await ejecutarPruebaGoogle(args, { ...opciones, confirmar: async () => "" })).noEnviado, true);
  assert.deepEqual(pasos, [{ ruta: "verificar", datos: undefined }]);
  assert.equal((await ejecutarPruebaGoogle(args, { ...opciones, confirmar: async () => CONFIRMACION_CALENDAR })).estado, "creado");
  assert.deepEqual(pasos.at(-1), { ruta: "crear", datos });
});

test("la reserva concurrente permite un POST y luego solo GET, sin invitados ni secretos persistidos", async (t) => {
  const { prueba, llamadas, rutaRegistro } = await escenario(t);
  const resultados = await Promise.allSettled([prueba.crear("admin", datos), prueba.crear("admin", datos)]);
  assert.equal(resultados.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(resultados.find((r) => r.status === "fulfilled").value.estado, "creado");
  await assert.rejects(prueba.crear("admin", datos), { codigo: "INTENTO_YA_RESERVADO" });
  assert.equal((await prueba.consultar("admin")).estado, "confirmado");
  const escrituras = llamadas.filter(({ config }) => config.method === "POST");
  assert.equal(escrituras.length, 1);
  assert.equal(escrituras[0].destino.searchParams.get("sendUpdates"), "none");
  const evento = JSON.parse(escrituras[0].config.body);
  assert.match(evento.id, /^[a-v0-9]{5,1024}$/);
  assert.equal(evento.id, ID_EVENTO_PRUEBA);
  assert.equal(evento.start.timeZone, "America/Santiago");
  assert.equal(evento.reminders.useDefault, false);
  for (const atributo of ["attendees", "conferenceData", "attachments", "iCalUID"]) assert.equal(evento[atributo], undefined);
  const registro = await readFile(rutaRegistro, "utf8");
  assert.match(registro, /creado/);
  assert.doesNotMatch(registro, /acceso-ficticio|@group\.calendar|Diego/);
  const respuesta200 = await escenario(t, { exito: 200 });
  assert.equal((await respuesta200.prueba.crear("admin", datos)).estado, "creado");
});

test("rechazos, conflictos y timeout quedan reservados y se concilian sin repetir POST", async (t) => {
  for (const [cambio, estado] of [
    [{ http: 400 }, "fallido"], [{ http: 401 }, "fallido"], [{ http: 403 }, "fallido"],
    [{ http: 429 }, "fallido"], [{ http: 500 }, "indeterminado"], [{ timeout: true }, "indeterminado"],
    [{ http: 409 }, "conciliado"], [{ http: 409, eventoAjeno: true }, "conflicto"],
  ]) {
    const { prueba, llamadas } = await escenario(t, cambio);
    const resultado = await prueba.crear("admin", datos);
    assert.equal(resultado.estado, estado);
    assert.equal(resultado.googleHttp, cambio.http);
    assert.doesNotMatch(JSON.stringify(resultado), /detalle privado|Contenido de tercero|acceso-ficticio/);
    if (estado === "indeterminado" || estado === "conflicto") {
      assert.equal((await prueba.consultar("admin")).estado, estado === "conflicto" ? "conflicto" : "confirmado");
    }
    await assert.rejects(prueba.crear("admin", datos), { codigo: "INTENTO_YA_RESERVADO" });
    assert.equal(llamadas.filter(({ config }) => config.method === "POST").length, 1);
  }
});
