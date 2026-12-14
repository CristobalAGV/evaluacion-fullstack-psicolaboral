import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { Document, Packer, Paragraph } from "docx";
import Archivo from "../src/models/Archivo.js";
import Candidato from "../src/models/Candidato.js";
import Familia from "../src/models/FamiliaDeCargo.js";
import Oferta from "../src/models/Oferta.js";
import Solicitud from "../src/models/Solicitud.js";
import Informe from "../src/models/Informe.js";
import Evaluacion from "../src/models/Evaluacion.js";
import NotificacionEmail from "../src/models/NotificacionEmail.js";
import { construirCorreo, crearTransporteResend, registrarNotificacion } from "../src/services/notificacionesEmail.js";
import Usuario from "../src/models/Usuario.js";
import { extraerTextoDeArchivo } from "../src/utils/extraerTextoArchivo.js";
import { calcularPreseleccion } from "../src/utils/preseleccion.js";
import { obtenerSeccionesDeFamilia } from "../src/utils/estructuraInforme.js";

const secreto = "jwt-exclusivo-de-la-suite-ficticia";
const password = "password-academica-ficticia";
const pdf = "%PDF-1.4\n% archivo sintético para probar el transporte";
const tipoWord = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const pdfReal = (() => {
  let contenido = "%PDF-1.4\n";
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>",
  ];
  const entradas = objetos.map((objeto, indice) => {
    const offset = contenido.length;
    contenido += `${indice + 1} 0 obj\n${objeto}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  return Buffer.from(contenido + `xref\n0 4\n0000000000 65535 f \n${entradas.join("")}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${contenido.length}\n%%EOF\n`);
})();
const nombre = "Camila Ficticia";
const correo = "camila@example.invalid";
const telefono = "+56 9 0000 0000";
const mongoDisponible = { timeout: 240000 };
let mongo, server, url, familia, administradora, analista, evaluador, ajeno, jefatura, documentoWord;
const tokens = {};
const realFetch = globalThis.fetch;

before(async () => {
  process.env.JWT_SECRET = secreto;
  process.env.IA_HABILITADA = "true";
  process.env.IA_PROVEEDOR = "gemini";
  process.env.CORS_ORIGIN = "http://localhost:5173, https://frontend.example.invalid";
  delete process.env.GEMINI_API_KEY;
  process.env.MAIL_MODE = "simulation";
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri(), { dbName: "ea3_aislada" });
  const app = (await import("../src/app.js")).default;
  await Promise.all(Object.values(mongoose.models).map((modelo) => modelo.init()));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${server.address().port}/api`;
  familia = await Familia.create({
    nombre: "Operaciones", plantillaInforme: "operaciones/plantilla_informe.xlsx",
    pautaEntrevista: "operaciones/pauta_entrevista.docx",
  });
  [administradora, analista, evaluador, ajeno, jefatura] = await Promise.all(
    ["admin", "analista", "evaluador", "evaluador", "jefatura"].map((rol, indice) => Usuario.create({
      nombre: `Rol ficticio ${indice}`, correo: `rol-${indice}@example.invalid`, password, rol,
    })),
  );
  for (const [clave, usuario] of Object.entries({ admin: administradora, analista, evaluador, ajeno, jefatura })) {
    tokens[clave] = jwt.sign({ id: usuario.id, rol: usuario.rol }, secreto, { expiresIn: "1h" });
  }
  documentoWord = await Packer.toBuffer(new Document({
    sections: [{ children: [new Paragraph("Antecedentes ficticios de entrevista académica.")] }],
  }));
}, mongoDisponible);

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
});

async function pedir(ruta, { metodo = "GET", rol, datos, estado = 200, ip, protocoloActual = true } = {}) {
  // Los casos existentes ejercitan el cliente actual. Los casos de coexistencia
  // optan explícitamente por la URL antigua para verificar su rechazo sin escrituras.
  if (protocoloActual && metodo === "PUT" && /\/informe(?:\/evaluacion)?$/.test(ruta)) ruta += "/revision";
  if (protocoloActual && metodo === "POST" && /\/informe(?:\/evaluacion)?\/generar$/.test(ruta)) ruta = ruta.replace(/\/generar$/, "/revision/generar");
  const multipart = datos instanceof FormData;
  const respuesta = await realFetch(url + ruta, {
    method: metodo,
    headers: {
      ...(rol && { Authorization: `Bearer ${tokens[rol] ?? rol}` }),
      ...(datos && !multipart && { "Content-Type": "application/json" }),
      ...(ip && { "X-Forwarded-For": ip }),
    },
    body: datos && (multipart ? datos : JSON.stringify(datos)),
  });
  const cuerpo = Buffer.from(await respuesta.arrayBuffer());
  const resultado = respuesta.headers.get("content-type")?.includes("json") ? JSON.parse(cuerpo) : cuerpo;
  assert.equal(respuesta.status, estado, `${metodo} ${ruta}: ${cuerpo.toString().slice(0, 250)}`);
  return { resultado, headers: respuesta.headers };
}

function datosOferta(cargo) {
  return {
    cargo, familiaDeCargo: familia.id, modalidad: "híbrida", cupos: 2, ubicacion: "Puerto Montt",
    descripcion: "Vacante ficticia para la demostración", funciones: "Coordinar turnos",
    requisitos: "Experiencia en logística", beneficios: "Capacitación", sueldo: "$1.000.000 CLP",
  };
}

function formulario(datos, adjunto) {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(datos)) form.set(campo, valor);
  if (adjunto) form.set(adjunto.campo, new Blob([adjunto.bytes], { type: adjunto.mime }), adjunto.nombre);
  return form;
}

function postular(ofertaId, adjunto = { campo: "cv", bytes: pdf, mime: "application/pdf", nombre: "CV_Ficticio.pdf" }, persona = {}) {
  return formulario({ nombre, correo, telefono, mensajeAdicional: "Disponibilidad ficticia", ...(ofertaId && { ofertaId }), ...persona }, adjunto);
}

async function solicitudesPublicadas() {
  const { resultado } = await pedir("/ofertas", {
    metodo: "POST", rol: "analista", datos: datosOferta("Operador de demostración"), estado: 201,
  });
  await pedir(`/ofertas/${resultado._id}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true } });
  return resultado._id;
}

test("CORS habilita solo orígenes configurados, sin cookies, y permite preflight Bearer", async () => {
  for (const origin of ["http://localhost:5173", "https://frontend.example.invalid", "https://otro.example.invalid"]) {
    const respuesta = await realFetch(url + "/solicitudes", { method: "OPTIONS", headers: {
      Origin: origin, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization",
    } });
    if (origin === "https://otro.example.invalid") {
      assert.equal(respuesta.headers.get("access-control-allow-origin"), null);
    } else {
      assert.equal(respuesta.status, 204);
      assert.equal(respuesta.headers.get("access-control-allow-origin"), origin);
      assert.match(respuesta.headers.get("access-control-allow-headers"), /authorization/i);
    }
    assert.equal(respuesta.headers.get("access-control-allow-credentials"), null);
  }
  const respuesta = await realFetch(url + "/health");
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get("access-control-allow-origin"), null);
});

test("Swagger sirve UI y contrato | login emite JWT verificable y las rutas exigen rol y sesión", async () => {
  const { resultado: html } = await pedir("/docs");
  assert.match(html.toString(), /SwaggerUIBundle/);
  const { resultado: doc } = await pedir("/docs/openapi.json");
  assert.ok(doc.components.securitySchemes.bearerAuth);
  const pauta = doc.paths["/solicitudes/{id}/pauta-entrevista"].get;
  assert.deepEqual(doc.security, [{ bearerAuth: [] }]);
  assert.equal(pauta.security, undefined);
  assert.ok(pauta.responses[200].content[tipoWord]);
  for (const estado of [401, 403, 404]) assert.ok(pauta.responses[estado]);
  assert.equal(doc.paths["/postulaciones"].post.security.length, 0);
  await pedir("/docs/assets/swagger-ui.css");
  await pedir("/health");
  await pedir("/no-existe", { estado: 404 });
  await pedir("/solicitudes/id-no-valido", { rol: "analista", estado: 404 });
  await pedir("/solicitudes/id-no-valido", { estado: 401 });
  await pedir("/evaluaciones/id-no-valido", { rol: "admin", metodo: "PUT", datos: {}, estado: 404 });
  await pedir("/auth/login", { metodo: "POST", datos: {}, estado: 400 });
  await pedir("/auth/login", { metodo: "POST", datos: { correo: {}, password }, estado: 400 });
  await pedir("/auth/login", { metodo: "POST", datos: { correo: "desconocido@example.invalid", password }, estado: 401 });
  await pedir("/auth/login", { metodo: "POST", datos: { correo: administradora.correo, password: "incorrecta" }, estado: 401 });
  const { resultado: sesion } = await pedir("/auth/login", { metodo: "POST", datos: { correo: administradora.correo, password } });
  assert.equal(jwt.verify(sesion.token, secreto).id, administradora.id);
  const { resultado: perfil } = await pedir("/auth/perfil", { rol: sesion.token });
  assert.equal(perfil.rol, "admin");
  await pedir("/ofertas", { estado: 401 });
  await pedir("/ofertas", { rol: "token-inválido", estado: 401 });
  await pedir("/ofertas", { rol: jwt.sign({ id: analista.id, rol: "analista" }, secreto, { expiresIn: -1 }), estado: 401 });
  await pedir("/ofertas", { rol: jwt.sign({ id: analista.id, rol: "externo" }, secreto), estado: 401 });
  await pedir("/ofertas", { rol: "evaluador", estado: 403 });
  await pedir("/auth/registro", { metodo: "POST", rol: "evaluador", datos: {}, estado: 403 });
  await pedir("/auth/registro", { metodo: "POST", rol: "admin", datos: {}, estado: 400 });
  await pedir("/auth/registro", { metodo: "POST", rol: "admin", datos: { nombre, correo: evaluador.correo, password }, estado: 409 });
  await pedir("/auth/registro", { metodo: "POST", rol: "admin", datos: { nombre, correo: "nuevo@example.invalid", password }, estado: 201 });
  await pedir("/usuarios?rol=evaluador", { rol: "analista" });
  await pedir("/familias", { rol: "evaluador" });
  await pedir("/postulaciones/familias");
});

test("crear, validar, editar, buscar, publicar, despublicar y archivar ofertas", async () => {
  const datos = {
    ...datosOferta("Asistente [demo]"), area: "Industrial", region: "Los Lagos",
    objetivo: "Controlar indicadores", experiencia: "Un año", estudios: "Técnico",
    conocimientos: "Planificación de turnos",
  };
  await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...datos, sueldo: "" }, estado: 400 });
  await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...datos, area: ["Industrial"] }, estado: 400 });
  await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...datos, cupos: 1.5 }, estado: 400 });
  await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...datos, modalidad: "otra" }, estado: 400 });
  await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...datos, familiaDeCargo: new mongoose.Types.ObjectId() }, estado: 400 });
  const { resultado: borrador } = await pedir("/ofertas", { metodo: "POST", rol: "analista", datos, estado: 201 });
  const interna = `/ofertas/${borrador._id}`;
  const publica = `/ofertas/publicas/${borrador._id}`;
  assert.equal(borrador.estado, "borrador");
  await pedir(interna, { rol: "admin" });
  await pedir(publica, { estado: 404 });
  await pedir("/ofertas/publicas/id-inválido", { estado: 404 });
  await pedir(`${interna}/publicacion`, { metodo: "PATCH", rol: "admin", datos: { publicada: "sí" }, estado: 400 });
  const publicar = (publicada) => pedir(`${interna}/publicacion`, { metodo: "PATCH", rol: "admin", datos: { publicada } });
  const { resultado: publicada } = await publicar(true);
  assert.equal((await publicar(true)).resultado.fechaPublicacion, publicada.fechaPublicacion);
  assert.equal((await pedir(publica)).resultado.estado, "publicada");
  const { resultado: lista } = await pedir(`/ofertas/publicas?q=%5Bdemo%5D&familia=${familia.id}`);
  assert.deepEqual(lista.map((oferta) => oferta._id), [borrador._id]);
  const filtros = new URLSearchParams({ area: datos.area, region: datos.region, modalidad: datos.modalidad, q: "Planificación" });
  const { resultado: filtradas } = await pedir(`/ofertas/publicas?${filtros}`);
  assert.equal(filtradas.length, 1);
  assert.equal(filtradas[0].objetivo, datos.objetivo);
  assert.deepEqual((await pedir("/ofertas/publicas?region=Aysén")).resultado, []);
  await pedir("/ofertas/publicas?area=a&area=b", { estado: 400 });
  await pedir("/ofertas/publicas?modalidad=otra", { estado: 400 });
  assert.deepEqual((await pedir("/ofertas/publicas?q=otro")).resultado, []);
  await pedir("/ofertas/publicas?familia=inválida", { estado: 400 });
  await pedir("/ofertas/publicas?q=a&q=b", { estado: 400 });
  await pedir(interna, { metodo: "PUT", rol: "analista", datos: { ...datosOferta(datos.cargo), cupos: 3 } });
  const { resultado: editada } = await pedir(publica);
  assert.equal(editada.cupos, 3);
  assert.equal(editada.estudios, datos.estudios);
  await publicar(false);
  await pedir(publica, { estado: 404 });
  await pedir(interna, { metodo: "DELETE", rol: "analista", estado: 204 });
  assert.equal((await pedir(interna, { rol: "admin" })).resultado.estado, "archivada");
  await pedir(interna, { metodo: "PUT", rol: "analista", datos, estado: 409 });
  await pedir(`${interna}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true }, estado: 409 });
});

test("jefatura consulta el avance de todas las solicitudes, pero no modifica ni abre documentos privados", async () => {
  const ofertaId = await solicitudesPublicadas();
  await pedir("/postulaciones", {
    metodo: "POST", ip: "192.0.2.61", estado: 201,
    datos: postular(ofertaId, undefined, { nombre: "Tomás Ficticio", correo: "tomas-jefatura@example.invalid" }),
  });
  const solicitud = await Solicitud.findOne({ oferta: ofertaId });
  const ruta = `/solicitudes/${solicitud.id}`;

  // Consulta: indicadores, listado, detalle, evaluadores, evaluaciones, agenda y preselección.
  const { resultado: indicadores } = await pedir("/dashboard", { rol: "jefatura" });
  assert.ok(indicadores.solicitudesPendientes >= 1);
  assert.ok((await pedir("/solicitudes", { rol: "jefatura" })).resultado.some(({ _id }) => _id === solicitud.id));
  assert.equal((await pedir(ruta, { rol: "jefatura" })).resultado.estado, "Pendiente");
  assert.ok(Array.isArray((await pedir("/usuarios?rol=evaluador", { rol: "jefatura" })).resultado));
  assert.ok(Array.isArray((await pedir(`${ruta}/evaluaciones`, { rol: "jefatura" })).resultado));
  await pedir(`${ruta}/calendario`, { rol: "jefatura" });
  await pedir(`${ruta}/preseleccion`, { rol: "jefatura" });

  // Documentos privados y contenido psicolaboral: bloqueados.
  for (const privada of [`${ruta}/carpeta`, `/archivos/${solicitud.cvPostulacion}`, `${ruta}/pauta-entrevista`,
    `${ruta}/informe`, `${ruta}/informe/evaluacion`]) {
    await pedir(privada, { rol: "jefatura", estado: 403 });
  }

  // Ninguna operación de escritura.
  const intentos = [
    ["PATCH", `${ruta}/estado`, { estado: "En proceso" }],
    ["PUT", ruta, { cargo: "Cambio no autorizado" }],
    ["DELETE", ruta],
    ["POST", `${ruta}/evaluaciones`, { observaciones: "Intento de jefatura" }],
    ["PUT", `/evaluaciones/${new mongoose.Types.ObjectId()}`, { observaciones: "Intento de jefatura" }],
    ["PUT", `${ruta}/informe/revision`, {}],
    ["PUT", `${ruta}/informe/evaluacion/revision`, {}],
    ["PATCH", `${ruta}/calendario`, {}],
    ["POST", `${ruta}/preseleccion/continuar`, { motivo: "Intento de jefatura" }],
    ["POST", "/ofertas", datosOferta("Oferta no autorizada")],
    ["PATCH", `/ofertas/${ofertaId}/publicacion`, { publicada: false }],
    ["POST", "/auth/registro", { nombre: "Nuevo", correo: "nuevo@example.invalid", password, rol: "admin" }],
  ];
  for (const [metodo, destino, datos] of intentos) {
    await pedir(destino, { metodo, rol: "jefatura", datos, estado: 403, protocoloActual: false });
  }
  const sinCambios = await Solicitud.findById(solicitud.id);
  assert.equal(sinCambios.estado, "Pendiente");
  assert.equal(sinCambios.cargo, solicitud.cargo);
  assert.equal(await Evaluacion.countDocuments({ solicitud: solicitud.id }), 0);
}, mongoDisponible);

