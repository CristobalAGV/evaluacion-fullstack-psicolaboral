// Sólo --real con autorización específica habilita red. No importa dotenv ni persistencia.
import { open, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generarBorradorInforme } from "../../src/services/servicioIa.js";
import { maxTokensGroq, MODELO_GROQ } from "../../src/services/proveedores/groq.js";
import { crearTransporteUnico } from "./transporte-unico.mjs";
// Reutilizar exactamente el caso académico fijo ya revisado; importar no ejecuta su CLI.
import { casoFicticio } from "./prueba-gemini-controlada.mjs";

// Comprobación pura: permite probar la autorización sin entrar en el modo real.
export function validarAutorizacionGroq(entorno = process.env) {
  if (entorno.EA3_AUTORIZO_UN_POST_GROQ_FICTICIO !== "SI" || entorno.EA3_CLAVE_GROQ_AUTORIZADA !== "SI") {
    throw new Error("Falta autorización específica para Groq y acreditación de clave vigente");
  }
}

export async function ejecutarPruebaGroq({ real = false } = {}) {
  if (!real) {
    console.log("DRY-RUN GROQ SIN RED: caso fijo ficticio, un POST futuro, 40 s, tokens configurables, sin reintentos ni fallback. Requiere autorización específica de Groq y clave vigente autorizada. No se leyó ninguna clave.");
    return;
  }
  validarAutorizacionGroq();
  const clave = process.env.GROQ_API_KEY?.trim();
  const modelo = process.env.GROQ_MODEL?.trim() || MODELO_GROQ;
  const reserva = process.env.EA3_RESERVA_GROQ_UNICA;
  if (!clave || /^(tu_clave|pega_aqui|clave_ficticia)/i.test(clave) || !reserva || ![MODELO_GROQ, "openai/gpt-oss-120b"].includes(modelo)) {
    throw new Error("Falta clave autorizada, modelo compatible o reserva única de Groq");
  }
  const tokens = maxTokensGroq();
  process.env.IA_PROVEEDOR = "groq";
  process.env.GROQ_MODEL = modelo;
  process.env.GROQ_ESPERAS_REINTENTO_MS = "";
  const evidencia = { tipo: "intento_real_groq_controlado", proveedor: "groq", modeloSolicitado: modelo,
    modeloInformado: null, estadoProveedor: null,
    despachos: 0, limiteMs: 40_000, maxCompletionTokens: tokens, datos: "ficticios_fijos_sin_adjuntos",
    estado: "sin_generacion_acreditada" };
  const ruta = resolve(reserva);
  const original = globalThis.fetch;
  globalThis.fetch = crearTransporteUnico({ proveedor: "groq", modelo, apiKey: clave, evidencia,
    limiteMs: 40_000, maxTokens: tokens,
    reservar: async () => { const archivo = await open(ruta, "wx"); await archivo.close(); } });
  const inicio = performance.now();
  let resultado;
  try {
    resultado = await generarBorradorInforme(casoFicticio);
    if (!evidencia.tlsVerificado || evidencia.estadoProveedor !== 200 || !evidencia.modeloInformado ||
        resultado.secciones.length !== 3 || resultado.secciones.some((s) => !s.contenido.trim())) {
      throw new Error("No se acreditó el transporte y el contrato completo");
    }
    evidencia.estado = "respuesta_real_groq_valida_pendiente_revision_humana";
  } catch (error) {
    evidencia.estadoAplicacion = error.estado ?? null;
    evidencia.origen = error.origen ?? "guardia_o_validacion_local";
    process.exitCode = 1;
  } finally {
    globalThis.fetch = original;
    delete process.env.GROQ_API_KEY;
    evidencia.duracionMs = Math.round(performance.now() - inicio);
    await writeFile(`${ruta}.resultado.json`, JSON.stringify(evidencia, null, 2), { flag: "wx" });
    if (resultado && evidencia.estado.startsWith("respuesta_real")) {
      await writeFile(`${ruta}.borrador-ficticio.json`, JSON.stringify({ ...resultado, estado: "pendiente_revision_humana" }, null, 2), { flag: "wx" });
    }
    console.log(JSON.stringify(evidencia));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ejecutarPruebaGroq({ real: process.argv.includes("--real") }).catch(() => {
    console.error("Prueba Groq no iniciada o evidencia no guardada. Revisa los requisitos sin mostrar secretos.");
    process.exitCode = 1;
  });
}
