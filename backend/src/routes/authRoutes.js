import { Router } from "express";
import { registrar, login, perfil, politicaDominio } from "../controllers/authController.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";
import { autorizar, canjearCodigo, configuracionEntra } from "../controllers/entraSimuladoController.js";

const router = Router();

router.post("/registro", verificarToken, permitirRoles("admin"), registrar);
router.post("/login", login);
router.get("/dominio", politicaDominio);
router.get("/perfil", verificarToken, perfil);
// Acceso corporativo con Microsoft Entra ID, en modo simulado (ENTRA_MODO=simulado).
router.get("/entra", configuracionEntra);
router.post("/entra/simulado/autorizar", autorizar);
router.post("/entra/token", canjearCodigo);

export default router;
