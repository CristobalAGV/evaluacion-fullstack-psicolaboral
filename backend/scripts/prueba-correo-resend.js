import { createHash } from "node:crypto";
import { open, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crearTransporteResend, ErrorResend } from "../src/services/transporteResend.js";

const registroLocal = new URL("./.prueba-correo-resend.log", import.meta.url);
const direccionValida = (valor) => typeof valor === "string" && valor.length <= 254
  && /^[a-z0-9_+%'-]+(?:\.[a-z0-9_+%'-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(valor);
const subject = "Prueba de notificaciones — AquaChile Talent";
const parrafos = [
  "Esta es una prueba técnica del sistema académico AquaChile Talent.",
  "La integración de correo se está validando en un entorno controlado.",
  "No corresponde a una postulación ni a una comunicación oficial de AquaChile.",
];
const mensaje = {
  subject, text: parrafos.join("\n\n"),
  html: `<!doctype html><html lang="es"><meta charset="utf-8"><body><h1>${subject}</h1>${parrafos.map((p) => `<p>${p}</p>`).join("")}</body></html>`,
};

function verificar(entorno, destinatario) {
  const apiKey = entorno.RESEND_API_KEY?.trim();
  const from = entorno.MAIL_FROM?.trim();
  const to = entorno.MAIL_TEST_RECIPIENT?.trim();
  const errores = [];
  if (entorno.MAIL_MODE !== "resend" || entorno.MAIL_ENABLE_REAL_SEND !== "true") errores.push("ENVIO_NO_HABILITADO");
  if (!apiKey) errores.push("CLAVE_AUSENTE");
  if (!direccionValida(from)) errores.push("REMITENTE_INVALIDO");
  if (!direccionValida(to)) errores.push("DESTINATARIO_DE_PRUEBA_INVALIDO");
  if (destinatario !== undefined && destinatario !== to) errores.push("DESTINATARIO_NO_AUTORIZADO");
  return { errores, apiKey, from, to };
}

export async function ejecutarPruebaResend(argumentos, {
  entorno = process.env, peticion = globalThis.fetch, rutaRegistro = registroLocal,
} = {}) {
  const [accion = "--simular", opcion, destinatario] = argumentos;
  const enviar = accion === "--enviar" && argumentos.length === 3 && opcion === "--destinatario" && direccionValida(destinatario);
  if (!enviar && (argumentos.length > 1 || !["--verificar", "--simular"].includes(accion))) {
    return { estado: "bloqueada", errores: ["ARGUMENTOS_INVALIDOS"] };
  }
  const { errores, apiKey, from, to } = verificar(entorno, destinatario);
  const vistaPrevia = {
    remitente: direccionValida(from) ? from : "(sin remitente válido)",
    destinatario: direccionValida(to) ? `${to[0]}***@${to.split("@")[1][0]}***` : "(sin destinatario válido)",
    asunto: subject, texto: mensaje.text,
  };
  if (accion === "--verificar") return { estado: "verificada", errores, vistaPrevia };
  if (accion === "--simular") {
    const transporte = crearTransporteResend(async () => Response.json({ id: "prueba-simulada" }));
    await transporte({
      apiKey: "simulacion", from: "remitente@example.invalid", to: "destino@example.invalid",
      mensaje, claveIdempotencia: "prueba/simulacion",
    });
    return { estado: "simulada", vistaPrevia };
  }
  if (errores.length) return { estado: "bloqueada", errores };

  const claveIdempotencia = `aquachile-ea3/prueba-correo-v1/${createHash("sha256").update(to).digest("hex")}`;
  try {
    // La existencia del registro bloquea nuevas peticiones incluso si el proceso se interrumpe.
    const archivo = await open(rutaRegistro, "wx", 0o600);
    try {
      await archivo.writeFile(JSON.stringify({ estado: "pendiente", fecha: new Date().toISOString() }));
    } finally {
      await archivo.close();
    }
  } catch (error) {
    return { estado: "bloqueada", errores: [error.code === "EEXIST" ? "PRUEBA_YA_RESERVADA" : "REGISTRO_NO_DISPONIBLE"] };
  }

  let resultado;
  try {
    const id = await crearTransporteResend(peticion)({ apiKey, from, to, mensaje, claveIdempotencia });
    resultado = { estado: "enviada", proveedorId: id };
  } catch (error) {
    resultado = error instanceof ErrorResend
      ? { estado: error.codigo === "TIMEOUT" ? "indeterminada" : "fallida", error: error.codigo, http: error.estado }
      : { estado: "fallida", error: "ERROR_TRANSPORTE" };
  }
  try {
    await writeFile(rutaRegistro, JSON.stringify({ ...resultado, fecha: new Date().toISOString() }));
  } catch {
    resultado.aviso = "RESULTADO_NO_PERSISTIDO";
  }
  return resultado;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const resultado = await ejecutarPruebaResend(process.argv.slice(2));
  console.log(JSON.stringify(resultado, null, 2));
  if (resultado.errores?.length || resultado.error) process.exitCode = 1;
}
