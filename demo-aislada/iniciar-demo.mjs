// AquaChile EA3 · Demo aislada para revisar el rediseño visual.
//
// - No lee backend/.env ni frontend/.env, ni importa server.js o dotenv.
// - MongoDB es un replica set efímero en memoria (mongodb-memory-server-core). La URI se crea aquí.
// - Las carpetas de expediente se redirigen a un directorio temporal: backend/candidatos no se toca.
// - Toda petición de red fuera de 127.0.0.1/localhost se bloquea. Gemini se responde con un
//   simulador local; Resend y Google Calendar quedan en modo simulación.
// - Al cerrar (Ctrl+C) se descartan la base y el directorio temporal.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const host = "127.0.0.1";
const puertoFront = Number(process.env.DEMO_PUERTO_FRONT || 5174);
const puertoApi = Number(process.env.DEMO_PUERTO_API || 4610);
const origen = `http://${host}:${puertoFront}`;
const password = "demo-rediseno-ficticia";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backend = path.join(raiz, "backend");
const frontend = path.join(raiz, "frontend");
const desdeBackend = createRequire(path.join(backend, "package.json"));
const desdeFrontend = createRequire(path.join(frontend, "package.json"));
const importar = (archivo) => import(pathToFileURL(archivo).href);

// ---------- 1. Entorno: se limpian variables sensibles y se fijan valores seguros ----------
for (const clave of Object.keys(process.env)) {
  if (/^(MONGO|GEMINI|GROQ|IA|RESEND|GOOGLE|MAIL|CALENDAR|SEED|JWT|CORS|VITE)_/i.test(clave) || clave === "MONGO_URI") {
    delete process.env[clave];
  }
}
Object.assign(process.env, {
  NODE_ENV: "development",
  JWT_SECRET: randomBytes(32).toString("hex"),
  IA_HABILITADA: "true",
  IA_PROVEEDOR: "gemini", // Transporte simulado, nunca llama a Gemini ni a Groq.
  GEMINI_API_KEY: "clave-inexistente-solo-simulador-local",
  GEMINI_MODEL: "simulador-local-demo",
  GEMINI_ESPERAS_REINTENTO_MS: "0,0",
  MAIL_MODE: "simulation",
  MAIL_ENABLE_REAL_SEND: "false",
  CALENDAR_MODE: "simulation",
  CALENDAR_ENABLE_REAL_EVENTS: "false",
  CALENDAR_TEST_REAL_SEND: "false",
  GOOGLE_CALENDAR_OAUTH_LOCAL: "false",
  // Acceso interno con dominio corporativo; las cuentas ficticias de la demo son cuentas de prueba.
  DOMINIO_CORPORATIVO: "aquachile.cl",
  ENTRA_MODO: "simulado",
  CUENTAS_PRUEBA_INTERNAS: ["admin", "analista", "evaluador", "evaluador2", "jefatura"]
    .map((cuenta) => `${cuenta}@example.invalid`).join(","),
  CORS_ORIGIN: origen,
  VITE_API_URL: `http://${host}:${puertoApi}/api`,
  VITE_IA_HABILITADA: "true",
  MONGOMS_RUNTIME_DOWNLOAD: process.env.MONGOMS_RUNTIME_DOWNLOAD ?? "false",
});
if (!process.env.MONGOMS_SYSTEM_BINARY && !process.env.MONGOMS_DOWNLOAD_DIR) {
  process.env.MONGOMS_DOWNLOAD_DIR = path.join(os.tmpdir(), "aquachile-mongodb-bin");
}

// ---------- 2. Red: solo loopback. Gemini se simula en este proceso ----------
const esLocal = (nombre) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(String(nombre).toLowerCase());
const fetchOriginal = globalThis.fetch;
const bloqueos = [];
globalThis.fetch = async (destino, opciones) => {
  const url = new URL(destino instanceof Request ? destino.url : String(destino));
  if (esLocal(url.hostname)) return fetchOriginal(destino, opciones);
  if (url.hostname === "generativelanguage.googleapis.com") return simularGemini(opciones);
  bloqueos.push(url.hostname);
  throw new Error(`Demo aislada: red externa bloqueada (${url.hostname})`);
};
for (const modulo of [http, https]) {
  for (const metodo of ["request", "get"]) {
    const original = modulo[metodo];
    modulo[metodo] = function protegido(...args) {
      const opcion = args.find((a) => a && typeof a === "object" && !(a instanceof URL)) ?? {};
      const destino = args[0] instanceof URL || typeof args[0] === "string" ? new URL(String(args[0])).hostname
        : opcion.hostname ?? opcion.host ?? "localhost";
      if (!esLocal(String(destino).replace(/:\d+$/, ""))) {
        bloqueos.push(destino);
        throw new Error(`Demo aislada: red externa bloqueada (${destino})`);
      }
      return original.apply(this, args);
    };
  }
}

