// Pruebas de los reintentos ante 503 y del modelo de respaldo en servicioIa.js, con Gemini
// simulado: fetch se reemplaza por una cola de respuestas y nunca se sale a internet.
// Ejecutar con: npm test (desde backend/).
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { usarRegistro } from "../src/utils/registro.js";
import { generarBorradorInforme, esperasDeReintento, nivelDeRazonamiento, ErrorIa } from "../src/services/servicioIa.js";

const MENSAJE_ALTA_DEMANDA = /alta demanda/;
const fetchOriginal = globalThis.fetch;
let llamadas;
let avisos;

function respuestaExitosa(contenido = { secciones: [{ titulo: "Fortalezas", contenido: "Comunicación clara." }] }) {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(contenido) }] }, finishReason: "STOP" }] }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

const respuestaError = (status) => new Response(JSON.stringify({ error: { code: status } }), { status });

// Cada llamada a fetch consume la siguiente respuesta de la cola y queda registrada.
function simularGemini(...respuestas) {
  globalThis.fetch = async (url, opciones) => {
    llamadas.push({ url: String(url), clave: new Headers(opciones.headers).get("x-goog-api-key"), cuerpo: JSON.parse(opciones.body) });
    const siguiente = respuestas.shift();
    if (!siguiente) throw new Error("La prueba no esperaba otra llamada a Gemini");
    if (typeof siguiente === "function") return siguiente(opciones);
    return typeof siguiente === "number" ? respuestaError(siguiente) : siguiente;
  };
}

const modeloDe = (llamada) => llamada.url.match(/\/models\/([^:]+):generateContent$/)?.[1];
const generar = (opciones = {}) => generarBorradorInforme({ cargo: "Ejecutiva", familia: "Ventas", secciones: ["Fortalezas"], apuntes: "Apuntes", instrucciones: "", ...opciones });

