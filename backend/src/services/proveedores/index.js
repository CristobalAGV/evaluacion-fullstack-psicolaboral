import { generarContenidoGemini } from "./gemini.js";
import { generarContenidoGroq } from "./groq.js";
import { ErrorIa } from "./errorIa.js";

// Compatibilidad con instalaciones previas: ausencia conserva Gemini.
// Cada petición utiliza exclusivamente el proveedor seleccionado; no hay fallback cruzado.
export async function generarContenidoIa(opciones) {
  const proveedor = (process.env.IA_PROVEEDOR ?? "gemini").trim().toLowerCase();
  if (proveedor === "groq") return generarContenidoGroq(opciones);
  if (proveedor === "gemini") return { ...await generarContenidoGemini(opciones), proveedor };
  throw new ErrorIa("El proveedor de IA no es válido. Configura IA_PROVEEDOR como groq o gemini en el servidor.", 503);
}