function simularGemini(opciones) {
  const cuerpo = JSON.parse(opciones?.body ?? "{}");
  const props = cuerpo.generationConfig?.responseSchema?.properties ?? {};
  let contenido;
  if (props.preguntas) {
    contenido = { preguntas: [
      "Describe una situación en la que detectaste una desviación en un proceso y cómo la corregiste.",
      "¿Cómo organizas tus tareas cuando cambian las prioridades durante un turno?",
      "Cuéntanos un ejemplo de trabajo coordinado con otra área para cumplir un plazo.",
    ] };
  } else if (props.secciones) {
    const titulos = props.secciones.items?.properties?.titulo?.enum ?? ["Conclusion"];
    contenido = { secciones: titulos.map((titulo) => ({
      titulo, contenido: `Texto simulado localmente para «${titulo}». Revísalo y edítalo antes de guardar.`,
    })) };
  } else if (props.puntaje_global) {
    const nombres = props.competencias?.items?.properties?.nombre?.enum ?? [];
    contenido = {
      puntaje_global: 74,
      competencias: nombres.map((nombre, i) => ({ nombre, puntaje: 65 + ((i * 7) % 25), justificacion: `Evidencia ficticia simulada para ${nombre}.` })),
      fortalezas: ["Comunicación clara (simulado)"], areas_de_mejora: ["Profundizar experiencia (simulado)"],
      recomendaciones: ["Verificar referencias (simulado)"], resumen: "Evaluación de apoyo generada por el simulador local de la demo.",
    };
  } else {
    contenido = {};
  }
  return Promise.resolve(Response.json({
    modelVersion: "simulador-local-demo",
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(contenido) }] } }],
  }));
}

// ---------- 3. Expedientes en disco: redirigidos a un directorio temporal ----------
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), "aquachile-demo-rediseno-"));
const candidatosDemo = path.join(temporal, "candidatos");
const carpetasUrl = pathToFileURL(path.join(backend, "src", "utils", "carpetas.js")).href;
const lineaOriginal = 'path.join(__dirname, "..", "..", "candidatos")';
registerHooks({
  load(url, contexto, siguiente) {
    const resultado = siguiente(url, contexto);
    if (url !== carpetasUrl) return resultado;
    const fuente = String(resultado.source);
    if (!fuente.includes(lineaOriginal)) throw new Error("No se pudo redirigir la carpeta de candidatos.");
    return { ...resultado, source: fuente.replace(lineaOriginal, JSON.stringify(candidatosDemo)) };
  },
});

