import { Router } from "express";
import mongoose from "mongoose";
import Oferta, {
  CAMPOS_OFERTA, CAMPOS_PROFESIONALES, MODALIDADES, MOTIVOS_CIERRE, filtroOfertaAbierta, hoyEnChile,
} from "../models/Oferta.js";
import FamiliaDeCargo from "../models/FamiliaDeCargo.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";
import { validarCamposPreseleccion, exclusiones, deseables } from "../utils/preseleccion.js";

const router = Router();
const noEncontrada = (res) => res.status(404).json({ mensaje: "Oferta no encontrada" });

function manejar(operacion) {
  return async (req, res) => {
    try {
      return await operacion(req, res);
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError) {
        return res.status(400).json({ mensaje: "Datos de oferta inválidos" });
      }
      return res.status(500).json({ mensaje: "No se pudo completar la operación de ofertas" });
    }
  };
}

// "base" es una función: el filtro público depende de la fecha de hoy.
const listar = (base) => manejar(async (req, res) => {
  const filtro = { ...base() };
  const { q, familia, area, region, modalidad } = req.query;
  if (q !== undefined && (typeof q !== "string" || q.length > 100)) {
    return res.status(400).json({ mensaje: "Búsqueda inválida" });
  }
  if (familia !== undefined && !mongoose.isObjectIdOrHexString(familia)) {
    return res.status(400).json({ mensaje: "Familia inválida" });
  }
  if (familia) filtro.familiaDeCargo = familia;
  for (const [campo, valor] of Object.entries({ area, region })) {
    if (valor === undefined) continue;
    if (typeof valor !== "string" || !valor.trim() || valor.length > CAMPOS_PROFESIONALES[campo]) {
      return res.status(400).json({ mensaje: `Filtro de ${campo} inválido` });
    }
    filtro[campo] = valor.trim();
  }
  if (modalidad !== undefined) {
    if (!MODALIDADES.includes(modalidad)) return res.status(400).json({ mensaje: "Modalidad inválida" });
    filtro.modalidad = modalidad;
  }
  if (q?.trim()) {
    const patron = new RegExp(q.trim().replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "i");
    (filtro.$and ??= []).push({ $or: ["cargo", "ubicacion", "descripcion", "area", "region", "objetivo", "conocimientos"]
      .map((campo) => ({ [campo]: patron })) });
  }
  return res.json(await Oferta.find(filtro).populate("familiaDeCargo", "nombre")
    .sort({ fechaPublicacion: -1, createdAt: -1 }));
});

const detalle = (base) => manejar(async (req, res) => {
  const oferta = await Oferta.findOne({ ...base(), _id: req.params.id }).populate("familiaDeCargo", "nombre");
  return oferta ? res.json(oferta) : noEncontrada(res);
});

const guardar = (editar) => manejar(async (req, res) => {
  const { familiaDeCargo, modalidad, cupos } = req.body ?? {};
  const campos = { familiaDeCargo, modalidad, cupos };
  try {
    if (req.body?.requisitosEstructurados !== undefined) campos.requisitosEstructurados =
      validarCamposPreseleccion(req.body.requisitosEstructurados, exclusiones);
    if (req.body?.requisitosDeseables !== undefined) campos.requisitosDeseables =
      validarCamposPreseleccion(req.body.requisitosDeseables, deseables);
  } catch (error) {
    return res.status(400).json({ mensaje: error.message });
  }
  for (const [campo, maximo] of Object.entries(CAMPOS_OFERTA)) {
    const valor = req.body?.[campo];
    if (typeof valor !== "string" || !valor.trim() || valor.length > maximo) {
      return res.status(400).json({ mensaje: `Revisa el campo ${campo}` });
    }
    campos[campo] = valor.trim();
  }
  for (const [campo, maximo] of Object.entries(CAMPOS_PROFESIONALES)) {
    const valor = req.body?.[campo];
    if (valor === undefined) continue;
    if (typeof valor !== "string" || valor.length > maximo) {
      return res.status(400).json({ mensaje: `Revisa el campo ${campo}` });
    }
    campos[campo] = valor.trim();
  }
  const { fechaLimitePostulacion: limite } = req.body ?? {};
  if (limite !== undefined) {
    if (limite === null || limite === "") campos.fechaLimitePostulacion = null;
    else if (typeof limite !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(limite)
      || Number.isNaN(Date.parse(`${limite}T00:00:00Z`)) || new Date(`${limite}T00:00:00Z`).toISOString().slice(0, 10) !== limite) {
      return res.status(400).json({ mensaje: "La fecha límite debe tener el formato AAAA-MM-DD" });
    } else if (limite < hoyEnChile()) {
      return res.status(400).json({ mensaje: "La fecha límite de postulación no puede ser anterior a hoy" });
    } else campos.fechaLimitePostulacion = limite;
  }
  if (!MODALIDADES.includes(modalidad) || !Number.isInteger(cupos) || cupos < 1 || cupos > 10000) {
    return res.status(400).json({ mensaje: "Modalidad o cupos inválidos" });
  }
  if (!mongoose.isObjectIdOrHexString(familiaDeCargo) || !(await FamiliaDeCargo.exists({ _id: familiaDeCargo }))) {
    return res.status(400).json({ mensaje: "Selecciona una familia existente" });
  }
  if (!editar) return res.status(201).json(await Oferta.create(campos));
  const oferta = await Oferta.findOneAndUpdate(
    { _id: req.params.id, estado: { $nin: ["archivada", "cerrada"] } }, campos,
    { returnDocument: "after", runValidators: true },
  );
  return oferta ? res.json(oferta) : sinCambios(req, res);
});

