import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { usarRegistro } from "../src/utils/registro.js";
import { generarBorradorInforme, generarEvaluacionCandidato, sugerirPreguntasEntrevista, ErrorIa } from "../src/services/servicioIa.js";
import { generarContenidoIa } from "../src/services/proveedores/index.js";
import { esquemaEstricto, esperasGroq, maxTokensGroq, URL_GROQ, MODELO_GROQ, LIMITE_INTENTO_GROQ_MS } from "../src/services/proveedores/groq.js";

const fetchOriginal = globalThis.fetch;
const variables = ["IA_PROVEEDOR", "GROQ_API_KEY", "GROQ_MODEL", "GROQ_MAX_COMPLETION_TOKENS", "GROQ_ESPERAS_REINTENTO_MS", "GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_ESPERAS_REINTENTO_MS", "GEMINI_MODEL_RESPALDO"];
let entorno, llamadas, registros;
const borrador = { secciones: [{ titulo: "Fortalezas", contenido: "En el caso ficticio se explicó una API sencilla." }] };
const esquema = { type: "object", properties: { preguntas: { type: "array", items: { type: "string" } } }, required: ["preguntas"] };
const envoltura = (contenido = borrador, extra = {}) => Response.json({ model: MODELO_GROQ,
  choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(contenido) } }], ...extra });
const generar = (extra = {}) => generarBorradorInforme({ cargo: "Cargo ficticio", familia: "Familia ficticia", secciones: ["Fortalezas"], apuntes: "Caso ficticio sin personas reales", instrucciones: "Breve", ...extra });

function simular(...cola) {
  globalThis.fetch = async (url, opciones) => {
    llamadas.push({ url: String(url), opciones, cuerpo: JSON.parse(opciones.body) });
    assert.equal(url, URL_GROQ, "Groq nunca llama a Gemini");
    assert.equal(opciones.redirect, "error");
    const siguiente = cola.shift();
    assert.notEqual(siguiente, undefined, "No se autorizó otro intento en el doble");
    if (typeof siguiente === "function") return siguiente(opciones);
    return typeof siguiente === "number" ? new Response("cuerpo externo no debe filtrarse", { status: siguiente }) : siguiente;
  };
}

beforeEach((t) => {
  entorno = Object.fromEntries(variables.map((k) => [k, process.env[k]]));
  for (const k of variables) delete process.env[k];
  Object.assign(process.env, { IA_PROVEEDOR: "groq", GROQ_API_KEY: "doble-local-sin-credencial", GROQ_ESPERAS_REINTENTO_MS: "0,0",
    GEMINI_API_KEY: "doble-gemini-no-utilizar" });
  llamadas = []; registros = [];
  usarRegistro({ info: (dato) => registros.push(String(dato)) });
  simular(); // Falla antes de cualquier red si una prueba olvida su respuesta falsa.
});
afterEach(() => {
  usarRegistro(null);
  globalThis.fetch = fetchOriginal;
  for (const [k, v] of Object.entries(entorno)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

test("Groq seleccionado adapta system/user, JSON Schema estricto y respuesta existente", async () => {
  simular(envoltura());
  assert.deepEqual(await generar(), { ...borrador, modelo: MODELO_GROQ });
  const { cuerpo, opciones, url } = llamadas[0];
  assert.equal(cuerpo.model, MODELO_GROQ);
  assert.deepEqual(cuerpo.messages.map((m) => m.role), ["system", "user"]);
  assert.match(cuerpo.messages[0].content, /No declares al candidato apto o no apto/);
  assert.equal(cuerpo.response_format.type, "json_schema");
  assert.equal(cuerpo.response_format.json_schema.strict, true);
  assert.equal(cuerpo.response_format.json_schema.schema.additionalProperties, false);
  assert.equal(cuerpo.response_format.json_schema.schema.properties.secciones.items.additionalProperties, false);
  assert.equal(cuerpo.reasoning_effort, "low");
  assert.equal(cuerpo.max_completion_tokens, 4096);
  assert.equal(cuerpo.stream, false);
  assert.ok(!("generationConfig" in cuerpo) && !("max_tokens" in cuerpo) && !("tools" in cuerpo));
  assert.equal(new Headers(opciones.headers).get("authorization"), "Bearer doble-local-sin-credencial");
  assert.ok(!url.includes("doble-local-sin-credencial") && !opciones.body.includes("doble-local-sin-credencial"));
  assert.doesNotMatch(registros.join(""), /doble-local-sin-credencial|Caso ficticio|cuerpo externo/);
});

test("Gemini seleccionado conserva su transporte y nunca utiliza Groq", async () => {
  process.env.IA_PROVEEDOR = "gemini";
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
  globalThis.fetch = async (url) => {
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com/);
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(borrador) }] } }] });
  };
  assert.equal((await generar()).modelo, "gemini-3.8-flash");
});

