import path from "node:path";
import { randomUUID } from "node:crypto";
import { getDocumentProxy } from "unpdf";
import Archivo from "../models/Archivo.js";
import { opcionesPdf } from "./registro.js";

// Por extensión: mimetypes aceptados y firma (primeros bytes) del formato. No basta con el
// mimetype ni con la extensión, porque los dos los decide quien envía el archivo.
const FORMATOS = {
  ".pdf": {
    mimetypes: ["application/pdf"],
    firma: Buffer.from("%PDF-"),
  },
  ".doc": {
    mimetypes: ["application/msword"],
    firma: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  ".docx": {
    mimetypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    firma: Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  },
  // Texto plano no tiene firma: se exige UTF-8 válido y sin bytes nulos.
  ".txt": { mimetypes: ["text/plain"], firma: null },
};

function esTextoPlano(buffer) {
  if (buffer.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return true;
  } catch {
    return false;
  }
}

export const EXTENSIONES_CV = [".pdf", ".doc", ".docx"];
export const EXTENSIONES_WORD = [".doc", ".docx"];
export const EXTENSIONES_TRANSCRIPCION = [".txt", ".pdf", ".doc", ".docx"];
export const TAMANO_MAXIMO_ARCHIVO = 5 * 1024 * 1024;

// Valida un archivo recibido con multer.memoryStorage() revisando su contenido real (el
// buffer). Devuelve un mensaje de error o null.
export function validarArchivo(archivo, extensionesPermitidas, descripcionFormatos) {
  const extension = path.extname(archivo.originalname || "").toLowerCase();
  if (!extensionesPermitidas.includes(extension)) {
    return `Formato no permitido. Usa ${descripcionFormatos}.`;
  }

  if (!archivo.buffer || archivo.buffer.length === 0) {
    return "El archivo está vacío.";
  }
  if (archivo.buffer.length > TAMANO_MAXIMO_ARCHIVO) {
    return "El archivo supera el tamaño máximo de 5 MB.";
  }

  const { mimetypes, firma } = FORMATOS[extension];
  // Los navegadores envían el texto plano como "text/plain" con o sin charset.
  if (!mimetypes.includes(archivo.mimetype.split(";")[0].trim())) {
    return `El tipo del archivo no coincide con su extensión. Usa un ${descripcionFormatos} válido.`;
  }

  if (firma ? !archivo.buffer.subarray(0, firma.length).equals(firma) : !esTextoPlano(archivo.buffer)) {
    return `El contenido del archivo no corresponde a un ${descripcionFormatos} válido.`;
  }

  return null;
}

export async function validarCvPdf(archivo) {
  const error = validarArchivo(archivo, [".pdf"], "PDF");
  if (error) return error;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(archivo.buffer), opcionesPdf());
    const paginas = pdf.numPages;
    await pdf.loadingTask.destroy();
    if (paginas > 0) return null;
  } catch {
    // Una firma PDF sola no garantiza que el documento se pueda abrir.
  }
  return "No se pudo abrir el CV como un PDF válido.";
}

// Nombre para mostrar y para la descarga: sin rutas, sin caracteres de control y acotado.
function limpiarNombre(nombreOriginal) {
  const nombre = path
    .basename(nombreOriginal || "archivo")
    .replace(/[\u0000-\u001f\u007f"\\/]/g, "_")
    .trim();
  return (nombre || "archivo").slice(-150);
}

// Guarda en MongoDB un archivo ya validado. Se identifica por su _id, así que no necesita un
// nombre aleatorio en disco.
export function crearContenedorCv(nombre, candidatoId) {
  const slug = nombre.normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "postulante";
  return `postulantes/${slug}-${candidatoId}`;
}

export function guardarArchivo({ archivo, tipo, candidatoId, subidoPor = null, postulacion, session }) {
  const nombreOriginal = limpiarNombre(archivo.originalname);
  const documento = {
    nombreOriginal,
    mimeType: archivo.mimetype,
    tamano: archivo.buffer.length,
    tipo,
    datos: archivo.buffer,
    candidatoId,
    subidoPor,
  };
  if (!postulacion) return Archivo.create(documento);

  const cv = new Archivo({
    ...documento,
    solicitudId: postulacion.solicitudId,
    clave: `${postulacion.contenedor}/${tipo}/${postulacion.solicitudId}/${randomUUID()}-${nombreOriginal}`,
  });
  return cv.save({ session });
}