test("dashboard de gestión: indicadores, carga por evaluador, atrasos y filtros", async () => {
  const [primera, segunda] = await Promise.all(["Evaluadora carga A", "Evaluador carga B"].map((nombreEvaluador, indice) =>
    Usuario.create({ nombre: nombreEvaluador, correo: `carga-${indice}@example.invalid`, password, rol: "evaluador" })));
  const candidato = await Candidato.create({ nombre: "Postulante tablero", correo: "tablero@example.invalid", telefono });
  const hace = (dias) => new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  const enDias = (dias) => new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  const ofertaId = new mongoose.Types.ObjectId();
  const casos = [
    { responsable: primera, estado: "Pendiente", creada: hace(30), cargo: "Atrasada pendiente" },
    { responsable: primera, estado: "En proceso", creada: hace(20), cargo: "Atrasada en proceso", fechaEvaluacion: enDias(2), oferta: ofertaId },
    { responsable: primera, estado: "En proceso", creada: hace(2), cargo: "Al día", fechaEvaluacion: enDias(3) },
    { responsable: primera, estado: "Finalizada", creada: hace(40), cargo: "Cerrada antigua", resultado: "Aprobada" },
    { responsable: segunda, estado: "Pendiente", creada: hace(1), cargo: "Recién llegada", oferta: ofertaId },
  ];
  for (const caso of casos) {
    const creada = await Solicitud.create({
      candidato: candidato.id, familiaDeCargo: familia.id, cargo: caso.cargo, estado: caso.estado,
      profesionalResponsable: caso.responsable.id, ...(caso.resultado && { resultado: caso.resultado }),
      ...(caso.fechaEvaluacion && { fechaEvaluacion: caso.fechaEvaluacion }), ...(caso.oferta && { oferta: caso.oferta }),
    });
    // createdAt es inmutable para Mongoose: se fija con el driver para simular solicitudes antiguas.
    await Solicitud.collection.updateOne({ _id: creada._id }, { $set: { createdAt: caso.creada } });
  }

  const { resultado: deA } = await pedir(`/dashboard?evaluador=${primera.id}`, { rol: "jefatura" });
  assert.equal(deA.plazoDias, 15);
  assert.deepEqual(
    [deA.solicitudesPendientes, deA.solicitudesEnProceso, deA.solicitudesFinalizadas, deA.postulaciones, deA.entrevistasAgendadas, deA.solicitudesAtrasadas],
    [1, 2, 1, 1, 2, 2],
  );
  assert.equal(deA.totalCandidatos, 1);
  assert.deepEqual(deA.porEvaluador, [{
    evaluadorId: primera.id, nombre: "Evaluadora carga A", pendientes: 1, enProceso: 2, finalizadas: 1,
    atrasadas: 2, entrevistasAgendadas: 2, cargaActiva: 3,
  }]);
  assert.deepEqual(deA.casosAtrasados.map(({ cargo, evaluador, estado }) => [cargo, evaluador, estado]), [
    ["Atrasada pendiente", "Evaluadora carga A", "Pendiente"],
    ["Atrasada en proceso", "Evaluadora carga A", "En proceso"],
  ]);
  assert.ok(deA.casosAtrasados[0].diasAbierta >= 29);

  // El período filtra por fecha de registro (ambos extremos incluidos).
  const dia = (fecha) => fecha.toISOString().slice(0, 10);
  const { resultado: recientes } = await pedir(`/dashboard?evaluador=${primera.id}&desde=${dia(hace(5))}&hasta=${dia(new Date())}`, { rol: "admin" });
  assert.deepEqual([recientes.solicitudesEnProceso, recientes.solicitudesAtrasadas, recientes.casosAtrasados.length], [1, 0, 0]);

  // Sin filtro, jefatura ve a todos los evaluadores, el más cargado primero, incluso con carga 0.
  const libre = await Usuario.create({ nombre: "Evaluadora libre", correo: "carga-libre@example.invalid", password, rol: "evaluador" });
  const { resultado: global } = await pedir("/dashboard", { rol: "jefatura" });
  const nombres = global.porEvaluador.map(({ nombre: n }) => n);
  assert.ok(nombres.indexOf("Evaluadora carga A") < nombres.indexOf("Evaluador carga B"));
  assert.deepEqual(global.porEvaluador.find(({ evaluadorId }) => evaluadorId === libre.id), {
    evaluadorId: libre.id, nombre: "Evaluadora libre", pendientes: 0, enProceso: 0, finalizadas: 0,
    atrasadas: 0, entrevistasAgendadas: 0, cargaActiva: 0,
  });
  assert.ok(nombres.indexOf("Evaluadora libre") > nombres.indexOf("Evaluador carga B"));
  assert.equal(nombres.at(-1), "Sin evaluador asignado");
  // Filtrar por la evaluadora libre muestra su fila en cero, no una tabla vacía.
  const { resultado: soloLibre } = await pedir(`/dashboard?evaluador=${libre.id}`, { rol: "jefatura" });
  assert.deepEqual(soloLibre.porEvaluador.map(({ nombre: n, cargaActiva }) => [n, cargaActiva]), [["Evaluadora libre", 0]]);

  // El evaluador no puede mirar la carga de otro: el filtro se ignora y ve solo lo suyo.
  tokens.cargaB = jwt.sign({ id: segunda.id, rol: "evaluador" }, secreto, { expiresIn: "1h" });
  const { resultado: propio } = await pedir(`/dashboard?evaluador=${primera.id}`, { rol: "cargaB" });
  assert.deepEqual(propio.porEvaluador.map(({ nombre: n }) => n), ["Evaluador carga B"]);
  assert.equal(propio.solicitudesPendientes, 1);

  for (const consultaInvalida of ["evaluador=no-es-id", "desde=13-12-2026", "desde=2026-02-30", "desde=2026-12-10&hasta=2026-12-01"]) {
    await pedir(`/dashboard?${consultaInvalida}`, { rol: "jefatura", estado: 400 });
  }
}, mongoDisponible);

test("flujo integrado de dos ofertas reutiliza candidato y mantiene separados los CV privados", async () => {
  const ofertaId = await solicitudesPublicadas();
  const segunda = await solicitudesPublicadas();
  const ip = "192.0.2.23";
  const enviar = (datos, estado) => pedir("/postulaciones", { metodo: "POST", datos, estado, ip });
  await enviar(postular("id-inválido"), 404);
  await enviar(postular(new mongoose.Types.ObjectId().toString()), 404);
  await enviar(postular(ofertaId, null), 400);
  await enviar(postular(ofertaId, { campo: "cv", bytes: "% firma falsa", mime: "application/pdf", nombre: "mal.pdf" }), 400);
  await enviar(postular(ofertaId, { campo: "cv", bytes: Buffer.alloc(5 * 1024 * 1024 + 1), mime: "application/pdf", nombre: "grande.pdf" }), 400);
  const resultados = await Promise.all([ofertaId, segunda].map((id) =>
    enviar(postular(id), 201)));
  assert.ok(resultados.every(({ resultado }) => Object.keys(resultado).join() === "mensaje"));
  await enviar(postular(ofertaId), 409);

  const candidato = await Candidato.findOne({ correo }).select("+contenedorCv");
  assert.equal(await Candidato.countDocuments({ correo }), 1);
  const postulaciones = await Solicitud.find({ candidato: candidato.id });
  assert.equal(postulaciones.length, 2);
  const postulacion = postulaciones.find((solicitud) => solicitud.oferta.equals(ofertaId));
  const otra = postulaciones.find((solicitud) => solicitud.oferta.equals(segunda));
  const ruta = `/solicitudes/${postulacion.id}`;
  const descarga = `/archivos/${postulacion.cvPostulacion}`;
  const otraConexion = await mongoose.createConnection(mongo.getUri(), { dbName: "ea3_aislada" }).asPromise();
  let archivo;
  try {
    archivo = await otraConexion.model("Archivo", Archivo.schema).findById(postulacion.cvPostulacion).select("+datos");
    assert.equal(archivo.datos.toString(), pdf);
  } finally {
    await otraConexion.close();
  }
  assert.equal(String(archivo.solicitudId), postulacion.id);
  assert.match(archivo.clave, new RegExp(`^postulantes/camila-ficticia-${candidato.id}/cv/${postulacion.id}/.+CV_Ficticio\\.pdf$`));
  assert.equal(candidato.contenedorCv, archivo.clave.split("/").slice(0, 2).join("/"));
  assert.notEqual(String(postulacion.cvPostulacion), String(otra.cvPostulacion));
  assert.equal((await pedir(ruta, { rol: "analista" })).resultado.cvPostulacion.nombreOriginal, "CV_Ficticio.pdf");
  assert.ok((await pedir("/solicitudes", { rol: "analista" })).resultado.some(({ _id }) => _id === postulacion.id));
  assert.deepEqual((await pedir("/solicitudes", { rol: "evaluador" })).resultado, []);
  const rutaExpediente = `${ruta}/carpeta`;
  await pedir(rutaExpediente, { estado: 401 });
  await pedir(`/solicitudes/${new mongoose.Types.ObjectId()}/carpeta`, { rol: "admin", estado: 404 });
  const { resultado: expediente } = await pedir(rutaExpediente, { rol: "analista" });
  assert.equal(expediente.carpeta, candidato.contenedorCv);
  assert.equal(expediente.solicitudId, postulacion.id);
  assert.deepEqual(expediente.candidato, { _id: candidato.id, nombre });
  assert.equal(expediente.oferta._id, ofertaId);
  assert.equal(expediente.familia._id, familia.id);
  assert.equal(expediente.estado, "Pendiente");
  assert.deepEqual(expediente.documentos, {
    cv: { _id: String(postulacion.cvPostulacion), nombreOriginal: "CV_Ficticio.pdf" },
    informe: null, transcripcion: null, pauta: true,
  });
  assert.deepEqual((await pedir(rutaExpediente, { rol: "admin" })).resultado, expediente);
  const expedienteOtra = (await pedir(`/solicitudes/${otra.id}/carpeta`, { rol: "analista" })).resultado;
  assert.equal(expedienteOtra.carpeta, expediente.carpeta);
  assert.equal(expedienteOtra.documentos.cv._id, String(otra.cvPostulacion));
  await Solicitud.findByIdAndUpdate(otra.id, { cvPostulacion: postulacion.cvPostulacion });
  const expedienteInconsistente = (await pedir(`/solicitudes/${otra.id}/carpeta`, { rol: "analista" })).resultado;
  assert.equal(expedienteInconsistente.documentos.cv, null);
  assert.equal(expedienteInconsistente.carpeta, expediente.carpeta);
  await Solicitud.findByIdAndUpdate(otra.id, { cvPostulacion: otra.cvPostulacion });
  await pedir(descarga, { estado: 401 });
  await pedir(descarga, { rol: "evaluador", estado: 403 });
  const { resultado: bytes, headers } = await pedir(descarga, { rol: "analista" });
  assert.equal(bytes.toString(), pdf);
  assert.match(headers.get("content-disposition"), /^attachment/);
  assert.equal(headers.get("cache-control"), "private, no-store");
  await pedir(`${ruta}/estado`, { rol: "analista", metodo: "PATCH", datos: { estado: "En proceso" }, estado: 400 });
  const edicion = { candidatoNombre: nombre, candidatoCorreo: correo, candidatoTelefono: telefono, familiaDeCargo: familia.id,
    cargo: postulacion.cargo, profesionalResponsable: evaluador.id, observaciones: "Prueba ficticia" };
  await pedir(ruta, { rol: "analista", metodo: "PUT", estado: 409,
    datos: { ...edicion, fechaEvaluacion: "2026-12-02T10:30:00-03:00" } });
  await pedir(ruta, { rol: "analista", metodo: "PUT", datos: edicion });
  await pedir(`${ruta}/estado`, { rol: "analista", metodo: "PATCH", datos: { estado: "En proceso" } });
  const asignado = (await pedir(rutaExpediente, { rol: "evaluador" })).resultado;
  assert.equal(asignado.estado, "En proceso");
  assert.deepEqual(asignado.documentos, expediente.documentos);
  await pedir(descarga, { rol: "evaluador" });
  await pedir(descarga, { rol: "ajeno", estado: 403 });
  await pedir(`/archivos/${otra.cvPostulacion}`, { rol: "evaluador", estado: 403 });
  for (const sufijo of ["", "/carpeta", "/evaluaciones", "/informe", "/informe/evaluacion"]) {
    await pedir(ruta + sufijo, { rol: "ajeno", estado: 403 });
  }
  assert.equal((await pedir("/dashboard", { rol: "evaluador" })).resultado.solicitudesEnProceso, 1);
  await pedir("/dashboard", { rol: "admin" });
  const datos = { fechaEvaluacion: "2026-12-02", estado: "En proceso", resultado: "Observación ficticia" };
  await pedir(`${ruta}/evaluaciones`, { rol: "ajeno", metodo: "POST", datos, estado: 403 });
  await pedir(`${ruta}/evaluaciones`, { rol: "evaluador", metodo: "POST", datos: { ...datos, fechaEvaluacion: "2026-02-30" }, estado: 400 });
  const { resultado: evaluacion } = await pedir(`${ruta}/evaluaciones`, { rol: "evaluador", metodo: "POST", datos, estado: 201 });
  await pedir(`/evaluaciones/${evaluacion._id}`, { rol: "ajeno", metodo: "PUT", datos, estado: 403 });
  await pedir(`/evaluaciones/${evaluacion._id}`, { rol: "evaluador", metodo: "PUT", datos: { ...datos, estado: "Finalizada" } });
  assert.equal((await pedir(`${ruta}/evaluaciones`, { rol: "evaluador" })).resultado.length, 1);
  const reemplazo = formulario(edicion, { campo: "cv", bytes: documentoWord, mime: tipoWord, nombre: "CV_Nuevo.docx" });
  const { resultado: editada } = await pedir(ruta, { rol: "analista", metodo: "PUT", datos: reemplazo });
  await pedir(descarga, { rol: "analista", estado: 404 });
  await pedir(`/archivos/${editada.cvPostulacion._id}`, { rol: "evaluador" });
  const entrevista = formulario({}, { campo: "informe", bytes: documentoWord, mime: tipoWord, nombre: "Entrevista.docx" });
  await pedir(`${ruta}/informe-entrevista`, { rol: "ajeno", metodo: "PUT", datos: entrevista, estado: 403 });
  const { resultado: informe } = await pedir(`${ruta}/informe-entrevista`, { rol: "evaluador", metodo: "PUT", datos: entrevista });
  assert.deepEqual((await pedir(rutaExpediente, { rol: "evaluador" })).resultado.documentos, {
    cv: { _id: editada.cvPostulacion._id, nombreOriginal: "CV_Nuevo.docx" },
    informe: { _id: informe.informeArchivo._id, nombreOriginal: "Entrevista.docx" },
    transcripcion: null, pauta: true,
  });
  await pedir(`/archivos/${informe.informeArchivo._id}`, { rol: "evaluador" });
  assert.match((await extraerTextoDeArchivo(informe.informeArchivo._id, "la entrevista")).texto, /ficticios/);
  await comprobarIa(ruta);
  const informeGuardado = (await pedir(`${ruta}/informe`, { rol: "analista" })).resultado;
  const apoyoGuardado = (await pedir(`${ruta}/informe/evaluacion`, { rol: "analista" })).resultado;
  await pedir(`${ruta}/estado`, { rol: "analista", metodo: "PATCH", datos: { estado: "Pendiente" } });
  await pedir(`${ruta}/informe/evaluacion/generar`, { rol: "evaluador", metodo: "POST", datos: {}, estado: 409 });
  await pedir(`${ruta}/informe/evaluacion`, { rol: "admin", metodo: "PUT", datos: { ...apoyoGuardado, puntajeGlobal: 10 }, estado: 409 });
  const { resultado: finalizada } = await pedir(`${ruta}/estado`, {
    rol: "admin", metodo: "PATCH", datos: { estado: "Finalizada", resultado: "Aprobada" },
  });
  assert.equal(finalizada.resultado, "Aprobada");
  for (const [rol, metodo, endpoint, datos] of [
    ["admin", "POST", `${ruta}/preguntas-entrevista/generar`, {}],
    ["evaluador", "POST", `${ruta}/informe/generar`, { apuntes: "Apuntes ficticios" }],
    ["evaluador", "PUT", `${ruta}/informe`, { secciones: [{ titulo: "Fortalezas", contenido: "Cambio ficticio" }] }],
    ["admin", "POST", `${ruta}/informe/evaluacion/generar`, {}],
    ["evaluador", "PUT", `${ruta}/informe/evaluacion`, { ...apoyoGuardado, puntajeGlobal: 10 }],
    ["evaluador", "POST", `${ruta}/evaluaciones`, { fechaEvaluacion: "2026-12-02" }],
    ["admin", "PUT", `/evaluaciones/${evaluacion._id}`, { resultado: "Cambio ficticio" }],
  ]) {
    const { resultado } = await pedir(endpoint, { rol, metodo, datos, estado: 409 });
    assert.match(resultado.mensaje, /solo lectura/);
  }
  assert.deepEqual((await pedir(`${ruta}/informe`, { rol: "evaluador" })).resultado, informeGuardado);
  assert.deepEqual((await pedir(`${ruta}/informe/evaluacion`, { rol: "admin" })).resultado, apoyoGuardado);
  const { resultado: historial } = await pedir(`${ruta}/evaluaciones`, { rol: "evaluador" });
  assert.equal(historial.length, 1);
  assert.equal(historial[0].resultado, datos.resultado);
  assert.equal((await pedir(ruta, { rol: "analista" })).resultado.resultado, "Aprobada");
  const rectificar = (rol, resultado, estado = 200) => pedir(`${ruta}/estado`, {
    rol, metodo: "PATCH", datos: { estado: "Finalizada", resultado }, estado,
  });
  await rectificar("evaluador", "Rechazada", 403);
  await rectificar("ajeno", "Rechazada", 403);
  assert.equal((await rectificar("analista", "Rechazada")).resultado.resultado, "Rechazada");
  assert.equal((await rectificar("admin", null)).resultado.resultado, null);
  await rectificar("admin", "Rechazada");

  const wordNuevo = formulario({}, { campo: "informe", bytes: documentoWord, mime: tipoWord, nombre: "Entrevista_Corregida.docx" });
  await pedir(`${ruta}/informe-entrevista`, { rol: "ajeno", metodo: "PUT", datos: wordNuevo, estado: 403 });
  const { resultado: corregido } = await pedir(`${ruta}/informe-entrevista`, { rol: "evaluador", metodo: "PUT", datos: wordNuevo });
  await pedir(`/archivos/${informe.informeArchivo._id}`, { rol: "admin", estado: 404 });
  await pedir(`/archivos/${corregido.informeArchivo._id}`, { rol: "evaluador" });

  const cvCerrado = formulario({}, { campo: "cv", bytes: pdfReal, mime: "application/pdf", nombre: "CV_Revisado.pdf" });
  await pedir(`${ruta}/cv`, { rol: "evaluador", metodo: "PUT", datos: cvCerrado, estado: 403 });
  const { resultado: corregidoCv } = await pedir(`${ruta}/cv`, { rol: "analista", metodo: "PUT", datos: cvCerrado });
  await pedir(`/archivos/${corregidoCv.cvArchivo._id}`, { rol: "evaluador" });
  await pedir(ruta, { rol: "admin", metodo: "PUT", estado: 409, datos: formulario({
    ...edicion, profesionalResponsable: ajeno.id, fechaEvaluacion: "2026-11-25T14:00:00.000Z",
  }) });
  const { resultado: reasignada } = await pedir(ruta, { rol: "admin", metodo: "PUT", datos: formulario({
    ...edicion, profesionalResponsable: ajeno.id,
  }) });
  assert.equal(reasignada.estado, "Finalizada");
  assert.equal(reasignada.resultado, "Rechazada");
  assert.equal(reasignada.fechaEvaluacion, null);
  await pedir(rutaExpediente, { rol: "evaluador", estado: 403 });
  await pedir(`/archivos/${corregidoCv.cvArchivo._id}`, { rol: "evaluador", estado: 403 });
  await pedir(`/archivos/${corregidoCv.cvArchivo._id}`, { rol: "ajeno" });
  assert.deepEqual((await pedir(`${ruta}/informe`, { rol: "ajeno" })).resultado, informeGuardado);
  assert.deepEqual((await pedir(`${ruta}/informe/evaluacion`, { rol: "ajeno" })).resultado, apoyoGuardado);
  assert.deepEqual((await pedir(`${ruta}/evaluaciones`, { rol: "ajeno" })).resultado, historial);
  await pedir(ruta, { rol: "admin", metodo: "DELETE" });
  await pedir(`/archivos/${editada.cvPostulacion._id}`, { rol: "admin", estado: 404 });
  await pedir(`/archivos/${otra.cvPostulacion}`, { rol: "admin" });
});