test("sin selector conserva Gemini; selector inválido falla sin red ni fallback", async () => {
  delete process.env.IA_PROVEEDOR;
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(generar(), (e) => e.estado === 503 && /GEMINI_API_KEY/.test(e.message));
  process.env.IA_PROVEEDOR = "otro-doble";
  await assert.rejects(generar(), (e) => e.estado === 503 && /IA_PROVEEDOR/.test(e.message) && !e.message.includes("otro-doble"));
  assert.equal(llamadas.length, 0);
});

for (const valor of [undefined, "", "   ", "tu_clave_de_groq_aqui", "pega_aqui", "clave_ficticia_no_utilizar"]) {
  test(`clave ausente o placeholder (${valor === undefined ? "ausente" : JSON.stringify(valor)}): 503 sin transporte`, async () => {
    if (valor === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = valor;
    await assert.rejects(generar(), (e) => e instanceof ErrorIa && e.estado === 503);
    assert.equal(llamadas.length, 0);
  });
}

test("preguntas Groq se filtran y normalizan con las reglas de negocio compartidas", async () => {
  simular(envoltura({ preguntas: [" ¿Cómo organizarías un turno ficticio? ", "¿Cómo organizarías un turno ficticio?", "¿Cuál es tu religión?"] }));
  const resultado = await sugerirPreguntasEntrevista({ cargo: "Cargo ficticio", familia: "Operaciones" });
  assert.deepEqual(resultado, { preguntas: ["¿Cómo organizarías un turno ficticio?"], modelo: MODELO_GROQ, preguntasVerificacion: [] });
});

test("análisis de apoyo Groq conserva normalización, límites y falta de evidencia", async () => {
  simular(envoltura({ puntaje_global: 60, competencias: [
    { nombre: "Comunicación", puntaje: 0, justificacion: "Sin evidencia suficiente" },
  ], fortalezas: ["Ejercicio ficticio"], areas_de_mejora: ["Verificar práctica"], recomendaciones: ["Profundizar evidencia"], resumen: "Resumen ficticio" }));
  const { evaluacion, modelo } = await generarEvaluacionCandidato({ cargo: "Cargo ficticio", familia: "Familia", competencias: ["Comunicación"], textoCv: "CV ficticio", textoInforme: "Entrevista ficticia", apuntes: "" });
  assert.equal(modelo, MODELO_GROQ);
  assert.equal(evaluacion.puntajeGlobal, 60);
  assert.equal(evaluacion.competencias[0].puntaje, null);
  assert.deepEqual(evaluacion.areasDeMejora, ["Verificar práctica"]);
  assert.ok(!("resultado" in evaluacion) && !("estado" in evaluacion));
  assert.match(llamadas[0].cuerpo.messages[0].content, /decision final es siempre del profesional/);
});

for (const [nombre, respuesta] of [
  ["JSON HTTP incorrecto", new Response("{incorrecto")],
  ["JSON generado incorrecto", envoltura(undefined, { choices: [{ finish_reason: "stop", message: { content: "{incorrecto" } }] })],
  ["respuesta vacía", envoltura(undefined, { choices: [{ finish_reason: "stop", message: { content: " " } }] })],
  ["sin choices", Response.json({ choices: [] })],
  ["respuesta truncada", envoltura(undefined, { choices: [{ finish_reason: "length", message: { content: "{}" } }] })],
  ["rechazo de seguridad", envoltura(undefined, { choices: [{ finish_reason: "stop", message: { refusal: "detalle externo", content: "{}" } }] })],
  ["sección con tipo incorrecto", envoltura({ secciones: [{ titulo: "Fortalezas", contenido: 8 }] })],
  ["objeto incompleto", envoltura({})],
  ["campo de decisión no solicitado", envoltura({ ...borrador, resultado: "Contratar" })],
  ["título no solicitado", envoltura({ secciones: [{ titulo: "Otro", contenido: "Texto" }] })],
]) {
  test(`${nombre}: error controlado, sin reintento ni resultado ficticio`, async () => {
    simular(respuesta);
    await assert.rejects(generar(), (e) => e.estado === 502 && !e.message.includes("detalle externo"));
    assert.equal(llamadas.length, 1);
  });
}

for (const [status, estado] of [[400, 502], [401, 502], [403, 502], [404, 502], [429, 429], [501, 502]]) {
  test(`HTTP ${status}: estado público ${estado}, sin reintento ni cruce a Gemini`, async () => {
    simular(status);
    await assert.rejects(generar(), (e) => e.estado === estado && e.estadoProveedor === status && e.origen === "proveedor" && !e.message.includes("cuerpo externo"));
    assert.equal(llamadas.length, 1);
  });
}

test("429 con Retry-After no dispara una petición adicional", async () => {
  simular(new Response("", { status: 429, headers: { "Retry-After": "60" } }));
  await assert.rejects(generar(), (e) => e.estado === 429);
  assert.equal(llamadas.length, 1);
});

for (const status of [408, 500, 502, 503, 504]) {
  test(`HTTP ${status} transitorio permite un reintento y responde normalizado`, async () => {
    simular(status, envoltura());
    assert.equal((await generar()).modelo, MODELO_GROQ);
    assert.equal(llamadas.length, 2);
  });
}

test("503 persistente termina después de tres intentos como máximo", async () => {
  simular(503, 503, 503);
  await assert.rejects(generar(), (e) => e.estado === 503);
  assert.equal(llamadas.length, 3);
});

test("variable de reintentos vacía garantiza un solo intento, incluso con Gemini configurado", async () => {
  process.env.GROQ_ESPERAS_REINTENTO_MS = "";
  simular(503);
  await assert.rejects(generar(), (e) => e.estado === 503);
  assert.equal(llamadas.length, 1);
});

for (const codigo of ["ENOTFOUND", "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "ECONNREFUSED"]) {
  test(`${codigo}: error seguro, sin reintento de acceso/certificado`, async () => {
    simular(() => { throw new TypeError("doble-local-sin-credencial", { cause: { code: codigo } }); });
    await assert.rejects(generar(), (e) => e.estado === 502 && e.codigo === codigo && !e.message.includes("doble-local-sin-credencial"));
    assert.equal(llamadas.length, 1);
  });
}

test("ECONNRESET transitorio se reintenta de forma limitada", async () => {
  simular(() => { throw new TypeError("detalle privado ficticio", { cause: { code: "ECONNRESET" } }); }, envoltura());
  assert.equal((await generar()).modelo, MODELO_GROQ);
  assert.equal(llamadas.length, 2);
});

test("timeout local cubre lectura del cuerpo y aborta a 45 s sin reintentos configurados", async (t) => {
  process.env.GROQ_ESPERAS_REINTENTO_MS = "";
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let iniciar;
  const listo = new Promise((resolve) => { iniciar = resolve; });
  simular(({ signal }) => ({ ok: true, status: 200, json: () => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true }); iniciar();
  }) }));
  const resultado = generar();
  const rechazo = assert.rejects(resultado, (e) => e.estado === 504 && e.origen === "timeout_local" && e.estadoProveedor === 200);
  await listo;
  t.mock.timers.tick(LIMITE_INTENTO_GROQ_MS);
  await rechazo;
  assert.equal(llamadas.length, 1);
});

