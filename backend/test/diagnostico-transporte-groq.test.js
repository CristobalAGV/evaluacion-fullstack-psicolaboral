// Estrictamente offline: request siempre es un doble; no se inicia CLI real,
// no se toca la reserva histórica ni se crean sockets o servidores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { usarRegistro } from "../src/utils/registro.js";
import { EventEmitter } from "node:events";
import { validateHeaderValue } from "node:http";
import { crearTransporteUnico } from "../scripts/ia/transporte-unico.mjs";
import { depurarErrorTransporte } from "../src/services/proveedores/diagnosticoTransporte.js";
import { generarBorradorInforme } from "../src/services/servicioIa.js";

const modelo = "openai/gpt-oss-20b";
const destino = "https://api.groq.com/openai/v1/chat/completions";
const opciones = () => ({ method: "POST", body: JSON.stringify({ model: modelo }) });
const privadoFicticio = "dato-ficticio-que-no-debe-publicarse";

function escenario(request) {
  const evidencia = {};
  let reservas = 0, intentos = 0;
  const fetch = crearTransporteUnico({ proveedor: "groq", modelo, apiKey: "doble-sin-credencial", evidencia,
    limiteMs: 40000, reservar: async () => { reservas++; },
    request: (...args) => { intentos++; return request(...args); } });
  return { fetch, evidencia, get reservas() { return reservas; }, get intentos() { return intentos; } };
}

for (const codigo of ["RED_EXTERNA_BLOQUEADA", "ERR_INVALID_CHAR", "ERR_HTTP_INVALID_HEADER_VALUE", "ERR_ACCESS_DENIED", "EPERM", "EACCES"]) {
  test(`fallo síncrono ${codigo}: conserva causa depurada antes de requestCreado y no repite`, async () => {
    const caso = escenario(() => { throw Object.assign(new TypeError(privadoFicticio), { code: codigo }); });
    await assert.rejects(caso.fetch(destino, opciones()), (e) => e.code === codigo);
    assert.equal(caso.evidencia.codigoTransporte, codigo);
    assert.equal(caso.evidencia.errorTransporte.etapa, "crear_request");
    assert.equal(caso.evidencia.errorTransporte.tipoError, "TypeError");
    assert.equal(caso.evidencia.fases.requestCreado, undefined);
    assert.equal(caso.evidencia.fases.requestDevuelto, undefined);
    assert.equal(typeof caso.evidencia.fases.error, "number");
    assert.equal(caso.evidencia.despachos, 1); // Reserva simulada, no prueba de envío.
    await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
    assert.equal(caso.reservas, 1);
    assert.equal(caso.intentos, 1);
    assert.ok(!JSON.stringify(caso.evidencia).includes(privadoFicticio));
  });
}

test("la validación nativa de una cabecera ficticia reproduce ERR_INVALID_CHAR sin red", async () => {
  const caso = escenario(() => { validateHeaderValue("Authorization", "Bearer ficticio\nsalto"); });
  await assert.rejects(caso.fetch(destino, opciones()), (e) => e.code === "ERR_INVALID_CHAR");
  assert.equal(caso.evidencia.errorTransporte.categoria, "validacion_local");
  assert.equal(caso.evidencia.fases.requestCreado, undefined);
  assert.ok(!JSON.stringify(caso.evidencia).includes("ficticio\nsalto"));
});

test("un wrapper que retorna un objeto inválido se distingue de un fallo del constructor", async () => {
  const caso = escenario(() => ({}));
  await assert.rejects(caso.fetch(destino, opciones()), TypeError);
  assert.equal(caso.evidencia.codigoTransporte, "TRANSPORTE");
  assert.equal(caso.evidencia.errorTransporte.etapa, "configurar_listeners");
  assert.equal(typeof caso.evidencia.fases.requestDevuelto, "number");
  assert.equal(caso.evidencia.fases.requestCreado, undefined);
});

test("un fallo síncrono de end queda después de requestCreado y destruye el doble", async () => {
  let destruido = 0;
  const caso = escenario(() => Object.assign(new EventEmitter(), {
    end() { throw Object.assign(new Error(privadoFicticio), { code: "EPERM" }); },
    destroy() { destruido++; },
  }));
  await assert.rejects(caso.fetch(destino, opciones()), (e) => e.code === "EPERM");
  assert.equal(caso.evidencia.errorTransporte.etapa, "enviar_cuerpo");
  assert.equal(typeof caso.evidencia.fases.requestCreado, "number");
  assert.equal(destruido, 1);
});