describe("servicioIa: reintentos ante 503 y modelo de respaldo", () => {
  beforeEach(() => {
    llamadas = [];
    avisos = [];
    usarRegistro({ warn: (mensaje) => avisos.push(String(mensaje)) });
    process.env.GEMINI_API_KEY = "clave-de-prueba";
    process.env.IA_PROVEEDOR = "gemini";
    process.env.GEMINI_MODEL = "modelo-principal";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "0,0"; // 2 reintentos sin esperar
    delete process.env.GEMINI_MODEL_RESPALDO;
    delete process.env.GEMINI_NIVEL_RAZONAMIENTO;
  });

  afterEach(() => {
    globalThis.fetch = fetchOriginal;
    usarRegistro(null);
  });

  test("503 y luego éxito: reintenta y responde con el modelo principal", async () => {
    simularGemini(503, respuestaExitosa());

    const resultado = await generar();

    assert.equal(llamadas.length, 2);
    assert.equal(resultado.modelo, "modelo-principal");
    assert.equal(resultado.secciones[0].contenido, "Comunicación clara.");
  });

  test("503 tres veces y luego el modelo de respaldo", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(503, 503, 503, respuestaExitosa());

    const resultado = await generar();

    assert.deepEqual(llamadas.map(modeloDe), ["modelo-principal", "modelo-principal", "modelo-principal", "modelo-respaldo"]);
    assert.equal(resultado.modelo, "modelo-respaldo");
  });

  test("503 en todo (también el respaldo): mensaje amable de alta demanda", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(503, 503, 503, 503);

    await assert.rejects(generar(), (error) => error instanceof ErrorIa && error.estado === 503 && MENSAJE_ALTA_DEMANDA.test(error.message));
    assert.equal(llamadas.length, 4);
  });

  test("un 429 pasa directamente al respaldo", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(429, respuestaExitosa());

    assert.equal((await generar()).modelo, "modelo-respaldo");
    assert.deepEqual(llamadas.map(modeloDe), ["modelo-principal", "modelo-respaldo"]);
  });

  test("sin respaldo el 429 conserva el error de cuota", async () => {
    simularGemini(429);
    await assert.rejects(generar(), (error) => error.estado === 429 && /límite de uso/.test(error.message));
    assert.equal(llamadas.length, 1);
  });

  test("si el último reintento se agota después de dos 503, usa el respaldo", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(503, 503, () => { throw new DOMException("Tiempo agotado", "AbortError"); }, respuestaExitosa());
    assert.equal((await generar()).modelo, "modelo-respaldo");
    assert.deepEqual(llamadas.map(modeloDe), ["modelo-principal", "modelo-principal", "modelo-principal", "modelo-respaldo"]);
  });

  test("el timeout cubre el cuerpo de Gemini y deja tiempo para el respaldo", async (t) => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let empezarLectura;
    const lecturaIniciada = new Promise((resolve) => { empezarLectura = resolve; });
    simularGemini(({ signal }) => ({
      ok: true,
      json: () => new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        empezarLectura();
      }),
    }), respuestaExitosa());
    const resultado = generar();
    await lecturaIniciada;
    t.mock.timers.tick(60_000);
    assert.equal((await resultado).modelo, "modelo-respaldo");
  });

  test("un 504 seguido de un respaldo agotado devuelve un error controlado", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "999999";
    simularGemini(504, 504);
    await assert.rejects(generar(), (error) => error.estado === 504 && /Tus apuntes/.test(error.message));
    assert.deepEqual(llamadas.map(modeloDe), ["modelo-principal", "modelo-respaldo"]);
  });

  test("un timeout de conexión de Node también habilita el respaldo", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    simularGemini(() => {
      throw new TypeError("fetch failed", { cause: { code: "UND_ERR_CONNECT_TIMEOUT" } });
    }, respuestaExitosa());
    assert.equal((await generar()).modelo, "modelo-respaldo");
  });

  for (const [status, patron] of [
    [400, /error \(400\)/],
    [401, /autenticarse/],
    [403, /acceso/],
  ]) {
    test(`un ${status} NO se reintenta ni usa el respaldo`, async () => {
      process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
      simularGemini(status);

      await assert.rejects(generar(), (error) => patron.test(error.message));
      assert.equal(llamadas.length, 1);
    });
  }

  test("sin respaldo definido: 3 intentos al principal y mensaje de alta demanda", async () => {
    simularGemini(503, 503, 503);

    await assert.rejects(generar(), (error) => error.estado === 503 && MENSAJE_ALTA_DEMANDA.test(error.message));
    assert.deepEqual(llamadas.map(modeloDe), ["modelo-principal", "modelo-principal", "modelo-principal"]);
  });

  test("si el respaldo falla con 404 conserva la causa, sin presentarla como alta demanda", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(503, 503, 503, 404);

    await assert.rejects(generar(), (error) => error.estado === 502 && /no esta disponible/.test(error.message) && error.estadoProveedor === 404);
    assert.ok(avisos.some((a) => a.includes("aplicación 503/502; proveedor 503/404")));
  });

  test("un respaldo igual al principal no genera una llamada extra", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-principal";
    simularGemini(503, 503, 503);

    await assert.rejects(generar(), (error) => error.estado === 503);
    assert.equal(llamadas.length, 3);
  });

  test("con GEMINI_ESPERAS_REINTENTO_MS vacía no hay reintentos (pero sí respaldo si está definido)", async () => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(503, respuestaExitosa());

    const resultado = await generar();

    assert.deepEqual(llamadas.map(modeloDe), ["modelo-principal", "modelo-respaldo"]);
    assert.equal(resultado.modelo, "modelo-respaldo");
  });

  test("sin reintentos ni respaldo: un solo intento", async () => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    simularGemini(503);

    await assert.rejects(generar(), (error) => error.estado === 503);
    assert.equal(llamadas.length, 1);
  });

  test("respeta las esperas configuradas entre reintentos", async () => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "40,60";
    simularGemini(503, 503, respuestaExitosa());

    const inicio = Date.now();
    await generar();

    assert.ok(Date.now() - inicio >= 95, `esperó ${Date.now() - inicio} ms`);
    assert.equal(llamadas.length, 3);
  });

  test("sin clave configurada responde 503 sin llamar a Gemini ni reintentar", async () => {
    process.env.GEMINI_API_KEY = "";
    simularGemini();

    await assert.rejects(generar(), (error) => error.estado === 503 && /no esta configurado/.test(error.message));
    assert.equal(llamadas.length, 0);
  });

  test("sin GEMINI_MODEL usa gemini-3.8-flash por defecto", async () => {
    delete process.env.GEMINI_MODEL;
    simularGemini(respuestaExitosa());

    const resultado = await generar();

    assert.equal(modeloDe(llamadas[0]), "gemini-3.8-flash");
    assert.equal(resultado.modelo, "gemini-3.8-flash");
  });

  test("la clave va solo en el header x-goog-api-key, nunca en la URL", async () => {
    simularGemini(respuestaExitosa());

    await generar();

    assert.equal(llamadas[0].clave, "clave-de-prueba");
    assert.ok(!llamadas[0].url.includes("clave-de-prueba") && !/[?&]key=/.test(llamadas[0].url));
  });

  test("404 usa sólo el respaldo configurado, sin reintentar el modelo inexistente", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(404, respuestaExitosa());
    assert.equal((await generar()).modelo, "modelo-respaldo");
    assert.equal(llamadas.length, 2);
  });

  test("404 sin respaldo conserva el error del modelo", async () => {
    simularGemini(404);
    await assert.rejects(generar(), (e) => e.estadoProveedor === 404 && e.estado === 502);
    assert.equal(llamadas.length, 1);
  });

  test("429 con Retry-After detiene llamadas, incluso al respaldo", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(new Response("", { status: 429, headers: { "Retry-After": "60" } }));
    await assert.rejects(generar(), (e) => e.estado === 429 && e.esperarCuota);
    assert.equal(llamadas.length, 1);
  });

  test("500 transitorio permite un reintento controlado", async () => {
    simularGemini(500, respuestaExitosa());
    assert.equal((await generar()).modelo, "modelo-principal");
    assert.equal(llamadas.length, 2);
  });

  for (const [nombre, respuesta, patron] of [
    ["respuesta vacía", Response.json({ candidates: [] }), /vacia/],
    ["JSON generado inválido", Response.json({ candidates: [{ content: { parts: [{ text: "{invalido" }] } }] }), /formato inesperado/],
    ["JSON HTTP inválido", new Response("{invalido"), /formato inesperado/],
    ["filtro de seguridad", Response.json({ promptFeedback: { blockReason: "SAFETY" } }), /filtros/],
    ["respuesta truncada", Response.json({ candidates: [{ finishReason: "MAX_TOKENS" }] }), /no completó/],
    ["sección con objeto como contenido", respuestaExitosa({ secciones: [{ titulo: "Fortalezas", contenido: {} }] }), /formato inesperado/],
    ["secciones duplicadas", respuestaExitosa({ secciones: [{ titulo: "Fortalezas", contenido: "a" }, { titulo: "Fortalezas", contenido: "b" }] }), /formato inesperado/],
  ]) {
    test(`${nombre}: error controlado sin reintentos`, async () => {
      simularGemini(respuesta);
      await assert.rejects(generar(), (e) => e.estado === 502 && patron.test(e.message));
      assert.equal(llamadas.length, 1);
    });
  }

  test("omite partes thought y une las partes de texto", async () => {
    simularGemini(Response.json({ candidates: [{ content: { parts: [
      { thought: true, text: "razonamiento que no es JSON" },
      { text: '{"secciones":[' }, { text: '{"titulo":"Fortalezas","contenido":"Texto ficticio"}]}' },
    ] } }] }));
    assert.equal((await generar()).secciones[0].contenido, "Texto ficticio");
  });

  for (const codigo of ["ENOTFOUND", "EAI_AGAIN", "ECONNRESET", "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"]) {
    test(`${codigo}: diagnóstico sin detalles ni reintentos de credenciales/red`, async () => {
      simularGemini(() => { throw new TypeError("clave-de-prueba y datos privados", { cause: { code: codigo } }); });
      await assert.rejects(generar(), (e) => e.codigo === codigo && e.origen === "transporte" && !e.message.includes("clave-de-prueba"));
      assert.equal(llamadas.length, 1);
    });
  }

  test("cancelación previa no despacha ni usa respaldo", async () => {
    simularGemini();
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(generar({ signal: controller.signal }), (e) => e.estado === 499);
    assert.equal(llamadas.length, 0);
  });

  test("cancelación durante fetch aborta el transporte y nunca reintenta", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    const controller = new AbortController();
    simularGemini(({ signal }) => new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      controller.abort();
    }));
    await assert.rejects(generar({ signal: controller.signal }), (e) => e.estado === 499 && e.origen === "cancelacion_local");
    assert.equal(llamadas.length, 1);
  });

  test("cancelación durante backoff limpia la espera y detiene reintentos", async () => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "5000";
    const controller = new AbortController();
    usarRegistro({ warn: (mensaje) => { avisos.push(String(mensaje)); if (mensaje.includes("reintento")) controller.abort(); } });
    simularGemini(503);
    await assert.rejects(generar({ signal: controller.signal }), (e) => e.estado === 499);
    assert.equal(llamadas.length, 1);
  });

  test("timeout local sin respaldo termina a 90 s y cancela la lectura", async (t) => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let iniciar;
    const listo = new Promise((resolve) => { iniciar = resolve; });
    simularGemini(({ signal }) => new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      iniciar();
    }));
    const resultado = generar();
    const rechazo = assert.rejects(resultado, (e) => e.estado === 504 && e.origen === "timeout_local" && e.estadoProveedor === undefined);
    await listo;
    t.mock.timers.tick(90_000);
    await rechazo;
    assert.equal(llamadas.length, 1);
  });

  test("identificador de modelo inválido no despacha ni se registra", async () => {
    process.env.GEMINI_MODEL = "modelo?key=secreto";
    simularGemini();
    await assert.rejects(generar(), (e) => e.estado === 503 && !e.message.includes("secreto"));
    assert.equal(llamadas.length, 0);
  });

  test("modelos 3.8 y 3.6 omiten temperature; minimal se ajusta sólo para 3.8", async () => {
    process.env.GEMINI_MODEL = "gemini-3.8-flash";
    process.env.GEMINI_MODEL_RESPALDO = "gemini-3.6-flash";
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "minimal";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    simularGemini(503, respuestaExitosa());
    await generar();
    assert.ok(llamadas.every((l) => !("temperature" in l.cuerpo.generationConfig)));
    assert.deepEqual(llamadas.map((l) => l.cuerpo.generationConfig.thinkingConfig.thinkingLevel), ["low", "minimal"]);
  });

  test("respaldo Gemini 2 no recibe thinkingLevel de Gemini 3", async () => {
    process.env.GEMINI_MODEL_RESPALDO = "gemini-2.5-flash-lite";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    simularGemini(503, respuestaExitosa());
    await generar();
    assert.equal("thinkingConfig" in llamadas[1].cuerpo.generationConfig, false);
  });
});