async function comprobarIa(ruta) {
  const decision = () => Solicitud.findById(ruta.split("/").at(-1)).select("estado resultado preseleccion").lean();
  const decisionAntes = await decision();
  const preguntas = `${ruta}/preguntas-entrevista/generar`;
  await pedir(preguntas, { rol: "ajeno", metodo: "POST", estado: 403 });
  await pedir(preguntas, { rol: "analista", metodo: "POST", estado: 403 });
  await pedir(preguntas, { rol: "evaluador", metodo: "POST", estado: 503 });
  const peticiones = [];
  let respuestaIa;
  process.env.GEMINI_API_KEY = "clave-exclusiva-ficticia-de-prueba";
  globalThis.fetch = async (destino, opciones) => {
    assert.match(destino, /generativelanguage/);
    peticiones.push(JSON.parse(opciones.body));
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(respuestaIa) }] } }] });
  };
  try {
    respuestaIa = { preguntas: [" ¿Cómo priorizarías los turnos? ", null, ""] };
    const { resultado } = await pedir(preguntas, { rol: "evaluador", metodo: "POST" });
    assert.deepEqual(resultado.preguntas, ["¿Cómo priorizarías los turnos?"]);
    assert.doesNotMatch(JSON.stringify(peticiones[0]), /camila|correo|CV_Nuevo/i);
    respuestaIa = { preguntas: [] };
    await pedir(preguntas, { rol: "evaluador", metodo: "POST", estado: 502 });
    const informe = `${ruta}/informe`;
    const nota = `${informe}/evaluacion`;
    assert.equal((await pedir(informe, { rol: "analista" })).resultado, null);
    await pedir(`${informe}/generar`, { rol: "evaluador", metodo: "POST", datos: {}, estado: 400 });
    respuestaIa = { secciones: [{ titulo: "Conclusion", contenido: "Antecedentes ficticios" }] };
    const incompleto = await pedir(`${informe}/generar`, {
      rol: "evaluador", metodo: "POST", datos: { apuntes: "Antecedentes simulados" }, estado: 502,
    });
    assert.match(incompleto.resultado.mensaje, /informe incompleto/);
    assert.equal(incompleto.resultado.generacionIa, undefined);
    assert.equal((await pedir(informe, { rol: "analista" })).resultado, null);
    respuestaIa = { secciones: (await obtenerSeccionesDeFamilia(familia)).map((titulo) => ({ titulo, contenido: "Antecedentes ficticios" })) };
    const { resultado: borrador } = await pedir(`${informe}/generar`, {
      rol: "evaluador", metodo: "POST", datos: { apuntes: "Antecedentes simulados", instrucciones: "Breve" },
    });
    assert.equal((await pedir(informe, { rol: "analista" })).resultado, null);
    await pedir(informe, { rol: "evaluador", metodo: "PUT", datos: borrador });
    await pedir(nota, { rol: "evaluador", metodo: "PUT", datos: {}, estado: 400 });
    respuestaIa = {
      puntaje_global: 65, competencias: [], fortalezas: ["Observación"], areas_de_mejora: ["Práctica"],
      recomendaciones: ["Revisar"], resumen: "Evaluación ficticia",
    };
    const { resultado: apoyo } = await pedir(`${nota}/generar`, { rol: "evaluador", metodo: "POST", datos: {} });
    assert.equal((await pedir(nota, { rol: "evaluador" })).resultado, null);
    await pedir(nota, { rol: "evaluador", metodo: "PUT", datos: apoyo });
    assert.deepEqual(await decision(), decisionAntes, "Generar y guardar apoyo no decide selección ni cambia preselección");
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
}

test("Groq integrado conserva JWT, asignación, continuidad, borradores y decisión exclusivamente humana", async () => {
  const { resultado: creada } = await pedir("/solicitudes", { rol: "analista", metodo: "POST", estado: 201,
    datos: formulario({ candidatoNombre: "Caso Groq Ficticio", candidatoCorreo: "groq-academico@example.invalid",
      candidatoTelefono: telefono, cargo: "Cargo Groq ficticio", familiaDeCargo: familia.id, profesionalResponsable: evaluador.id },
    { campo: "cv", bytes: documentoWord, mime: tipoWord, nombre: "CV_Groq_Ficticio.docx" }) });
  const base = `/solicitudes/${creada._id}`;
  const rutas = [`${base}/preguntas-entrevista/generar`, `${base}/informe/generar`, `${base}/informe/evaluacion/generar`];
  const datos = { apuntes: "Apuntes ficticios del caso académico" };
  const anteriores = Object.fromEntries(["IA_PROVEEDOR", "GROQ_API_KEY", "GROQ_ESPERAS_REINTENTO_MS", "GROQ_MODEL"].map((k) => [k, process.env[k]]));
  let peticiones = 0;
  let informeIncompleto = false;
  Object.assign(process.env, { IA_PROVEEDOR: "groq", GROQ_API_KEY: "", GROQ_MODEL: "openai/gpt-oss-20b", GROQ_ESPERAS_REINTENTO_MS: "" });
  globalThis.fetch = async (destino, opciones) => {
    assert.equal(destino, "https://api.groq.com/openai/v1/chat/completions");
    peticiones++;
    const propiedades = JSON.parse(opciones.body).response_format.json_schema.schema.properties;
    const contenido = propiedades.preguntas ? { preguntas: ["¿Cómo organizarías un turno ficticio?"] }
      : propiedades.secciones ? { secciones: propiedades.secciones.items.properties.titulo.enum.map((titulo, indice) => ({ titulo, contenido: informeIncompleto && indice < 2 ? "" : "Antecedentes ficticios para revisión humana." })) }
        : { puntaje_global: 60, competencias: propiedades.competencias.items.properties.nombre.enum.map((nombre) => ({ nombre, puntaje: 60, justificacion: "Ejemplo ficticio observado" })),
          fortalezas: ["Práctica académica"], areas_de_mejora: ["Profundizar evidencia"], recomendaciones: ["Verificar antecedentes"], resumen: "Análisis ficticio de apoyo" };
    return Response.json({ model: "openai/gpt-oss-20b", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(contenido) } }] });
  };
  try {
    for (const ruta of rutas) {
      for (const [rol, estado] of [[undefined, 401], ["analista", 403], ["ajeno", 403]]) {
        await pedir(ruta, { metodo: "POST", rol, datos, estado });
      }
    }
    await pedir(rutas[1], { rol: "evaluador", metodo: "POST", datos, estado: 503 });
    assert.equal(peticiones, 0);
    process.env.GROQ_API_KEY = "doble-local-groq-sin-credencial";
    await Solicitud.updateOne({ _id: creada._id }, { estado: "En proceso", preseleccion: calcularPreseleccion({ requisitosEstructurados: { experienciaAnios: 1 } }, {}) });
    for (const ruta of rutas) await pedir(ruta, { rol: "evaluador", metodo: "POST", datos, estado: 409 });
    assert.equal(peticiones, 0);
    await pedir(`${base}/preseleccion/continuar`, { rol: "analista", metodo: "POST", datos: { motivo: "Revisión de antecedentes ficticios" } });
    await pedir(`${base}/informe-entrevista`, { rol: "evaluador", metodo: "PUT", datos: formulario({},
      { campo: "informe", bytes: documentoWord, mime: tipoWord, nombre: "Entrevista_Groq_Ficticia.docx" }) });
    const decision = () => Solicitud.findById(creada._id).select("estado resultado preseleccion").lean();
    const antes = await decision();
    const preguntas = (await pedir(rutas[0], { rol: "evaluador", metodo: "POST", datos })).resultado;
    assert.equal(preguntas.modelo, "openai/gpt-oss-20b");
    informeIncompleto = true;
    const intentosAntes = peticiones;
    const invalido = (await pedir(rutas[1], { rol: "evaluador", metodo: "POST", datos, estado: 502 })).resultado;
    assert.match(invalido.mensaje, /informe incompleto/);
    assert.equal(invalido.generacionIa, undefined);
    assert.equal(peticiones, intentosAntes + 1);
    assert.equal((await pedir(`${base}/informe`, { rol: "evaluador" })).resultado, null);
    assert.deepEqual(await decision(), antes);
    informeIncompleto = false;
    const informe = (await pedir(rutas[1], { rol: "evaluador", metodo: "POST", datos })).resultado;
    const apoyo = (await pedir(rutas[2], { rol: "evaluador", metodo: "POST", datos })).resultado;
    assert.equal(informe.modeloIa, "openai/gpt-oss-20b");
    assert.equal(apoyo.modeloIa, "openai/gpt-oss-20b");
    assert.equal((await pedir(`${base}/informe`, { rol: "analista" })).resultado, null);
    assert.equal((await pedir(`${base}/informe/evaluacion`, { rol: "analista" })).resultado, null);
    assert.deepEqual(await decision(), antes);
    await pedir(`${base}/informe`, { rol: "analista", metodo: "PUT", datos: informe, estado: 403 });
    await pedir(`${base}/informe/evaluacion`, { rol: "analista", metodo: "PUT", datos: apoyo, estado: 403 });
    const llamadasGeneracion = peticiones;
    const lecturaAntesDesfase = (await pedir(`${base}/informe`, { rol: "evaluador" })).resultado;
    for (const [metodo, sufijo] of [["POST", "/informe/generar"], ["POST", "/informe/evaluacion/generar"], ["PUT", "/informe"], ["PUT", "/informe/evaluacion"]]) {
      await pedir(base + sufijo, { rol: "evaluador", metodo, datos: informe, estado: 426, protocoloActual: false });
    }
    assert.deepEqual((await pedir(`${base}/informe`, { rol: "evaluador" })).resultado, lecturaAntesDesfase);
    assert.equal((await pedir(`${base}/informe/evaluacion`, { rol: "evaluador" })).resultado, null);
    assert.equal(peticiones, llamadasGeneracion, "La interfaz anterior no genera ni escribe contra backend nuevo");
    const originalInforme = structuredClone(informe.generacionIa.original);
    const revisadoInforme = { ...informe, secciones: informe.secciones.map(s => ({ ...s, contenido: "Texto corregido: evidencia declarada, por profundizar" })) };
    await pedir(`${base}/informe`, { metodo: "PUT", datos: revisadoInforme, estado: 401 });
    const alterado = structuredClone(informe);
    alterado.generacionIa.original.contenido.secciones[0].contenido = "Original falsificado";
    await pedir(`${base}/informe`, { rol: "evaluador", metodo: "PUT", datos: alterado, estado: 400 });
    await pedir(`${base}/informe`, { rol: "evaluador", metodo: "PUT", datos: { ...revisadoInforme, apuntes: {} }, estado: 400 });
    await pedir(`${base}/informe`, { rol: "evaluador", metodo: "PUT", datos: { ...revisadoInforme, instrucciones: "x".repeat(2001) }, estado: 400 });
    const guardado = (await pedir(`${base}/informe`, { rol: "evaluador", metodo: "PUT", datos: { ...revisadoInforme, estado: "borrador" } })).resultado;
    assert.equal(guardado.estado, "borrador");
    assert.deepEqual(guardado.secciones, revisadoInforme.secciones);
    assert.deepEqual(guardado.revisionIa.original, originalInforme);
    assert.equal(guardado.revisionIa.originalVerificado, true);
    assert.equal(guardado.revisionIa.revisadoPor._id, evaluador.id);
    assert.ok(guardado.revisionIa.revisadoEn);
    assert.deepEqual((await pedir(`${base}/informe`, { rol: "analista" })).resultado, guardado);
    const segundaEdicion = { ...guardado, secciones: guardado.secciones.map(s => ({ ...s, contenido: "Segunda revisión humana" })) };
    const posterior = (await pedir(`${base}/informe`, { rol: "admin", metodo: "PUT", datos: segundaEdicion })).resultado;
    assert.deepEqual(posterior.revisionIa.original, originalInforme);
    assert.equal(posterior.revisionIa.revisadoPor._id, administradora.id);
    const historialInforme = await Informe.findOne({ solicitud: creada._id }).select("+historialIa");
    assert.deepEqual(historialInforme.historialIa[0].contenido.secciones, guardado.secciones);
    const revisadoApoyo = { ...apoyo, resumen: "La evidencia es declarada; profundizar antes de valorar", competencias: apoyo.competencias.map(c => ({ ...c, justificacion: "Información insuficiente; explorar ejemplos concretos" })), fortalezas: ["Describe un ejercicio ficticio"], areasDeMejora: ["Aspectos por profundizar, sin presumir carencias"], recomendaciones: ["Contrastar evidencia en entrevista"] };
    await pedir(`${base}/informe/evaluacion`, { rol: "evaluador", metodo: "PUT", datos: { ...revisadoApoyo, puntajeGlobal: 99 }, estado: 400 });
    await pedir(`${base}/informe/evaluacion`, { rol: "evaluador", metodo: "PUT", datos: { ...revisadoApoyo, resumen: "" }, estado: 400 });
    const apoyoRevisado = (await pedir(`${base}/informe/evaluacion`, { rol: "evaluador", metodo: "PUT", datos: revisadoApoyo })).resultado;
    assert.equal(apoyoRevisado.resumen, revisadoApoyo.resumen);
    assert.deepEqual(apoyoRevisado.revisionIa.original.contenido, apoyo.generacionIa.original.contenido);
    assert.deepEqual(apoyoRevisado.competencias.map(c => c.puntaje), apoyo.competencias.map(c => c.puntaje));
    assert.equal(apoyoRevisado.revisionIa.revisadoPor._id, evaluador.id);
    const recargado = (await pedir(`${base}/informe/evaluacion`, { rol: "evaluador" })).resultado;
    assert.deepEqual(recargado, apoyoRevisado);
    for (const [metodo, sufijo] of [["PUT", "/informe"], ["PUT", "/informe/evaluacion"]]) {
      await pedir(base + sufijo, { rol: "admin", metodo, datos: recargado, estado: 426, protocoloActual: false });
    }
    assert.deepEqual((await pedir(`${base}/informe/evaluacion`, { rol: "evaluador" })).resultado, recargado, "Pestaña antigua no puede eliminar original/revisión ya persistidos");
    const nuevaRevision = (await pedir(`${base}/informe/evaluacion`, { rol: "admin", metodo: "PUT", datos: { ...recargado, resumen: "Nueva corrección textual" } })).resultado;
    assert.deepEqual(nuevaRevision.revisionIa.original, apoyoRevisado.revisionIa.original);
    assert.equal((await Solicitud.findById(creada._id).select("+historialEvaluacionesIa")).historialEvaluacionesIa.length, 1);
    await Solicitud.updateOne({ _id: creada._id }, { $unset: { "evaluacionIa.revisionIa": 1 } });
    const legado = (await pedir(`${base}/informe/evaluacion`, { rol: "admin", metodo: "PUT", datos: { ...nuevaRevision, resumen: "Revisión de registro histórico sin original" } })).resultado;
    assert.equal(legado.revisionIa.originalVerificado, false);
    assert.equal(legado.revisionIa.original.contenido.resumen, nuevaRevision.resumen);
    assert.equal(peticiones, llamadasGeneracion, "Editar, comparar, guardar y recargar no llama al proveedor");
    assert.equal((await pedir(`${base}/informe/evaluacion`, { rol: "analista" })).resultado.modeloIa, "openai/gpt-oss-20b");
    assert.deepEqual(await decision(), antes, "Guardar sugerencias de Groq no decide contratación, rechazo ni preselección");
    const llamadasAntes = peticiones;
    await Solicitud.updateOne({ _id: creada._id }, { estado: "Finalizada", resultado: "Rechazada" });
    for (const ruta of rutas) await pedir(ruta, { rol: "admin", metodo: "POST", datos, estado: 409 });
    assert.equal(peticiones, llamadasAntes);
    assert.equal((await decision()).resultado, "Rechazada");
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of Object.entries(anteriores)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    await pedir(base, { rol: "admin", metodo: "DELETE" });
  }
});

