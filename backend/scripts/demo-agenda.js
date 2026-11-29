import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import Usuario from "../src/models/Usuario.js";
import Candidato from "../src/models/Candidato.js";
import Familia from "../src/models/FamiliaDeCargo.js";
import Solicitud from "../src/models/Solicitud.js";

const host = "127.0.0.1";
const puerto = 5178;
const password = "agenda-academica-ficticia";
Object.assign(process.env, {
  JWT_SECRET: randomBytes(32).toString("hex"),
  IA_HABILITADA: "false",
  VITE_IA_HABILITADA: "false",
  VITE_API_URL: "/api",
  MAIL_MODE: "simulation",
  MAIL_ENABLE_REAL_SEND: "false",
  CALENDAR_MODE: "simulation",
  CALENDAR_ENABLE_REAL_EVENTS: "false",
  CALENDAR_TEST_REAL_SEND: "false",
  GOOGLE_CALENDAR_OAUTH_LOCAL: "false",
  CORS_ORIGIN: `http://${host}:${puerto}`,
});

let mongo, api, vite;
async function cerrar() {
  await vite?.close();
  if (api) await new Promise((resolve) => api.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
}

try {
  // Importar la app, nunca server.js ni dotenv. La URI se genera en este proceso.
  mongo = await MongoMemoryReplSet.create({ binary: { checkMD5: true }, instanceOpts: [{ ip: host }], replSet: { count: 1, ip: host } });
  await mongoose.connect(mongo.getUri(), { dbName: "agenda_demo_aislada" });
  const [,, evaluador] = await Promise.all(["admin", "analista", "evaluador"].map((rol) =>
    Usuario.create({ nombre: `Demo ${rol}`, correo: `${rol}@example.invalid`, password, rol })));
  const familia = await Familia.create({
    nombre: "Operaciones", plantillaInforme: "operaciones/plantilla_informe.xlsx",
    pautaEntrevista: "operaciones/pauta_entrevista.docx",
  });
  const candidato = await Candidato.create({ nombre: "Postulante ficticio de agenda", correo: "agenda@example.invalid", telefono: "+56 9 0000 0000" });
  await Solicitud.create({
    cargo: "Analista de Operaciones (demo)", familiaDeCargo: familia.id, candidato: candidato.id,
    profesionalResponsable: evaluador.id, estado: "En proceso",
  });
  const { default: app } = await import("../src/app.js");
  await Promise.all(Object.values(mongoose.models).map((modelo) => modelo.init()));
  api = app.listen(0, host);
  await new Promise((resolve, reject) => api.once("listening", resolve).once("error", reject));
  const frontend = new URL("../../frontend/", import.meta.url);
  const resolver = createRequire(new URL("package.json", frontend));
  const { createServer } = await import(pathToFileURL(resolver.resolve("vite")).href);
  vite = await createServer({
    root: fileURLToPath(frontend),
    envDir: false,
    server: {
      host, port: puerto, strictPort: true,
      proxy: { "/api": `http://${host}:${api.address().port}` },
      watch: { ignored: ["**/coverage/**", "**/dist/**"] },
    },
  });
  await vite.listen();
  console.log(`Demo aislada en http://${host}:${puerto}/login`);
  console.log("Cuentas ficticias: admin@example.invalid, analista@example.invalid, evaluador@example.invalid");
  console.log(`Contraseña ficticia común: ${password}`);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => {
    await cerrar();
    process.exit(0);
  });
} catch {
  console.error("No se pudo iniciar la demo aislada. Revisa las dependencias, el binario local de MongoDB y el puerto 5178.");
  await cerrar();
  process.exitCode = 1;
}