for (const codigo of ["ENOTFOUND", "ECONNRESET", "ETIMEDOUT", "ERR_TLS_CERT_ALTNAME_INVALID", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"]) {
  test(`fallo asíncrono simulado ${codigo}: distingue el request ya creado`, async () => {
    const caso = escenario(() => {
      const req = Object.assign(new EventEmitter(), { destroy() {}, end() {
        queueMicrotask(() => req.emit("error", Object.assign(new Error(privadoFicticio), { code: codigo })));
      } });
      return req;
    });
    await assert.rejects(caso.fetch(destino, opciones()), (e) => e.code === codigo);
    assert.equal(caso.evidencia.codigoTransporte, codigo);
    assert.equal(caso.evidencia.errorTransporte.etapa, "esperar_respuesta");
    assert.equal(typeof caso.evidencia.fases.requestCreado, "number");
    assert.equal(caso.evidencia.estadoProveedor, undefined);
    assert.ok(!JSON.stringify(caso.evidencia).includes(privadoFicticio));
  });
}

test("la limpieza de instrumentación que arroja otra excepción no oculta la causa original", async () => {
  const original = Object.assign(new Error(privadoFicticio), { code: "ECONNRESET" });
  const caso = escenario(() => Object.assign(new EventEmitter(), {
    end() { throw original; }, destroy() { throw new Error("otro detalle ficticio privado"); },
  }));
  await assert.rejects(caso.fetch(destino, opciones()), (e) => e === original);
  assert.equal(caso.evidencia.codigoTransporte, "ECONNRESET");
});

test("causas anidadas y AggregateError conservan sólo códigos permitidos", () => {
  const anidado = new TypeError(privadoFicticio, { cause: { cause: { code: "ENOTFOUND", message: privadoFicticio } } });
  assert.equal(depurarErrorTransporte(anidado).codigo, "ENOTFOUND");
  const agregado = new AggregateError([{ code: "ECONNREFUSED", address: privadoFicticio }, { code: "ENETUNREACH" }], privadoFicticio);
  assert.deepEqual(depurarErrorTransporte(agregado).codigosDetectados, ["ECONNREFUSED", "ENETUNREACH"]);
  assert.ok(!JSON.stringify(depurarErrorTransporte(agregado)).includes(privadoFicticio));
});

test("causas cíclicas, nombres y códigos arbitrarios no filtran valores ni bloquean", () => {
  const error = { name: privadoFicticio, code: privadoFicticio, message: privadoFicticio, stack: privadoFicticio };
  error.cause = error;
  error.errors = [error];
  const limpio = depurarErrorTransporte(error);
  assert.deepEqual(limpio, { tipoError: "Error", codigo: "TRANSPORTE", codigosDetectados: [], categoria: "sin_clasificar" });
  assert.equal(depurarErrorTransporte(null).codigo, "TRANSPORTE");
});

test("AbortError y TimeoutError mantienen clasificación sin publicar sus mensajes", () => {
  assert.equal(depurarErrorTransporte(new DOMException(privadoFicticio, "AbortError")).codigo, "AbortError");
  assert.equal(depurarErrorTransporte(new DOMException(privadoFicticio, "TimeoutError")).codigo, "TimeoutError");
});

test("timeout de 40 segundos mantiene un solo uso y destruye el request falso", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let iniciar, destruido = false;
  const listo = new Promise((resolve) => { iniciar = resolve; });
  const caso = escenario(() => Object.assign(new EventEmitter(), {
    end() { iniciar(); }, destroy() { destruido = true; },
  }));
  const resultado = caso.fetch(destino, opciones());
  const rechazo = assert.rejects(resultado, (e) => e.name === "TimeoutError");
  await listo;
  t.mock.timers.tick(39999);
  assert.equal(destruido, false);
  t.mock.timers.tick(1);
  await rechazo;
  assert.equal(destruido, true);
  assert.equal(caso.evidencia.codigoTransporte, "TimeoutError");
  await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
  assert.equal(caso.intentos, 1);
});

test("cancelación explícita mantiene un solo uso sin iniciar CLI ni fallback", async () => {
  let iniciar, destruido = false;
  const listo = new Promise((resolve) => { iniciar = resolve; });
  const caso = escenario(() => Object.assign(new EventEmitter(), {
    end() { iniciar(); }, destroy() { destruido = true; },
  }));
  const control = new AbortController();
  const resultado = caso.fetch(destino, { ...opciones(), signal: control.signal });
  const rechazo = assert.rejects(resultado, (e) => e.name === "AbortError");
  await listo;
  control.abort();
  await rechazo;
  assert.equal(destruido, true);
  assert.equal(caso.evidencia.codigoTransporte, "AbortError");
  assert.equal(caso.intentos, 1);
});

test("transporte inmediato fallido se normaliza a 502 local sin respaldo ni respuesta HTTP", async (t) => {
  const variables = ["IA_PROVEEDOR", "GROQ_API_KEY", "GROQ_MODEL", "GROQ_ESPERAS_REINTENTO_MS"];
  const anteriores = Object.fromEntries(variables.map((k) => [k, process.env[k]]));
  const logs = [];
  usarRegistro({ info: (valor) => logs.push(String(valor)) });
  t.after(() => usarRegistro(null));
  Object.assign(process.env, { IA_PROVEEDOR: "groq", GROQ_API_KEY: "doble-sin-credencial", GROQ_MODEL: modelo, GROQ_ESPERAS_REINTENTO_MS: "" });
  const caso = escenario(() => { throw Object.assign(new TypeError(privadoFicticio), { code: "ERR_INVALID_CHAR" }); });
  t.mock.method(globalThis, "fetch", caso.fetch);
  try {
    await assert.rejects(generarBorradorInforme({ cargo: "Cargo ficticio", familia: "Familia ficticia", secciones: ["Fortalezas"], apuntes: "Apuntes académicos ficticios", instrucciones: "" }),
      (e) => e.estado === 502 && e.origen === "transporte" && e.estadoProveedor === undefined && e.codigo === "ERR_INVALID_CHAR");
    assert.equal(caso.intentos, 1);
    assert.equal(caso.evidencia.codigoTransporte, "ERR_INVALID_CHAR");
    assert.ok(logs.some((log) => log.includes('"codigo":"ERR_INVALID_CHAR"')));
    assert.ok(!logs.join("").includes(privadoFicticio) && !logs.join("").includes("doble-sin-credencial"));
  } finally {
    for (const [k, v] of Object.entries(anteriores)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
