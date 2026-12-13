import Informe from "../models/Informe.js";
import Solicitud from "../models/Solicitud.js";
import { obtenerSeccionesDeFamilia } from "../utils/estructuraInforme.js";
import { conEvaluacionActiva, EVALUACION_CERRADA } from "../services/escrituraEvaluacion.js";
import { requiereContinuidad } from "../utils/preseleccion.js";
import { registrarBitacora } from "../services/bitacora.js";
import {
  generarBorradorInforme,
  generarEvaluacionCandidato,
  sugerirPreguntasEntrevista,
  normalizarEvaluacion,
  ErrorIa,
} from "../services/servicioIa.js";
import { esEvaluadorResponsable, puedeConsultarSolicitud } from "../middleware/auth.js";
import { extraerTextoDeArchivo, ErrorLectura, LARGO_MAXIMO_DOCUMENTO } from "../utils/extraerTextoArchivo.js";
import { obtenerCompetenciasDeFamilia } from "../utils/competenciasFamilia.js";
import { acreditarGeneracion, prepararRevision, validarSecciones, revisarEvaluacion, archivarIa, ErrorRevisionIa } from "../services/revisionIa.js";

// Topes para no mandar textos desmedidos al modelo (y no gastar cuota de más).
const LARGO_MAXIMO_APUNTES = 20000;
const LARGO_MAXIMO_INSTRUCCIONES = 2000;
const MENSAJE_SIN_PERMISO = "Solo el evaluador responsable de la solicitud (o un admin) puede generar o editar su informe.";

// Igual que las evaluaciones: admin edita cualquiera; un evaluador, solo las suyas.
function puedeEditarInforme(usuario, solicitud) {
  return usuario.rol === "admin" || esEvaluadorResponsable(usuario, solicitud);
}

function conflictoEvaluacionIa(solicitud) {
  if (solicitud.estado === "Finalizada") return EVALUACION_CERRADA;
  if (requiereContinuidad(solicitud)) return MENSAJE_PRESELECCION;
  if (solicitud.evaluacionIa && solicitud.estado !== "En proceso") {
    return "Solo se puede actualizar una evaluación de apoyo guardada mientras la solicitud está En proceso.";
  }
  return null;
}
const MENSAJE_PRESELECCION = "La preselección requiere autorización de continuidad antes de usar IA.";

async function buscarSolicitudConFamilia(id) {
  return Solicitud.findById(id).populate("familiaDeCargo").populate("candidato");
}

export async function generarPreguntas(req, res) {
  try {
    const solicitud = await Solicitud.findById(req.params.id)
      .select("cargo familiaDeCargo profesionalResponsable estado preseleccion").populate("familiaDeCargo", "nombre");
    if (!solicitud) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    if (!puedeEditarInforme(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: MENSAJE_SIN_PERMISO });
    }
    if (solicitud.estado === "Finalizada") return res.status(409).json({ mensaje: EVALUACION_CERRADA });
    if (requiereContinuidad(solicitud)) return res.status(409).json({ mensaje: MENSAJE_PRESELECCION });
    const resultado = await sugerirPreguntasEntrevista({
      signal: req.signalIa,
      cargo: solicitud.cargo,
      familia: solicitud.familiaDeCargo?.nombre || "",
      preseleccion: solicitud.preseleccion,
    });
    return res.json(resultado);
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    if (error instanceof ErrorIa) return res.status(error.estado).json({ mensaje: error.message });
    return res.status(500).json({ mensaje: "No se pudieron generar las preguntas de entrevista" });
  }
}