test("cancelación previa no despacha", async () => {
  await assert.rejects(generar({ signal: AbortSignal.abort() }), (e) => e.estado === 499);
  assert.equal(llamadas.length, 0);
});

test("cancelación durante fetch propaga abort y no reintenta", async () => {
  const control = new AbortController();
  simular(({ signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true }); control.abort();
  }));
  await assert.rejects(generar({ signal: control.signal }), (e) => e.estado === 499 && e.origen === "cancelacion_local");
  assert.equal(llamadas.length, 1);
});

test("cancelación durante espera detiene el reintento", async () => {
  process.env.GROQ_ESPERAS_REINTENTO_MS = "50";
  const control = new AbortController();
  simular(503);
  const pendiente = generar({ signal: control.signal });
  const rechazo = assert.rejects(pendiente, (e) => e.estado === 499);
  setTimeout(() => control.abort(), 10);
  await rechazo;
  assert.equal(llamadas.length, 1);
});

test("configuración de modelo incompatible y tokens inválidos falla antes de red", async () => {
  process.env.GROQ_MODEL = "modelo-no-verificado";
  await assert.rejects(generar(), (e) => e.estado === 503);
  delete process.env.GROQ_MODEL;
  process.env.GROQ_MAX_COMPLETION_TOKENS = "999999";
  await assert.rejects(generar(), (e) => e.estado === 503);
  assert.equal(llamadas.length, 0);
});