describe("esperasDeReintento", () => {
  afterEach(() => delete process.env.GEMINI_ESPERAS_REINTENTO_MS);

  test("por defecto: 2 s y luego 5 s", () => {
    delete process.env.GEMINI_ESPERAS_REINTENTO_MS;
    assert.deepEqual(esperasDeReintento(), [2000, 5000]);
  });

  test("se pueden acortar o desactivar", () => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "0, 0";
    assert.deepEqual(esperasDeReintento(), [0, 0]);
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
    assert.deepEqual(esperasDeReintento(), []);
  });

  test("ignora valores no válidos", () => {
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "100,abc,-5,200,300";
    assert.deepEqual(esperasDeReintento(), [100, 200]);
  });
});

describe("servicioIa: nivel de razonamiento (thinkingConfig)", () => {
  const thinkingDe = (llamada) => llamada.cuerpo.generationConfig.thinkingConfig;

  beforeEach(() => {
    llamadas = [];
    avisos = [];
    usarRegistro({ warn: (mensaje) => avisos.push(String(mensaje)) });
    process.env.GEMINI_API_KEY = "clave-de-prueba";
    process.env.IA_PROVEEDOR = "gemini";
    process.env.GEMINI_MODEL = "modelo-principal";
    process.env.GEMINI_ESPERAS_REINTENTO_MS = "0,0";
    delete process.env.GEMINI_MODEL_RESPALDO;
    delete process.env.GEMINI_NIVEL_RAZONAMIENTO;
  });

  afterEach(() => {
    globalThis.fetch = fetchOriginal;
    usarRegistro(null);
    delete process.env.GEMINI_NIVEL_RAZONAMIENTO;
  });

  test("definido: viaja en generationConfig.thinkingConfig.thinkingLevel", async () => {
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "medium";
    simularGemini(respuestaExitosa());

    await generar();

    assert.deepEqual(thinkingDe(llamadas[0]), { thinkingLevel: "medium" });
  });

  test('sin definir: se envía "low" (el más bajo que acepta gemini-3.8-flash)', async () => {
    simularGemini(respuestaExitosa());

    await generar();

    assert.deepEqual(thinkingDe(llamadas[0]), { thinkingLevel: "low" });
  });

  test("vacía: no se envía thinkingConfig", async () => {
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "";
    simularGemini(respuestaExitosa());

    await generar();

    assert.equal("thinkingConfig" in llamadas[0].cuerpo.generationConfig, false);
    // El resto de generationConfig sigue igual
    assert.equal(llamadas[0].cuerpo.generationConfig.responseMimeType, "application/json");
  });

  test("también viaja en los reintentos y en el modelo de respaldo", async () => {
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "low";
    process.env.GEMINI_MODEL_RESPALDO = "modelo-respaldo";
    simularGemini(503, 503, 503, respuestaExitosa());

    await generar();

    assert.equal(llamadas.length, 4);
    assert.ok(llamadas.every((l) => l.cuerpo.generationConfig.thinkingConfig?.thinkingLevel === "low"));
  });

  test("valor no válido: no se envía y queda un aviso en el log", async () => {
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "maximo";
    simularGemini(respuestaExitosa());

    await generar();

    assert.equal("thinkingConfig" in llamadas[0].cuerpo.generationConfig, false);
    assert.ok(avisos.some((a) => a.includes("GEMINI_NIVEL_RAZONAMIENTO")));
  });

  test("nivelDeRazonamiento normaliza mayúsculas y espacios", () => {
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "  HIGH ";
    assert.equal(nivelDeRazonamiento(), "high");
    process.env.GEMINI_NIVEL_RAZONAMIENTO = "minimal";
    assert.equal(nivelDeRazonamiento(), "minimal");
  });
});