test("regresión EP2: postulación general, solicitud manual, carpeta local y archivos antiguos", async () => {
  const ip = "192.0.2.24";
  const persona = { nombre: "Persona Simulada", correo: "general@example.invalid", telefono,
    cargo: "Cargo de demostración", familiaDeCargo: familia.id };
  const enviar = (datos, estado) => pedir("/postulaciones", { metodo: "POST", datos, estado, ip });
  await enviar(formulario({ ...persona, sitioWeb: "bot" }), 201);
  await enviar(postular(null, undefined, { ...persona, nombre: "A" }), 400);
  await enviar(postular(null, undefined, { ...persona, correo: "incorrecto" }), 400);
  await enviar(postular(null, undefined, { ...persona, telefono: "incorrecto" }), 400);
  await enviar(postular(null, undefined, { ...persona, cargo: "" }), 400);
  await enviar(postular(null, undefined, { ...persona, familiaDeCargo: "incorrecta" }), 400);
  await enviar(postular(null, undefined, { ...persona, familiaDeCargo: new mongoose.Types.ObjectId().toString() }), 400);
  await enviar(postular(null, undefined, persona), 201);
  await enviar(postular(null, undefined, persona), 409);
  const candidato = await Candidato.findOne({ correo: persona.correo });
  const general = await Solicitud.findOne({ candidato: candidato.id });
  try {
    await pedir(`/solicitudes/${general.id}/carpeta`, { rol: "analista" });
    await pedir(`/archivos/${candidato.cvArchivoId}`, { rol: "analista" });
    await pedir(`/archivos/${candidato.cvArchivoId}`, { rol: "evaluador", estado: 403 });
  } finally {
    await pedir(`/solicitudes/${general.id}`, { rol: "admin", metodo: "DELETE" });
  }

  const manual = { candidatoNombre: persona.nombre, candidatoCorreo: "manual@example.invalid",
    candidatoTelefono: telefono, familiaDeCargo: familia.id, cargo: persona.cargo, profesionalResponsable: evaluador.id };
  const subir = { campo: "cv", bytes: documentoWord, mime: tipoWord, nombre: "CV.docx" };
  const crear = (datos, estado) => pedir("/solicitudes", { rol: "analista", metodo: "POST", datos, estado });
  await crear(formulario({}), 400);
  await crear(formulario({ ...manual, profesionalResponsable: analista.id }, subir), 400);
  await crear(formulario({ ...manual, candidatoTelefono: "incorrecto" }, subir), 400);
  const { resultado: existente } = await crear(formulario(manual, subir), 201);
  const ruta = `/solicitudes/${existente._id}`;
  try {
    await pedir(`/archivos/${existente.candidato.cvArchivoId._id}`, { rol: "evaluador" });
    await pedir(`/archivos/${existente.candidato.cvArchivoId._id}`, { rol: "ajeno", estado: 403 });
    await pedir(ruta, { rol: "analista", metodo: "PUT", datos: formulario(manual, subir) });
    await pedir(`${ruta}/informe-entrevista`, { rol: "evaluador", metodo: "PUT", datos: formulario({}), estado: 400 });
    await pedir(`${ruta}/informe-entrevista`, { rol: "evaluador", metodo: "PUT",
      datos: formulario({}, { ...subir, campo: "informe", nombre: "Informe.docx" }) });
    await pedir(`${ruta}/carpeta`, { rol: "evaluador" });
  } finally {
    await pedir(ruta, { rol: "admin", metodo: "DELETE" });
  }
});

test("un fallo al persistir el CV revierte el alta y permite reintentar", async (contexto) => {
  const ofertaId = await solicitudesPublicadas();
  const postulante = { nombre: "Persona Prueba", correo: "reintento@example.invalid" };
  const opciones = { metodo: "POST", ip: "192.0.2.25" };
  const solicitudesAntes = await Solicitud.countDocuments({ oferta: ofertaId });
  const archivosAntes = await Archivo.countDocuments();
  const fallo = contexto.mock.method(Archivo.prototype, "save", async () => { throw new Error("Falla ficticia"); });
  await pedir("/postulaciones", { ...opciones, datos: postular(ofertaId, undefined, postulante), estado: 503 });
  assert.equal(await Candidato.exists({ correo: postulante.correo }), null);
  assert.equal(await Solicitud.countDocuments({ oferta: ofertaId }), solicitudesAntes);
  assert.equal(await Archivo.countDocuments(), archivosAntes);
  assert.equal(await NotificacionEmail.countDocuments({ destinatario: postulante.correo }), 0);
  fallo.mock.restore();
  await pedir("/postulaciones", { ...opciones, datos: postular(ofertaId, undefined, postulante), estado: 201 });
  assert.equal(await Solicitud.countDocuments({ oferta: ofertaId }), solicitudesAntes + 1);
});

test("descarga las pautas maestras por familia con JWT y asignación", async () => {
  const candidato = await Candidato.create({ nombre, correo: "pauta@example.invalid", telefono });
  const crear = (familiaDeCargo) => Solicitud.create({
    candidato: candidato.id, familiaDeCargo, cargo: "Cargo ficticio", profesionalResponsable: evaluador.id,
  });
  for (const [nombre, carpeta, sufijo] of [
    ["Operaciones", "operaciones", "Operaciones"],
    ["Administración", "administracion", "Administracion"],
    ["Atención al Cliente", "atencion-cliente", "Atencion_Al_Cliente"],
    ["Ventas", "ventas", "Ventas"],
  ]) {
    const pautaEntrevista = `${carpeta}/pauta_entrevista.docx`;
    const familiaActual = carpeta === "operaciones" ? familia : await Familia.create({ nombre, pautaEntrevista });
    const solicitud = await crear(familiaActual.id);
    const ruta = `/solicitudes/${solicitud.id}/pauta-entrevista`;
    const esperado = await readFile(new URL(`../plantillas/${pautaEntrevista}`, import.meta.url));
    const roles = carpeta === "operaciones" ? ["analista", "admin", "evaluador"] : ["evaluador"];
    for (const rol of roles) {
      const { resultado, headers } = await pedir(ruta, { rol });
      assert.deepEqual(resultado, esperado);
      assert.equal(headers.get("content-type"), tipoWord);
      assert.equal(headers.get("content-disposition"), `attachment; filename="Pauta_Entrevista_${sufijo}.docx"`);
      assert.equal(headers.get("cache-control"), "private, no-store");
    }
    if (carpeta === "operaciones") {
      await pedir(ruta, { estado: 401 });
      await pedir(ruta, { rol: "ajeno", estado: 403 });
      const consulta = new URLSearchParams({ ruta: "../../package.json", pautaEntrevista: "ventas/pauta_entrevista.docx" });
      assert.deepEqual((await pedir(`${ruta}?${consulta}`, { rol: "evaluador" })).resultado, esperado);
    }
  }
  const sinPauta = await Familia.create({ nombre: "Familia ficticia sin pauta" });
  const solicitudSinPauta = await crear(sinPauta.id);
  const expedienteSinPauta = (await pedir(`/solicitudes/${solicitudSinPauta.id}/carpeta`, { rol: "admin" })).resultado;
  assert.equal(expedienteSinPauta.carpeta, null);
  assert.deepEqual(expedienteSinPauta.documentos, { cv: null, informe: null, transcripcion: null, pauta: false });
  const ruta = `/solicitudes/${solicitudSinPauta.id}/pauta-entrevista`;
  const { resultado: error } = await pedir(ruta, { rol: "admin", estado: 404 });
  assert.match(error.mensaje, /no tiene una pauta/);
  for (const pautaEntrevista of [
    "../package.json", "operaciones/../ventas/pauta_entrevista.docx",
    String.raw`operaciones\..\ventas\pauta_entrevista.docx`, "operaciones/plantilla_informe.xlsx",
    "C:/privado/pauta_entrevista.docx",
  ]) {
    await Familia.findByIdAndUpdate(sinPauta.id, { pautaEntrevista });
    assert.deepEqual((await pedir(ruta, { rol: "admin", estado: 404 })).resultado, error);
  }
  await pedir("/solicitudes/no-existe/pauta-entrevista", { rol: "admin", estado: 404 });
  await pedir(`/solicitudes/${new mongoose.Types.ObjectId()}/pauta-entrevista`, { rol: "admin", estado: 404 });
});

test("reemplaza únicamente el CV de la solicitud y valida PDF, permisos y archivos previos", async () => {
  const oferta = await solicitudesPublicadas();
  await pedir("/postulaciones", {
    metodo: "POST", estado: 201, ip: "192.0.2.26",
    datos: postular(oferta, undefined, { nombre: "Benjamin Ficticio", correo: "benjamin@example.invalid" }),
  });
  const original = await Solicitud.findOne({ oferta });
  await Solicitud.findByIdAndUpdate(original.id, { profesionalResponsable: evaluador.id, estado: "Finalizada", resultado: "Aprobada" });
  const ruta = `/solicitudes/${original.id}`;
  const antes = (await pedir(ruta + "/carpeta", { rol: "analista" })).resultado;
  const cuentaSolicitudes = await Solicitud.countDocuments();
  const cuentaCandidatos = await Candidato.countDocuments();
  const archivo = (bytes = pdfReal, nombre = "CV_Benjamin_Ficticio.pdf", mime = "application/pdf") =>
    formulario({}, { campo: "cv", bytes, nombre, mime });
  const reemplazar = (rol, datos, estado = 200) => pedir(ruta + "/cv", { rol, metodo: "PUT", datos, estado });
  await reemplazar(undefined, archivo(), 401);
  await reemplazar("evaluador", archivo(), 403);
  await reemplazar("ajeno", archivo(), 403);
  await reemplazar("analista", formulario({}), 400);
  await reemplazar("analista", archivo(documentoWord, "CV.docx", tipoWord), 400);
  await reemplazar("analista", archivo(pdfReal, "CV.pdf", "application/octet-stream"), 400);
  await reemplazar("analista", archivo("firma incorrecta"), 400);
  await reemplazar("analista", archivo("%PDF-1.4\nDocumento trucado"), 400);
  await reemplazar("analista", archivo(Buffer.alloc(5 * 1024 * 1024 + 1)), 400);
  assert.equal(String((await Solicitud.findById(original.id)).cvPostulacion), String(original.cvPostulacion));
  const { resultado: analistaCv } = await reemplazar("analista", archivo());
  assert.equal(analistaCv.cvArchivo.nombreOriginal, "CV_Benjamin_Ficticio.pdf");
  const { resultado: adminCv } = await reemplazar("admin", archivo(pdfReal, "CV_corregido.pdf"));
  const id = adminCv.cvArchivo._id;
  await pedir(`/archivos/${original.cvPostulacion}`, { rol: "admin", estado: 404 });
  await pedir(`/archivos/${analistaCv.cvArchivo._id}`, { rol: "admin", estado: 404 });
  assert.deepEqual((await pedir(`/archivos/${id}`, { rol: "evaluador" })).resultado, pdfReal);
  const despues = (await pedir(ruta + "/carpeta", { rol: "analista" })).resultado;
  assert.equal(despues.carpeta, antes.carpeta);
  assert.deepEqual(despues.candidato, antes.candidato);
  assert.deepEqual(despues.oferta, antes.oferta);
  assert.equal(despues.solicitudId, antes.solicitudId);
  assert.equal(despues.estado, "Finalizada");
  assert.equal((await Solicitud.findById(original.id)).resultado, "Aprobada");
  assert.equal(despues.documentos.cv._id, id);
  assert.equal(await Solicitud.countDocuments(), cuentaSolicitudes);
  assert.equal(await Candidato.countDocuments(), cuentaCandidatos);

  const candidato = await Candidato.findById(original.candidato);
  const compartido = await Archivo.create({
    tipo: "cv", candidatoId: candidato.id, datos: pdfReal, nombreOriginal: "CV_Anterior.pdf",
    mimeType: "application/pdf", tamano: pdfReal.length,
  });
  candidato.cvArchivoId = compartido._id;
  await candidato.save();
  const anterior = await Solicitud.create({ candidato: candidato.id, familiaDeCargo: familia.id, cargo: "Cargo anterior" });
  const otra = await Solicitud.create({ candidato: candidato.id, familiaDeCargo: familia.id, cargo: "Otra solicitud" });
  await pedir(`/solicitudes/${anterior.id}/cv`, { rol: "analista", metodo: "PUT", datos: archivo() });
  const carpeta = async (solicitud) => (await pedir(`/solicitudes/${solicitud.id}/carpeta`, { rol: "analista" })).resultado;
  assert.notEqual((await carpeta(anterior)).documentos.cv._id, compartido.id);
  assert.equal((await carpeta(otra)).documentos.cv._id, compartido.id);
});

