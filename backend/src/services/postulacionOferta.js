import mongoose from "mongoose";
import Oferta, { filtroOfertaAbierta } from "../models/Oferta.js";
import Candidato from "../models/Candidato.js";
import Solicitud from "../models/Solicitud.js";
import Archivo from "../models/Archivo.js";
import { crearContenedorCv, guardarArchivo } from "../utils/validarArchivo.js";
import { calcularPreseleccion } from "../utils/preseleccion.js";
import { notificarNuevaPostulacion, registrarNotificacion } from "./notificacionesEmail.js";
import { registrarBitacora } from "./bitacora.js";

export async function registrarPostulacionOferta({ ofertaId, nombre, correo, telefono, mensajeAdicional, archivo, antecedentes }) {
  // Un registro de postulación equivale a una solicitud pendiente sin evaluador.
  // La transacción conserva juntas la solicitud y los bytes del CV.
  for (let intento = 0; intento < 2; intento += 1) {
    try {
      const resultado = await mongoose.connection.transaction(async (session) => {
        const oferta = await Oferta.findOne({ _id: ofertaId, ...filtroOfertaAbierta() }).session(session);
        if (!oferta) {
          // Distingue una oferta cerrada o con plazo vencido de una que no existe.
          const cerrada = await Oferta.exists({ _id: ofertaId, estado: { $in: ["publicada", "cerrada"] } }).session(session);
          return cerrada ? 410 : 404;
        }
        if (await Solicitud.exists({ oferta: ofertaId, correoPostulacion: correo }).session(session)) return 409;

        let candidato = await Candidato.findOne({ $or: [{ correo }, { identidadPostulacion: correo }] })
          .select("+contenedorCv").sort({ _id: 1 }).session(session);
        if (!candidato) {
          candidato = new Candidato({
            nombre, correo, telefono, identidadPostulacion: correo, origen: "postulacion_publica",
          });
        }
        if (!candidato.contenedorCv) {
          candidato.contenedorCv = crearContenedorCv(candidato.nombre, candidato._id);
          await candidato.save({ session });
        }

        const solicitud = new Solicitud({
          oferta: oferta._id,
          correoPostulacion: correo,
          candidato: candidato._id,
          familiaDeCargo: oferta.familiaDeCargo,
          cargo: oferta.cargo,
          mensajeAdicional,
          antecedentesPreseleccion: antecedentes,
          preseleccion: calcularPreseleccion(oferta, antecedentes),
        });
        const cv = await guardarArchivo({
          archivo, tipo: "cv", candidatoId: candidato._id, session,
          postulacion: { contenedor: candidato.contenedorCv, solicitudId: solicitud._id },
        });
        solicitud.cvPostulacion = cv._id;
        await solicitud.save({ session });
        await registrarBitacora({
          solicitud: solicitud._id, accion: "postulacion", session,
          detalle: `Postulación recibida desde el portal para ${oferta.cargo}, con CV adjunto.`,
        });
        return { solicitud: solicitud._id, cargo: oferta.cargo, ubicacion: oferta.ubicacion };
      });
      if (typeof resultado === "number") return resultado;
      await registrarNotificacion({
        ...resultado, tipo: "postulacion", nombre, destinatario: correo,
        claveIdempotencia: `postulacion/${resultado.solicitud}`,
      });
      await notificarNuevaPostulacion({ solicitud: resultado.solicitud, cargo: resultado.cargo, postulante: nombre })
        .catch(() => {});
      return 201;
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.oferta) return 409;
      if (error.code !== 11000 || !error.keyPattern?.identidadPostulacion || intento === 1) throw error;
      // Otra postulación creó el candidato a la vez. Releerlo en una transacción nueva.
    }
  }
}

// Nombre y terminación de género para el detalle de la bitácora ("CV subido", "Transcripción subida").
const NOMBRES_ADJUNTO = { cv: ["CV", "o"], informe: ["Informe de entrevista", "o"], transcripcion: ["Transcripción de la entrevista", "a"] };

export async function reemplazarAdjuntoSolicitud({ solicitudId, candidato, archivo, tipo, usuarioId, usuario, cambios, alAsignar }) {
  const campo = { cv: "cvPostulacion", informe: "informePostulacion", transcripcion: "transcripcionPostulacion" }[tipo];
  const resultado = await mongoose.connection.transaction(async (session) => {
    const solicitud = await Solicitud.findById(solicitudId)
      .select(`candidato ${campo} cargo estado profesionalResponsable`).session(session);
    if (!solicitud) return null;
    const perfil = await Candidato.findById(solicitud.candidato).select("+contenedorCv").session(session);
    if (!perfil) return null;
    if (tipo === "cv" && candidato) await candidato.save({ session });
    const filtroAnterior = { _id: solicitud[campo], candidatoId: perfil._id, solicitudId, tipo };
    const archivoAnterior = solicitud[campo] && await Archivo.findOne(filtroAnterior).select("clave").session(session);
    const contenedor = archivoAnterior?.clave?.split("/").slice(0, 2).join("/") || perfil.contenedorCv
      || crearContenedorCv(perfil.nombre, perfil._id);
    const nuevo = await guardarArchivo({
      archivo, tipo, candidatoId: perfil._id, subidoPor: usuarioId, session,
      postulacion: { contenedor, solicitudId },
    });
    await Solicitud.updateOne({ _id: solicitudId }, { ...cambios, [campo]: nuevo._id }, {
      runValidators: true, session,
    });
    if (archivoAnterior) await Archivo.deleteOne(filtroAnterior).session(session);
    await registrarBitacora({
      solicitud: solicitudId, usuario: usuario ?? usuarioId, accion: "archivo", session,
      detalle: `${NOMBRES_ADJUNTO[tipo][0]} ${archivoAnterior ? "reemplazad" : "subid"}${NOMBRES_ADJUNTO[tipo][1]}: ${archivo.originalname}.`,
    });
    const asignacion = alAsignar && String(cambios.profesionalResponsable) !== String(solicitud.profesionalResponsable)
      ? { _id: solicitud._id, cargo: cambios.cargo ?? solicitud.cargo, estado: solicitud.estado } : null;
    return { nuevo, asignacion };
  });
  if (resultado?.asignacion) await alAsignar(resultado.asignacion);
  return resultado?.nuevo ?? null;
}
