export const ZONA_ENTREVISTA = "America/Santiago";
export const DURACION_ENTREVISTA = 60;

const formato = new Intl.DateTimeFormat("sv-SE", {
  timeZone: ZONA_ENTREVISTA, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function interpretarHoraEntrevista(valor) {
  if (typeof valor !== "string" || !/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(valor)) {
    return { error: "Indica una fecha y hora válidas en America/Santiago." };
  }
  const referencia = new Date(`${valor}:00Z`);
  if (!Number.isFinite(+referencia) || referencia.toISOString().slice(0, 16) !== valor) {
    return { error: "La fecha u hora de la entrevista no es válida." };
  }
  const comoLocal = (fecha) => formato.format(fecha).replace(" ", "T");
  // Muestrea ambos lados del instante para capturar los desplazamientos de una transición IANA.
  const offsets = new Set([-36, -12, 0, 12, 36].map((horas) => {
    const muestra = new Date(+referencia + horas * 3600000);
    return +new Date(`${comoLocal(muestra)}:00Z`) - +muestra;
  }));
  const posibles = [...offsets].map((offset) => new Date(+referencia - offset))
    .filter((fecha) => comoLocal(fecha) === valor);
  if (posibles.length !== 1) return {
    error: posibles.length ? "La hora se repite por el cambio de horario en Chile. Elige otra hora."
      : "La hora no existe por el cambio de horario en Chile. Elige otra hora.",
  };
  return { fecha: posibles[0] };
}
