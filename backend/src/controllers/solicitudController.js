import path from "node:path";
import mongoose from "mongoose";
import Solicitud from "../models/Solicitud.js";
import Candidato from "../models/Candidato.js";
import FamiliaDeCargo from "../models/FamiliaDeCargo.js";
import Usuario from "../models/Usuario.js";
import Evaluacion from "../models/Evaluacion.js";
import Archivo from "../models/Archivo.js";
import Informe from "../models/Informe.js";
import NotificacionEmail from "../models/NotificacionEmail.js";
import Bitacora from "../models/Bitacora.js";
import { listarBitacora, registrarBitacora } from "../services/bitacora.js";
import {
  notificarAsignacion, notificarEstadoPostulante, resumenNotificaciones, tipoCorreoEstado,
} from "../services/notificacionesEmail.js";
import { reasignarAgenda, resumenCalendario } from "./calendarioController.js";
import { registro } from "../utils/registro.js";
import { esEvaluadorResponsable, puedeConsultarSolicitud } from "../middleware/auth.js";
import { reemplazarAdjuntoSolicitud } from "../services/postulacionOferta.js";
import { RESULTADOS, interpretarFechaEvaluacion } from "../utils/datosSolicitud.js";
import {
  validarArchivo, validarCvPdf, guardarArchivo, EXTENSIONES_CV, EXTENSIONES_WORD, EXTENSIONES_TRANSCRIPCION,
} from "../utils/validarArchivo.js";
import {
  CANDIDATOS_DIR,
  prepararCarpetaSolicitud,
  guardarCopiaEnCarpeta,
  eliminarCarpetaCandidato,
  listarArchivosCarpeta,
  leerPautaEntrevista,
  resolverPautaEntrevista,
  slugify,
} from "../utils/carpetas.js";

const ESTADOS_VALIDOS = ["Pendiente", "En proceso", "Finalizada"];
// Estados a los que una solicitud solo puede llegar si ya tiene evaluador asignado.
const ESTADOS_CON_EVALUADOR = ["En proceso", "Finalizada"];
const NOMBRE_INFORME_EN_CARPETA = "Informe_entrevista";

// Metadatos de los archivos del candidato (sin el contenido) para mostrarlos en el detalle.
const DATOS_ARCHIVO = "nombreOriginal mimeType tamano tipo fecha";
const POBLAR_CANDIDATO = {
  path: "candidato",
  populate: [
    { path: "cvArchivoId", select: DATOS_ARCHIVO },
    { path: "informeArchivoId", select: DATOS_ARCHIVO },
  ],
};

async function validarProfesionalResponsable(profesionalResponsable) {
  if (!mongoose.isValidObjectId(profesionalResponsable)) {
    return { error: "profesionalResponsable inválido" };
  }
  const usuario = await Usuario.findById(profesionalResponsable);
  if (!usuario) {
    return { error: "profesionalResponsable no encontrado" };
  }
  if (usuario.rol !== "evaluador") {
    return { error: "profesionalResponsable debe ser un usuario con rol evaluador" };
  }
  return { usuario };
}

function validarCvOpcional(archivo) {
  return archivo ? validarArchivo(archivo, EXTENSIONES_CV, "PDF, DOC o DOCX") : null;
}

// Lleva la entrevista agendada al nuevo evaluador. Si falla, la reasignación ya quedó guardada:
// se registra el error y la agenda se puede corregir reprogramando.
async function moverAgendaAlNuevoEvaluador(solicitudId, usuario) {
  try {
    await reasignarAgenda(solicitudId, usuario);
  } catch (error) {
    registro.warn("No se pudo traspasar la entrevista al nuevo evaluador:", error?.message);
  }
}

async function registrarAsignacion(usuario, solicitudId, anteriorId, evaluador) {
  const anterior = anteriorId && await Usuario.findById(anteriorId).select("nombre").lean();
  await registrarBitacora({
    solicitud: solicitudId, usuario, accion: "asignacion",
    detalle: anterior ? `Evaluador cambiado: ${anterior.nombre} → ${evaluador.nombre}.` : `Evaluador asignado: ${evaluador.nombre}.`,
  });
}

