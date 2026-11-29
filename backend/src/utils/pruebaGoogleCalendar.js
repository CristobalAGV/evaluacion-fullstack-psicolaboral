import { createHash } from "node:crypto";
import { interpretarHoraEntrevista, ZONA_ENTREVISTA } from "./fechaEntrevista.js";

export const OPERACION_CALENDAR = "aquachile-ea3-prueba-academica-v1";
export const ID_EVENTO_PRUEBA = createHash("sha256").update(OPERACION_CALENDAR).digest("hex");
export const NOMBRE_CALENDARIO_PRUEBA = "AquaChile EA3 - Pruebas";
export const CONFIRMACION_CALENDAR = "CREAR EVENTO FICTICIO";
export const huellaCalendario = (id) => createHash("sha256").update(id).digest("hex");
export const calendarioDedicado = (id) => typeof id === "string" && /^[a-z0-9._-]+@group\.calendar\.google\.com$/i.test(id);
export const ocultarCalendario = (id) => calendarioDedicado(id) ? `${id.slice(0, 3)}…@group.calendar.google.com` : null;

export function vistaPruebaGoogle(fechaLocal, ahora = Date.now()) {
  const { fecha, error } = interpretarHoraEntrevista(fechaLocal);
  if (error) return { error };
  if (+fecha <= ahora) return { error: "La fecha de prueba debe estar en el futuro." };
  const termino = new Date(+fecha + 30 * 60_000);
  const formatoLocal = new Intl.DateTimeFormat("sv-SE", {
    timeZone: ZONA_ENTREVISTA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  return {
    titulo: "[PRUEBA ACADÉMICA] Entrevista psicolaboral — AquaChile EA3",
    descripcion: "Evento ficticio creado para verificar la integración técnica entre AquaChile EA3 y Google Calendar.\n\nNo corresponde a una entrevista real.\n\nNo representa una convocatoria oficial de AquaChile.\n\nNo contiene información de postulantes reales.",
    inicio: fecha.toISOString(), termino: termino.toISOString(), duracion: 30, timeZone: ZONA_ENTREVISTA,
    inicioLocal: formatoLocal.format(fecha), terminoLocal: formatoLocal.format(termino),
  };
}
