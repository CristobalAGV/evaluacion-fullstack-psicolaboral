// Sólo loopback y datos ficticios. No inicia modos reales ni usa cuentas externas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { usarRegistro } from "../src/utils/registro.js";
import http, { validateHeaderValue } from "node:http";
import { gzipSync, deflateSync, brotliCompressSync } from "node:zlib";
import { crearTransporteUnico } from "../scripts/ia/transporte-unico.mjs";
import { generarBorradorInforme } from "../src/services/servicioIa.js";
import { casoFicticio } from "../scripts/ia/prueba-gemini-controlada.mjs";

const modelo = "openai/gpt-oss-20b";
const destino = "https://api.groq.com/openai/v1/chat/completions";
const ficticia = "doble-local-sin-credencial";
const payload = { model: modelo, messages: [{ role: "system", content: "Sólo datos ficticios" }, { role: "user", content: "Práctica académica: comunicación, API y pruebas." }], max_completion_tokens: 900 };
const bytes = Buffer.from(JSON.stringify({ model: modelo, choices: [{ finish_reason: "stop", message: { content: "{}" } }] }));
const opciones = () => ({ method: "POST", body: JSON.stringify(payload) });

async function conServidor(handler, ejecutar) {
  const fallos = [];
  const server = http.createServer((req, res) => {
    Promise.resolve().then(() => handler(req, res)).catch((error) => {
      if (req.aborted) return; // Puede ocurrir en cancelación/421 del cliente ficticio.
      fallos.push(error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await ejecutar(`http://127.0.0.1:${server.address().port}`);
    assert.equal(fallos.length, 0, fallos[0]?.message);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

function transporte(base, path = "/", extra = {}) {
  const evidencia = { tipo: "loopback_sin_proveedor" };
  let reservas = 0, envios = 0;
  const fetch = crearTransporteUnico({ proveedor: "groq", modelo, apiKey: ficticia, maxTokens: 900, limiteMs: 40000, evidencia,
    reservar: async () => { reservas++; },
    request: (url, config, callback) => {
      assert.equal(url, destino);
      assert.equal(config.rejectUnauthorized, true);
      assert.equal(config.agent, false);
      envios++;
      return http.request(base + path, config, callback);
    }, ...extra });
  return { fetch, evidencia, get reservas() { return reservas; }, get envios() { return envios; } };
}

test("solicitud completa: POST único, Authorization ficticia, Content-Type y JSON UTF-8 correctos", async () => {
  let recibidas = 0;
  await conServidor(async (req, res) => {
    recibidas++;
    assert.equal(req.method, "POST");
    assert.equal(req.headers.authorization, `Bearer ${ficticia}`);
    assert.equal(req.headers["content-type"], "application/json");
    assert.equal(req.headers["accept-encoding"], "identity");
    const chunks = []; for await (const c of req) chunks.push(c);
    const recibido = Buffer.concat(chunks);
    assert.equal(Number(req.headers["content-length"]), recibido.length);
    assert.deepEqual(JSON.parse(recibido.toString("utf8")), payload);
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(bytes);
  }, async (base) => {
    const caso = transporte(base);
    assert.equal((await (await caso.fetch(destino, opciones())).json()).model, modelo);
    await assert.rejects(caso.fetch(destino, opciones()), /consumida/);
    assert.equal(recibidas, 1);
    assert.equal(caso.reservas, 1);
    assert.equal(caso.envios, 1);
    // El puente de pruebas es HTTP: no se inventa observación TLS.
    assert.equal(caso.evidencia.tlsVerificado, undefined);
  });
});

for (const [encoding, comprimir] of [["gzip", gzipSync], ["deflate", deflateSync], ["br", brotliCompressSync]]) {
  test(`${encoding}: JSON decodificado y tamaños de cable/contenido distintos`, async () => {
    await conServidor(async (req, res) => {
      for await (const c of req) void c;
      res.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": encoding }); res.end(comprimir(bytes));
    }, async (base) => {
      const caso = transporte(base);
      assert.equal((await (await caso.fetch(destino, opciones())).json()).model, modelo);
      assert.equal(caso.evidencia.codificacionRespuesta, encoding);
      assert.equal(caso.evidencia.bytesRespuesta, bytes.length);
      assert.equal(caso.evidencia.bytesTransportados, comprimir(bytes).length);
      assert.equal(caso.envios, 1);
    });
  });
  test(`${encoding}: un cuerpo descomprimido mayor de 256 KiB se rechaza sin reintentar`, async () => {
    await conServidor(async (req, res) => {
      for await (const c of req) void c;
      res.writeHead(200, { "Content-Encoding": encoding }); res.end(comprimir(Buffer.alloc(256 * 1024 + 1, "x")));
    }, async (base) => {
      const caso = transporte(base);
      await assert.rejects(caso.fetch(destino, opciones()), (error) => error.code === "ERR_BUFFER_TOO_LARGE");
      assert.equal(caso.evidencia.errorTransporte.categoria, "limite_respuesta");
      assert.equal(caso.evidencia.bytesRespuesta, undefined);
      assert.equal(caso.envios, 1);
    });
  });
}

test("gzip corrupto y codificación no admitida producen error controlado de lectura", async () => {
  for (const encoding of ["gzip", "no-admitida"]) {
    await conServidor(async (req, res) => {
      for await (const c of req) void c;
      res.writeHead(200, { "Content-Encoding": encoding }); res.end("Contenido ficticio");
    }, async (base) => {
      const caso = transporte(base);
      await assert.rejects(caso.fetch(destino, opciones()), (error) => error.code === (encoding === "gzip" ? "Z_DATA_ERROR" : "ERR_HTTP_UNSUPPORTED_CONTENT_ENCODING"));
      assert.equal(caso.evidencia.errorTransporte.etapa, "leer_respuesta");
      assert.equal(caso.evidencia.estadoProveedor, 200);
      assert.equal(caso.envios, 1);
    });
  }
});

test("límite de 256 KiB de cable y respuestas sin cuerpo se gestionan sin excepciones sueltas", async () => {
  await conServidor(async (req, res) => {
    for await (const c of req) void c;
    if (req.url === "/sin-cuerpo") { res.writeHead(204); res.end(); }
    else { res.writeHead(200); res.end(Buffer.alloc(256 * 1024 + 1, "x")); }
  }, async (base) => {
    const grande = transporte(base);
    await assert.rejects(grande.fetch(destino, opciones()), (error) => error.code === "ERR_BUFFER_TOO_LARGE");
    const vacia = transporte(base, "/sin-cuerpo");
    const respuesta = await vacia.fetch(destino, opciones());
    assert.equal(respuesta.status, 204);
    assert.equal(await respuesta.text(), "");
  });
});

test("validación de cabecera ficticia falla antes de reservar o crear una solicitud", async () => {
  let reservas = 0, envios = 0;
  const evidencia = {};
  const caso = crearTransporteUnico({ proveedor: "groq", modelo, apiKey: "ficticia\nsalto", evidencia,
    reservar: async () => { reservas++; }, request: () => { envios++; throw new Error("No debe ejecutarse"); } });
  await assert.rejects(caso(destino, opciones()), (error) => error.code === "ERR_INVALID_CHAR");
  assert.equal(evidencia.errorTransporte.etapa, "validar_cabeceras");
  assert.equal(reservas, 0); assert.equal(envios, 0);
  assert.ok(!JSON.stringify(evidencia).includes("ficticia"));
  assert.doesNotThrow(() => validateHeaderValue("Authorization", `Bearer ${ficticia}`));
});

test("Groq no admite plazos superiores a 40 segundos", () => {
  assert.throws(() => crearTransporteUnico({ proveedor: "groq", modelo, apiKey: ficticia, reservar() {}, evidencia: {}, limiteMs: 40001 }), /no admitida/);
});

test("421: fetch nativo repite el POST en este Node; el transporte conserva un solo envío", async () => {
  const recibidas = { nativo: 0, controlado: 0 };
  await conServidor(async (req, res) => {
    const ruta = req.url.slice(1); recibidas[ruta]++;
    for await (const c of req) void c;
    res.writeHead(recibidas[ruta] === 1 ? 421 : 200, { "Content-Type": "application/json" }); res.end(bytes);
  }, async (base) => {
    try {
      const r = await fetch(base + "/nativo", { method: "POST", redirect: "error", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ficticia}` }, body: JSON.stringify(payload) });
      await r.arrayBuffer();
    } catch (error) {
      assert.equal(error.cause?.code, "UND_ERR_REQ_CONTENT_LENGTH_MISMATCH");
    }
    const caso = transporte(base, "/controlado");
    assert.equal((await caso.fetch(destino, opciones())).status, 421);
    assert.equal(recibidas.nativo, 2);
    assert.equal(recibidas.controlado, 1);
    assert.equal(caso.envios, 1);
  });
});

test("cancelación después de cabeceras cancela cuerpo incompleto del servidor loopback", async () => {
  let recibir;
  const cabeceras = new Promise((resolve) => { recibir = resolve; });
  await conServidor(async (req, res) => {
    for await (const c of req) void c;
    res.writeHead(200); res.flushHeaders(); recibir(); // Sin terminar el cuerpo.
  }, async (base) => {
    const control = new AbortController();
    const caso = transporte(base);
    const pendiente = caso.fetch(destino, { ...opciones(), signal: control.signal });
    const rechazo = assert.rejects(pendiente, (error) => error.name === "AbortError");
    await cabeceras; control.abort(); await rechazo;
    assert.equal(caso.envios, 1);
    assert.equal(caso.evidencia.codigoTransporte, "AbortError");
  });
});

test("la solicitud en loopback usa el mismo adaptador y negocio de AquaChile", async (t) => {
  const variables = ["IA_PROVEEDOR", "GROQ_API_KEY", "GROQ_MODEL", "GROQ_MAX_COMPLETION_TOKENS", "GROQ_ESPERAS_REINTENTO_MS"];
  const antes = Object.fromEntries(variables.map((k) => [k, process.env[k]]));
  usarRegistro({});
  t.after(() => usarRegistro(null));
  Object.assign(process.env, { IA_PROVEEDOR: "groq", GROQ_API_KEY: ficticia, GROQ_MODEL: modelo, GROQ_MAX_COMPLETION_TOKENS: "900", GROQ_ESPERAS_REINTENTO_MS: "" });
  try {
    await conServidor(async (req, res) => {
      const chunks = []; for await (const c of req) chunks.push(c);
      const cuerpo = JSON.parse(Buffer.concat(chunks));
      assert.equal(req.headers.authorization, `Bearer ${ficticia}`);
      assert.deepEqual(cuerpo.messages.map((m) => m.role), ["system", "user"]);
      assert.equal(cuerpo.model, modelo);
      assert.equal(cuerpo.max_completion_tokens, 900);
      const titulos = cuerpo.response_format.json_schema.schema.properties.secciones.items.properties.titulo.enum;
      const contenido = { secciones: titulos.map((titulo) => ({ titulo, contenido: "Evidencia ficticia para revisión humana" })) };
      const body = Buffer.from(JSON.stringify({ model: modelo, choices: [{ finish_reason: "stop", message: { content: JSON.stringify(contenido) } }] }));
      res.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": "gzip" }); res.end(gzipSync(body));
    }, async (base) => {
      const caso = transporte(base);
      t.mock.method(globalThis, "fetch", caso.fetch);
      const resultado = await generarBorradorInforme(casoFicticio);
      assert.equal(resultado.modelo, modelo);
      assert.equal(resultado.secciones.length, 3);
      assert.equal(caso.envios, 1);
      assert.equal(caso.reservas, 1);
      assert.ok(!Object.hasOwn(resultado, "resultado") && !Object.hasOwn(resultado, "estado"));
    });
  } finally {
    for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
