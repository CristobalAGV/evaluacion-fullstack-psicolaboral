import Bitacora from "../models/Bitacora.js";
import Usuario from "../models/Usuario.js";

const recortar = (texto, largo = 600) => (texto.length > largo ? `${texto.slice(0, largo - 1)}…` : texto);

export const fechaChile = (fecha) => new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}).format(fecha);

// Agrega un registro a la bitácora de la solicitud. Con session se guarda dentro de la transacción
// (si la operación falla, tampoco queda el registro). Sin session es de mejor esfuerzo: un error de
// la bitácora nunca interrumpe la acción principal, que ya se guardó.
export async function registrarBitacora({ solicitud, usuario = null, accion, detalle, session = null }) {
  const guardar = async () => {
    let autor = "Postulante (portal público)";
    let rol = "";
    if (usuario) {
      const cuenta = usuario.nombre ? usuario : await Usuario.findById(usuario.id ?? usuario._id ?? usuario)
        .select("nombre rol").session(session).lean();
      autor = cuenta?.nombre ?? "Usuario eliminado";
      rol = cuenta?.rol ?? usuario.rol ?? "";
    }
    await Bitacora.create([{
      solicitud, accion, detalle: recortar(String(detalle)), autor, rol,
      usuario: usuario ? (usuario.id ?? usuario._id ?? usuario) : null,
    }], { session });
  };
  if (session) return guardar();
  try {
    await guardar();
  } catch (error) {
    console.error("No se pudo registrar la bitácora:", error.message);
  }
}

export async function listarBitacora(solicitud) {
  return Bitacora.find({ solicitud }).sort({ fecha: -1, _id: -1 }).limit(200)
    .select("fecha autor rol accion detalle").lean();
}
