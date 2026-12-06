// Regresión del borrador parcial: sólo dobles de fetch, sin proveedor real.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { usarRegistro } from "../src/utils/registro.js";
import { generarBorradorInforme, ErrorIa } from "../src/services/servicioIa.js";

const titulos = ["Fortalezas", "Areas de mejora", "Conclusion"];
const seccion = (titulo, contenido = "Información ficticia limitada; profundizar en entrevista.") => ({ titulo, contenido });
const variables = ["IA_PROVEEDOR", "GROQ_API_KEY", "GROQ_MODEL", "GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_MODEL_RESPALDO", "GROQ_ESPERAS_REINTENTO_MS", "GEMINI_ESPERAS_REINTENTO_MS"];
const fetchOriginal = globalThis.fetch;
let entorno, peticiones;

beforeEach((t) => {
  entorno = Object.fromEntries(variables.map((k) => [k, process.env[k]]));
  for (const k of variables) delete process.env[k];
  Object.assign(process.env, {
    GROQ_API_KEY: "doble-local-sin-credencial", GEMINI_API_KEY: "doble-local-sin-credencial",
    GROQ_ESPERAS_REINTENTO_MS: "0,0", GEMINI_ESPERAS_REINTENTO_MS: "0,0",
  });
  peticiones = [];
  usarRegistro({});
  globalThis.fetch = () => { throw new Error("Falta configurar el doble local"); };
});

afterEach(() => {
  usarRegistro(null);
  globalThis.fetch = fetchOriginal;
  for (const [k, v] of Object.entries(entorno)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

function simular(proveedor, contenido) {
  process.env.IA_PROVEEDOR = proveedor;
  globalThis.fetch = async (url, opciones) => {
    peticiones.push({ url: String(url), cuerpo: JSON.parse(opciones.body) });
    assert.equal(peticiones.length, 1, "Una respuesta inválida no habilita reintentos ni fallback");
    assert.equal(new URL(url).hostname, proveedor === "groq" ? "api.groq.com" : "generativelanguage.googleapis.com");
    const texto = JSON.stringify(contenido);
    return Response.json(proveedor === "groq"
      ? { model: "openai/gpt-oss-20b", choices: [{ finish_reason: "stop", message: { content: texto } }] }
      : { candidates: [{ finishReason: "STOP", content: { parts: [{ text: texto }] } }] });
  };
}

const generar = (secciones = titulos) => generarBorradorInforme({
  cargo: "Cargo ficticio", familia: "Familia ficticia", secciones, apuntes: "Ejercicio académico ficticio, sin CV ni personas reales.",
});

for (const proveedor of ["groq", "gemini"]) {
  for (const [caso, contenido] of [
    ["sólo conclusión (reproduce campos vacíos)", { secciones: [seccion("Conclusion")] }],
    ["dos secciones vacías (reproduce campos vacíos)", { secciones: [seccion("Fortalezas", ""), seccion("Areas de mejora", ""), seccion("Conclusion")] }],
    ["una sección con espacios y saltos", { secciones: titulos.map((t) => seccion(t, t === "Fortalezas" ? " \n\t " : "Texto ficticio")) }],
    ["lista de secciones vacía", { secciones: [] }],
    ["sección adicional no solicitada", { secciones: [...titulos.map((t) => seccion(t)), seccion("Otra")] }],
    ["título sustituido", { secciones: [seccion("Fortalezas"), seccion("areas_de_mejora"), seccion("Conclusion")] }],
    ["contenido como array", { secciones: titulos.map((t) => seccion(t, ["Texto ficticio"])) }],
    ["nombres de propiedades de evaluación en lugar de informe", { fortalezas: ["Texto ficticio"], areas_de_mejora: ["Profundizar"], conclusion: "Texto ficticio" }],
    ["títulos duplicados", { secciones: [seccion("Fortalezas"), seccion("Fortalezas"), seccion("Conclusion")] }],
  ]) {
    test(`${proveedor}: rechaza ${caso}, sin éxito parcial ni nuevo intento`, async () => {
      simular(proveedor, contenido);
      await assert.rejects(generar(), (e) => e instanceof ErrorIa && e.estado === 502);
      assert.equal(peticiones.length, 1);
    });
  }

  test(`${proveedor}: conserva las tres secciones completas, su orden y la limitación de evidencia sin inventar contenido`, async () => {
    const originales = [...titulos].reverse().map((t) => seccion(t, "  No se dispone de evidencia suficiente; profundizar en entrevista.  "));
    const copia = structuredClone(originales);
    simular(proveedor, { secciones: originales });
    const resultado = await generar();
    assert.deepEqual(resultado.secciones, titulos.map((t) => seccion(t, originales[0].contenido.trim())));
    assert.deepEqual(originales, copia);
    assert.ok(resultado.modelo);
    const cuerpo = peticiones[0].cuerpo;
    const esquema = proveedor === "groq" ? cuerpo.response_format.json_schema.schema : cuerpo.generationConfig.responseSchema;
    assert.deepEqual(esquema.properties.secciones.items.properties.titulo.enum, titulos);
    assert.match(esquema.properties.secciones.description, /sin omisiones/);
    assert.match(proveedor === "groq" ? cuerpo.messages[0].content : cuerpo.systemInstruction.parts[0].text, /TODAS las secciones/);
  });

  test(`${proveedor}: respeta secciones dinámicas de otras plantillas sin exigir tres títulos fijos`, async () => {
    const propias = ["Competencias técnicas", "Síntesis"];
    simular(proveedor, { secciones: propias.map((t) => seccion(t)) });
    assert.deepEqual((await generar(propias)).secciones, propias.map((t) => seccion(t)));
  });
}