// Registra en la bitácora los cambios de una edición: observaciones, cargo y datos del candidato.
async function registrarCambiosSolicitud(usuario, solicitud, antes, despues) {
  if (despues.observaciones !== undefined && (despues.observaciones ?? "") !== antes.observaciones) {
    await registrarBitacora({
      solicitud: solicitud._id, usuario, accion: "observaciones",
      detalle: despues.observaciones ? `Observaciones actualizadas: ${despues.observaciones}` : "Observaciones borradas.",
    });
  }
  if ((despues.cargo !== undefined && despues.cargo !== antes.cargo)
      || (despues.familiaDeCargo !== undefined && String(despues.familiaDeCargo) !== antes.familiaDeCargo)) {
    await registrarBitacora({
      solicitud: solicitud._id, usuario, accion: "datos", detalle: `Cargo o familia actualizados: ${despues.cargo ?? solicitud.cargo}.`,
    });
  }
  if (despues.datosCandidato !== undefined && despues.datosCandidato !== antes.datosCandidato) {
    await registrarBitacora({ solicitud: solicitud._id, usuario, accion: "datos", detalle: "Datos de contacto del candidato actualizados." });
  }
  if (despues.profesionalResponsable && String(despues.profesionalResponsable._id) !== String(antes.profesionalResponsable)) {
    await registrarAsignacion(usuario, solicitud._id, antes.profesionalResponsable, despues.profesionalResponsable);
  }
}

export async function obtenerBitacora(req, res) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    const solicitud = await Solicitud.findById(req.params.id).select("profesionalResponsable");
    if (!solicitud) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    if (!puedeConsultarSolicitud(req.usuario, solicitud)) return res.status(403).json({ mensaje: "Solicitud no asignada" });
    return res.json(await listarBitacora(solicitud._id));
  } catch {
    return res.status(500).json({ mensaje: "No se pudo consultar la bitácora" });
  }
}

export async function crearSolicitud(req, res) {
  try {
    const {
      candidatoNombre,
      candidatoCorreo,
      candidatoTelefono,
      familiaDeCargo,
      cargo,
      observaciones,
      profesionalResponsable,
    } = req.body;

    if (!candidatoNombre || !candidatoCorreo || !candidatoTelefono || !familiaDeCargo || !cargo || !profesionalResponsable) {
      return res.status(400).json({
        mensaje:
          "candidatoNombre, candidatoCorreo, candidatoTelefono, familiaDeCargo, cargo y profesionalResponsable son obligatorios",
      });
    }

    const errorCv = validarCvOpcional(req.file);
    if (errorCv) {
      return res.status(400).json({ mensaje: errorCv });
    }

    const fechaEvaluacion = interpretarFechaEvaluacion(req.body.fechaEvaluacion);
    if (fechaEvaluacion.error) {
      return res.status(400).json({ mensaje: fechaEvaluacion.error });
    }
    if (fechaEvaluacion.fecha) {
      return res.status(409).json({ mensaje: "Crea la solicitud sin fecha y confirma la programación desde la agenda." });
    }

    if (!mongoose.isValidObjectId(familiaDeCargo)) {
      return res.status(400).json({ mensaje: "familiaDeCargo inválida" });
    }

    const familia = await FamiliaDeCargo.findById(familiaDeCargo);
    if (!familia) {
      return res.status(404).json({ mensaje: "Familia de cargo no encontrada" });
    }

    const { error: errorProfesional, usuario: evaluador } = await validarProfesionalResponsable(profesionalResponsable);
    if (errorProfesional) {
      return res.status(400).json({ mensaje: errorProfesional });
    }

    const candidatoDoc = new Candidato({
      nombre: candidatoNombre,
      correo: candidatoCorreo,
      telefono: candidatoTelefono,
    });
    try {
      await candidatoDoc.validate();
    } catch (errorValidacion) {
      return res.status(400).json({ mensaje: "Datos del candidato inválidos", error: errorValidacion.message });
    }

    let archivoCv = null;
    let solicitud = null;
    try {
      if (req.file) {
        archivoCv = await guardarArchivo({
          archivo: req.file,
          tipo: "cv",
          candidatoId: candidatoDoc._id,
          subidoPor: req.usuario.id,
        });
        candidatoDoc.cvArchivoId = archivoCv._id;
      }
      await candidatoDoc.save();

      solicitud = await Solicitud.create({
        candidato: candidatoDoc._id,
        familiaDeCargo,
        cargo,
        observaciones: observaciones || "",
        profesionalResponsable,
        analistaId: req.usuario.id,
      });
    } catch (errorGuardar) {
      if (archivoCv) await Archivo.findByIdAndDelete(archivoCv._id);
      await Candidato.findByIdAndDelete(candidatoDoc._id);
      throw errorGuardar;
    }

    // Carpeta local opcional: si el disco falla, la solicitud igual queda creada.
    solicitud.carpetaCandidato = await prepararCarpetaSolicitud({
      nombreCandidato: candidatoDoc.nombre,
      solicitudId: solicitud._id,
      cv: req.file,
      familia,
    });
    await solicitud.save();
    await registrarBitacora({
      solicitud: solicitud._id, usuario: req.usuario, accion: "creacion",
      detalle: `Solicitud interna creada para ${cargo}. Evaluador asignado: ${evaluador.nombre}.`,
    });
    await notificarAsignacion(solicitud, candidatoDoc, evaluador, true);

    const solicitudPoblada = await solicitud.populate([
      POBLAR_CANDIDATO,
      "familiaDeCargo",
      { path: "profesionalResponsable", select: "nombre correo rol" },
    ]);

    return res.status(201).json(solicitudPoblada);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al crear la solicitud" });
  }
}

