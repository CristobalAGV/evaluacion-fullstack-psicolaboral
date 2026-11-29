import { COLOR_ESTADO, claseEstado } from "../../config/estadosSolicitud";

// Insignia del estado de una solicitud. Conserva las clases text-bg-* de Bootstrap (las mismas
// del panel y del dashboard) y agrega la variante suave del tema con un punto de color.
export default function InsigniaEstado({ estado, className = "" }) {
  return (
    <span className={`badge text-bg-${COLOR_ESTADO[estado] || "secondary"} ${claseEstado(estado)} ${className}`.trim()}>
      <span className="punto-estado" aria-hidden="true" />{estado}
    </span>
  );
}
