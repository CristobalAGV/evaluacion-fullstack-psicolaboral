import Icono from "./Icono";

// Bloque para listas sin resultados: icono, mensaje y, opcionalmente, una acción.
export default function EstadoVacio({ icono = "buscar", titulo, children, accion }) {
  return (
    <div className="estado-vacio">
      <span className="icono-seccion"><Icono nombre={icono} tamano={22} /></span>
      {titulo && <p className="fw-bold text-body mb-0">{titulo}</p>}
      {children}
      {accion}
    </div>
  );
}