let mongo, mongoose, api, vite, cerrando = false;
async function cerrar(codigo = 0) {
  if (cerrando) return;
  cerrando = true;
  await vite?.close().catch(() => {});
  if (api) await new Promise((resolve) => api.close(resolve));
  await mongoose?.disconnect().catch(() => {});
  await mongo?.stop().catch(() => {});
  fs.rmSync(temporal, { recursive: true, force: true });
  process.exit(codigo);
}
for (const senal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.once(senal, () => cerrar(0));

// ---------- 4. Arranque ----------
try {
  const carpetas = await importar(path.join(backend, "src", "utils", "carpetas.js"));
  if (path.resolve(carpetas.CANDIDATOS_DIR) !== path.resolve(candidatosDemo)) throw new Error("Carpeta de candidatos no aislada.");

  const { MongoMemoryReplSet } = await importar(desdeBackend.resolve("mongodb-memory-server-core"));
  const modelo = async (nombre) => (await importar(path.join(backend, "src", "models", `${nombre}.js`))).default;
  const Usuario = await modelo("Usuario");
  const Familia = await modelo("FamiliaDeCargo");
  mongoose = Usuario.base;

  mongo = await MongoMemoryReplSet.create({ instanceOpts: [{ ip: host }], replSet: { count: 1, ip: host } });
  const uri = mongo.getUri();
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(uri)) throw new Error("URI de MongoDB inesperada.");
  process.env.MONGO_URI = uri;
  await mongoose.connect(uri, { dbName: "aquachile_demo_rediseno" });

  const { default: app } = await importar(path.join(backend, "src", "app.js"));
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  api = app.listen(puertoApi, host);
  await new Promise((resolve, reject) => api.once("listening", resolve).once("error", reject));

  await sembrar({ Usuario, Familia });

  const { createServer } = await importar(desdeFrontend.resolve("vite"));
  vite = await createServer({
    root: frontend,
    envDir: false,
    server: { host, port: puertoFront, strictPort: true, watch: { ignored: ["**/coverage/**", "**/dist/**"] } },
  });
  await vite.listen();

  const host_ = mongoose.connection.host;
  console.log("");
  console.log("=== AquaChile EA3 · Demo aislada lista ===");
  console.log(`Frontend:  ${origen}/login   (portal público: ${origen}/ofertas)`);
  console.log(`API local: http://${host}:${puertoApi}/api  · CORS_ORIGIN=${origen}`);
  console.log(`MongoDB:   efímero en memoria (${host_}), base aquachile_demo_rediseno`);
  console.log(`Expedientes temporales: ${candidatosDemo}`);
  console.log("Cuentas ficticias (contraseña común: " + password + "):");
  console.log("  admin@example.invalid · analista@example.invalid · evaluador@example.invalid · evaluador2@example.invalid · jefatura@example.invalid");
  console.log("Gemini: simulador local · Correo y Calendar: simulación · Red externa: bloqueada");
  console.log("Ctrl+C para cerrar y descartar todos los datos.");
} catch (error) {
  console.error("No se pudo iniciar la demo aislada:", error.message);
  console.error(`Revisa que los puertos ${puertoFront} y ${puertoApi} estén libres y que exista el binario local de MongoDB.`);
  await cerrar(1);
}

