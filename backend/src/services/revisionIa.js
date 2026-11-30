import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export class ErrorRevisionIa extends Error {
  constructor(message, estado = 400) { super(message); this.estado = estado; }
}

const ordenar = (valor) => Array.isArray(valor) ? valor.map(ordenar)
  : valor && typeof valor === "object" ? Object.fromEntries(Object.keys(valor).sort().map((k) => [k, ordenar(valor[k])])) : valor;
const firma = (valor) => {
  if (!process.env.JWT_SECRET) throw new ErrorRevisionIa("No se pudo acreditar el borrador en el servidor.", 503);
  return createHmac("sha256", process.env.JWT_SECRET).update("aquachile:original-ia:v1:").update(JSON.stringify(ordenar(valor))).digest("hex");
};

// Comprobante de integridad del resultado recibido por backend; no autentica usuarios
// ni certifica al proveedor. No guarda expedientes al generar ni llama a IA al revisar.
export function acreditarGeneracion(req, tipo, contenido, modeloIa) {
  const original = { id: randomUUID(), tipo, solicitudId: req.params.id, generadoPor: req.usuario.id,
    generadoEn: new Date().toISOString(), proveedor: modeloIa.startsWith("simulador-") ? "simulado" : (process.env.IA_PROVEEDOR ?? "gemini").trim().toLowerCase(), modeloIa, contenido };
  return { original, comprobante: firma(original) };
}

export function contenidoIa(tipo, datos) {
  if (tipo === "informe") return { secciones: datos.secciones.map(({ titulo, contenido }) => ({ titulo, contenido })) };
  return { puntajeGlobal: datos.puntajeGlobal,
    competencias: datos.competencias.map(({ nombre, puntaje, justificacion }) => ({ nombre, puntaje, justificacion })),
    fortalezas: [...datos.fortalezas], areasDeMejora: [...datos.areasDeMejora], recomendaciones: [...datos.recomendaciones], resumen: datos.resumen };
}

export function prepararRevision(req, tipo, previo, contenido) {
  if (req.body.modeloIa !== undefined && (typeof req.body.modeloIa !== "string" || req.body.modeloIa.length > 100)) throw new ErrorRevisionIa("El modelo informado no es válido.");
  let original = previo?.revisionIa?.original;
  let originalVerificado = previo?.revisionIa?.originalVerificado ?? false;
  if (req.body.generacionIa !== undefined) {
    const recibido = req.body.generacionIa;
    if (!recibido?.original || typeof recibido.comprobante !== "string" || !/^[a-f0-9]{64}$/.test(recibido.comprobante) ||
        JSON.stringify(recibido.original).length > 65000 || recibido.original.tipo !== tipo ||
        recibido.original.solicitudId !== req.params.id || recibido.original.generadoPor !== req.usuario.id ||
        !timingSafeEqual(Buffer.from(recibido.comprobante, "hex"), Buffer.from(firma(recibido.original), "hex"))) {
      throw new ErrorRevisionIa("El original de IA no coincide con el borrador acreditado. Se conserva tu edición; revisa el borrador antes de guardar.");
    }
    original = recibido.original;
    originalVerificado = true;
  }
  // Compatibilidad histórica: conservar lo que existe, sin inventar el original perdido.
  original ??= { tipo, modeloIa: previo?.modeloIa ?? req.body.modeloIa ?? "", proveedor: "no_acreditado",
    generadoEn: previo?.generadoEn ?? null, generadoPor: previo?.generadoPor?._id ?? previo?.generadoPor ?? null,
    contenido: previo ? contenidoIa(tipo, previo) : contenido };
  if (req.body.modeloIa !== undefined && req.body.modeloIa !== original.modeloIa) {
    throw new ErrorRevisionIa("El modelo original no puede cambiarse durante la revisión.");
  }
  if (tipo === "informe" && originalVerificado && JSON.stringify(contenido.secciones.map((s) => s.titulo)) !== JSON.stringify(original.contenido.secciones.map((s) => s.titulo))) throw new ErrorRevisionIa("Conserva las secciones del original y edita su contenido.");
  return { original, originalVerificado, revisadoPor: req.usuario.id, revisadoEn: new Date() };
}

function texto(valor, nombre, maximo, admiteVacio = false) {
  if (typeof valor !== "string" || (!admiteVacio && !valor.trim()) || valor.length > maximo) {
    throw new ErrorRevisionIa(`${nombre} debe ser texto${admiteVacio ? "" : " no vacío"} de hasta ${maximo} caracteres.`);
  }
  return valor.trim();
}

export function validarSecciones(secciones) {
  if (!Array.isArray(secciones) || !secciones.length || secciones.length > 20) throw new ErrorRevisionIa("El informe debe tener entre 1 y 20 secciones.");
  const limpias = secciones.map((s) => ({ titulo: texto(s?.titulo, "El título", 150), contenido: texto(s?.contenido ?? "", "El contenido", 10000, true) }));
  if (limpias.every((s) => !s.contenido)) throw new ErrorRevisionIa("El informe necesita contenido en alguna sección.");
  return limpias;
}

// Revisar texto no recalcula ni normaliza puntajes a partir de su redacción.
export function revisarEvaluacion(datos, original) {
  if (datos.puntajeGlobal !== original.puntajeGlobal || !Array.isArray(datos.competencias) ||
      datos.competencias.length !== original.competencias.length || original.competencias.some((c, i) =>
        c.nombre !== datos.competencias[i]?.nombre || c.puntaje !== datos.competencias[i]?.puntaje)) {
    throw new ErrorRevisionIa("Los puntajes y nombres de competencias originales de IA no son editables. Usa la evaluación humana para tu valoración propia.");
  }
  const listas = Object.fromEntries(["fortalezas", "areasDeMejora", "recomendaciones"].map((campo) => {
    if (!Array.isArray(datos[campo]) || datos[campo].length > 8) throw new ErrorRevisionIa(`${campo} admite hasta 8 textos.`);
    return [campo, datos[campo].map((v) => texto(v, campo, 400, true)).filter(Boolean)];
  }));
  return { puntajeGlobal: original.puntajeGlobal,
    competencias: original.competencias.map((c, i) => ({ ...c, justificacion: texto(datos.competencias[i].justificacion, "La justificación", 400) })),
    ...listas, resumen: texto(datos.resumen, "El resumen", 800) };
}

export function archivarIa(tipo, previo) {
  return { contenido: contenidoIa(tipo, previo), modeloIa: previo.modeloIa, generadoPor: previo.generadoPor,
    generadoEn: previo.generadoEn, revisionIa: previo.revisionIa, archivadoEn: new Date() };
}