test("preselección de una postulación es privada, trazable y bloquea IA hasta continuidad explícita", async () => {
  const { resultado: oferta } = await pedir("/ofertas", { metodo: "POST", rol: "analista", estado: 201, datos: {
    ...datosOferta("Operaciones · preselección ficticia"),
    requisitosEstructurados: { nivelEstudios: "tecnico", experienciaAnios: 1, conocimientos: ["Excel"] },
    requisitosDeseables: { industrias: ["acuícola"] },
  } });
  await pedir(`/ofertas/${oferta._id}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true } });
  const postulante = { correo: "preseleccion@example.invalid", antecedentes: JSON.stringify({ experienciaAnios: 0, conocimientos: ["Excel"], edad: 23 }) };
  let llamadasIa = 0;
  process.env.GEMINI_API_KEY = "clave-exclusiva-ficticia-de-prueba";
  globalThis.fetch = async () => {
    llamadasIa += 1;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ preguntas: ["¿Cómo validas un reporte?"] }) }] } }] });
  };
  try {
    await pedir("/postulaciones", { metodo: "POST", datos: postular(oferta._id, undefined, { ...postulante, antecedentes: "{" }), estado: 400, ip: "192.0.2.77" });
    const { resultado: confirmacion } = await pedir("/postulaciones", {
      metodo: "POST", datos: postular(oferta._id, undefined, postulante), estado: 201, ip: "192.0.2.77",
    });
    assert.equal(confirmacion.preseleccion, undefined);
    const solicitud = await Solicitud.findOne({ oferta: oferta._id });
    assert.equal(solicitud.estado, "Pendiente");
    assert.equal(solicitud.preseleccion.estadoPreseleccion, "no_cumple");
    await Solicitud.updateOne({ _id: solicitud._id }, { profesionalResponsable: evaluador._id });
    const base = `/solicitudes/${solicitud.id}`;
    const ruta = `${base}/preseleccion`;
    await pedir(ruta, { estado: 401 });
    await pedir(ruta, { rol: "ajeno", estado: 403 });
    await pedir("/solicitudes/no-existe/preseleccion", { rol: "admin", estado: 404 });
    const { resultado } = await pedir(ruta, { rol: "evaluador" });
    assert.deepEqual(resultado.antecedentes, { experienciaAnios: 0, conocimientos: ["Excel"] });
    assert.equal(resultado.preseleccion.porcentajeCoincidencia, 27);
    await pedir(`${base}/preguntas-entrevista/generar`, { metodo: "POST", rol: "evaluador", datos: {}, estado: 409 });
    await pedir(`${base}/informe/generar`, { metodo: "POST", rol: "evaluador", datos: { apuntes: "Apuntes ficticios de entrevista" }, estado: 409 });
    await pedir(`${base}/informe/evaluacion/generar`, { metodo: "POST", rol: "evaluador", datos: {}, estado: 409 });
    await pedir(`${base}/informe/evaluacion`, { metodo: "PUT", rol: "evaluador", datos: {}, estado: 409 });
    assert.equal(llamadasIa, 0);
    const continuar = (rol, datos, estado) => pedir(`${ruta}/continuar`, { metodo: "POST", rol, datos, estado });
    await continuar("evaluador", { motivo: "Revisión" }, 403);
    await continuar("analista", {}, 400);
    const { resultado: autorizado } = await continuar("analista", { motivo: "Revisar certificado con el postulante" }, 200);
    assert.equal(autorizado.preseleccion.estadoPreseleccion, "no_cumple");
    assert.equal(autorizado.preseleccion.continuidad.usuario, analista.id);
    assert.equal(llamadasIa, 0);
    const { resultado: apoyo } = await pedir(`${base}/preguntas-entrevista/generar`, { metodo: "POST", rol: "evaluador", datos: {} });
    assert.deepEqual(apoyo.preguntas, ["¿Cómo validas un reporte?"]);
    assert.equal(apoyo.preguntasVerificacion.length, 2);
    assert.ok(apoyo.preguntasVerificacion.some(({ requisito, motivo }) => /Experiencia mínima/.test(requisito) && motivo === "No cumple"));
    await continuar("analista", { motivo: "Intento duplicado" }, 409);
    const recalcular = (datos, estado = 200) => pedir(`${ruta}/recalcular`, { metodo: "POST", rol: "admin", datos, estado });
    await recalcular({ motivo: "Dato inválido", antecedentes: { experienciaAnios: -1 } }, 400);
    const { resultado: recalculada } = await recalcular({ motivo: "Acreditó estudios y experiencia", antecedentes: {
      nivelEstudios: "tecnico", experienciaAnios: 1, conocimientos: ["Excel"],
    } });
    assert.equal(recalculada.preseleccion.estadoPreseleccion, "cumple");
    assert.equal(recalculada.preseleccion.continuidad, undefined);
    const { resultado: actualizado } = await pedir(ruta, { rol: "analista" });
    assert.equal(actualizado.historial[0].resultadoAnterior.continuidad.usuario, analista.id);
    const { resultado: detalle } = await pedir(base, { rol: "analista" });
    assert.equal(detalle.estado, "Pendiente");
    assert.equal(detalle.resultado, null);
    assert.equal(detalle.antecedentesPreseleccion, undefined);
    await Solicitud.updateOne({ _id: solicitud._id }, { estado: "Finalizada" });
    await recalcular({ motivo: "Cierre" }, 409);
    assert.equal(llamadasIa, 1);
  } finally {
    delete process.env.GEMINI_API_KEY;
    globalThis.fetch = realFetch;
  }
});

test("un fallo interno de MongoDB devuelve un error público sin detalles del controlador", async (contexto) => {
  contexto.mock.method(Solicitud, "findById", () => {
    throw new Error("Detalle interno simulado");
  });
  const id = new mongoose.Types.ObjectId();
  const { resultado } = await pedir(`/solicitudes/${id}`, { rol: "analista", estado: 500 });
  assert.deepEqual(resultado, { mensaje: "Error al obtener la solicitud" });
});

test("tres postulaciones ficticias conservan 100 %, 80 % y 80 % con resultados distintos", async () => {
  const reglas = { nivelEstudios: "tecnico", carreras: ["Acuicultura"], experienciaAnios: 1, conocimientos: ["Excel"] };
  const { resultado: oferta } = await pedir("/ofertas", { metodo: "POST", rol: "analista", estado: 201, datos: {
    ...datosOferta("Operaciones ficticias · auditoría"), requisitosEstructurados: reglas,
    requisitosDeseables: { conocimientos: ["SAP"] },
  } });
  await pedir(`/ofertas/${oferta._id}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true } });
  const escenarios = [[1, "cumple", 100], [0, "no_cumple", 80], [undefined, "revision", 80]];
  for (const [indice, [experienciaAnios, esperado, porcentaje]] of escenarios.entries()) {
    const correoFicticio = `auditoria-${indice}@example.invalid`;
    const antecedentes = { nivelEstudios: "tecnico", carrera: "Acuicultura", experienciaAnios, conocimientos: ["Excel", "SAP"] };
    await pedir("/postulaciones", { metodo: "POST", estado: 201, ip: `192.0.2.${105 + indice}`, datos: postular(oferta._id, undefined, {
      nombre: `Caso académico ficticio ${indice + 1}`, correo: correoFicticio, antecedentes: JSON.stringify(antecedentes),
    }) });
    const solicitud = await Solicitud.findOne({ oferta: oferta._id, correoPostulacion: correoFicticio });
    assert.ok(solicitud);
    const { resultado: { preseleccion } } = await pedir(`/solicitudes/${solicitud.id}/preseleccion`, { rol: "analista" });
    assert.equal(preseleccion.estadoPreseleccion, esperado);
    assert.equal(preseleccion.porcentajeCoincidencia, porcentaje);
    assert.equal(solicitud.resultado, null);
    assert.equal(solicitud.evaluacionIa, null);
  }
});

test("preguntas de entrevista verifican experiencia pendiente, conservan la clasificación y minimizan el contexto de Gemini", async () => {
  const candidato = await Candidato.create({ nombre: "Persona Caso Ficticio", correo: "preguntas@example.invalid", telefono });
  const oferta = {
    requisitosEstructurados: { experienciaAnios: 1, nivelEstudios: "tecnico", carreras: ["Técnico en acuicultura"], conocimientos: ["Excel intermedio"] },
    requisitosDeseables: { conocimientos: ["SAP"] },
  };
  const antecedentes = { nivelEstudios: "tecnico", conocimientos: ["Excel intermedio", "SAP"], carrera: "Técnico en acuicultura" };
  const preliminar = calcularPreseleccion(oferta, antecedentes);
  const solicitud = await Solicitud.create({
    cargo: "Analista de Operaciones", familiaDeCargo: familia._id, candidato: candidato._id,
    profesionalResponsable: evaluador._id, estado: "En proceso",
    antecedentesPreseleccion: antecedentes, preseleccion: preliminar,
  });
  const ruta = `/solicitudes/${solicitud.id}/preguntas-entrevista/generar`;
  const generar = (estado = 200, rol = "evaluador") => pedir(ruta, { metodo: "POST", rol, estado });
  const entradas = [];
  let respuesta = { preguntas: ["¿Cómo priorizas turnos?", "¿Cómo priorizas turnos?", "¿Cuál es tu religión?", "¿Cuál es tu puntaje?"] };
  process.env.GEMINI_API_KEY = "clave-exclusiva-ficticia-de-prueba";
  globalThis.fetch = async (_url, opciones) => {
    entradas.push(JSON.parse(opciones.body));
    if (respuesta instanceof Error) throw respuesta;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(respuesta) }] } }] });
  };
  try {
    await generar(403, "ajeno");
    await generar(409);
    assert.equal(entradas.length, 0);
    await pedir(`/solicitudes/${solicitud.id}/preseleccion/continuar`, {
      rol: "analista", metodo: "POST", datos: { motivo: "Motivo privado de prueba" },
    });
    const antes = await Solicitud.findById(solicitud.id).lean();
    const { resultado } = await generar();
    assert.deepEqual(resultado.preguntas, ["¿Cómo priorizas turnos?"]);
    assert.deepEqual(resultado.preguntasVerificacion.map(({ motivo }) => motivo), ["Pendiente"]);
    assert.match(resultado.preguntasVerificacion[0].requisito, /Experiencia mínima: 1/);
    assert.match(resultado.preguntasVerificacion[0].pregunta, /trabajos, prácticas o proyectos.*duración.*responsabilidades/);
    const entrada = entradas[0].contents[0].parts[0].text;
    assert.deepEqual(JSON.parse(entrada), {
      cargo: solicitud.cargo, familia: familia.nombre, tiposVerificacion: ["experiencia: Pendiente"], continuidadAutorizada: true,
    });
    assert.doesNotMatch(JSON.stringify(entradas), /Persona Caso Ficticio|preguntas@example|Técnico en acuicultura|Motivo privado|Excel intermedio/);
    assert.equal(antes.preseleccion.estadoPreseleccion, "revision");
    assert.equal(antes.preseleccion.porcentajeCoincidencia, 80);
    respuesta = { preguntas: [null, "¿Tienes hijos?"] };
    const { resultado: invalido } = await generar();
    assert.deepEqual(invalido.preguntas, []);
    assert.deepEqual(invalido.preguntasVerificacion, resultado.preguntasVerificacion);
    assert.match(invalido.aviso, /no pudo generar preguntas generales/);
    respuesta = new Error("Fallo simulado");
    const { resultado: sinIa } = await generar();
    assert.deepEqual(sinIa, invalido);
    assert.deepEqual(await Solicitud.findById(solicitud.id).lean(), antes);

    await Solicitud.updateOne({ _id: solicitud._id }, { preseleccion: calcularPreseleccion(oferta, { ...antecedentes, experienciaAnios: 1 }) });
    respuesta = { preguntas: ["¿Cómo verificas un informe?"] };
    const { resultado: cumple } = await generar();
    assert.deepEqual(cumple.preguntasVerificacion, []);
    assert.deepEqual(cumple.preguntas, respuesta.preguntas);
    respuesta = {};
    await generar(502);
    await Solicitud.updateOne({ _id: solicitud._id }, { estado: "Finalizada" });
    const llamadasAntesDelCierre = entradas.length;
    await generar(409);
    assert.equal(entradas.length, llamadasAntesDelCierre);
  } finally {
    delete process.env.GEMINI_API_KEY;
    globalThis.fetch = realFetch;
  }
});

test("simulación registra postulación y cambios de responsable sin duplicados ni datos privados en la API", async () => {
  const oferta = await solicitudesPublicadas();
  const correoFicticio = "notificacion@example.invalid";
  const persona = { correo: correoFicticio };
  const enviar = (datos, ip) => realFetch(url + "/postulaciones", {
    method: "POST", body: datos, headers: { "X-Forwarded-For": ip },
  });
  let red = 0;
  const modoAnterior = process.env.MAIL_MODE;
  const habilitacionAnterior = process.env.MAIL_ENABLE_REAL_SEND;
  // Sin MAIL_MODE=resend todo queda simulado aunque se pida el envío real.
  process.env.MAIL_MODE = "simulation";
  process.env.MAIL_ENABLE_REAL_SEND = "true";
  globalThis.fetch = async () => { red += 1; throw new Error("Red no permitida en simulación"); };
  try {
    assert.equal((await enviar(postular(oferta, null, persona), "192.0.2.120")).status, 400);
    assert.equal(await NotificacionEmail.countDocuments({ destinatario: correoFicticio }), 0);
    const respuestas = await Promise.all([
      enviar(postular(oferta, undefined, persona), "192.0.2.121"),
      enviar(postular(oferta, undefined, persona), "192.0.2.122"),
    ]);
    assert.deepEqual(respuestas.map((r) => r.status).sort(), [201, 409]);
    assert.deepEqual(await respuestas.find((r) => r.status === 201).json(), { mensaje: "Postulación recibida" });
    const solicitud = await Solicitud.findOne({ oferta, correoPostulacion: correoFicticio });
    const filtro = { solicitud: solicitud._id };
    let registros = await NotificacionEmail.find({ ...filtro, tipo: "postulacion" });
    assert.equal(registros.length, 1);
    assert.equal(registros[0].destinatario, correoFicticio);
    assert.equal(registros[0].estado, "simulada");
    // Aviso de nueva postulación a cada analista, sin datos del CV.
    const avisos = await NotificacionEmail.find({ ...filtro, tipo: "nueva_postulacion" });
    const analistas = await Usuario.find({ rol: "analista" }, "correo");
    assert.deepEqual(avisos.map((a) => a.destinatario).sort(), analistas.map((a) => a.correo).sort());
    assert.ok(avisos.every((a) => a.estado === "simulada"));
    const enviadosAntes = await NotificacionEmail.countDocuments(filtro);
    const ruta = `/solicitudes/${solicitud.id}`;
    const asignar = (responsable, rol = "analista", estado = 200, adjunto) => pedir(ruta, {
      metodo: "PUT", rol, estado, datos: formulario({ candidatoNombre: nombre, candidatoCorreo: correoFicticio,
        candidatoTelefono: telefono, familiaDeCargo: familia.id, cargo: solicitud.cargo, profesionalResponsable: responsable }, adjunto),
    });
    await asignar(evaluador.id, "evaluador", 403);
    await asignar("000000000000000000000010", "analista", 400);
    assert.equal(await NotificacionEmail.countDocuments(filtro), enviadosAntes);
    await Promise.all([asignar(evaluador.id), asignar(evaluador.id)]);
    await asignar(evaluador.id);
    const adjunto = { campo: "cv", bytes: pdf, mime: "application/pdf", nombre: "CV_Ficticio.pdf" };
    await asignar(ajeno.id, "admin", 200, adjunto);
    await asignar(ajeno.id, "admin", 200, adjunto);
    registros = await NotificacionEmail.find({ ...filtro, tipo: "asignacion" }).sort({ createdAt: 1 });
    assert.deepEqual(registros.map((r) => r.destinatario), [evaluador.correo, ajeno.correo]);
    const { resultado: detalle } = await pedir(ruta, { rol: "analista" });
    assert.deepEqual(detalle.notificacionesEmail, [{ tipo: "postulacion", estado: "simulada" },
      { tipo: "nueva_postulacion", estado: "simulada" }, { tipo: "asignacion", estado: "simulada" }]);
    assert.deepEqual((await pedir(ruta, { rol: "ajeno" })).resultado.notificacionesEmail, [{ tipo: "asignacion", estado: "simulada" }]);
    await pedir(ruta, { rol: "evaluador", estado: 403 });
    assert.equal(red, 0);
    await pedir(ruta, { rol: "admin", metodo: "DELETE" });
    assert.equal(await NotificacionEmail.countDocuments(filtro), 0);
  } finally {
    globalThis.fetch = realFetch;
    process.env.MAIL_MODE = modoAnterior;
    if (habilitacionAnterior === undefined) delete process.env.MAIL_ENABLE_REAL_SEND;
    else process.env.MAIL_ENABLE_REAL_SEND = habilitacionAnterior;
  }
});

