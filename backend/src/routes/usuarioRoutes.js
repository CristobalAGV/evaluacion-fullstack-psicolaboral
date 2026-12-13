import { Router } from "express";
import { cambiarEstadoUsuario, eliminarUsuario, listarGestionUsuarios, listarUsuarios } from "../controllers/usuarioController.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";
import mongoose from "mongoose";

const router = Router();
const validarId = (req, res, next) => mongoose.isObjectIdOrHexString(req.params.id)
  ? next() : res.status(404).json({ mensaje: "Usuario no encontrado" });

// Lo usa el selector de evaluador al crear o editar solicitudes, y el filtro por evaluador de jefatura.
router.get("/", verificarToken, permitirRoles("analista", "admin", "jefatura"), listarUsuarios);
// Administración de cuentas (solo admin).
router.get("/gestion", verificarToken, permitirRoles("admin"), listarGestionUsuarios);
router.patch("/:id/estado", verificarToken, permitirRoles("admin"), validarId, cambiarEstadoUsuario);
router.delete("/:id", verificarToken, permitirRoles("admin"), validarId, eliminarUsuario);

export default router;