export async function listarSolicitudes(req, res) {
  try {
    const filtro = req.usuario.rol === "evaluador" ? { profesionalResponsable: req.usuario.id } : {};
    const solicitudes = await Solicitud.find(filtro)
      .populate("candidato")
      .populate("familiaDeCargo")
      .populate("analistaId", "nombre correo rol")
      .populate("profesionalResponsable", "nombre correo rol")
      .sort({ createdAt: -1 });

    return res.json(solicitudes);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al listar solicitudes" });
  }
}

export async function obtenerSolicitud(req, res) {
  try {
    const { id } = req.params;

    const solicitud = await Solicitud.findById(id)
      .select("+eventoCalendario")
      .populate(POBLAR_CANDIDATO)
      .populate("cvPostulacion informePostulacion transcripcionPostulacion", DATOS_ARCHIVO)
      .populate("autorizacionTranscripcion.usuario", "nombre")
      .populate("familiaDeCargo")
      .populate("analistaId", "nombre correo rol")
      .populate("profesionalResponsable", "nombre correo rol");

    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (!puedeConsultarSolicitud(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solicitud no asignada" });
    }
    const notificacionesEmail = await resumenNotificaciones(solicitud._id, req.usuario);
    const datos = solicitud.toObject();
    delete datos.eventoCalendario;
    return res.json({ ...datos, calendarioEntrevista: await resumenCalendario(solicitud), ...(notificacionesEmail.length && { notificacionesEmail }) });
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al obtener la solicitud" });
  }
}

export async function actualizarSolicitud(req, res) {
  try {
    const { id } = req.params;
    const {
      candidatoNombre,
      candidatoCorreo,
      candidatoTelefono,
      familiaDeCargo,
      cargo,
      observaciones,
      profesionalResponsable,
    } = req.body;

    if (!candidatoNombre || !candidatoCorreo || !candidatoTelefono || !familiaDeCargo || !cargo || !profesionalResponsable) {
      return res.status(400).json({
        mensaje:
          "candidatoNombre, candidatoCorreo, candidatoTelefono, familiaDeCargo, cargo y profesionalResponsable son obligatorios",
      });
    }

    const errorCv = validarCvOpcional(req.file);
    if (errorCv) {
      return res.status(400).json({ mensaje: errorCv });
    }

    const fechaEvaluacion = interpretarFechaEvaluacion(req.body.fechaEvaluacion);
    if (fechaEvaluacion.error) {
      return res.status(400).json({ mensaje: fechaEvaluacion.error });
    }

    if (!mongoose.isValidObjectId(familiaDeCargo)) {
      return res.status(400).json({ mensaje: "familiaDeCargo inválida" });
    }

    const solicitud = await Solicitud.findById(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (!fechaEvaluacion.omitida && (fechaEvaluacion.fecha?.getTime() ?? null) !== (solicitud.fechaEvaluacion?.getTime() ?? null)) {
      const mensaje = solicitud.estado === "Finalizada"
        ? "La agenda de una solicitud finalizada es de solo lectura."
        : "Para cambiar o quitar la fecha, confirma la operación desde la agenda.";
      return res.status(409).json({ mensaje });
    }

    const familia = await FamiliaDeCargo.findById(familiaDeCargo);
    if (!familia) {
      return res.status(404).json({ mensaje: "Familia de cargo no encontrada" });
    }

    const { error: errorProfesional, usuario: evaluador } = await validarProfesionalResponsable(profesionalResponsable);
    if (errorProfesional) {
      return res.status(400).json({ mensaje: errorProfesional });
    }

    const candidato = await Candidato.findById(solicitud.candidato);
    if (!candidato) {
      return res.status(404).json({ mensaje: "Candidato no encontrado" });
    }

    const antes = {
      observaciones: solicitud.observaciones ?? "", cargo: solicitud.cargo, familiaDeCargo: String(solicitud.familiaDeCargo),
      profesionalResponsable: solicitud.profesionalResponsable,
      datosCandidato: [candidato.nombre, candidato.correo, candidato.telefono].join("|"),
    };
    candidato.nombre = candidatoNombre;
    candidato.correo = candidatoCorreo;
    candidato.telefono = candidatoTelefono;
    try {
      await candidato.validate();
    } catch (errorValidacion) {
      return res.status(400).json({ mensaje: "Datos del candidato inválidos", error: errorValidacion.message });
    }

    if (req.file && (solicitud.oferta || solicitud.cvPostulacion)) {
      const cambios = { observaciones: observaciones || "", profesionalResponsable };
      if (!solicitud.oferta) Object.assign(cambios, { familiaDeCargo, cargo });
      const archivo = await reemplazarAdjuntoSolicitud({
        solicitudId: solicitud._id, candidato, archivo: req.file, tipo: "cv", usuarioId: req.usuario.id,
        usuario: req.usuario, cambios,
        alAsignar: (actualizada) => notificarAsignacion(actualizada, candidato, evaluador),
      });
      if (!archivo) return res.status(404).json({ mensaje: "Solicitud o candidato no encontrado" });
      await registrarCambiosSolicitud(req.usuario, solicitud, antes, {
        ...cambios, profesionalResponsable: evaluador,
        datosCandidato: [candidato.nombre, candidato.correo, candidato.telefono].join("|"),
      });
      await moverAgendaAlNuevoEvaluador(solicitud._id, req.usuario);
      return obtenerSolicitud(req, res);
    }

    // CV nuevo: se guarda en MongoDB y reemplaza al anterior (y a la ruta antigua en disco, si había).
    let cvAnteriorId = null;
    let archivoCv = null;
    if (req.file && !solicitud.oferta) {
      archivoCv = await guardarArchivo({
        archivo: req.file,
        tipo: "cv",
        candidatoId: candidato._id,
        subidoPor: req.usuario.id,
      });
      cvAnteriorId = candidato.cvArchivoId;
      candidato.cvArchivoId = archivoCv._id;
      candidato.cvUrl = "";
      solicitud.cvUrl = "";
    }

    try {
      await candidato.save();
    } catch (errorGuardar) {
      if (archivoCv) await Archivo.findByIdAndDelete(archivoCv._id);
      throw errorGuardar;
    }
    if (cvAnteriorId) await Archivo.findByIdAndDelete(cvAnteriorId);
    if (req.file && !solicitud.oferta) {
      await guardarCopiaEnCarpeta(solicitud.carpetaCandidato, "CV", req.file, EXTENSIONES_CV);
      await registrarBitacora({
        solicitud: solicitud._id, usuario: req.usuario, accion: "archivo",
        detalle: `CV ${cvAnteriorId ? "reemplazado" : "subido"}: ${req.file.originalname}.`,
      });
    }

    if (!solicitud.oferta) {
      solicitud.familiaDeCargo = familiaDeCargo;
      solicitud.cargo = cargo;
    }
    solicitud.observaciones = observaciones || "";

    await solicitud.save();
    const reasignar = String(solicitud.profesionalResponsable) !== String(profesionalResponsable);
    await registrarCambiosSolicitud(req.usuario, solicitud, antes, {
      observaciones: solicitud.observaciones, cargo: solicitud.cargo, familiaDeCargo: String(solicitud.familiaDeCargo),
      datosCandidato: [candidato.nombre, candidato.correo, candidato.telefono].join("|"),
    });
    if (reasignar) {
      // La condición se evalúa en MongoDB: dos peticiones al mismo destino solo cambian una vez el responsable.
      const reasignada = await Solicitud.findOneAndUpdate({
        _id: id, profesionalResponsable: { $ne: profesionalResponsable },
      }, { $set: { profesionalResponsable } }, { returnDocument: "after", runValidators: true });
      if (reasignada) {
        await registrarAsignacion(req.usuario, solicitud._id, antes.profesionalResponsable, evaluador);
        await notificarAsignacion(reasignada, candidato, evaluador);
        await moverAgendaAlNuevoEvaluador(solicitud._id, req.usuario);
      }
      return obtenerSolicitud(req, res);
    }
    const solicitudActualizada = await solicitud.populate([
      POBLAR_CANDIDATO,
      { path: "cvPostulacion informePostulacion", select: DATOS_ARCHIVO },
      "familiaDeCargo",
      { path: "profesionalResponsable", select: "nombre correo rol" },
    ]);

    return res.json(solicitudActualizada);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al actualizar la solicitud" });
  }
}

export async function eliminarSolicitud(req, res) {
  try {
    const { id } = req.params;

    const solicitud = await Solicitud.findById(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (solicitud.oferta) {
      await mongoose.connection.transaction(async (session) => {
        await Solicitud.findByIdAndDelete(id).session(session);
        await Evaluacion.deleteMany({ solicitud: id }).session(session);
        await Informe.deleteMany({ solicitud: id }).session(session);
        await Archivo.deleteMany({ solicitudId: id }).session(session);
        await NotificacionEmail.deleteMany({ solicitud: id }).session(session);
        await Bitacora.deleteMany({ solicitud: id }).session(session);
      });
      return res.json({ mensaje: "Solicitud eliminada" });
    }

    await eliminarCarpetaCandidato(solicitud.carpetaCandidato);

    await Solicitud.findByIdAndDelete(id);
    await Evaluacion.deleteMany({ solicitud: id });
    await Informe.deleteMany({ solicitud: id });
    await NotificacionEmail.deleteMany({ solicitud: id });
    await Bitacora.deleteMany({ solicitud: id });
    await Archivo.deleteMany({ solicitudId: id, tipo: "transcripcion" });
    if (solicitud.cvPostulacion) await Archivo.deleteOne({ _id: solicitud.cvPostulacion, solicitudId: id, tipo: "cv" });

    // Sin otras solicitudes, el candidato queda huérfano: se borran él y sus archivos (CV e
    // informe), y así puede volver a postular con el mismo correo desde /postular.
    const candidatoId = solicitud.candidato;
    if (candidatoId && !(await Candidato.exists({ _id: candidatoId, contenedorCv: { $exists: true } }))
        && !(await Solicitud.exists({ candidato: candidatoId }))) {
      await Archivo.deleteMany({ candidatoId });
      await Candidato.findByIdAndDelete(candidatoId);
    }

    return res.json({ mensaje: "Solicitud eliminada" });
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al eliminar la solicitud" });
  }
}

export async function actualizarEstadoSolicitud(req, res) {
  try {
    const { id } = req.params;
    const { estado, resultado } = req.body;

    if (!ESTADOS_VALIDOS.includes(estado)) {
      return res.status(400).json({ mensaje: `estado debe ser uno de: ${ESTADOS_VALIDOS.join(", ")}` });
    }

    // El resultado final (Aprobada o Rechazada) va aparte del estado y solo existe con "Finalizada".
    // Si no viene, no se toca; con null se quita.
    if (resultado !== undefined && resultado !== null && !RESULTADOS.includes(resultado)) {
      return res.status(400).json({ mensaje: `resultado debe ser uno de: ${RESULTADOS.join(", ")}` });
    }
    if (resultado && estado !== "Finalizada") {
      return res.status(400).json({ mensaje: "El resultado solo se puede registrar en solicitudes finalizadas." });
    }

    const solicitud = await Solicitud.findById(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (ESTADOS_CON_EVALUADOR.includes(estado) && !solicitud.profesionalResponsable) {
      return res.status(400).json({
        mensaje: `Asigna un evaluador a esta solicitud antes de moverla a "${estado}".`,
      });
    }

    const anterior = { estado: solicitud.estado, resultado: solicitud.resultado ?? null };
    solicitud.estado = estado;
    // Al salir de "Finalizada" el resultado deja de aplicarse.
    if (estado !== "Finalizada") solicitud.resultado = null;
    else if (resultado !== undefined) solicitud.resultado = resultado;
    await solicitud.save();
    if (anterior.estado !== solicitud.estado) {
      await registrarBitacora({
        solicitud: solicitud._id, usuario: req.usuario, accion: "estado",
        detalle: `Estado: ${anterior.estado} → ${solicitud.estado}.`,
      });
    }
    if ((anterior.resultado ?? null) !== (solicitud.resultado ?? null)) {
      await registrarBitacora({
        solicitud: solicitud._id, usuario: req.usuario, accion: "resultado",
        detalle: solicitud.resultado ? `Resultado registrado: ${solicitud.resultado}.` : `Resultado ${anterior.resultado} retirado.`,
      });
    }
    await solicitud.populate([
      "candidato",
      "familiaDeCargo",
      { path: "profesionalResponsable", select: "nombre correo rol" },
    ]);
    // Correo al postulante solo si cambió la etapa (o el resultado de una solicitud finalizada).
    const tipoCorreo = tipoCorreoEstado(solicitud.estado, solicitud.resultado);
    const tipoAnterior = tipoCorreoEstado(anterior.estado, anterior.resultado);
    if (tipoCorreo && tipoCorreo !== tipoAnterior) await notificarEstadoPostulante(solicitud, solicitud.candidato, tipoCorreo);

    return res.json(solicitud);
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al actualizar la solicitud" });
  }
}

export async function reemplazarCv(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isObjectIdOrHexString(id) || !(await Solicitud.exists({ _id: id }))) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }
    if (!req.file) return res.status(400).json({ mensaje: "Adjunta el CV en formato PDF." });
    const error = await validarCvPdf(req.file);
    if (error) return res.status(400).json({ mensaje: error });

    const nuevo = await reemplazarAdjuntoSolicitud({
      solicitudId: id, archivo: req.file, tipo: "cv", usuarioId: req.usuario.id, usuario: req.usuario,
    });
    if (!nuevo) return res.status(404).json({ mensaje: "Solicitud o candidato no encontrado" });
    const { _id, nombreOriginal, mimeType, tamano, tipo, fecha } = nuevo;
    return res.json({ cvArchivo: { _id, nombreOriginal, mimeType, tamano, tipo, fecha } });
  } catch {
    return res.status(500).json({ mensaje: "No se pudo reemplazar el CV" });
  }
}

export async function descargarPautaEntrevista(req, res) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }
    const solicitud = await Solicitud.findById(req.params.id)
      .select("profesionalResponsable familiaDeCargo")
      .populate("familiaDeCargo", "nombre pautaEntrevista");
    if (!solicitud) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    if (!puedeConsultarSolicitud(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solicitud no asignada" });
    }

    const familia = solicitud.familiaDeCargo;
    const datos = await leerPautaEntrevista(familia?.pautaEntrevista);
    if (!datos) return res.status(404).json({ mensaje: "La familia de cargo no tiene una pauta de entrevista disponible" });

    const nombre = slugify(familia.nombre).replace(/(^|-)([a-z])/g, (_, separador, letra) =>
      (separador ? "_" : "") + letra.toUpperCase()
    );
    res.attachment(`Pauta_Entrevista_${nombre}.docx`);
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    return res.send(datos);
  } catch {
    return res.status(500).json({ mensaje: "No se pudo descargar la pauta de entrevista" });
  }
}