test("fallo del registro no revierte la postulación y fallo de proveedor simulado se sanitiza", async (t) => {
  const oferta = await solicitudesPublicadas();
  const destinatario = "fallo-notificacion@example.invalid";
  const mockRegistro = t.mock.method(NotificacionEmail, "create", async () => { throw new Error("Detalle interno ficticio"); });
  await pedir("/postulaciones", { metodo: "POST", estado: 201, ip: "192.0.2.123", datos: postular(oferta, undefined, { correo: destinatario }) });
  mockRegistro.mock.restore();
  const solicitud = await Solicitud.findOne({ oferta, correoPostulacion: destinatario });
  assert.ok(solicitud?.cvPostulacion);
  const evento = { tipo: "postulacion", solicitud: solicitud._id, destinatario, nombre, cargo: solicitud.cargo,
    ubicacion: "Puerto Montt", claveIdempotencia: `prueba/${solicitud.id}` };
  const entorno = { MAIL_MODE: "resend", MAIL_ENABLE_REAL_SEND: "true", RESEND_API_KEY: "clave-ficticia",
    MAIL_FROM: "prueba@example.invalid", MAIL_TEST_RECIPIENT: destinatario };
  const simulada = { ...evento, claveIdempotencia: `predeterminado/${solicitud.id}` };
  await registrarNotificacion(simulada, { entorno: {}, transporte: () => assert.fail("La simulación no llama al proveedor") });
  assert.equal((await NotificacionEmail.findOne({ claveIdempotencia: simulada.claveIdempotencia })).estado, "simulada");
  const fueraLista = { ...evento, claveIdempotencia: `fuera-lista/${solicitud.id}` };
  const transporteProhibido = t.mock.fn();
  await registrarNotificacion(fueraLista, {
    entorno: { ...entorno, MAIL_TEST_RECIPIENT: "otra-cuenta@example.invalid" }, transporte: transporteProhibido,
  });
  assert.equal(transporteProhibido.mock.callCount(), 0);
  const rechazada = await NotificacionEmail.findOne({ claveIdempotencia: fueraLista.claveIdempotencia });
  assert.equal(rechazada.estado, "fallida");
  assert.equal(rechazada.motivoError, "DESTINATARIO_NO_AUTORIZADO");
  await registrarNotificacion({ ...evento, claveIdempotencia: `deshabilitado/${solicitud.id}` }, {
    entorno: { ...entorno, MAIL_ENABLE_REAL_SEND: "false" }, transporte: transporteProhibido,
  });
  assert.equal((await NotificacionEmail.findOne({ claveIdempotencia: `deshabilitado/${solicitud.id}` })).motivoError, "ENVIO_NO_HABILITADO");
  let peticiones = 0;
  let solicitudProveedor;
  const transporte = crearTransporteResend(async (destino, opciones) => {
    peticiones += 1;
    const { estado } = await NotificacionEmail.findOne({ claveIdempotencia: evento.claveIdempotencia });
    solicitudProveedor = { destino, estado, clave: opciones.headers["Idempotency-Key"], destinatarios: JSON.parse(opciones.body).to };
    return new Response("Detalle ficticio de proveedor", { status: 503 });
  });
  await registrarNotificacion(evento, { entorno, transporte });
  await registrarNotificacion(evento, { entorno, transporte });
  assert.equal(peticiones, 1);
  assert.deepEqual(solicitudProveedor, { destino: "https://api.resend.com/emails", estado: "pendiente",
    clave: evento.claveIdempotencia, destinatarios: [destinatario] });
  const registro = await NotificacionEmail.findOne({ claveIdempotencia: evento.claveIdempotencia }).lean();
  assert.equal(registro.estado, "fallida");
  assert.equal(registro.motivoError, "ERROR_PROVEEDOR");
  assert.equal(registro.proveedorId, undefined);
  assert.ok(await Archivo.exists({ _id: solicitud.cvPostulacion }));

  const aceptado = { ...evento, claveIdempotencia: `aceptado/${solicitud.id}` };
  await registrarNotificacion(aceptado, {
    entorno, transporte: crearTransporteResend(async () => Response.json({ id: "correo-ficticio-1" })),
  });
  assert.equal((await NotificacionEmail.findOne({ claveIdempotencia: aceptado.claveIdempotencia })).proveedorId, "correo-ficticio-1");
  assert.equal((await NotificacionEmail.findOne({ claveIdempotencia: aceptado.claveIdempotencia })).estado, "enviada");
  const mensaje = construirCorreo({ ...evento, nombre: '<script>alert("&")</script>', cargo: "Cargo\r\nFicticio" });
  assert.doesNotMatch(mensaje.html, /<script>/);
  assert.match(mensaje.html, /&lt;script&gt;alert\(&quot;&amp;&quot;\)/);
  assert.doesNotMatch(mensaje.subject, /[\r\n]/);
});

