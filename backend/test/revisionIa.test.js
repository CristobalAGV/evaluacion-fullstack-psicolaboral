import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { acreditarGeneracion, prepararRevision, contenidoIa, revisarEvaluacion, validarSecciones, archivarIa, ErrorRevisionIa } from "../src/services/revisionIa.js";

beforeEach(() => { process.env.JWT_SECRET = "secreto-ficticio-unitario-revision"; process.env.IA_PROVEEDOR = "groq"; });
const modeloIa = "openai/gpt-oss-20b";
const evaluacion = () => ({ puntajeGlobal: 60, competencias: [{ nombre: "Comunicación", puntaje: 70, justificacion: "Experiencia declarada" }, { nombre: "Liderazgo", puntaje: null, justificacion: "Sin evidencia suficiente" }], fortalezas: ["Ejercicio declarado"], areasDeMejora: [], recomendaciones: ["Profundizar en entrevista"], resumen: "Caso ficticio limitado" });
const req = (body = {}) => ({ params: { id: "solicitud-ficticia" }, usuario: { id: "evaluador-ficticio" }, body });
const informe = { secciones: [{ titulo: "Fortalezas", contenido: "Apuntes ficticios" }] };

test("original acreditado, usuario/fecha de revisión y contenido corregido distintos sin llamar a IA", () => {
  const original = evaluacion();
  const generacionIa = acreditarGeneracion(req(), "evaluacion", original, modeloIa);
  const corregida = { ...original, resumen: "Información insuficiente; profundizar" };
  const revision = prepararRevision(req({ ...corregida, modeloIa, generacionIa, revisadoPor: "intruso", revisadoEn: "2000-01-01" }), "evaluacion", null, null);
  assert.equal(revision.originalVerificado, true);
  assert.equal(revision.original.proveedor, "groq");
  assert.equal(revision.original.modeloIa, modeloIa);
  assert.equal(revision.original.contenido.resumen, original.resumen);
  assert.equal(revision.revisadoPor, "evaluador-ficticio");
  assert.ok(revision.revisadoEn instanceof Date);
  assert.equal(revisarEvaluacion(corregida, revision.original.contenido).resumen, corregida.resumen);
  assert.equal(generacionIa.revisadoPor, undefined);
});

test("Gemini por compatibilidad también conserva procedencia", () => {
  delete process.env.IA_PROVEEDOR;
  assert.equal(acreditarGeneracion(req(), "informe", informe, "gemini-ficticio").original.proveedor, "gemini");
  assert.equal(acreditarGeneracion(req(), "informe", informe, "simulador-local-demo").original.proveedor, "simulado");
});

for (const cambio of ["contenido", "firma", "tipo", "usuario", "solicitud", "enorme", "incompleto"]) {
  test(`rechaza comprobante manipulado: ${cambio}`, () => {
    const generacionIa = acreditarGeneracion(req(), "evaluacion", evaluacion(), modeloIa);
    const peticion = req({ modeloIa, generacionIa });
    if (cambio === "contenido") generacionIa.original.contenido.puntajeGlobal = 100;
    if (cambio === "firma") generacionIa.comprobante = "x";
    if (cambio === "tipo") generacionIa.original.tipo = "informe";
    if (cambio === "usuario") peticion.usuario.id = "otro";
    if (cambio === "solicitud") peticion.params.id = "otra";
    if (cambio === "enorme") generacionIa.original.extra = "x".repeat(65001);
    if (cambio === "incompleto") peticion.body.generacionIa = {};
    assert.throws(() => prepararRevision(peticion, "evaluacion", null, null), ErrorRevisionIa);
  });
}

test("fallo controlado si no está disponible el secreto del servidor", () => {
  delete process.env.JWT_SECRET;
  assert.throws(() => acreditarGeneracion(req(), "informe", informe, modeloIa), e => e.estado === 503);
});

test("modelo y secciones originales no pueden sustituirse", () => {
  const generacionIa = acreditarGeneracion(req(), "informe", informe, modeloIa);
  assert.throws(() => prepararRevision(req({ modeloIa: "otro", generacionIa }), "informe", null, informe), /modelo original/);
  assert.throws(() => prepararRevision(req({ modeloIa: {}, generacionIa }), "informe", null, informe), /modelo informado/);
  assert.throws(() => prepararRevision(req({ modeloIa, generacionIa }), "informe", null, { secciones: [{ titulo: "Otro" }] }), /Conserva las secciones/);
});

test("registros anteriores conservan contenido sin inventar un original acreditado", () => {
  const previo = { ...evaluacion(), modeloIa, generadoPor: "anterior", generadoEn: new Date() };
  const revision = prepararRevision(req({ modeloIa }), "evaluacion", previo, null);
  assert.equal(revision.originalVerificado, false);
  assert.deepEqual(revision.original.contenido, evaluacion());
  assert.equal(revision.original.generadoPor, "anterior");
  const persistida = { ...previo, revisionIa: revision };
  assert.deepEqual(prepararRevision(req(), "evaluacion", persistida, null).original, revision.original);
  const sinPrevio = prepararRevision(req(), "informe", null, informe);
  assert.equal(sinPrevio.original.modeloIa, "");
  assert.equal(sinPrevio.original.generadoEn, null);
  assert.deepEqual(contenidoIa("informe", informe), informe);
  assert.deepEqual(archivarIa("evaluacion", previo).contenido, evaluacion());
});

test("justificación sin evidencia puede revisarse manteniendo puntaje null y valores originales", () => {
  const original = evaluacion();
  const editada = structuredClone(original);
  editada.competencias[1].justificacion = "No se dispone de ejemplos; profundizar en entrevista";
  editada.fortalezas = [" Texto corregido ", ""];
  const guardada = revisarEvaluacion(editada, original);
  assert.equal(guardada.competencias[1].puntaje, null);
  assert.equal(guardada.competencias[1].justificacion, editada.competencias[1].justificacion);
  assert.equal(guardada.puntajeGlobal, 60);
  assert.deepEqual(guardada.fortalezas, ["Texto corregido"]);
});

for (const campo of ["global", "competencia", "nombre", "lista", "justificacion", "resumen", "muchos", "largo"]) {
  test(`validación de revisión rechaza: ${campo}`, () => {
    const original = evaluacion(), datos = evaluacion();
    if (campo === "global") datos.puntajeGlobal = 99;
    if (campo === "competencia") datos.competencias[1].puntaje = 80;
    if (campo === "nombre") datos.competencias[0].nombre = "Otro";
    if (campo === "lista") datos.competencias = null;
    if (campo === "justificacion") datos.competencias[0].justificacion = 4;
    if (campo === "resumen") datos.resumen = "";
    if (campo === "muchos") datos.fortalezas = Array(9).fill("texto");
    if (campo === "largo") datos.recomendaciones = ["x".repeat(401)];
    assert.throws(() => revisarEvaluacion(datos, original), ErrorRevisionIa);
  });
}

test("validación de informe rechaza tipos/vacíos y conserva textos revisados válidos", () => {
  assert.deepEqual(validarSecciones(informe.secciones), informe.secciones);
  assert.deepEqual(validarSecciones([{ titulo: "Sección opcional" }, ...informe.secciones]), [{ titulo: "Sección opcional", contenido: "" }, ...informe.secciones]);
  for (const datos of [[], null, Array(21).fill(informe.secciones[0]), [{ titulo: 3 }], [{ titulo: "A", contenido: "" }]]) assert.throws(() => validarSecciones(datos), ErrorRevisionIa);
});