export async function obtenerCarpetaSolicitud(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isObjectIdOrHexString(id)) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    const solicitud = await Solicitud.findById(id).select(
      "candidato familiaDeCargo oferta estado profesionalResponsable cvPostulacion informePostulacion transcripcionPostulacion carpetaCandidato"
    );
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    if (!puedeConsultarSolicitud(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solicitud no asignada" });
    }
    const conOferta = Boolean(solicitud.oferta);
    await solicitud.populate([
      { path: "candidato", select: "nombre cvArchivoId informeArchivoId +contenedorCv" },
      { path: "oferta", select: "cargo" },
      { path: "familiaDeCargo", select: "nombre pautaEntrevista" },
    ]);
    const { candidato, oferta, familiaDeCargo } = solicitud;
    const archivosPrivados = candidato ? await Archivo.find({
      candidatoId: candidato._id,
      $or: [
        conOferta || solicitud.cvPostulacion
          ? { _id: solicitud.cvPostulacion, tipo: "cv", solicitudId: solicitud._id }
          : { _id: candidato.cvArchivoId, tipo: "cv", solicitudId: null },
        conOferta
          ? { _id: solicitud.informePostulacion, tipo: "informe", solicitudId: solicitud._id }
          : { _id: candidato.informeArchivoId, tipo: "informe", solicitudId: null },
        { _id: solicitud.transcripcionPostulacion, tipo: "transcripcion", solicitudId: solicitud._id },
      ],
    }).select("nombreOriginal tipo clave") : [];
    const cv = archivosPrivados.find((archivo) => archivo.tipo === "cv");
    const informe = archivosPrivados.find((archivo) => archivo.tipo === "informe");
    const transcripcion = archivosPrivados.find((archivo) => archivo.tipo === "transcripcion");
    const pauta = Boolean(await resolverPautaEntrevista(familiaDeCargo?.pautaEntrevista));
    const metadatos = (archivo) => archivo ? { _id: archivo._id, nombreOriginal: archivo.nombreOriginal } : null;
    const opcionesContenedor = [cv?.clave?.split("/").slice(0, 2).join("/"), candidato?.contenedorCv];
    const contenedor = opcionesContenedor.find((valor) =>
      /^postulantes\/[a-z\d-]+-[a-f\d]{24}$/i.test(valor) && valor.endsWith(`-${candidato?._id}`)
    );
    const carpetaAnterior = /^[a-z\d-]+$/i.test(solicitud.carpetaCandidato ?? "") ? solicitud.carpetaCandidato : null;
    const carpeta = conOferta ? contenedor ?? null : carpetaAnterior ?? contenedor ?? null;
    const archivos = conOferta
      ? (cv ? [{ nombre: cv.nombreOriginal, tipo: path.extname(cv.nombreOriginal).slice(1) }] : [])
      : (carpetaAnterior ? await listarArchivosCarpeta(path.join(CANDIDATOS_DIR, carpetaAnterior)) : []);

    res.set("Cache-Control", "private, no-store");
    return res.json({
      carpeta,
      archivos,
      solicitudId: solicitud._id,
      candidato: candidato ? { _id: candidato._id, nombre: candidato.nombre } : null,
      oferta: oferta ? { _id: oferta._id, cargo: oferta.cargo } : null,
      familia: familiaDeCargo ? { _id: familiaDeCargo._id, nombre: familiaDeCargo.nombre } : null,
      estado: solicitud.estado,
      documentos: { cv: metadatos(cv), informe: metadatos(informe), transcripcion: metadatos(transcripcion), pauta },
    });
  } catch {
    return res.status(500).json({ mensaje: "No se pudo consultar el expediente de la solicitud" });
  }
}

