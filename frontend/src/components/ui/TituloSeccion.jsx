import Icono from "./Icono";

// Título de tarjeta con icono. "id" permite enlazar la sección desde la navegación interna.
export default function TituloSeccion({ icono, children, nivel = "h2", className = "h6 fw-semibold mb-0", acento = false, id }) {
  const Etiqueta = nivel;
  return (
    <div className="titulo-seccion">
      {icono && <span className={`icono-seccion${acento ? " acento" : ""}`}><Icono nombre={icono} tamano={17} /></span>}
      <Etiqueta className={className} id={id}>{children}</Etiqueta>
    </div>
  );
}
