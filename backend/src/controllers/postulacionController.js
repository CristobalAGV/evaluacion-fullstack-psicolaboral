import mongoose from "mongoose";
import Candidato from "../models/Candidato.js";
import Solicitud from "../models/Solicitud.js";
import FamiliaDeCargo from "../models/FamiliaDeCargo.js";
import Archivo from "../models/Archivo.js";
import { registrarPostulacionOferta } from "../services/postulacionOferta.js";
import { antecedentesPermitidos, validarCamposPreseleccion } from "../utils/preseleccion.js";
import { prepararCarpetaSolicitud } from "../utils/carpetas.js";
import { validarArchivo, guardarArchivo, EXTENSIONES_CV } from "../utils/validarArchivo.js";
import { MAX_MENSAJE_ADICIONAL, MENSAJE_MENSAJE_LARGO, limpiarMensajeAdicional } from "../utils/datosSolicitud.js";

const CORREO_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO_REGEX = /^\+?56\s?9\s?\d{4}\s?\d{4}$/;

// Quita etiquetas, caracteres de control y espacios repetidos, y corta al largo máximo.
function limpiarTexto(valor, largoMaximo) {
  if (typeof valor !== "string") return "";
  return valor
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, largoMaximo);
}

function validarCv(archivo) {
  if (!archivo) return "Adjunta tu CV en formato PDF, DOC o DOCX";
  return validarArchivo(archivo, EXTENSIONES_CV, "PDF, DOC o DOCX");
}

export async function listarFamiliasPublicas(req, res) {
  try {
    const familias = await FamiliaDeCargo.find().select("nombre").sort({ nombre: 1 }).lean();
    return res.json(familias.map(({ _id, nombre }) => ({ _id, nombre })));
  } catch (error) {
    return res.status(500).json({ mensaje: "No se pudieron cargar las familias de cargo" });
  }
}

export async function crearPostulacion(req, res) {
  // Honeypot: el campo "sitioWeb" está oculto en el formulario, así que solo lo llenan los bots.
  // Se responde como si todo hubiera salido bien para no darle pistas al bot.
  if (req.body?.sitioWeb) {
    return res.status(201).json({ mensaje: "Postulación recibida" });
  }

  const nombre = limpiarTexto(req.body?.nombre, 100);
  const correo = limpiarTexto(req.body?.correo, 254).toLowerCase();
  const telefono = limpiarTexto(req.body?.telefono, 20);
  const cargo = limpiarTexto(req.body?.cargo, 100);
  const familiaDeCargo = limpiarTexto(req.body?.familiaDeCargo, 24);
  const mensajeAdicional = limpiarMensajeAdicional(req.body?.mensajeAdicional);
  const ofertaId = req.body?.ofertaId;

  if (nombre.length < 3) {
    return res.status(400).json({ mensaje: "Ingresa tu nombre completo" });
  }
  if (!CORREO_REGEX.test(correo)) {
    return res.status(400).json({ mensaje: "Ingresa un correo válido" });
  }
  if (!TELEFONO_REGEX.test(telefono)) {
    return res.status(400).json({ mensaje: "Ingresa un celular chileno válido: +56 9 1234 5678" });
  }
  if (ofertaId !== undefined && !mongoose.isObjectIdOrHexString(ofertaId)) {
    return res.status(404).json({ mensaje: "Oferta no disponible" });
  }
  if (ofertaId === undefined && cargo.length < 2) {
    return res.status(400).json({ mensaje: "Indica el cargo al que postulas" });
  }
  if (ofertaId === undefined && !mongoose.isValidObjectId(familiaDeCargo)) {
    return res.status(400).json({ mensaje: "Selecciona un área de interés" });
  }
  if (mensajeAdicional.length > MAX_MENSAJE_ADICIONAL) {
    return res.status(400).json({ mensaje: MENSAJE_MENSAJE_LARGO });
  }

  const errorCv = validarCv(req.file);
  if (errorCv) {
    return res.status(400).json({ mensaje: errorCv });
  }

  if (ofertaId !== undefined) {
    let antecedentes;
    try {
      antecedentes = validarCamposPreseleccion(
        req.body.antecedentes === undefined ? undefined : JSON.parse(req.body.antecedentes),
        antecedentesPermitidos
      );
    } catch {
      return res.status(400).json({ mensaje: "Los antecedentes declarados para la preselección no son válidos." });
    }
    try {
      const estado = await registrarPostulacionOferta({
        ofertaId, nombre, correo, telefono, mensajeAdicional, archivo: req.file, antecedentes,
      });
      const mensajes = {
        201: "Postulación recibida",
        404: "Oferta no disponible",
        409: "Ya recibimos una postulación con este correo para esta oferta",
        410: "Esta oferta ya no recibe postulaciones.",
      };
      return res.status(estado).json({ mensaje: mensajes[estado] });
    } catch (error) {
      if (error.code === 20) console.error("Las postulaciones por oferta requieren MongoDB con replica set.");
      return res.status(503).json({ mensaje: "No pudimos guardar la postulación. Inténtalo más tarde." });
    }
  }

  let archivoCv = null;
  let candidato = null;
  let solicitud = null;

  try {
    const familia = await FamiliaDeCargo.findById(familiaDeCargo);
    if (!familia) {
      return res.status(400).json({ mensaje: "Selecciona un área de interés" });
    }

    const existente = await Candidato.exists({ correo });
    if (existente) {
      return res.status(409).json({
        mensaje:
          "Ya recibimos una postulación con este correo. Si necesitas actualizar tus datos, comunícate con el equipo de selección.",
      });
    }

    // El CV se guarda en MongoDB (modelo Archivo), sin usuario porque lo sube el propio candidato.
    candidato = new Candidato({ nombre, correo, telefono, origen: "postulacion_publica" });
    archivoCv = await guardarArchivo({ archivo: req.file, tipo: "cv", candidatoId: candidato._id });
    candidato.cvArchivoId = archivoCv._id;
    await candidato.save();

    solicitud = await Solicitud.create({
      candidato: candidato._id,
      familiaDeCargo: familia._id,
      cargo,
      mensajeAdicional,
      estado: "Pendiente",
    });

    // Carpeta local opcional: si el disco falla, la postulación igual queda registrada.
    solicitud.carpetaCandidato = await prepararCarpetaSolicitud({
      nombreCandidato: nombre,
      solicitudId: solicitud._id,
      cv: req.file,
      familia,
    });
    await solicitud.save();

    return res.status(201).json({ mensaje: "Postulación recibida" });
  } catch (error) {
    if (solicitud) await Solicitud.findByIdAndDelete(solicitud._id);
    if (candidato) await Candidato.findByIdAndDelete(candidato._id);
    if (archivoCv) await Archivo.findByIdAndDelete(archivoCv._id);
    console.error("Error al registrar postulación pública.");
    return res.status(500).json({ mensaje: "No pudimos registrar tu postulación. Inténtalo más tarde." });
  }
}