// Sube o reemplaza el informe de la entrevista (Word) del candidato de esta solicitud.
// Pueden hacerlo el analista, el admin o el evaluador responsable de la solicitud.
export async function subirInformeEntrevista(req, res) {
  try {
    const { id } = req.params;

    const solicitud = await Solicitud.findById(id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    }

    const puedeSubir =
      ["analista", "admin"].includes(req.usuario.rol) || esEvaluadorResponsable(req.usuario, solicitud);
    if (!puedeSubir) {
      return res.status(403).json({ mensaje: "Solo el evaluador responsable puede subir el informe de esta solicitud" });
    }

    if (!req.file) {
      return res.status(400).json({ mensaje: "Adjunta el informe en formato DOC o DOCX" });
    }
    const errorArchivo = validarArchivo(req.file, EXTENSIONES_WORD, "Word (DOC o DOCX)");
    if (errorArchivo) {
      return res.status(400).json({ mensaje: errorArchivo });
    }

    const candidato = await Candidato.findById(solicitud.candidato);
    if (!candidato) {
      return res.status(404).json({ mensaje: "Candidato no encontrado" });
    }

    if (solicitud.oferta) {
      const archivo = await reemplazarAdjuntoSolicitud({
        solicitudId: solicitud._id, candidato, archivo: req.file, tipo: "informe", usuarioId: req.usuario.id,
        usuario: req.usuario,
      });
      if (!archivo) return res.status(404).json({ mensaje: "Solicitud o candidato no encontrado" });
      const { _id, nombreOriginal, mimeType, tamano, tipo, fecha } = archivo;
      return res.json({ informeArchivo: { _id, nombreOriginal, mimeType, tamano, tipo, fecha } });
    }
    const archivo = await guardarArchivo({
      archivo: req.file,
      tipo: "informe",
      candidatoId: candidato._id,
      subidoPor: req.usuario.id,
    });
    const informeAnteriorId = candidato.informeArchivoId;

    candidato.informeArchivoId = archivo._id;
    candidato.informeEntrevistaUrl = "";
    try {
      await candidato.save();
    } catch (errorGuardar) {
      await Archivo.findByIdAndDelete(archivo._id);
      throw errorGuardar;
    }

    if (informeAnteriorId) await Archivo.findByIdAndDelete(informeAnteriorId);
    await registrarBitacora({
      solicitud: solicitud._id, usuario: req.usuario, accion: "archivo",
      detalle: `Informe de entrevista ${informeAnteriorId ? "reemplazado" : "subido"}: ${req.file.originalname}.`,
    });

    // Copia opcional en la carpeta local del candidato, junto al CV y las plantillas.
    await guardarCopiaEnCarpeta(solicitud.carpetaCandidato, NOMBRE_INFORME_EN_CARPETA, req.file, EXTENSIONES_WORD);

    const { nombreOriginal, mimeType, tamano, tipo, fecha } = archivo;
    return res.json({ informeArchivo: { _id: archivo._id, nombreOriginal, mimeType, tamano, tipo, fecha } });
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al subir el informe de entrevista" });
  }
}

