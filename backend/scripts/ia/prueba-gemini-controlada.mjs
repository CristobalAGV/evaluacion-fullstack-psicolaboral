// Sin --real sólo prepara: cero red, cero secretos, cero persistencia de expedientes.
import { open, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generarBorradorInforme } from "../../src/services/servicioIa.js";
import { crearTransporteUnico } from "./transporte-unico.mjs";

export const casoFicticio = Object.freeze({
  cargo: "Analista de Sistemas (caso académico ficticio)", familia: "Tecnología ficticia",
  secciones: ["Fortalezas", "Areas de mejora", "Conclusion"],
  apuntes: "Caso completamente ficticio. En un ejercicio académico la persona describió una API REST sencilla en Node.js, formularios React y consultas básicas de bases de datos. No se obtuvo evidencia sobre infraestructura en producción.",
  instrucciones: "Redactar tres secciones breves basadas sólo en estos apuntes ficticios. Declarar falta de evidencia. Omitir diagnósticos y decisiones de contratación.",
});

export const RESUMEN_PREPARACION_GEMINI = "PREPARACIÓN OFFLINE: no se llamó a Gemini. Un POST futuro, 75 s, 900 tokens, tres secciones ficticias, sin adjuntos ni base de datos. Requiere autorización nueva y rotación de claves acreditada. Consulta docs/integracion-gemini-preparacion-ea3.md.";
export function validarAutorizacionGemini(entorno = process.env) {
  if (entorno.EA3_AUTORIZO_UN_POST_FICTICIO !== "SI" || entorno.EA3_ROTACION_ACREDITADA !== "SI") {
    throw new Error("Falta autorización explícita nueva o acreditación de rotación de claves");
  }
}

async function main() {
  if (!process.argv.includes("--real")) {
    console.log(RESUMEN_PREPARACION_GEMINI);
    return;
  }
  validarAutorizacionGemini();
  const modelo = process.env.GEMINI_MODEL?.trim();
  const clave = process.env.GEMINI_API_KEY?.trim();
  const reserva = process.env.EA3_RESERVA_UNICA;
  if (!modelo || !/^[a-zA-Z0-9._-]{1,100}$/.test(modelo) || !clave || !reserva) {
    throw new Error("Falta modelo aprobado, clave autorizada o ruta de reserva única");
  }
  // Sin dotenv, Express, MongoDB, correo ni Calendar. No se aceptan datos por CLI/archivo.
  process.env.IA_PROVEEDOR = "gemini"; // Una autorización Gemini nunca selecciona Groq.
  process.env.GEMINI_ESPERAS_REINTENTO_MS = "";
  process.env.GEMINI_MODEL_RESPALDO = "";
  process.env.GEMINI_MODEL = modelo;
  process.env.GEMINI_NIVEL_RAZONAMIENTO = "low";
  const evidencia = { tipo: "intento_real_controlado", modeloSolicitado: modelo, despachos: 0,
    limiteMs: 75_000, maxOutputTokens: 900, datos: "ficticios_fijos_sin_adjuntos", estado: "sin_generacion_acreditada" };
  const ruta = resolve(reserva);
  const original = globalThis.fetch;
  globalThis.fetch = crearTransporteUnico({ modelo, apiKey: clave, evidencia,
    reservar: async () => { const archivo = await open(ruta, "wx"); await archivo.close(); } });
  const inicio = performance.now();
  let resultado;
  try {
    resultado = await generarBorradorInforme(casoFicticio);
    if (!evidencia.tlsVerificado || evidencia.estadoProveedor !== 200 || resultado.secciones.length !== 3 || resultado.secciones.some((s) => !s.contenido.trim())) {
      throw new Error("No se acreditó transporte TLS y contrato completo");
    }
    evidencia.estado = "respuesta_real_con_contrato_valido_pendiente_revision_humana";
    evidencia.modeloDevueltoPorServicio = resultado.modelo;
  } catch (error) {
    evidencia.estadoAplicacion = error.estado ?? null;
    evidencia.origen = error.origen ?? "validacion_o_guardia_local";
    process.exitCode = 1;
  } finally {
    globalThis.fetch = original;
    delete process.env.GEMINI_API_KEY;
    evidencia.duracionMs = Math.round(performance.now() - inicio);
    // Los nombres son propios de esta reserva, con creación exclusiva para no sobrescribir.
    await writeFile(`${ruta}.resultado.json`, JSON.stringify(evidencia, null, 2), { flag: "wx" });
    if (resultado && evidencia.estado.startsWith("respuesta_real")) {
      await writeFile(`${ruta}.borrador-ficticio.json`, JSON.stringify({ ...resultado, estado: "pendiente_revision_humana" }, null, 2), { flag: "wx" });
    }
    console.log(JSON.stringify(evidencia));
  }
}

// Importable para las pruebas sin ejecutar el procedimiento.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error("Prueba no iniciada o evidencia no guardada. Revisa los requisitos del procedimiento sin mostrar secretos."); process.exitCode = 1; });
}
