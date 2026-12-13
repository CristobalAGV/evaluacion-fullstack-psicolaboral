import { Router } from "express";
import mongoose from "mongoose";
import {
  crearSolicitud,
  listarSolicitudes,
  obtenerSolicitud,
  actualizarSolicitud,
  eliminarSolicitud,
  actualizarEstadoSolicitud,
  obtenerCarpetaSolicitud,
  descargarPautaEntrevista,
  subirInformeEntrevista,
  reemplazarCv,
  obtenerBitacora,
  subirTranscripcion,
  eliminarTranscripcion,
} from "../controllers/solicitudController.js";
import { crearEvaluacion, listarEvaluacionesPorSolicitud } from "../controllers/evaluacionController.js";
import {
  obtenerInforme,
  generarInforme,
  guardarInforme,
  obtenerEvaluacionIa,
  generarEvaluacionIa,
  guardarEvaluacionIa,
  generarPreguntas,
} from "../controllers/informeController.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";
import { limiteGeneracionIa } from "../middleware/limiteGeneracionIa.js";
import { recibirArchivo } from "../middleware/upload.js";
import { consultarPreseleccion, recalcularPreseleccion, autorizarContinuidad } from "../controllers/preseleccionController.js";
import { cancelarEntrevista, consultarCalendario, programarEntrevista, simularCalendario } from "../controllers/calendarioController.js";

const router = Router();
// Una pestaña anterior no debe guardar sin el protocolo de originales/revisión.
const actualizarClienteIa = (_req, res) => res.status(426).json({
  mensaje: "La revisión de IA requiere la interfaz actualizada. Conserva tus apuntes y recarga la aplicación antes de generar o guardar.",
});

// Ver: los cuatro roles. Crear, editar, asignar evaluador y mover de estado: analista y admin.
// Borrar: solo admin. Las evaluaciones y el informe de entrevista además revisan, en el
// controlador, que un evaluador sea el responsable de esa solicitud.
// Jefatura solo consulta: no modifica nada y no accede a documentos privados (CV, informes,
// pauta) ni al contenido del informe psicolaboral.
const gestionSolicitudes = permitirRoles("analista", "admin");
const documentosPrivados = permitirRoles("analista", "evaluador", "admin");

router.use(verificarToken, permitirRoles("analista", "evaluador", "admin", "jefatura"));
const validarId = (req, res, next) => mongoose.isObjectIdOrHexString(req.params.id)
  ? next() : res.status(404).json({ mensaje: "Solicitud no encontrada" });

router.get("/", listarSolicitudes);
router.post("/", gestionSolicitudes, recibirArchivo("cv", "El CV"), crearSolicitud);
router.get("/:id", validarId, obtenerSolicitud);
router.put("/:id", gestionSolicitudes, validarId, recibirArchivo("cv", "El CV"), actualizarSolicitud);
router.put("/:id/cv", gestionSolicitudes, recibirArchivo("cv", "El CV"), reemplazarCv);
router.delete("/:id", permitirRoles("admin"), validarId, eliminarSolicitud);
router.patch("/:id/estado", gestionSolicitudes, validarId, actualizarEstadoSolicitud);
router.get("/:id/carpeta", documentosPrivados, obtenerCarpetaSolicitud);
router.get("/:id/calendario", validarId, consultarCalendario);
router.patch("/:id/calendario", gestionSolicitudes, validarId, programarEntrevista);
router.post("/:id/calendario/simular", gestionSolicitudes, validarId, simularCalendario);
router.delete("/:id/calendario", gestionSolicitudes, validarId, cancelarEntrevista);
router.get("/:id/preseleccion", consultarPreseleccion);
router.post("/:id/preseleccion/recalcular", gestionSolicitudes, recalcularPreseleccion);
router.post("/:id/preseleccion/continuar", gestionSolicitudes, autorizarContinuidad);
router.get("/:id/pauta-entrevista", documentosPrivados, descargarPautaEntrevista);
router.put("/:id/informe-entrevista", documentosPrivados, validarId, recibirArchivo("informe", "El informe"), subirInformeEntrevista);
router.put("/:id/transcripcion", documentosPrivados, validarId, recibirArchivo("transcripcion", "La transcripción"), subirTranscripcion);
router.delete("/:id/transcripcion", documentosPrivados, validarId, eliminarTranscripcion);
router.get("/:id/evaluaciones", validarId, listarEvaluacionesPorSolicitud);
router.get("/:id/bitacora", validarId, obtenerBitacora);
router.post("/:id/evaluaciones", permitirRoles("evaluador", "admin"), validarId, crearEvaluacion);

if (process.env.IA_HABILITADA === "true") {
router.post("/:id/preguntas-entrevista/generar", permitirRoles("evaluador", "admin"), validarId, limiteGeneracionIa, generarPreguntas);
// El informe lo pueden leer analista, evaluador y admin (no jefatura), pero solo
// evaluador y admin pueden generarlo o editarlo.
router.get("/:id/informe", documentosPrivados, validarId, obtenerInforme);
router.post("/:id/informe/generar", permitirRoles("evaluador", "admin"), validarId, actualizarClienteIa);
router.put("/:id/informe", permitirRoles("evaluador", "admin"), validarId, actualizarClienteIa);
router.post("/:id/informe/revision/generar", permitirRoles("evaluador", "admin"), validarId, limiteGeneracionIa, generarInforme);
router.put("/:id/informe/revision", permitirRoles("evaluador", "admin"), validarId, guardarInforme);

// Evaluación de apoyo con nota (CV + informe de entrevista): mismas reglas que el informe.
router.get("/:id/informe/evaluacion", documentosPrivados, validarId, obtenerEvaluacionIa);
router.post("/:id/informe/evaluacion/generar", permitirRoles("evaluador", "admin"), validarId, actualizarClienteIa);
router.put("/:id/informe/evaluacion", permitirRoles("evaluador", "admin"), validarId, actualizarClienteIa);
router.post("/:id/informe/evaluacion/revision/generar", permitirRoles("evaluador", "admin"), validarId, limiteGeneracionIa, generarEvaluacionIa);
router.put("/:id/informe/evaluacion/revision", permitirRoles("evaluador", "admin"), validarId, guardarEvaluacionIa);

}

export default router;
