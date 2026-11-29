// Encabezado común de las pantallas privadas: antetítulo, título, descripción y acciones.
export default function EncabezadoPagina({ antetitulo, titulo, descripcion, acciones, nivel = "h3" }) {
  return (
    <header className="encabezado-pagina">
      <div className="min-w-0">
        {antetitulo && <span className="antetitulo">{antetitulo}</span>}
        <h1 className={`${nivel} mb-1`}>{titulo}</h1>
        {descripcion && <p className="text-secondary mb-0">{descripcion}</p>}
      </div>
      {acciones && <div className="d-flex flex-wrap gap-2">{acciones}</div>}
    </header>
  );
}