test("agenda simulada persiste con la solicitud, tolera concurrencia y conserva el expediente", async () => {
  const candidato = await Candidato.create({ nombre: "Agenda ficticia", correo: "agenda@example.invalid", telefono });
  const solicitud = await Solicitud.create({
    candidato: candidato._id, familiaDeCargo: familia._id, cargo: "Analista ficticio", profesionalResponsable: evaluador._id,
    estado: "En proceso",
  });
  const notas = await Informe.create({ solicitud: solicitud._id, candidato: candidato._id, generadoPor: evaluador._id });
  const evaluacion = await Evaluacion.create({ solicitud: solicitud._id, resultado: "Prueba ficticia" });
  const registrosCorreo = await NotificacionEmail.countDocuments();
  const base = `/solicitudes/${solicitud.id}`;
  const ruta = `${base}/calendario`;
  const anio = new Date().getUTCFullYear() + 1;
  const programar = (datos, estado = 200, rol = "analista") =>
    pedir(ruta, { metodo: "PATCH", datos: { confirmarEntrevista: true, ...datos }, estado, rol });
  const simular = (rol = "analista", estado = 200) => pedir(`${ruta}/simular`, { metodo: "POST", rol, estado });
  let externas = 0;
  globalThis.fetch = () => { externas++; throw new Error("Red externa bloqueada en la prueba"); };
  try {
    assert.equal((await pedir(ruta, { rol: "evaluador" })).resultado.evento, null);
    await pedir(ruta, { estado: 401 });
    await pedir(ruta, { rol: "ajeno", estado: 403 });
    await pedir("/solicitudes/000000000000000000000001/calendario", { rol: "admin", estado: 404 });
    await simular("analista", 409);
    await pedir(ruta, { rol: "analista", metodo: "PATCH", datos: { fechaLocal: `${anio}-07-10T10:00` }, estado: 400 });
    await programar({}, 400);
    await programar({ fechaLocal: `${anio}-07-10` }, 400);
    await programar({ fechaLocal: "2021-07-10T10:00" }, 400);
    await programar({ fechaLocal: `${anio}-07-10T10:00`, duracion: 0 }, 400);
    await programar({ fechaLocal: `${anio}-07-10T10:00` }, 403, "evaluador");
    const { resultado: previa } = await programar({ fechaLocal: `${anio}-07-10T10:00` });
    assert.equal(previa.evento.estado, "simulado");
    assert.deepEqual(previa.notificacion, { tipo: "entrevista_programada", estado: "simulada" });
    assert.equal(previa.duracion, 60);
    assert.equal(previa.timeZone, "America/Santiago");
    const edicionVigente = {
      candidatoNombre: candidato.nombre, candidatoCorreo: candidato.correo, candidatoTelefono: candidato.telefono,
      familiaDeCargo: familia.id, cargo: solicitud.cargo, profesionalResponsable: evaluador.id,
    };
    await pedir(base, { rol: "admin", metodo: "PUT", estado: 409,
      datos: { ...edicionVigente, fechaEvaluacion: null } });
    await pedir(base, { rol: "analista", metodo: "PUT", estado: 409,
      datos: formulario({ ...edicionVigente, fechaEvaluacion: `${anio}-07-20T14:00:00Z` },
        { campo: "cv", bytes: pdfReal, mime: "application/pdf", nombre: "cv-ficticio.pdf" }) });
    assert.deepEqual((await pedir(ruta, { rol: "analista" })).resultado, previa);
    const [a, b] = await Promise.all([simular(), simular("admin")]);
    assert.equal(a.resultado.evento.estado, "simulado");
    assert.deepEqual(a.resultado.evento, b.resultado.evento);
    assert.equal(a.resultado.evento.versionProgramacion, 1);
    const { resultado: reprogramada } = await programar({ fechaLocal: `${anio}-07-11T11:00`, duracion: 90 });
    assert.equal(reprogramada.evento.identificador, a.resultado.evento.identificador);
    assert.equal(reprogramada.evento.versionProgramacion, 2);
    assert.equal(+new Date(reprogramada.evento.termino) - +new Date(reprogramada.evento.inicio), 90 * 60000);
    const detalle = (await pedir(base, { rol: "evaluador" })).resultado;
    assert.deepEqual(detalle.calendarioEntrevista, reprogramada);
    assert.equal(detalle.eventoCalendario, undefined);
    await Solicitud.updateOne({ _id: solicitud._id }, { fechaEvaluacion: new Date(`${anio}-07-13T14:00Z`) });
    assert.equal((await pedir(ruta, { rol: "analista" })).resultado.evento.estado, "pendiente");
    const actualizada = (await simular()).resultado;
    assert.equal(actualizada.evento.identificador, a.resultado.evento.identificador);
    const ultimaFecha = new Date(`${anio}-07-13T15:00Z`);
    await Solicitud.updateOne({ _id: solicitud._id }, { fechaEvaluacion: ultimaFecha });
    await pedir(ruta, { rol: "admin", metodo: "DELETE", estado: 400 });
    assert.equal((await pedir(ruta, { rol: "admin" })).resultado.fechaEvaluacion, ultimaFecha.toISOString());
    const cancelar = () => pedir(ruta, { rol: "admin", metodo: "DELETE", datos: { confirmarEntrevista: true } });
    const cancelacion = (await cancelar()).resultado;
    assert.equal(cancelacion.fechaEvaluacion, null);
    assert.equal(cancelacion.evento.identificador, a.resultado.evento.identificador);
    assert.equal(cancelacion.evento.estado, "cancelado");
    assert.equal(cancelacion.evento.inicio, ultimaFecha.toISOString());
    assert.deepEqual((await cancelar()).resultado, cancelacion);
    await programar({ fechaLocal: `${anio}-07-14T10:00` });
    const reactivada = (await simular()).resultado;
    assert.equal(reactivada.evento.identificador, cancelacion.evento.identificador);
    assert.equal(reactivada.evento.ultimaCancelacion, cancelacion.evento.ultimaCancelacion);
    const confirmar = { fechaLocal: `${anio}-07-16T10:00`, confirmarEntrevista: true };
    const confirmaciones = await Promise.all([programar(confirmar), programar(confirmar, 200, "admin")]);
    const integrada = confirmaciones[0].resultado;
    assert.deepEqual(integrada, confirmaciones[1].resultado);
    assert.equal(integrada.estadoEntrevista, "reprogramada");
    assert.deepEqual(integrada.notificacion, { tipo: "entrevista_reprogramada", estado: "simulada" });
    assert.equal(integrada.evento.identificador, reactivada.evento.identificador);
    const cancelada = (await cancelar()).resultado;
    assert.deepEqual((await cancelar()).resultado, cancelada);
    assert.equal(cancelada.estadoEntrevista, "cancelada");
    assert.equal(cancelada.notificacion.tipo, "entrevista_cancelada");
    const nueva = (await programar(confirmar)).resultado;
    assert.equal(nueva.estadoEntrevista, "programada");
    assert.equal(nueva.notificacion.tipo, "entrevista_programada");
    assert.deepEqual((await pedir(base, { rol: "evaluador" })).resultado.calendarioEntrevista, nueva);
    const avisos = await NotificacionEmail.find({ solicitud: solicitud._id });
    assert.equal(avisos.length, 7);
    assert.ok(avisos.every((aviso) => String(aviso.evaluadorId) === evaluador.id && aviso.destinatario === evaluador.correo));
    const crearAviso = NotificacionEmail.create;
    NotificacionEmail.create = async () => { throw new Error("Fallo de escritura simulado"); };
    try {
      await programar({ ...confirmar, fechaLocal: `${anio}-07-17T10:00` }, 500);
      assert.deepEqual((await pedir(ruta, { rol: "analista" })).resultado, nueva);
    } finally {
      NotificacionEmail.create = crearAviso;
    }
    await Solicitud.updateOne({ _id: solicitud._id }, { estado: "Finalizada", resultado: "Rechazada" });
    await simular("admin", 409);
    await programar({ fechaLocal: `${anio}-07-15T10:00` }, 409);
    await pedir(ruta, { rol: "analista", metodo: "DELETE", datos: { confirmarEntrevista: true }, estado: 409 });
    assert.equal((await pedir(base, { rol: "evaluador" })).resultado.resultado, "Rechazada");
    assert.ok(await Informe.exists({ _id: notas._id }));
    assert.equal((await Evaluacion.findById(evaluacion._id)).resultado, "Prueba ficticia");
    assert.equal(await NotificacionEmail.countDocuments(), registrosCorreo + 7);
    assert.equal(externas, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Resend real: confirmación, aviso al analista, asignación, avance, rechazo y entrevista con registro de resultados", async () => {
  const oferta = await solicitudesPublicadas();
  const postulante = "resend-postulante@example.invalid";
  const bandeja = "bandeja-pruebas@example.invalid";
  const anterior = { ...process.env };
  // Solo el postulante y el evaluador están autorizados; el resto se redirige a la bandeja de pruebas.
  Object.assign(process.env, {
    MAIL_MODE: "resend", MAIL_ENABLE_REAL_SEND: "true", RESEND_API_KEY: "clave-ficticia", MAIL_FROM: "AquaChile EA3 <remitente@example.invalid>",
    MAIL_TEST_RECIPIENT: `${postulante}, ${evaluador.correo}`, MAIL_TEST_REDIRECT: bandeja,
  });
  const enviados = [];
  let fallar = false;
  globalThis.fetch = async (destino, opciones) => {
    assert.equal(String(destino), "https://api.resend.com/emails");
    assert.equal(opciones.headers.Authorization, "Bearer clave-ficticia");
    const cuerpo = JSON.parse(opciones.body);
    enviados.push({ ...cuerpo, clave: opciones.headers["Idempotency-Key"] });
    return fallar ? new Response("{}", { status: 500 }) : Response.json({ id: `correo-${enviados.length}` });
  };
  const registro = async (filtro) => NotificacionEmail.findOne(filtro).sort({ createdAt: -1, _id: -1 }).lean();
  try {
    await pedir("/postulaciones", { metodo: "POST", estado: 201, ip: "192.0.2.150",
      datos: postular(oferta, undefined, { correo: postulante }) });
    const solicitud = await Solicitud.findOne({ oferta, correoPostulacion: postulante });
    const filtro = { solicitud: solicitud._id };

    // Confirmación al postulante: enviada a su correo, sin adjuntos.
    const confirmacion = await registro({ ...filtro, tipo: "postulacion" });
    assert.equal(confirmacion.estado, "enviada");
    assert.match(confirmacion.proveedorId, /^correo-\d+$/);
    const correoConfirmacion = enviados.find((e) => e.to[0] === postulante);
    assert.match(correoConfirmacion.subject, /^Confirmación de postulación/);
    assert.equal(correoConfirmacion.from, "AquaChile EA3 <remitente@example.invalid>");
    assert.equal(correoConfirmacion.attachments, undefined);

    // Aviso al analista (no autorizado): redirigido a la bandeja de pruebas indicando el destinatario.
    const aviso = await registro({ ...filtro, tipo: "nueva_postulacion", destinatario: analista.correo });
    assert.equal(aviso.estado, "enviada");
    assert.equal(aviso.redirigidoA, bandeja);
    const correoAviso = enviados.find((e) => e.subject.includes(`[Prueba para ${analista.correo}]`));
    assert.deepEqual(correoAviso.to, [bandeja]);
    assert.match(correoAviso.subject, /Nueva postulación recibida/);
    assert.match(correoAviso.text, new RegExp(`Destinatario original: ${analista.correo}`));
    assert.doesNotMatch(correoAviso.text, /CV_Ficticio/);

    // Asignación al evaluador.
    const ruta = `/solicitudes/${solicitud.id}`;
    await pedir(ruta, { metodo: "PUT", rol: "analista", datos: formulario({ candidatoNombre: nombre, candidatoCorreo: postulante,
      candidatoTelefono: telefono, familiaDeCargo: familia.id, cargo: solicitud.cargo, profesionalResponsable: evaluador.id }) });
    assert.equal((await registro({ ...filtro, tipo: "asignacion" })).estado, "enviada");
    assert.deepEqual(enviados.at(-1).to, [evaluador.correo]);

    // Avance y rechazo al postulante, con lenguaje respetuoso; repetir el mismo estado no reenvía.
    await pedir(`${ruta}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: "En proceso" } });
    assert.match(enviados.at(-1).subject, /^Tu postulación avanza/);
    assert.equal((await registro({ ...filtro, tipo: "avance" })).estado, "enviada");
    const antesDeRepetir = enviados.length;
    await pedir(`${ruta}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: "En proceso" } });
    assert.equal(enviados.length, antesDeRepetir);

    // Entrevista: el aviso al evaluador sale después de confirmar la transacción.
    const agenda = await pedir(`${ruta}/calendario`, { metodo: "PATCH", rol: "analista",
      datos: { fechaLocal: "2031-07-01T10:00", duracion: 45, confirmarEntrevista: true } });
    assert.deepEqual(agenda.resultado.notificacion, { tipo: "entrevista_programada", estado: "enviada" });
    assert.match(enviados.at(-1).subject, /^Entrevista psicolaboral programada/);

    // Si Resend falla, el cambio de estado se guarda igual y el error queda registrado.
    fallar = true;
    await pedir(`${ruta}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: "Finalizada", resultado: "Rechazada" } });
    assert.equal((await Solicitud.findById(solicitud.id)).estado, "Finalizada");
    const rechazo = await registro({ ...filtro, tipo: "rechazo" });
    assert.equal(rechazo.estado, "fallida");
    assert.equal(rechazo.motivoError, "ERROR_PROVEEDOR");
    assert.match(enviados.at(-1).subject, /^Resultado de tu postulación/);
    assert.match(enviados.at(-1).text, /no continuarás en el proceso/);

    const { resultado: detalle } = await pedir(ruta, { rol: "analista" });
    assert.deepEqual(detalle.notificacionesEmail.map(({ tipo, estado }) => [tipo, estado]), [
      ["postulacion", "enviada"], ["nueva_postulacion", "enviada"], ["asignacion", "enviada"],
      ["avance", "enviada"], ["rechazo", "fallida"],
    ]);
    assert.ok(enviados.every((e) => !JSON.stringify(e).includes("clave-ficticia")));
  } finally {
    globalThis.fetch = realFetch;
    for (const clave of Object.keys(process.env)) if (!(clave in anterior)) delete process.env[clave];
    Object.assign(process.env, anterior);
  }
});

test("dominio corporativo: solo @aquachile.cl o cuentas de prueba autorizadas acceden y se registran", async () => {
  const anterior = { dominio: process.env.DOMINIO_CORPORATIVO, cuentas: process.env.CUENTAS_PRUEBA_INTERNAS };
  const entrar = (correoLogin, estado) => pedir("/auth/login", { metodo: "POST", estado, datos: { correo: correoLogin, password } });
  const registrar = (correoNuevo, estado) => pedir("/auth/registro", { metodo: "POST", rol: "admin", estado,
    datos: { nombre: "Cuenta corporativa ficticia", correo: correoNuevo, password, rol: "evaluador" } });
  try {
    // Sin la variable no se valida: el resto de las pruebas y la demo usan dominios ficticios.
    assert.deepEqual((await pedir("/auth/dominio")).resultado, { dominio: null, cuentasPrueba: false });
    assert.equal((await entrar(analista.correo)).resultado.usuario.acceso, "sin_validacion");

    process.env.DOMINIO_CORPORATIVO = "@AquaChile.cl";
    process.env.CUENTAS_PRUEBA_INTERNAS = ` ${analista.correo.toUpperCase()} `;
    assert.deepEqual((await pedir("/auth/dominio")).resultado, { dominio: "aquachile.cl", cuentasPrueba: true });

    // Fuera del dominio y sin autorización: rechazado antes de revisar la contraseña o la cuenta.
    const rechazo = await entrar(evaluador.correo, 403);
    assert.match(rechazo.resultado.mensaje, /@aquachile\.cl/);
    await entrar("no-existe@otro-dominio.invalid", 403);
    await entrar("evaluador@aquachile.cl.falso.invalid", 403);
    // Cuenta de prueba autorizada fuera del dominio.
    assert.equal((await entrar(analista.correo)).resultado.usuario.acceso, "cuenta_prueba");

    // Registro: exige el dominio corporativo; luego la cuenta inicia sesión como corporativa.
    await registrar("persona@gmail.example.invalid", 400);
    await registrar("persona@evil-aquachile.cl", 400);
    await registrar("Persona.Ficticia@AquaChile.cl", 201);
    assert.equal((await entrar("persona.ficticia@aquachile.cl")).resultado.usuario.acceso, "corporativo");
  } finally {
    for (const [variable, valor] of [["DOMINIO_CORPORATIVO", anterior.dominio], ["CUENTAS_PRUEBA_INTERNAS", anterior.cuentas]]) {
      if (valor === undefined) delete process.env[variable];
      else process.env[variable] = valor;
    }
    await Usuario.deleteOne({ correo: "persona.ficticia@aquachile.cl" });
  }
});

test("administración de cuentas: desactivar, reactivar y eliminar solo sin historial, con protecciones", async () => {
  const crear = (rol, sufijo) => Usuario.create({ nombre: `Cuenta ${sufijo}`, correo: `gestion-${sufijo}@example.invalid`, password, rol });
  const [sinUso, conHistorial, cargado] = await Promise.all([
    crear("jefatura", "sin-uso"), crear("analista", "historial"), crear("evaluador", "cargado"),
  ]);
  const solicitud = await Solicitud.create({ candidato: (await Candidato.create({ nombre, correo: "gestion-cand@example.invalid", telefono })).id,
    familiaDeCargo: familia.id, cargo: "Cargo de gestión", analistaId: conHistorial.id, profesionalResponsable: cargado.id });
  const token = (usuario) => jwt.sign({ id: usuario.id, rol: usuario.rol }, secreto, { expiresIn: "1h" });
  try {
    // Solo admin administra cuentas.
    for (const rol of ["analista", "evaluador", "jefatura"]) await pedir("/usuarios/gestion", { rol, estado: 403 });
    const { resultado: lista } = await pedir("/usuarios/gestion", { rol: "admin" });
    const fila = (usuario) => lista.find((u) => u._id === usuario.id);
    assert.deepEqual([fila(sinUso).eliminable, fila(conHistorial).eliminable, fila(cargado).eliminable], [true, false, false]);
    assert.equal(fila(cargado).solicitudesAbiertas, 1);
    assert.equal(fila(sinUso).password, undefined);

    // Protecciones: la propia cuenta, el último admin y un evaluador con solicitudes abiertas.
    assert.match((await pedir(`/usuarios/${administradora.id}/estado`, { metodo: "PATCH", rol: "admin", datos: { activo: false }, estado: 409 })).resultado.mensaje, /propia cuenta/);
    const otroAdmin = await crear("admin", "otro-admin");
    assert.match((await pedir(`/usuarios/${otroAdmin.id}/estado`, { metodo: "PATCH", rol: token(otroAdmin), datos: { activo: false }, estado: 409 })).resultado.mensaje, /propia cuenta/);
    await pedir(`/usuarios/${otroAdmin.id}/estado`, { metodo: "PATCH", rol: "admin", datos: { activo: false } });
    assert.match((await pedir(`/usuarios/${administradora.id}`, { metodo: "DELETE", rol: "admin", estado: 409 })).resultado.mensaje, /propia cuenta/);
    await Usuario.updateOne({ _id: administradora.id }, { activo: true });
    assert.match((await pedir(`/usuarios/${cargado.id}/estado`, { metodo: "PATCH", rol: "admin", datos: { activo: false }, estado: 409 })).resultado.mensaje, /1 solicitud abierta/);
    await pedir(`/usuarios/${sinUso.id}/estado`, { metodo: "PATCH", rol: "admin", datos: { activo: "no" }, estado: 400 });
    await pedir("/usuarios/000000000000000000000000/estado", { metodo: "PATCH", rol: "admin", datos: { activo: false }, estado: 404 });

    // Desactivar: no inicia sesión, su token deja de servir y no aparece en los selectores; reactivar lo revierte.
    const desactivada = await pedir(`/usuarios/${conHistorial.id}/estado`, { metodo: "PATCH", rol: "admin", datos: { activo: false } });
    assert.equal(desactivada.resultado.activo, false);
    assert.ok(desactivada.resultado.desactivadoEn);
    await pedir("/auth/login", { metodo: "POST", datos: { correo: conHistorial.correo, password }, estado: 403 });
    await pedir("/solicitudes", { rol: token(conHistorial), estado: 401 });
    assert.ok(!(await pedir("/usuarios?rol=analista", { rol: "admin" })).resultado.some((u) => u._id === conHistorial.id));
    await pedir(`/usuarios/${conHistorial.id}/estado`, { metodo: "PATCH", rol: "admin", datos: { activo: true } });
    await pedir("/auth/login", { metodo: "POST", datos: { correo: conHistorial.correo, password } });

    // Eliminar: rechazado si aparece en el historial; permitido sin historial.
    assert.match((await pedir(`/usuarios/${conHistorial.id}`, { metodo: "DELETE", rol: "admin", estado: 409 })).resultado.mensaje, /Desactívala/);
    await pedir(`/usuarios/${sinUso.id}`, { metodo: "DELETE", rol: "admin" });
    assert.equal(await Usuario.exists({ _id: sinUso.id }), null);
    await pedir(`/usuarios/${sinUso.id}`, { metodo: "DELETE", rol: "admin", estado: 404 });
    await pedir(`/usuarios/${otroAdmin.id}`, { metodo: "DELETE", rol: "admin" });
  } finally {
    await Solicitud.deleteOne({ _id: solicitud._id });
    await Usuario.deleteMany({ correo: /^gestion-/ });
    await Usuario.updateOne({ _id: administradora.id }, { activo: true });
  }
});

test("bitácora: registra postulación, asignación, estado, agenda, archivos, evaluaciones y resultado con autor y fecha", async (t) => {
  const Bitacora = (await import("../src/models/Bitacora.js")).default;
  const ofertaId = await solicitudesPublicadas();
  await pedir("/postulaciones", {
    metodo: "POST", estado: 201,
    datos: postular(ofertaId, undefined, { correo: "bitacora@example.invalid", nombre: "Bitácora Ficticia" }),
  });
  const solicitud = await Solicitud.findOne({ correoPostulacion: "bitacora@example.invalid" });
  const base = `/solicitudes/${solicitud.id}`;
  const bitacora = async (rol = "analista") => (await pedir(`${base}/bitacora`, { rol })).resultado;

  const [recibida] = await bitacora();
  assert.equal(recibida.accion, "postulacion");
  assert.equal(recibida.autor, "Postulante (portal público)");
  assert.match(recibida.detalle, /Operador de demostración/);

  // Asignación y observaciones desde la edición de la solicitud.
  const datos = {
    candidatoNombre: "Bitácora Ficticia", candidatoCorreo: "bitacora@example.invalid", candidatoTelefono: telefono,
    familiaDeCargo: familia.id, cargo: solicitud.cargo, profesionalResponsable: evaluador.id, observaciones: "Prioridad alta",
  };
  await pedir(base, { metodo: "PUT", rol: "analista", datos });
  await pedir(base, { metodo: "PUT", rol: "analista", datos: { ...datos, profesionalResponsable: ajeno.id } });
  await pedir(base, { metodo: "PUT", rol: "analista", datos: { ...datos, profesionalResponsable: ajeno.id } });
  await pedir(`${base}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: "En proceso" } });
  const anio = new Date().getUTCFullYear() + 1;
  await pedir(`${base}/calendario`, { metodo: "PATCH", rol: "analista", datos: { confirmarEntrevista: true, fechaLocal: `${anio}-03-10T10:00` } });
  await pedir(`${base}/calendario`, { metodo: "PATCH", rol: "analista", datos: { confirmarEntrevista: true, fechaLocal: `${anio}-03-11T15:30`, duracion: 45 } });
  await pedir(`${base}/calendario`, { metodo: "DELETE", rol: "analista", datos: { confirmarEntrevista: true } });
  await pedir(`${base}/informe-entrevista`, {
    metodo: "PUT", rol: "ajeno",
    datos: formulario({}, { campo: "informe", bytes: documentoWord, mime: tipoWord, nombre: "Informe_Bitacora.docx" }),
  });
  await pedir(`${base}/evaluaciones`, { metodo: "POST", rol: "ajeno", datos: { estado: "Finalizada" }, estado: 201 });
  await pedir(`${base}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: "Finalizada", resultado: "Aprobada" } });

  const registros = await bitacora("jefatura");
  const detalles = registros.map((r) => `${r.accion}: ${r.detalle}`).reverse();
  assert.deepEqual(detalles.map((d) => d.split(":")[0]), [
    "postulacion", "observaciones", "asignacion", "asignacion", "estado", "agenda", "agenda", "agenda",
    "archivo", "evaluacion", "estado", "resultado",
  ]);
  assert.equal(detalles[2], `asignacion: Evaluador asignado: ${evaluador.nombre}.`);
  assert.equal(detalles[3], `asignacion: Evaluador cambiado: ${evaluador.nombre} → ${ajeno.nombre}.`);
  assert.equal(detalles[4], "estado: Estado: Pendiente → En proceso.");
  assert.match(detalles[5], /Entrevista programada para el 10-03-\d{4},? 10:00 \(60 min\)/);
  assert.match(detalles[6], /reprogramada: 10-03-\d{4},? 10:00 → 11-03-\d{4},? 15:30 \(45 min\)/);
  assert.match(detalles[7], /Entrevista del 11-03-\d{4},? 15:30 cancelada/);
  assert.equal(detalles[8], "archivo: Informe de entrevista subido: Informe_Bitacora.docx.");
  assert.equal(detalles[11], "resultado: Resultado registrado: Aprobada.");
  const porAccion = Object.fromEntries(registros.map((r) => [r.accion, r]));
  assert.equal(porAccion.estado.autor, analista.nombre);
  assert.equal(porAccion.estado.rol, "analista");
  assert.equal(porAccion.evaluacion.autor, ajeno.nombre);
  assert.ok(registros.every((r) => !Number.isNaN(Date.parse(r.fecha)) && !("usuario" in r)));

  // Permisos: igual que el detalle de la solicitud.
  await pedir(`${base}/bitacora`, { estado: 401 });
  await pedir(`${base}/bitacora`, { rol: "evaluador", estado: 403 });
  assert.equal((await bitacora("ajeno")).length, registros.length);
  await pedir("/solicitudes/000000000000000000000001/bitacora", { rol: "admin", estado: 404 });
  await pedir("/solicitudes/no-es-id/bitacora", { rol: "admin", estado: 404 });

  // Un fallo de la bitácora fuera de una transacción no bloquea la acción principal.
  const original = Bitacora.create;
  t.mock.method(console, "error", () => {});
  Bitacora.create = async () => { throw new Error("bitácora no disponible"); };
  try {
    await pedir(`${base}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: "En proceso" } });
  } finally {
    Bitacora.create = original;
  }
  assert.equal((await Solicitud.findById(solicitud.id)).estado, "En proceso");
  assert.equal((await bitacora()).length, registros.length);

  // Al eliminar la solicitud se elimina su bitácora.
  await pedir(base, { metodo: "DELETE", rol: "admin" });
  assert.equal(await Bitacora.countDocuments({ solicitud: solicitud._id }), 0);
});

