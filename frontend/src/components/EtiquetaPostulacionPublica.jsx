// Marca las solicitudes que el propio candidato envió desde el formulario público /postular.
export function esPostulacionPublica(solicitud) {
  return Boolean(solicitud?.oferta) || solicitud?.candidato?.origen === "postulacion_publica";
}

// variante "insignia": chip neutro con borde gris (cabecera del detalle).
// variante "texto": texto pequeño neutro (tarjetas del panel, donde se limita el número de insignias).
export default function EtiquetaPostulacionPublica({ variante = "insignia" }) {
  if (variante === "texto") return <span className="small text-secondary">Postulación pública</span>;
  return <span className="badge rounded-pill insignia-neutra align-self-start">Postulación pública</span>;
}
