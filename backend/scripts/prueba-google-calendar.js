import { request } from "node:http";
import { createInterface } from "node:readline/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIRMACION_CALENDAR, ocultarCalendario, vistaPruebaGoogle } from "../src/utils/pruebaGoogleCalendar.js";

function peticionLocal(ruta, { jwt, datos } = {}) {
  return new Promise((resolver, rechazar) => {
    const req = request(`http://localhost:4000/api/calendario/oauth/prueba/${ruta}`, {
      method: datos ? "POST" : "GET", timeout: 25_000,
      headers: { Authorization: `Bearer ${jwt}`, "X-EA3-Calendar-Test": "cli", ...(datos && { "Content-Type": "application/json" }) },
    }, async (respuesta) => {
      try {
        const partes = [];
        for await (const parte of respuesta) partes.push(parte);
        resolver({ http: respuesta.statusCode, cuerpo: JSON.parse(Buffer.concat(partes).toString("utf8")) });
      } catch { rechazar(new Error("RESPUESTA_LOCAL_INVALIDA")); }
    });
    req.on("timeout", () => req.destroy());
    req.on("error", rechazar);
    req.end(datos ? JSON.stringify(datos) : undefined);
  });
}

async function confirmarEnConsola() {
  if (!process.stdin.isTTY) return "";
  const consola = createInterface({ input: process.stdin, output: process.stdout });
  try { return await consola.question(`Escribe ${CONFIRMACION_CALENDAR} para autorizar este único evento: `); }
  finally { consola.close(); }
}

export async function ejecutarPruebaGoogle(args, { entorno = process.env, ahora = Date.now,
  peticion = peticionLocal, confirmar = confirmarEnConsola, mostrar = (datos) => console.log(JSON.stringify(datos, null, 2)),
} = {}) {
  const [accion = "--simular", opcion, entrada] = args;
  const fechaPresente = args.length === 3 && opcion === "--fecha" && Boolean(entrada);
  if (!["--simular", "--verificar", "--crear", "--consultar"].includes(accion)
    || (accion === "--crear" && !fechaPresente)
    || (accion === "--simular" ? args.length > 1 && !fechaPresente : accion !== "--crear" && args.length !== 1)) {
    return { error: "ARGUMENTOS_INVALIDOS" };
  }
  if (accion === "--simular" || accion === "--crear") {
    const manana = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format(new Date(ahora() + 86400000));
    const vista = vistaPruebaGoogle(entrada ?? `${manana}T11:00`, ahora());
    if (vista.error) return vista;
    const previa = { ...vista, calendario: ocultarCalendario(entorno.GOOGLE_CALENDAR_ID?.trim()) };
    if (accion === "--simular") return { estado: "simulado", ...previa };
    mostrar(previa);
  }
  const jwt = entorno.CALENDAR_TEST_ADMIN_JWT?.trim();
  if (!jwt || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt)) return { error: "JWT_ADMIN_REQUERIDO" };
  const invocar = async (ruta, datos) => {
    const { http, cuerpo } = await peticion(ruta, { jwt, datos });
    return http < 400 ? cuerpo : { error: cuerpo.mensaje ?? "ERROR_LOCAL", http, googleHttp: cuerpo.googleHttp };
  };
  try {
    if (accion === "--consultar") return await invocar("resultado");
    const verificacion = await invocar("verificar");
    if (accion === "--verificar" || verificacion.error || verificacion.requisitos.length) return verificacion;
    mostrar(verificacion);
    if (await confirmar() !== CONFIRMACION_CALENDAR) return { estado: "cancelado", noEnviado: true };
    return await invocar("crear", { fechaLocal: entrada, confirmacion: CONFIRMACION_CALENDAR });
  } catch {
    return { error: "RESPUESTA_LOCAL_INDETERMINADA", mensaje: "Consulta el estado antes de considerar otro intento." };
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const resultado = await ejecutarPruebaGoogle(process.argv.slice(2));
  console.log(JSON.stringify(resultado, null, 2));
  if (resultado.error || resultado.requisitos?.length || ["indeterminado", "fallido", "conflicto"].includes(resultado.estado)) process.exitCode = 1;
}