const MEDIOS_AUTORIZACION = ["verbal_grabada", "escrita", "correo"];
const puedeSubirDocumentos = (usuario, solicitud) =>
  ["analista", "admin"].includes(usuario.rol) || esEvaluadorResponsable(usuario, solicitud);

// Sube o reemplaza las anotaciones o la transcripción de la entrevista (TXT, PDF o Word). Exige
// registrar cómo autorizó el candidato su uso; sin esa autorización no se guarda nada.
export async function subirTranscripcion(req, res) {
  try {
    const solicitud = await Solicitud.findById(req.params.id).select("profesionalResponsable estado");
    if (!solicitud) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    if (!puedeSubirDocumentos(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solo el evaluador responsable puede subir la transcripción de esta solicitud" });
    }
    if (req.body?.autorizacionCandidato !== "true") {
      return res.status(400).json({ mensaje: "Confirma que el candidato autorizó el registro y uso de la transcripción." });
    }
    const medio = req.body?.medioAutorizacion;
    if (!MEDIOS_AUTORIZACION.includes(medio)) {
      return res.status(400).json({ mensaje: "Indica cómo autorizó el candidato: verbal grabada, por escrito o por correo." });
    }
    if (!req.file) return res.status(400).json({ mensaje: "Adjunta la transcripción en formato TXT, PDF o Word." });
    const errorArchivo = validarArchivo(req.file, EXTENSIONES_TRANSCRIPCION, "TXT, PDF o Word (DOC o DOCX)");
    if (errorArchivo) return res.status(400).json({ mensaje: errorArchivo });

    const autorizacion = { fecha: new Date(), usuario: req.usuario.id, medio };
    const archivo = await reemplazarAdjuntoSolicitud({
      solicitudId: solicitud._id, archivo: req.file, tipo: "transcripcion", usuarioId: req.usuario.id,
      usuario: req.usuario, cambios: { autorizacionTranscripcion: autorizacion },
    });
    if (!archivo) return res.status(404).json({ mensaje: "Solicitud o candidato no encontrado" });
    const { _id, nombreOriginal, mimeType, tamano, tipo, fecha } = archivo;
    return res.json({
      transcripcionArchivo: { _id, nombreOriginal, mimeType, tamano, tipo, fecha },
      autorizacionTranscripcion: { ...autorizacion, usuario: { _id: req.usuario.id, nombre: req.usuario.nombre } },
    });
  } catch {
    return res.status(500).json({ mensaje: "No se pudo guardar la transcripción" });
  }
}

// Elimina la transcripción (por ejemplo, si el candidato retira su autorización).
export async function eliminarTranscripcion(req, res) {
  try {
    const solicitud = await Solicitud.findById(req.params.id).select("profesionalResponsable transcripcionPostulacion");
    if (!solicitud) return res.status(404).json({ mensaje: "Solicitud no encontrada" });
    if (!puedeSubirDocumentos(req.usuario, solicitud)) {
      return res.status(403).json({ mensaje: "Solo el evaluador responsable puede eliminar la transcripción de esta solicitud" });
    }
    if (!solicitud.transcripcionPostulacion) return res.status(404).json({ mensaje: "La solicitud no tiene transcripción" });
    await mongoose.connection.transaction(async (session) => {
      await Archivo.deleteOne({ _id: solicitud.transcripcionPostulacion, solicitudId: solicitud._id, tipo: "transcripcion" }).session(session);
      await Solicitud.updateOne({ _id: solicitud._id }, { transcripcionPostulacion: null, autorizacionTranscripcion: null }, { session });
      await registrarBitacora({
        solicitud: solicitud._id, usuario: req.usuario, accion: "archivo", session,
        detalle: "Transcripción de la entrevista eliminada.",
      });
    });
    return res.json({ mensaje: "Transcripción eliminada" });
  } catch {
    return res.status(500).json({ mensaje: "No se pudo eliminar la transcripción" });
  }
}