// La oferta existe pero está cerrada (o archivada): 409 en vez de 404.
async function sinCambios(req, res) {
  const actual = await Oferta.findById(req.params.id).select("estado");
  if (!actual) return noEncontrada(res);
  return res.status(409).json({ mensaje: `La oferta está ${actual.estado} y ya no se puede modificar.` });
}

const cambiarEstado = manejar(async (req, res) => {
  const { publicada } = req.body ?? {};
  if (typeof publicada !== "boolean") return res.status(400).json({ mensaje: "Indica si la oferta se publica" });
  const oferta = await Oferta.findOneAndUpdate(
    { _id: req.params.id, estado: { $nin: ["archivada", "cerrada"] } },
    [{ $set: {
      estado: publicada ? "publicada" : "borrador",
      fechaPublicacion: publicada
        ? { $cond: [{ $eq: ["$estado", "publicada"] }, "$fechaPublicacion", "$$NOW"] }
        : "$fechaPublicacion",
    } }],
    { returnDocument: "after", updatePipeline: true },
  );
  return oferta ? res.json(oferta) : sinCambios(req, res);
});

// Cierre definitivo: deja de recibir postulaciones y sale del portal. Las solicitudes ya recibidas
// siguen su proceso normal (nadie se descarta automáticamente).
const cerrar = manejar(async (req, res) => {
  const { motivo, detalle = "" } = req.body ?? {};
  if (!MOTIVOS_CIERRE.includes(motivo)) {
    return res.status(400).json({ mensaje: "Indica el motivo del cierre: cupos completos o decisión administrativa" });
  }
  if (typeof detalle !== "string" || detalle.length > 500) {
    return res.status(400).json({ mensaje: "El detalle del cierre admite hasta 500 caracteres" });
  }
  if (motivo === "decision_administrativa" && !detalle.trim()) {
    return res.status(400).json({ mensaje: "Explica brevemente la decisión administrativa" });
  }
  const oferta = await Oferta.findOneAndUpdate(
    { _id: req.params.id, estado: { $in: ["borrador", "publicada"] } },
    { $set: { estado: "cerrada", cierre: { motivo, detalle: detalle.trim(), fecha: new Date(), usuario: req.usuario.id } } },
    { returnDocument: "after", runValidators: true },
  );
  return oferta ? res.json(oferta) : sinCambios(req, res);
});

router.param("id", (req, res, next, id) => mongoose.isObjectIdOrHexString(id) ? next() : noEncontrada(res));
router.get("/publicas", listar(filtroOfertaAbierta));
router.get("/publicas/:id", detalle(filtroOfertaAbierta));
router.use(verificarToken, permitirRoles("admin", "analista"));
router.get("/", listar(() => ({})));
router.post("/", guardar(false));
router.get("/:id", detalle(() => ({})));
router.put("/:id", guardar(true));
router.patch("/:id/publicacion", cambiarEstado);
router.patch("/:id/cierre", cerrar);
router.delete("/:id", manejar(async (req, res) => {
  const oferta = await Oferta.findByIdAndUpdate(req.params.id, { estado: "archivada" });
  return oferta ? res.status(204).end() : noEncontrada(res);
}));

export default router;
