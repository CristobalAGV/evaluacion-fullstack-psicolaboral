import jwt from "jsonwebtoken";
import Usuario from "../models/Usuario.js";
import { configuracionDominio, mensajeDominio, tipoAccesoInterno } from "../utils/dominioCorporativo.js";

// El registro interno solo crea analistas y evaluadores; un admin no se puede auto-registrar.
const ROLES_REGISTRO = ["analista", "evaluador", "jefatura"];

function generarToken(usuario) {
  return jwt.sign(
    { id: usuario._id, rol: usuario.rol, nombre: usuario.nombre },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

export async function registrar(req, res) {
  try {
    const { nombre, correo, password, rol } = req.body;

    if (![nombre, correo, password].every((valor) => typeof valor === "string" && valor.trim())) {
      return res.status(400).json({ mensaje: "Nombre, correo y contraseña son obligatorios" });
    }

    if (rol !== undefined && !ROLES_REGISTRO.includes(rol)) {
      return res.status(400).json({ mensaje: "Rol no permitido. Elige analista o evaluador." });
    }

    const dominio = configuracionDominio();
    if (!tipoAccesoInterno(correo, dominio)) return res.status(400).json({ mensaje: mensajeDominio(dominio) });

    const existente = await Usuario.findOne({ correo });
    if (existente) {
      return res.status(409).json({ mensaje: "Ya existe un usuario con ese correo" });
    }

    const usuario = await Usuario.create({ nombre, correo, password, rol: rol || "analista" });
    return res.status(201).json({
      usuario: { id: usuario._id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol },
      mensaje: "Usuario creado correctamente",
    });
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al registrar usuario" });
  }
}

export async function login(req, res) {
  try {
    const { correo, password } = req.body;

    if (![correo, password].every((valor) => typeof valor === "string" && valor.trim())) {
      return res.status(400).json({ mensaje: "Correo y contraseña son obligatorios" });
    }

    // Se valida el correo escrito, antes de buscar la cuenta, para no revelar si existe.
    const dominio = configuracionDominio();
    const acceso = tipoAccesoInterno(correo, dominio);
    if (!acceso) return res.status(403).json({ mensaje: mensajeDominio(dominio) });

    const usuario = await Usuario.findOne({ correo }).select("+password");
    if (!usuario) {
      return res.status(401).json({ mensaje: "Credenciales inválidas" });
    }

    const passwordValida = await usuario.compararPassword(password);
    if (!passwordValida) {
      return res.status(401).json({ mensaje: "Credenciales inválidas" });
    }
    if (usuario.activo === false) {
      return res.status(403).json({ mensaje: "La cuenta fue desactivada. Contacta al administrador." });
    }

    const token = generarToken(usuario);

    return res.json({
      usuario: { id: usuario._id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol, acceso },
      token,
    });
  } catch (error) {
    return res.status(500).json({ mensaje: "Error al iniciar sesión" });
  }
}

export async function perfil(req, res) {
  const usuario = await Usuario.findById(req.usuario.id);
  if (!usuario) {
    return res.status(404).json({ mensaje: "Usuario no encontrado" });
  }
  return res.json({ id: usuario._id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol });
}

// Público: el formulario de acceso indica qué dominio se exige.
export function politicaDominio(req, res) {
  const config = configuracionDominio();
  return res.json({ dominio: config?.dominio ?? null, cuentasPrueba: !!config?.excepciones.length });
}