// ---------- 5. Datos ficticios, creados con la propia API ----------
async function sembrar({ Usuario, Familia }) {
  const base = `http://${host}:${puertoApi}/api`;
  const tokens = {};
  let ip = 10;
  async function pedir(ruta, { metodo = "GET", rol, datos, estado } = {}) {
    const multipart = datos instanceof FormData;
    const respuesta = await fetchOriginal(base + ruta, {
      method: metodo,
      headers: {
        Origin: origen,
        ...(rol && { Authorization: `Bearer ${tokens[rol]}` }),
        ...(datos && !multipart && { "Content-Type": "application/json" }),
        ...(metodo === "POST" && ruta === "/postulaciones" && { "X-Forwarded-For": `198.51.100.${ip++}` }),
      },
      body: datos && (multipart ? datos : JSON.stringify(datos)),
    });
    const texto = await respuesta.text();
    const cuerpo = texto && respuesta.headers.get("content-type")?.includes("json") ? JSON.parse(texto) : texto;
    if (estado ? respuesta.status !== estado : !respuesta.ok) {
      throw new Error(`${metodo} ${ruta} → ${respuesta.status}: ${String(texto).slice(0, 200)}`);
    }
    return cuerpo;
  }

  const familias = {};
  for (const [clave, nombre, carpeta] of [
    ["ops", "Operaciones", "operaciones"], ["adm", "Administración", "administracion"],
    ["atc", "Atención al Cliente", "atencion-cliente"], ["ven", "Ventas", "ventas"],
  ]) {
    familias[clave] = (await Familia.create({
      nombre, plantillaInforme: `${carpeta}/plantilla_informe.xlsx`, pautaEntrevista: `${carpeta}/pauta_entrevista.docx`,
    })).id;
  }
  const usuarios = {};
  for (const [clave, nombre, rol] of [
    ["admin", "Carolina Admin (demo)", "admin"], ["analista", "Andrés Analista (demo)", "analista"],
    ["evaluador", "Elena Evaluadora (demo)", "evaluador"], ["evaluador2", "Esteban Evaluador (demo)", "evaluador"],
    ["jefatura", "Julia Jefatura (demo)", "jefatura"],
  ]) {
    usuarios[clave] = (await Usuario.create({ nombre, correo: `${clave}@example.invalid`, password, rol })).id;
    tokens[clave] = (await pedir("/auth/login", { metodo: "POST", datos: { correo: `${clave}@example.invalid`, password } })).token;
  }

  const comunes = { ubicacion: "Puerto Montt", region: "Los Lagos", modalidad: "presencial", cupos: 1 };
  const ofertas = {};
  const definiciones = [
    ["operador", "publicar", {
      cargo: "Operador/a de Planta de Procesos", familiaDeCargo: familias.ops, area: "Producción", cupos: 4,
      descripcion: "Buscamos operadores para la línea de proceso primario, con foco en seguridad, calidad e inocuidad alimentaria.",
      objetivo: "Asegurar la continuidad operacional de la línea de proceso en cada turno.",
      funciones: "Operar equipos de proceso.\nRegistrar controles de calidad.\nCumplir protocolos de seguridad.",
      requisitos: "Enseñanza media completa.\nDisponibilidad para turnos rotativos.",
      experiencia: "Deseable 1 año en plantas de alimentos.", estudios: "Enseñanza media o técnico industrial.",
      conocimientos: "Buenas prácticas de manufactura (BPM).", beneficios: "Casino, transporte de acercamiento y seguro complementario.",
      sueldo: "$750.000 – $900.000 líquidos",
      requisitosEstructurados: { nivelEstudios: "media", disponibilidad: true }, requisitosDeseables: { conocimientos: ["BPM"] },
    }],
    ["tecnico", "publicar", {
      cargo: "Técnico/a en Acuicultura", familiaDeCargo: familias.ops, area: "Cultivo", ubicacion: "Castro", cupos: 2,
      descripcion: "Apoyarás el monitoreo sanitario y productivo de los centros de cultivo de la zona.",
      funciones: "Registrar parámetros productivos.\nApoyar muestreos sanitarios.", requisitos: "Título técnico en acuicultura.\nUn año de experiencia.",
      beneficios: "Bono de zona y alojamiento en turnos.", sueldo: "$1.000.000 – $1.200.000 brutos",
      requisitosEstructurados: { nivelEstudios: "tecnico", carreras: ["Técnico en acuicultura"], experienciaAnios: 1, conocimientos: ["Excel"] },
      requisitosDeseables: { conocimientos: ["SAP"] },
    }],
    ["control", "publicar", {
      cargo: "Analista de Control de Gestión", familiaDeCargo: familias.adm, area: "Administración y Finanzas", modalidad: "híbrida",
      descripcion: "Darás seguimiento a indicadores productivos y financieros, elaborando reportes para las jefaturas.",
      funciones: "Elaborar reportes de gestión.\nControlar presupuestos.", requisitos: "Título profesional en Ingeniería Comercial o afín.\nExcel avanzado.",
      beneficios: "Modalidad híbrida y seguro complementario.", sueldo: "A convenir",
      requisitosEstructurados: { nivelEstudios: "profesional", conocimientos: ["Excel avanzado"] },
    }],
    ["clientes", "publicar", {
      cargo: "Ejecutivo/a de Atención a Clientes", familiaDeCargo: familias.atc, area: "Comercial", ubicacion: "Santiago", region: "Metropolitana",
      modalidad: "híbrida", cupos: 2,
      descripcion: "Atenderás consultas y requerimientos de clientes nacionales, coordinando con logística y calidad.",
      funciones: "Gestionar requerimientos.\nRegistrar reclamos y su resolución.", requisitos: "Experiencia en atención de público.",
      beneficios: "Capacitación continua.", sueldo: "$850.000 líquidos",
      requisitosEstructurados: { experienciaAnios: 2 },
    }],
    ["comercial", "borrador", {
      cargo: "Ejecutivo/a Comercial Zona Sur", familiaDeCargo: familias.ven, area: "Ventas", ubicacion: "Osorno",
      descripcion: "Gestión de cartera de clientes en la zona sur.", funciones: "Visitar clientes.", requisitos: "Licencia clase B.",
      beneficios: "Comisiones por ventas.", sueldo: "Renta fija más variable",
    }],
    ["supervisor", "archivar", {
      cargo: "Supervisor/a de Centro de Cultivo", familiaDeCargo: familias.ops, area: "Cultivo", ubicacion: "Puerto Aysén", region: "Aysén",
      descripcion: "Supervisión de un centro de cultivo y su equipo.", funciones: "Coordinar al equipo del centro.",
      requisitos: "Experiencia en supervisión.", beneficios: "Bono de zona.", sueldo: "$1.600.000 brutos",
    }],
  ];
  for (const [clave, accion, datos] of definiciones) {
    const oferta = await pedir("/ofertas", { metodo: "POST", rol: "analista", datos: { ...comunes, ...datos }, estado: 201 });
    if (accion !== "borrador") await pedir(`/ofertas/${oferta._id}/publicacion`, { metodo: "PATCH", rol: "analista", datos: { publicada: true } });
    if (accion === "archivar") await pedir(`/ofertas/${oferta._id}`, { metodo: "DELETE", rol: "analista", estado: 204 });
    ofertas[clave] = oferta._id;
  }

  const cvPdf = fs.readFileSync(path.join(raiz, "docs", "demo-ea3", "CV_Ficticio_EA3.pdf"));
  const entrevistaDocx = fs.readFileSync(path.join(raiz, "docs", "demo-ea3", "Entrevista_Ficticia_EA3.docx"));
  const tipoWord = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const formulario = (campos, campoArchivo, bytes, tipo, nombre) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(campos)) form.set(k, typeof v === "string" ? v : JSON.stringify(v));
    if (bytes) form.set(campoArchivo, new Blob([bytes], { type: tipo }), nombre);
    return form;
  };

  // Postulaciones públicas (pasan por la preselección real del backend).
  const postulantes = [
    ["lucia", "Lucía Peña Ficticia", "operador", { nivelEstudios: "media", disponibilidad: true, conocimientos: ["BPM"] }, "Tengo disponibilidad inmediata para turnos."],
    ["tomas", "Tomás Rivas Ficticio", "tecnico", { nivelEstudios: "tecnico", carrera: "Técnico en acuicultura", conocimientos: ["Excel", "SAP"] }, ""],
    ["daniela", "Daniela Soto Ficticia", "control", { nivelEstudios: "profesional", conocimientos: ["Excel avanzado", "Power BI"] }, "Me interesa el área de control de gestión."],
    ["matias", "Matías Cárcamo Ficticio", "clientes", { experienciaAnios: 1 }, ""],
    ["fernanda", "Fernanda Muñoz Ficticia", "operador", { nivelEstudios: "media", disponibilidad: false }, ""],
    ["ignacio", "Ignacio Vera Ficticio", "tecnico", { nivelEstudios: "tecnico", carrera: "Técnico en acuicultura", experienciaAnios: 3, conocimientos: ["Excel"] }, "Trabajé en centros de cultivo de Chiloé."],
  ];
  const correo = (clave) => `${clave}.demo@example.invalid`;
  for (const [clave, nombre, oferta, antecedentes, mensaje] of postulantes) {
    await pedir("/postulaciones", { metodo: "POST", estado: 201, datos: formulario({
      nombre, correo: correo(clave), telefono: "+56 9 1234 5678", ofertaId: ofertas[oferta], mensajeAdicional: mensaje, antecedentes,
    }, "cv", cvPdf, "application/pdf", `CV_${clave}.pdf`) });
  }
  // Postulación espontánea (sin oferta).
  await pedir("/postulaciones", { metodo: "POST", estado: 201, datos: formulario({
    nombre: "Valentina Araya Ficticia", correo: correo("valentina"), telefono: "+56 9 2345 6789",
    cargo: "Asistente administrativa", familiaDeCargo: familias.adm, mensajeAdicional: "Postulación espontánea de demostración.",
  }, "cv", cvPdf, "application/pdf", "CV_valentina.pdf") });

  // Solicitudes creadas por el analista.
  for (const [nombre, cargo, familia, evaluador] of [
    ["Rodrigo Pizarro Ficticio", "Jefe/a de Turno de Planta", familias.ops, "evaluador2"],
    ["Camila Herrera Ficticia", "Asistente de Personas", familias.adm, "evaluador2"],
  ]) {
    await pedir("/solicitudes", { metodo: "POST", rol: "analista", estado: 201, datos: formulario({
      candidatoNombre: nombre, candidatoCorreo: `${nombre.split(" ")[0].toLowerCase()}.demo@example.invalid`, candidatoTelefono: "+56 9 3456 7890",
      familiaDeCargo: familia, cargo, profesionalResponsable: usuarios[evaluador], observaciones: "Solicitud interna creada para la demo.",
    }, "cv", cvPdf, "application/pdf", "CV_interno.pdf") });
  }

  const lista = await pedir("/solicitudes", { rol: "analista" });
  const porCorreo = (texto) => lista.find((s) => s.candidato?.correo === texto || s.candidato?.correo === correo(texto));
  const sol = Object.fromEntries(["lucia", "tomas", "daniela", "matias", "ignacio"].map((c) => [c, porCorreo(c)]));
  sol.rodrigo = porCorreo("rodrigo.demo@example.invalid");
  sol.camila = porCorreo("camila.demo@example.invalid");

  const asignar = (s, evaluador) => pedir(`/solicitudes/${s._id}`, { metodo: "PUT", rol: "analista", datos: {
    candidatoNombre: s.candidato.nombre, candidatoCorreo: s.candidato.correo, candidatoTelefono: s.candidato.telefono,
    familiaDeCargo: s.familiaDeCargo._id ?? s.familiaDeCargo, cargo: s.cargo, profesionalResponsable: usuarios[evaluador],
    observaciones: "Evaluador asignado en la demo.",
  } });
  const estado = (s, valor, resultado) => pedir(`/solicitudes/${s._id}/estado`, { metodo: "PATCH", rol: "analista", datos: { estado: valor, ...(resultado && { resultado }) } });
  const dia = (n, hora) => {
    const f = new Date(Date.now() + n * 86400000);
    return `${f.toISOString().slice(0, 10)}T${hora}`;
  };
  const agendar = (s, n, hora, duracion = 60) => pedir(`/solicitudes/${s._id}/calendario`, { metodo: "PATCH", rol: "analista",
    datos: { fechaLocal: dia(n, hora), duracion, confirmarEntrevista: true } });
  const continuar = (s) => pedir(`/solicitudes/${s._id}/preseleccion/continuar`, { metodo: "POST", rol: "analista",
    datos: { motivo: "Verificar en entrevista la experiencia no declarada (demo)." } });
  const evaluar = (s, rol, resultado, valor) => pedir(`/solicitudes/${s._id}/evaluaciones`, { metodo: "POST", rol, estado: 201,
    datos: { fechaEvaluacion: new Date().toISOString().slice(0, 10), resultado, estado: valor } });
  const subirInforme = (s, rol) => pedir(`/solicitudes/${s._id}/informe-entrevista`, { metodo: "PUT", rol,
    datos: formulario({}, "informe", entrevistaDocx, tipoWord, "Informe_entrevista_demo.docx") });
  const guardarInforme = (s, rol, final) => pedir(`/solicitudes/${s._id}/informe/revision`, { metodo: "PUT", rol, datos: {
    modeloIa: "simulador-local-demo", estado: final ? "finalizado" : "borrador",
    apuntes: "Apuntes ficticios: la persona describió con claridad sus turnos anteriores y su manejo de registros de calidad.",
    secciones: [
      { titulo: "Antecedentes", contenido: "Persona ficticia con experiencia declarada en procesos productivos." },
      { titulo: "Fortalezas", contenido: "Comunicación clara, orden en los registros y disposición al trabajo en equipo." },
      { titulo: "Areas de mejora", contenido: "Profundizar el conocimiento de indicadores de eficiencia." },
      { titulo: "Conclusion", contenido: "Antecedentes compatibles con el cargo. Decisión final a cargo del evaluador." },
    ] } });
  const evaluacionIa = (s, rol, competencias) => pedir(`/solicitudes/${s._id}/informe/evaluacion/revision`, { metodo: "PUT", rol, datos: {
    puntajeGlobal: 78, modeloIa: "simulador-local-demo",
    competencias: competencias.map((nombre, i) => ({ nombre, puntaje: [82, 75, 70, 80, 68][i] ?? 72, justificacion: `Evidencia ficticia observada en la entrevista sobre ${nombre.toLowerCase()}.` })),
    fortalezas: ["Comunicación clara", "Rigurosidad en registros"], areasDeMejora: ["Experiencia en indicadores"],
    recomendaciones: ["Verificar referencias laborales"], resumen: "Evaluación de apoyo ficticia: perfil compatible, sujeto a revisión humana.",
  } });
  const COMP_OPS = ["Coordinación de procesos operativos", "Respuesta ante imprevistos", "Mejora continua", "Trabajo en equipo", "Experiencia en operaciones o logística"];
  const COMP_ADM = ["Organización y planificación", "Rigurosidad y manejo de documentación", "Dominio de herramientas administrativas", "Comunicación", "Experiencia administrativa"];

  // Lucía: En proceso, entrevista programada, evaluaciones, informe y evaluación de apoyo.
  await asignar(sol.lucia, "evaluador");
  await estado(sol.lucia, "En proceso");
  await agendar(sol.lucia, 3, "10:00");
  await evaluar(sol.lucia, "evaluador", "Revisión de CV y antecedentes declarados.", "Finalizada");
  await evaluar(sol.lucia, "evaluador", "Entrevista por competencias en preparación.", "En proceso");
  await subirInforme(sol.lucia, "evaluador");
  await guardarInforme(sol.lucia, "evaluador", false);
  await evaluacionIa(sol.lucia, "evaluador", COMP_OPS);

  // Tomás: preselección en revisión con continuidad autorizada y entrevista programada.
  await asignar(sol.tomas, "evaluador");
  if (sol.tomas.preseleccion?.estadoPreseleccion !== "cumple") await continuar(sol.tomas);
  await estado(sol.tomas, "En proceso");
  await agendar(sol.tomas, 5, "15:30", 45);

  // Daniela: proceso cerrado y aprobado.
  await asignar(sol.daniela, "evaluador");
  if (sol.daniela.preseleccion?.estadoPreseleccion !== "cumple") await continuar(sol.daniela);
  await estado(sol.daniela, "En proceso");
  await evaluar(sol.daniela, "evaluador", "Entrevista realizada. Buen dominio de herramientas de análisis.", "Finalizada");
  await subirInforme(sol.daniela, "evaluador");
  await guardarInforme(sol.daniela, "evaluador", true);
  await evaluacionIa(sol.daniela, "evaluador", COMP_ADM);
  await estado(sol.daniela, "Finalizada", "Aprobada");

  // Matías: proceso cerrado y rechazado.
  await asignar(sol.matias, "evaluador2");
  if (sol.matias.preseleccion?.estadoPreseleccion !== "cumple") await continuar(sol.matias);
  await estado(sol.matias, "En proceso");
  await evaluar(sol.matias, "evaluador2", "No acredita la experiencia mínima requerida.", "Finalizada");
  await estado(sol.matias, "Finalizada", "Rechazada");

  // Ignacio: asignado, sigue pendiente.
  await asignar(sol.ignacio, "evaluador");

  // Rodrigo: En proceso con una entrevista que luego se canceló.
  await estado(sol.rodrigo, "En proceso");
  await agendar(sol.rodrigo, 2, "09:00");
  await pedir(`/solicitudes/${sol.rodrigo._id}/calendario`, { metodo: "DELETE", rol: "analista", datos: { confirmarEntrevista: true } });

  // Camila: En proceso, entrevista reprogramada.
  await estado(sol.camila, "En proceso");
  await agendar(sol.camila, 4, "11:00");
  await agendar(sol.camila, 6, "12:00");

  // Ignacio y Rodrigo se registran como antiguos (20 y 32 días) para que el dashboard muestre
  // casos atrasados. createdAt es inmutable para Mongoose: se ajusta con el driver.
  const solicitudes = mongoose.model("Solicitud").collection;
  const diasAtras = (dias) => new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  await solicitudes.updateOne({ _id: new mongoose.Types.ObjectId(sol.ignacio._id) }, { $set: { createdAt: diasAtras(20) } });
  await solicitudes.updateOne({ _id: new mongoose.Types.ObjectId(sol.rodrigo._id) }, { $set: { createdAt: diasAtras(32) } });

  const resumen = await pedir("/dashboard", { rol: "analista" });
  console.log(`Datos ficticios: 6 ofertas, ${lista.length} solicitudes, dashboard ${JSON.stringify(resumen)}`);
}