test("modelo alternativo Groq compatible y tokens configurados permanecen en Groq", async () => {
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  process.env.GROQ_MAX_COMPLETION_TOKENS = "2048";
  simular(envoltura(borrador, { model: "openai/gpt-oss-120b" }));
  assert.equal((await generar()).modelo, "openai/gpt-oss-120b");
  assert.equal(llamadas[0].cuerpo.max_completion_tokens, 2048);
});

test("modelo remoto ajeno a catálogo no entra en diagnósticos ni contratos", async () => {
  simular(envoltura(borrador, { model: "doble-local-sin-credencial" }));
  assert.equal((await generar()).modelo, MODELO_GROQ);
  assert.doesNotMatch(registros.join(""), /doble-local-sin-credencial/);
});

test("esquema estricto no muta el original y soporta enum vacío normalizado", () => {
  const original = { type: "array", items: { type: "object", properties: { titulo: { type: "string", enum: [] } }, required: ["titulo"] } };
  const estricto = esquemaEstricto(original);
  assert.equal(original.items.additionalProperties, undefined);
  assert.deepEqual(original.items.properties.titulo.enum, []);
  assert.equal(estricto.items.additionalProperties, false);
  assert.equal(estricto.items.properties.titulo.enum, undefined);
});

test("esperas y presupuesto de tokens tienen valores acotados y desactivación explícita", () => {
  delete process.env.GROQ_ESPERAS_REINTENTO_MS;
  assert.deepEqual(esperasGroq(), [1000, 2000]);
  process.env.GROQ_ESPERAS_REINTENTO_MS = "abc,-1,999999,0,5,10";
  assert.deepEqual(esperasGroq(), [0, 5]);
  process.env.GROQ_ESPERAS_REINTENTO_MS = "";
  assert.deepEqual(esperasGroq(), []);
  assert.equal(maxTokensGroq(), 4096);
});

test("interfaz común informa proveedor y modelo internamente sin exponer respuesta cruda", async () => {
  simular(envoltura({ preguntas: ["Pregunta ficticia"] }));
  const respuesta = await generarContenidoIa({ instruccionSistema: "Sólo JSON", entrada: "Caso ficticio", esquema });
  assert.deepEqual(respuesta, { contenido: { preguntas: ["Pregunta ficticia"] }, modelo: MODELO_GROQ, proveedor: "groq" });
});
