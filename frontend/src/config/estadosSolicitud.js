// Estados de una solicitud y su representación visual: única fuente para el panel, el
// dashboard y el detalle. Cada estado se dibuja con una clase suave definida en
// styles/tema.css (fondo claro + texto con contraste AA); no se usan las text-bg-* de Bootstrap.
export const ESTADOS_SOLICITUD = ["Pendiente", "En proceso", "Finalizada"];

const CLASE_TEMA = { Pendiente: "estado-pendiente", "En proceso": "estado-proceso", Finalizada: "estado-finalizada" };

export function claseEstado(estado) {
  return CLASE_TEMA[estado] || "estado-neutro";
}
