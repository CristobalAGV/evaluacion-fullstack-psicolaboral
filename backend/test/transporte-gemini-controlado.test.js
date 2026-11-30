import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { crearTransporteUnico } from "../scripts/ia/transporte-unico.mjs";
import { casoFicticio, RESUMEN_PREPARACION_GEMINI, validarAutorizacionGemini } from "../scripts/ia/prueba-gemini-controlada.mjs";

const modelo = "gemini-3.8-flash";
const destino = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;
const opciones = (signal) => ({ method: "POST", signal, body: JSON.stringify({ generationConfig: {}, contents: [] }) });

function escenario({ contenido = '{"modelVersion":"gemini-3.8-flash"}', pendiente = false, status = 200, reservaFalla = false } = {}) {
  const evidencia = {};
  let reservas = 0, pedidos = 0, cuerpo;
  let solicitud;
  const request = (_url, config, callback) => {
    pedidos++;
    assert.equal(config.rejectUnauthorized, true);
    assert.equal(config.agent, false);
    assert.equal(config.headers["x-goog-api-key"], "ficticia-no-real");
    const req = new EventEmitter();
    solicitud = req;
    req.destroy = () => { req.destruida = true; };
    req.end = (bytes) => {
      cuerpo = JSON.parse(bytes);
      queueMicrotask(() => {
        const socket = Object.assign(new EventEmitter(), { authorized: true });
        req.emit("socket", socket);
        socket.emit("lookup"); socket.emit("connect"); socket.emit("secureConnect");
        req.emit("finish");
        if (pendiente) return;
        const res = Object.assign(new EventEmitter(), { statusCode: status, headers: {}, destroy() {} });
        callback(res);
        res.emit("data", Buffer.from(contenido));
        res.emit("end");
      });
    };
    return req;
  };
  const fetch = crearTransporteUnico({ modelo, apiKey: "ficticia-no-real", evidencia, request,
    reservar: async () => { reservas++; if (reservaFalla) throw new Error("Reserva ya existe"); } });
  return { fetch, evidencia, get reservas() { return reservas; }, get pedidos() { return pedidos; },
    get cuerpo() { return cuerpo; }, get solicitud() { return solicitud; } };
}

test("el transporte simulado acredita fases y limita a un POST y 900 tokens", async () => {
  const caso = escenario({});
  assert.equal((await caso.fetch(destino, opciones())).status, 200);
  assert.equal(caso.cuerpo.generationConfig.maxOutputTokens, 900);
  assert.equal(caso.evidencia.tlsVerificado, true); // Doble de socket: no es TLS real.
  assert.equal(caso.evidencia.modeloInformado, modelo);
  assert.equal(caso.evidencia.sha256Respuesta.length, 64);
  assert.ok("cabeceras" in caso.evidencia.fases && "cuerpoCompleto" in caso.evidencia.fases);
  assert.ok(!JSON.stringify(caso.evidencia).includes("ficticia-no-real"));
  await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
  assert.equal(caso.pedidos, 1);
  assert.equal(caso.reservas, 1);
});

test("bloquea otros hosts, modelos, métodos y señales abortadas antes de reservar", async () => {
  const caso = escenario({});
  await assert.rejects(caso.fetch("https://example.invalid", opciones()));
  await assert.rejects(caso.fetch(destino + "?key=no", opciones()));
  await assert.rejects(caso.fetch(destino, { ...opciones(), method: "GET" }));
  await assert.rejects(caso.fetch(destino, opciones(AbortSignal.abort())));
  assert.equal(caso.reservas, 0);
  assert.equal(caso.pedidos, 0);
});

test("reserva consumida impide despachar; respuesta malformada queda para validación del servicio", async () => {
  const bloqueado = escenario({ reservaFalla: true });
  await assert.rejects(bloqueado.fetch(destino, opciones()), /existe/);
  assert.equal(bloqueado.pedidos, 0);
  const invalido = escenario({ contenido: "JSON inválido" });
  assert.equal(await (await invalido.fetch(destino, opciones())).text(), "JSON inválido");
  assert.equal(invalido.evidencia.modeloInformado, undefined);
});

test("respuesta excesiva se corta sin reintentar", async () => {
  const caso = escenario({ contenido: "x".repeat(256 * 1024 + 1) });
  await assert.rejects(caso.fetch(destino, opciones()), /límite/);
  assert.equal(caso.solicitud.destruida, true);
  assert.equal(caso.pedidos, 1);
});

test("timeout absoluto de la futura prueba destruye el transporte a 75 s", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const caso = escenario({ pendiente: true });
  const pendiente = caso.fetch(destino, opciones());
  const rechazo = assert.rejects(pendiente, (e) => e.name === "TimeoutError");
  await new Promise((resolve) => queueMicrotask(resolve));
  t.mock.timers.tick(75_000);
  await rechazo;
  assert.equal(caso.solicitud.destruida, true);
  assert.equal(caso.evidencia.codigoTransporte, "TimeoutError");
});

test("cancelación explícita destruye el transporte de prueba y no permite otro intento", async () => {
  const caso = escenario({ pendiente: true });
  const control = new AbortController();
  const pendiente = caso.fetch(destino, opciones(control.signal));
  const rechazo = assert.rejects(pendiente, (e) => e.name === "AbortError");
  await new Promise((resolve) => queueMicrotask(resolve));
  control.abort();
  await rechazo;
  assert.equal(caso.solicitud.destruida, true);
  await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
});

test("preparación y autorización Gemini se comprueban sin ejecutar su CLI", () => {
  assert.match(RESUMEN_PREPARACION_GEMINI, /PREPARACIÓN OFFLINE/);
  assert.throws(() => validarAutorizacionGemini({}), /Falta autorización explícita/);
  assert.throws(() => validarAutorizacionGemini({ EA3_AUTORIZO_UN_POST_FICTICIO: "SI" }), /Falta autorización explícita/);
  assert.equal(casoFicticio.secciones.length, 3);
  assert.match(casoFicticio.apuntes, /completamente ficticio/);
});