export async function obtenerInforme(req, res) {
  try {
    const { id } = req.params;

    const solicitud = await Solicitud.findById(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (!puedeConsultarSolicitud(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solicitud no asignada" });
    }
    const informe = await Informe.findOne({ solicitud: id }).populate(
      "generadoPor",
      "nombre correo rol"
    ).populate("revisionIa.revisadoPor", "nombre rol");

    // Sin informe todavia no es un error: la vista necesita saberlo para
    // ofrecer la generacion del borrador.
    return res.json(informe);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al obtener el informe" });
  }
}

export async function generarInforme(req, res) {
  try {
    const { id } = req.params;
    const { apuntes, instrucciones } = req.body;

    if (typeof apuntes !== "string" || !apuntes.trim()) {
      return res.status(400).json({
        mensaje: "Escribe los apuntes de la entrevista antes de generar el borrador.",
      });
    }
    if (instrucciones !== undefined && typeof instrucciones !== "string") {
      return res.status(400).json({ mensaje: "Las indicaciones de estilo deben ser texto." });
    }
    if (apuntes.length > LARGO_MAXIMO_APUNTES || (instrucciones || "").length > LARGO_MAXIMO_INSTRUCCIONES) {
      return res.status(400).json({
        mensaje: `Los apuntes admiten hasta ${LARGO_MAXIMO_APUNTES} caracteres y las indicaciones hasta ${LARGO_MAXIMO_INSTRUCCIONES}.`,
      });
    }

    const solicitud = await buscarSolicitudConFamilia(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    // Antes de llamar a la IA: un evaluador ajeno no puede gastar cuota en esta solicitud.
    if (!puedeEditarInforme(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: MENSAJE_SIN_PERMISO });
    }

    if (solicitud.estado === "Finalizada") return res.status(409).json({ mensaje: EVALUACION_CERRADA });
    if (requiereContinuidad(solicitud)) return res.status(409).json({ mensaje: MENSAJE_PRESELECCION });
    const secciones = await obtenerSeccionesDeFamilia(solicitud.familiaDeCargo);

    const borrador = await generarBorradorInforme({
      signal: req.signalIa,
      cargo: solicitud.cargo,
      familia: solicitud.familiaDeCargo?.nombre || "Sin familia",
      secciones,
      apuntes: apuntes.trim(),
      instrucciones: (instrucciones || "").trim(),
    });

    // El borrador no se guarda automaticamente: el evaluador lo revisa, lo
    // corrige y decide guardarlo.
    return res.json({
      secciones: borrador.secciones,
      modeloIa: borrador.modelo,
      generadoEn: new Date().toISOString(),
      generacionIa: acreditarGeneracion(req, "informe", { secciones: borrador.secciones }, borrador.modelo),
    });
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    if (error instanceof ErrorIa || error instanceof ErrorRevisionIa) {
      return res.status(error.estado).json({ mensaje: error.message });
    }
    return res.status(500).json({ mensaje: "Error al generar el informe" });
  }
}

export async function guardarInforme(req, res) {
  try {
    const { id } = req.params;
    const { secciones, apuntes, instrucciones, estado } = req.body;

    if (!Array.isArray(secciones) || secciones.length === 0) {
      return res.status(400).json({ mensaje: "El informe debe tener al menos una seccion." });
    }

    const solicitud = await Solicitud.findById(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (!puedeEditarInforme(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: MENSAJE_SIN_PERMISO });
    }

    if (solicitud.estado === "Finalizada") return res.status(409).json({ mensaje: EVALUACION_CERRADA });
    const seccionesLimpias = validarSecciones(secciones);
    if (apuntes !== undefined && (typeof apuntes !== "string" || apuntes.length > LARGO_MAXIMO_APUNTES)) throw new ErrorRevisionIa("Los apuntes no son válidos.");
    if (instrucciones !== undefined && (typeof instrucciones !== "string" || instrucciones.length > LARGO_MAXIMO_INSTRUCCIONES)) throw new ErrorRevisionIa("Las instrucciones no son válidas.");

    const guardado = await conEvaluacionActiva(id, async (session) => {
      const previo = await Informe.findOne({ solicitud: id }).session(session);
      const revisionIa = prepararRevision(req, "informe", previo, { secciones: seccionesLimpias });
      return Informe.findOneAndUpdate(
      { solicitud: id },
      { $set: {
        solicitud: id,
        candidato: solicitud.candidato,
        secciones: seccionesLimpias,
        apuntes: apuntes ?? "",
        instrucciones: instrucciones ?? "",
        modeloIa: revisionIa.original.modeloIa,
        estado: estado === "finalizado" ? "finalizado" : "borrador",
        generadoPor: req.usuario.id,
        generadoEn: new Date(),
        revisionIa,
      }, ...(previo && { $push: { historialIa: archivarIa("informe", previo) } }) },
      { upsert: true, returnDocument: "after", runValidators: true, session }
    ).populate("generadoPor", "nombre correo rol").populate("revisionIa.revisadoPor", "nombre rol");
    });

    if (guardado.cerrada) return res.status(409).json({ mensaje: EVALUACION_CERRADA });
    await registrarBitacora({
      solicitud: id, usuario: req.usuario, accion: "informe",
      detalle: `Informe psicolaboral guardado como ${guardado.documento.estado}${guardado.documento.revisionIa?.original?.modeloIa ? " (borrador de IA revisado)" : ""}.`,
    });
    return res.json(guardado.documento);
  } catch (error) {
    if (error instanceof ErrorRevisionIa) return res.status(error.estado).json({ mensaje: error.message });
    return res.status(500).json({ mensaje: "Error al guardar el informe" });
  }
}

// ---------------------------------------------------------------------------
// Evaluación de apoyo con nota, a partir del CV y del informe de entrevista guardados.
// ---------------------------------------------------------------------------

export async function obtenerEvaluacionIa(req, res) {
  try {
    const solicitud = await Solicitud.findById(req.params.id)
      .select("evaluacionIa profesionalResponsable")
      .populate("evaluacionIa.generadoPor", "nombre correo rol")
      .populate("evaluacionIa.revisionIa.revisadoPor", "nombre rol");
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }
    if (!puedeConsultarSolicitud(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solicitud no asignada" });
    }
    return res.json(solicitud.evaluacionIa ?? null);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al obtener la evaluación" });
  }
}

export async function generarEvaluacionIa(req, res) {
  try {
    const { id } = req.params;
    const { apuntes } = req.body ?? {};

    // Los apuntes son opcionales aquí: la evaluación se basa en el CV y el informe de entrevista.
    if (apuntes !== undefined && typeof apuntes !== "string") {
      return res.status(400).json({ mensaje: "Los apuntes deben ser texto." });
    }
    if ((apuntes || "").length > LARGO_MAXIMO_APUNTES) {
      return res.status(400).json({ mensaje: `Los apuntes admiten hasta ${LARGO_MAXIMO_APUNTES} caracteres.` });
    }

    const solicitud = await buscarSolicitudConFamilia(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    // Antes de leer archivos o llamar a la IA: un evaluador ajeno no puede gastar cuota.
    if (!puedeEditarInforme(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: MENSAJE_SIN_PERMISO });
    }

    const conflicto = conflictoEvaluacionIa(solicitud);
    if (conflicto) return res.status(409).json({ mensaje: conflicto });
    const adjuntos = solicitud.oferta
      ? { cvArchivoId: solicitud.cvPostulacion, informeArchivoId: solicitud.informePostulacion }
      : solicitud.candidato ?? {};
    const cvArchivoId = solicitud.cvPostulacion ?? adjuntos.cvArchivoId;
    const { informeArchivoId } = adjuntos;
    const faltantes = [!cvArchivoId && "el CV", !informeArchivoId && "el informe de entrevista (Word)"].filter(Boolean);
    if (faltantes.length) {
      return res.status(400).json({
        mensaje: `Para generar la evaluación falta ${faltantes.join(" y ")} del candidato. Súbelo y vuelve a intentarlo.`,
      });
    }

    const cv = await extraerTextoDeArchivo(cvArchivoId, "el CV");
    const informe = await extraerTextoDeArchivo(informeArchivoId, "el informe de entrevista");
    const competencias = obtenerCompetenciasDeFamilia(solicitud.familiaDeCargo);

    const { evaluacion, modelo } = await generarEvaluacionCandidato({
      signal: req.signalIa,
      cargo: solicitud.cargo,
      familia: solicitud.familiaDeCargo?.nombre || "Sin familia",
      competencias,
      textoCv: cv.texto,
      textoInforme: informe.texto,
      apuntes: (apuntes || "").trim(),
    });

    const avisos = [
      [cv, "El CV"],
      [informe, "El informe de entrevista"],
    ]
      .filter(([documento]) => documento.recortado)
      .map(
        ([documento, nombre]) =>
          `${nombre} es largo (${documento.largoOriginal.toLocaleString("es-CL")} caracteres): la IA solo analizó los primeros ${LARGO_MAXIMO_DOCUMENTO.toLocaleString("es-CL")}.`
      );

    // Igual que el informe: es un borrador y no se guarda hasta que el evaluador lo confirme.
    return res.json({ ...evaluacion, modeloIa: modelo, generadoEn: new Date().toISOString(), avisos,
      generacionIa: acreditarGeneracion(req, "evaluacion", evaluacion, modelo) });
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    if (error instanceof ErrorIa || error instanceof ErrorLectura || error instanceof ErrorRevisionIa) {
      return res.status(error.estado).json({ mensaje: error.message });
    }
    return res.status(500).json({ mensaje: "Error al generar la evaluación" });
  }
}

export async function guardarEvaluacionIa(req, res) {
  try {
    const { id } = req.params;

    const solicitud = await Solicitud.findById(id).populate("familiaDeCargo");
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }
    if (!puedeEditarInforme(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: MENSAJE_SIN_PERMISO });
    }

    const conflicto = conflictoEvaluacionIa(solicitud);
    if (conflicto) return res.status(409).json({ mensaje: conflicto });

    // Se vuelve a validar: lo que llega del navegador no es confiable aunque venga de la IA.
    let evaluacion;
    let revisionIa;
    try {
      const previo = solicitud.evaluacionIa;
      const compatible = previo || req.body.generacionIa ? null : normalizarEvaluacion(req.body, obtenerCompetenciasDeFamilia(solicitud.familiaDeCargo));
      revisionIa = prepararRevision(req, "evaluacion", previo, compatible);
      evaluacion = compatible ?? revisarEvaluacion(req.body, revisionIa.original.contenido);
    } catch (error) {
      return res.status(400).json({ mensaje: `La evaluación no es válida: ${error.message}` });
    }

    const actualizada = await Solicitud.findOneAndUpdate(
      {
        _id: id, __v: solicitud.__v, estado: { $ne: "Finalizada" },
        $or: [{ estado: "En proceso" }, { evaluacionIa: null }],
        $and: [{ $or: [
          { "preseleccion.estadoPreseleccion": { $exists: false } },
          { "preseleccion.estadoPreseleccion": "cumple" },
          { "preseleccion.continuidad": { $exists: true } },
        ] }],
      },
      {
        $set: {
          evaluacionIa: {
            ...evaluacion,
            modeloIa: revisionIa.original.modeloIa,
            generadoPor: req.usuario.id,
            generadoEn: new Date(),
            revisionIa,
          },
        },
        $inc: { __v: 1 },
        ...(solicitud.evaluacionIa && { $push: { historialEvaluacionesIa: archivarIa("evaluacion", solicitud.evaluacionIa) } }),
      },
      { returnDocument: "after", runValidators: true }
    )
      .select("evaluacionIa")
      .populate("evaluacionIa.generadoPor", "nombre correo rol")
      .populate("evaluacionIa.revisionIa.revisadoPor", "nombre rol");

    if (!actualizada) return res.status(409).json({ mensaje: "Cambió la solicitud. Actualiza el detalle antes de guardar la evaluación." });
    await registrarBitacora({
      solicitud: id, usuario: req.usuario, accion: "informe",
      detalle: `Evaluación de apoyo con IA revisada y guardada (nota orientativa ${actualizada.evaluacionIa?.puntajeGlobal ?? "-"} de 100).`,
    });
    return res.json(actualizada.evaluacionIa);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al guardar la evaluación" });
  }
}