test("cierre de oferta con motivo y fecha, y fecha límite de postulación", async () => {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
  const crear = async (cargo, extra = {}, estado = 201) =>
    (await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...datosOferta(cargo), ...extra }, estado })).resultado;
  const publicar = (oferta) => pedir(`/ofertas/${oferta._id}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true } });
  const cerrar = (oferta, datos, estado = 200, rol = "analista") =>
    pedir(`/ofertas/${oferta._id}/cierre`, { metodo: "PATCH", rol, datos, estado });
  const enPortal = async (oferta) => (await pedir("/ofertas/publicas")).resultado.some((o) => o._id === oferta._id);

  // Fecha límite: formato, no anterior a hoy, editable y visible en el portal.
  await crear("Plazo inválido", { fechaLimitePostulacion: "31-12-2030" }, 400);
  await crear("Plazo inválido", { fechaLimitePostulacion: "2030-02-30" }, 400);
  await crear("Plazo vencido", { fechaLimitePostulacion: "2020-01-01" }, 400);
  const conPlazo = await crear("Operario con plazo", { fechaLimitePostulacion: hoy });
  assert.equal(conPlazo.fechaLimitePostulacion, hoy);
  await publicar(conPlazo);
  assert.equal(await enPortal(conPlazo), true);
  assert.equal((await pedir(`/ofertas/publicas/${conPlazo._id}`)).resultado.fechaLimitePostulacion, hoy);
  const sinPlazo = (await pedir(`/ofertas/${conPlazo._id}`, {
    metodo: "PUT", rol: "analista", datos: { ...datosOferta("Operario con plazo"), fechaLimitePostulacion: "" },
  })).resultado;
  assert.equal(sinPlazo.fechaLimitePostulacion, null);

  // Un plazo vencido saca la oferta del portal y la postulación responde 410.
  await Oferta.updateOne({ _id: conPlazo._id }, { fechaLimitePostulacion: "2020-01-01" });
  assert.equal(await enPortal(conPlazo), false);
  await pedir(`/ofertas/publicas/${conPlazo._id}`, { estado: 404 });
  const vencida = await pedir("/postulaciones", {
    metodo: "POST", estado: 410, datos: postular(conPlazo._id, undefined, { correo: "plazo@example.invalid" }),
  });
  assert.equal(vencida.resultado.mensaje, "Esta oferta ya no recibe postulaciones.");
  assert.ok((await pedir("/ofertas?q=plazo", { rol: "analista" })).resultado.some((o) => o._id === conPlazo._id));

  // Cierre: validaciones, permisos y registro de motivo, detalle, fecha y usuario.
  const oferta = await crear("Técnico con cierre");
  await publicar(oferta);
  await pedir("/postulaciones", { metodo: "POST", estado: 201, datos: postular(oferta._id, undefined, { correo: "antes-cierre@example.invalid" }) });
  await cerrar(oferta, {}, 400);
  await cerrar(oferta, { motivo: "otro" }, 400);
  await cerrar(oferta, { motivo: "decision_administrativa" }, 400);
  await cerrar(oferta, { motivo: "cupos_completos", detalle: "x".repeat(501) }, 400);
  await cerrar(oferta, { motivo: "cupos_completos" }, 403, "evaluador");
  await cerrar(oferta, { motivo: "cupos_completos" }, 403, "jefatura");
  await pedir(`/ofertas/${oferta._id}/cierre`, { metodo: "PATCH", datos: { motivo: "cupos_completos" }, estado: 401 });
  await cerrar({ _id: "000000000000000000000001" }, { motivo: "cupos_completos" }, 404);
  const antes = Date.now();
  const { resultado: cerrada } = await cerrar(oferta, { motivo: "cupos_completos", detalle: "  Se completaron los 2 cupos  " });
  assert.equal(cerrada.estado, "cerrada");
  assert.equal(cerrada.cierre.motivo, "cupos_completos");
  assert.equal(cerrada.cierre.detalle, "Se completaron los 2 cupos");
  assert.equal(cerrada.cierre.usuario, analista.id);
  assert.ok(Date.parse(cerrada.cierre.fecha) >= antes - 1000);

  // Una oferta cerrada sale del portal, no recibe postulaciones y no se edita, publica ni vuelve a cerrar.
  assert.equal(await enPortal(oferta), false);
  await pedir("/postulaciones", { metodo: "POST", estado: 410, datos: postular(oferta._id, undefined, { correo: "tarde@example.invalid" }) });
  const conflicto = await pedir(`/ofertas/${oferta._id}`, { metodo: "PUT", rol: "analista", datos: datosOferta("Técnico con cierre"), estado: 409 });
  assert.equal(conflicto.resultado.mensaje, "La oferta está cerrada y ya no se puede modificar.");
  await pedir(`/ofertas/${oferta._id}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true }, estado: 409 });
  await cerrar(oferta, { motivo: "cupos_completos" }, 409);
  await pedir(`/ofertas/000000000000000000000001/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true }, estado: 404 });

  // La solicitud recibida antes del cierre sigue su proceso (no hay descarte automático).
  const previa = await Solicitud.findOne({ correoPostulacion: "antes-cierre@example.invalid" });
  assert.equal(previa.estado, "Pendiente");

  // Un borrador también se cierra por decisión administrativa, con su explicación; después se archiva.
  const borrador = await crear("Cargo pausado");
  const { resultado: pausada } = await cerrar(borrador, { motivo: "decision_administrativa", detalle: "Reestructuración del área" });
  assert.equal(pausada.cierre.motivo, "decision_administrativa");
  await pedir(`/ofertas/${borrador._id}`, { metodo: "DELETE", rol: "analista", estado: 204 });
  assert.equal((await Oferta.findById(borrador._id)).estado, "archivada");
  await cerrar(borrador, { motivo: "cupos_completos" }, 409);
});

test("transcripción de la entrevista: exige autorización, valida formato, restringe acceso y queda en la bitácora", async () => {
  const ofertaId = await solicitudesPublicadas();
  await pedir("/postulaciones", {
    metodo: "POST", estado: 201,
    datos: postular(ofertaId, undefined, { correo: "transcripcion@example.invalid", nombre: "Transcripción Ficticia" }),
  });
  const solicitud = await Solicitud.findOneAndUpdate(
    { correoPostulacion: "transcripcion@example.invalid" }, { profesionalResponsable: evaluador._id }, { returnDocument: "after" },
  );
  const base = `/solicitudes/${solicitud.id}`;
  const texto = "Entrevistadora: ¿Cómo organizas los turnos?\nCandidata: Priorizo la seguridad del equipo.\n";
  const subir = (datos, adjunto, estado = 200, rol = "evaluador") => pedir(`${base}/transcripcion`, {
    metodo: "PUT", rol, estado, datos: formulario(datos, adjunto),
  });
  const txt = { campo: "transcripcion", bytes: texto, mime: "text/plain", nombre: "Transcripción_entrevista.txt" };
  const autorizada = { autorizacionCandidato: "true", medioAutorizacion: "verbal_grabada" };

  // Autorización obligatoria y medio válido.
  assert.match((await subir({}, txt, 400)).resultado.mensaje, /autorizó/);
  await subir({ autorizacionCandidato: "true" }, txt, 400);
  await subir({ autorizacionCandidato: "true", medioAutorizacion: "telepatía" }, txt, 400);
  await subir(autorizada, undefined, 400);
  // Formato: TXT en UTF-8 sin bytes nulos, PDF o Word; el contenido debe coincidir con la extensión.
  await subir(autorizada, { ...txt, bytes: Buffer.from([0x41, 0x00, 0x42]) }, 400);
  await subir(autorizada, { ...txt, bytes: Buffer.from([0xff, 0xfe, 0x41]) }, 400);
  await subir(autorizada, { ...txt, nombre: "audio.mp3", mime: "audio/mpeg" }, 400);
  await subir(autorizada, { ...txt, nombre: "notas.pdf", mime: "application/pdf" }, 400);
  // Permisos: evaluador ajeno y jefatura no suben; sin sesión 401; solicitud inexistente 404.
  await subir(autorizada, txt, 403, "ajeno");
  await subir(autorizada, txt, 403, "jefatura");
  await pedir(`${base}/transcripcion`, { metodo: "PUT", datos: formulario(autorizada, txt), estado: 401 });
  await pedir("/solicitudes/000000000000000000000001/transcripcion", { metodo: "PUT", rol: "admin", datos: formulario(autorizada, txt), estado: 404 });
  assert.equal(await Archivo.countDocuments({ solicitudId: solicitud._id, tipo: "transcripcion" }), 0);

  const { resultado } = await subir(autorizada, { ...txt, mime: "text/plain; charset=utf-8" });
  assert.equal(resultado.transcripcionArchivo.nombreOriginal, "Transcripción_entrevista.txt");
  assert.equal(resultado.transcripcionArchivo.tipo, "transcripcion");
  assert.equal(resultado.autorizacionTranscripcion.medio, "verbal_grabada");
  assert.equal(String(resultado.autorizacionTranscripcion.usuario._id), evaluador.id);

  // Queda en el contenedor privado del candidato, junto al CV, y se ve en el detalle y la carpeta.
  const guardado = await Archivo.findById(resultado.transcripcionArchivo._id);
  const cv = await Archivo.findById(solicitud.cvPostulacion);
  assert.equal(guardado.clave.split("/").slice(0, 2).join("/"), cv.clave.split("/").slice(0, 2).join("/"));
  const { resultado: detalle } = await pedir(base, { rol: "analista" });
  assert.equal(detalle.transcripcionPostulacion.nombreOriginal, "Transcripción_entrevista.txt");
  assert.equal(detalle.autorizacionTranscripcion.usuario.nombre, evaluador.nombre);
  const { resultado: carpeta } = await pedir(`${base}/carpeta`, { rol: "evaluador" });
  assert.equal(carpeta.documentos.transcripcion.nombreOriginal, "Transcripción_entrevista.txt");

  // Descarga: analista y evaluador asignado sí; evaluador ajeno y jefatura no.
  const descarga = await pedir(`/archivos/${guardado.id}`, { rol: "evaluador" });
  assert.equal(descarga.resultado.toString("utf8"), texto);
  assert.equal(descarga.headers.get("cache-control"), "private, no-store");
  await pedir(`/archivos/${guardado.id}`, { rol: "analista" });
  await pedir(`/archivos/${guardado.id}`, { rol: "ajeno", estado: 403 });
  await pedir(`/archivos/${guardado.id}`, { rol: "jefatura", estado: 403 });

  // Reemplazar con un Word borra el archivo anterior; la bitácora registra subida, reemplazo y eliminación.
  const { resultado: word } = await subir({ ...autorizada, medioAutorizacion: "escrita" },
    { campo: "transcripcion", bytes: documentoWord, mime: tipoWord, nombre: "Anotaciones.docx" }, 200, "analista");
  assert.equal(await Archivo.exists({ _id: guardado._id }), null);
  assert.equal(word.autorizacionTranscripcion.medio, "escrita");
  await pedir(`${base}/transcripcion`, { metodo: "DELETE", rol: "ajeno", estado: 403 });
  await pedir(`${base}/transcripcion`, { metodo: "DELETE", rol: "jefatura", estado: 403 });
  await pedir(`${base}/transcripcion`, { metodo: "DELETE", rol: "evaluador" });
  await pedir(`${base}/transcripcion`, { metodo: "DELETE", rol: "evaluador", estado: 404 });
  await pedir("/solicitudes/000000000000000000000001/transcripcion", { metodo: "DELETE", rol: "admin", estado: 404 });
  const despues = await Solicitud.findById(solicitud._id);
  assert.equal(despues.transcripcionPostulacion, null);
  assert.equal(despues.autorizacionTranscripcion, null);
  assert.equal(await Archivo.countDocuments({ solicitudId: solicitud._id, tipo: "transcripcion" }), 0);
  const bitacora = (await pedir(`${base}/bitacora`, { rol: "jefatura" })).resultado.map((r) => r.detalle);
  assert.deepEqual(bitacora.slice(0, 3), [
    "Transcripción de la entrevista eliminada.",
    "Transcripción de la entrevista reemplazada: Anotaciones.docx.",
    "Transcripción de la entrevista subida: Transcripción_entrevista.txt.",
  ]);

  // Al eliminar la solicitud se borra también la transcripción.
  await subir(autorizada, txt);
  await pedir(base, { metodo: "DELETE", rol: "admin" });
  assert.equal(await Archivo.countDocuments({ solicitudId: solicitud._id }), 0);
});

test("Entra ID simulado: flujo OIDC con PKCE, código de un solo uso y mismas reglas que el login", async () => {
  const { createHash, randomBytes } = await import("node:crypto");
  const b64 = (buffer) => buffer.toString("base64url");
  const verificador = b64(randomBytes(32));
  const desafio = b64(createHash("sha256").update(verificador).digest());
  const state = b64(randomBytes(32));
  const autorizar = (datos, estado = 200) => pedir("/auth/entra/simulado/autorizar", { metodo: "POST", estado,
    datos: { correo: evaluador.correo, password, codeChallenge: desafio, codeChallengeMethod: "S256", state, ...datos } });
  const canjear = (datos, estado = 200) => pedir("/auth/entra/token", { metodo: "POST", estado, datos });
  const anterior = process.env.ENTRA_MODO;
  try {
    // Deshabilitado por defecto.
    delete process.env.ENTRA_MODO;
    assert.deepEqual((await pedir("/auth/entra")).resultado, { modo: null });
    await autorizar({}, 404);
    await canjear({ code: "x", codeVerifier: verificador }, 404);

    process.env.ENTRA_MODO = "simulado";
    assert.equal((await pedir("/auth/entra")).resultado.modo, "simulado");
    // PKCE S256 y state obligatorios; credenciales con las reglas del login.
    await autorizar({ codeChallengeMethod: "plain" }, 400);
    await autorizar({ codeChallenge: "corto" }, 400);
    await autorizar({ state: undefined }, 400);
    await autorizar({ password: "incorrecta" }, 401);
    await autorizar({ correo: "nadie@example.invalid" }, 401);

    const { resultado: { code, state: devuelto } } = await autorizar({});
    assert.equal(devuelto, state);
    await canjear({ code }, 400);
    await canjear({ code: "no-es-un-codigo", codeVerifier: verificador }, 401);
    // Un token de sesión normal no sirve como código (otra audiencia).
    await canjear({ code: tokens.evaluador, codeVerifier: verificador }, 401);
    assert.match((await canjear({ code, codeVerifier: b64(randomBytes(32)) }, 401)).resultado.mensaje, /PKCE/);

    const { resultado } = await canjear({ code, codeVerifier: verificador });
    assert.equal(resultado.usuario.correo, evaluador.correo);
    assert.equal(resultado.usuario.metodo, "entra_simulado");
    assert.equal(resultado.claims.oid, evaluador.id);
    assert.deepEqual(resultado.claims.roles, ["evaluador"]);
    assert.equal(resultado.claims.preferred_username, evaluador.correo);
    // El JWT entregado sirve para la API como cualquier sesión.
    const perfil = await realFetch(`${url}/auth/perfil`, { headers: { Authorization: `Bearer ${resultado.token}` } });
    assert.equal((await perfil.json()).rol, "evaluador");
    // El código es de un solo uso.
    assert.match((await canjear({ code, codeVerifier: verificador }, 401)).resultado.mensaje, /ya fue usado/);

    // Código expirado.
    const viejo = jwt.sign({ sub: evaluador.id, challenge: desafio }, process.env.JWT_SECRET,
      { audience: "aquachile-entra-simulado:codigo", expiresIn: -10, jwtid: "viejo" });
    await canjear({ code: viejo, codeVerifier: verificador }, 401);

    // Cuenta desactivada entre la autorización y el canje.
    const { resultado: { code: otro } } = await autorizar({});
    await Usuario.updateOne({ _id: evaluador._id }, { activo: false });
    await canjear({ code: otro, codeVerifier: verificador }, 403);
    await autorizar({}, 403);
  } finally {
    await Usuario.updateOne({ _id: evaluador._id }, { activo: true });
    if (anterior === undefined) delete process.env.ENTRA_MODO;
    else process.env.ENTRA_MODO = anterior;
  }
});
