import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { crearTransporteUnico } from "../scripts/ia/transporte-unico.mjs";
import { validarAutorizacionGroq } from "../scripts/ia/prueba-groq-controlada.mjs";

const modelo = "openai/gpt-oss-20b";
const destino = "https://api.groq.com/openai/v1/chat/completions";
const opciones = (signal) => ({ method: "POST", signal, body: JSON.stringify({ model: modelo, messages: [], max_completion_tokens: 900 }) });

function escenario({ pendiente = false } = {}) {
  const evidenciaSimulada = {};
  let pedidos = 0, reservas = 0, cuerpo, destruida = false;
  const fetch = crearTransporteUnico({ proveedor: "groq", modelo, apiKey: "doble-sin-credencial", evidencia: evidenciaSimulada,
    limiteMs: 40_000, maxTokens: 2048, reservar: async () => { reservas++; },
    request: (url, config, callback) => {
      pedidos++;
      assert.equal(url, destino);
      assert.equal(config.headers.Authorization, "Bearer doble-sin-credencial");
      assert.equal(config.headers["x-goog-api-key"], undefined);
      assert.equal(config.rejectUnauthorized, true);
      assert.equal(config.agent, false);
      const req = Object.assign(new EventEmitter(), { destroy() { destruida = true; } });
      req.end = (bytes) => {
        cuerpo = JSON.parse(bytes);
        queueMicrotask(() => {
          if (pendiente) return;
          const socket = Object.assign(new EventEmitter(), { authorized: true });
          req.emit("socket", socket); socket.emit("secureConnect");
          req.emit("finish");
          const res = Object.assign(new EventEmitter(), { statusCode: 200, headers: {}, destroy() {} });
          callback(res);
          res.emit("data", Buffer.from(JSON.stringify({ model: modelo, choices: [] })));
          res.emit("end");
        });
      };
      return req;
    },
  });
  return { fetch, evidenciaSimulada, get pedidos() { return pedidos; }, get reservas() { return reservas; },
    get cuerpo() { return cuerpo; }, get destruida() { return destruida; } };
}

test("guardia Groq simulado: un POST, modelo exacto, tokens configurados y metadatos sin secretos", async () => {
  const caso = escenario({});
  assert.equal((await caso.fetch(destino, opciones())).status, 200);
  assert.equal(caso.cuerpo.max_completion_tokens, 2048);
  assert.equal(caso.evidenciaSimulada.modeloInformado, modelo);
  assert.equal(caso.evidenciaSimulada.tlsVerificado, true); // Socket falso, no acredita TLS real.
  assert.equal(caso.evidenciaSimulada.sha256Respuesta.length, 64);
  assert.doesNotMatch(JSON.stringify(caso.evidenciaSimulada), /doble-sin-credencial|Bearer/);
  await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
  assert.equal(caso.pedidos, 1);
  assert.equal(caso.reservas, 1);
});

test("el guardia de Groq rechaza Gemini, listados, otros modelos y métodos sin reservar", async () => {
  const caso = escenario({});
  for (const url of ["https://generativelanguage.googleapis.com/v1beta/models", "https://api.groq.com/openai/v1/models", destino + "?key=ficticia"]) {
    await assert.rejects(caso.fetch(url, opciones()));
  }
  await assert.rejects(caso.fetch(destino, { ...opciones(), method: "GET" }));
  await assert.rejects(caso.fetch(destino, { ...opciones(), body: JSON.stringify({ model: "no-autorizado" }) }));
  assert.equal(caso.pedidos, 0);
  assert.equal(caso.reservas, 0);
});

test("timeout futuro de Groq destruye el transporte a 40 segundos sin repetir", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const caso = escenario({ pendiente: true });
  const pendiente = caso.fetch(destino, opciones());
  const rechazo = assert.rejects(pendiente, (e) => e.name === "TimeoutError");
  await new Promise((resolve) => queueMicrotask(resolve));
  t.mock.timers.tick(40_000);
  await rechazo;
  assert.equal(caso.destruida, true);
  await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
});

test("configuración inválida del transportador se rechaza antes de crear solicitudes", () => {
  for (const cambio of [{ proveedor: "otro" }, { maxTokens: 999999 }, { limiteMs: 999999 }]) {
    assert.throws(() => crearTransporteUnico({ modelo, apiKey: "doble", reservar() {}, evidencia: {}, ...cambio }), /no admitida/);
  }
});

test("dry-run Groq no usa claves ni red; autorización Gemini no autoriza Groq", () => {
  const script = fileURLToPath(new URL("../scripts/ia/prueba-groq-controlada.mjs", import.meta.url));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/GROQ|GEMINI|EA3_/i.test(k)));
  env.EA3_AUTORIZO_UN_POST_FICTICIO = "SI";
  env.EA3_ROTACION_ACREDITADA = "SI";
  const dry = spawnSync(process.execPath, [script, "--dry-run"], { env, encoding: "utf8", timeout: 10000 });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /DRY-RUN GROQ SIN RED/);
  assert.throws(() => validarAutorizacionGroq(env), /Falta autorización específica/);
  assert.throws(() => validarAutorizacionGroq({ EA3_AUTORIZO_UN_POST_GROQ_FICTICIO: "SI" }), /Falta autorización específica/);
});
