import { useEffect, useRef, useState } from "react";
import { formatearFechaLimite } from "../utils/fechas";
import { Link, useParams } from "react-router-dom";
import { listarOfertas, obtenerOferta } from "../services/ofertaService";
import { listarFamiliasPublicas } from "../services/postulacionService";
import Postular from "./Postular";
import { etiquetasModalidad } from "../config/modalidadesOferta";
import NavegacionContextual from "../components/NavegacionContextual";

const modalidades = Object.entries(etiquetasModalidad).map(([valor, texto]) => ({ valor, texto }));
const fechaOferta = new Intl.DateTimeFormat("es-CL", {
  day: "numeric", month: "short", year: "numeric", timeZone: "America/Santiago",
});
const ubicacionOferta = (oferta) => [oferta.ubicacion, oferta.region].filter(Boolean).join(", ");

function Filtro({ nombre, etiqueta, opciones }) {
  return (
    <label className="col-6 col-lg form-label mb-0">
      {etiqueta}
      <select className="form-select" name={nombre}>
        <option value="">Todas</option>
        {opciones.map(({ valor, texto }) => <option key={valor} value={valor}>{texto}</option>)}
      </select>
    </label>
  );
}

const opcionesTexto = (valores) => valores.map((valor) => ({ valor, texto: valor }));

export function OfertasPublicas() {
  const [filtros, setFiltros] = useState({});
  const [catalogo, setCatalogo] = useState([]);
  const [familias, setFamilias] = useState([]);
  const [estado, setEstado] = useState({});
  const [intento, setIntento] = useState(0);
  // Las familias se piden junto con las ofertas en la carga inicial y al reintentar; al
  // filtrar basta con volver a pedir las ofertas. Un fallo de cualquiera de las dos
  // peticiones se informa con un único aviso.
  const familiasListas = useRef(false);

  useEffect(() => {
    let vigente = true;
    const pedirFamilias = familiasListas.current ? Promise.resolve(null) : listarFamiliasPublicas();
    Promise.all([pedirFamilias, listarOfertas({ publicas: true, ...filtros })])
      .then(([familiasCargadas, ofertas]) => {
        if (!vigente) return;
        if (familiasCargadas) { familiasListas.current = true; setFamilias(familiasCargadas); }
        setEstado({ ofertas });
        if (Object.values(filtros).every((valor) => !valor)) setCatalogo(ofertas);
      })
      .catch(() => { if (vigente) setEstado({ error: true }); });
    return () => { vigente = false; };
  }, [filtros, intento]);

  function reintentar() {
    familiasListas.current = false;
    setEstado({});
    setIntento((actual) => actual + 1);
  }

  const hayFiltros = Object.values(filtros).some(Boolean);

  const opciones = (campo) => opcionesTexto([...new Set(catalogo.map((oferta) => oferta[campo]).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es")));
  return (
    <>
      <header className="ocean-hero jobs-hero mb-4">
        <p className="kicker">Portal de empleos</p>
        <h1>Oportunidades laborales</h1>
        <p className="hero-copy">Explora vacantes por área y ubicación. Las ofertas de este portal son ficticias y se usan en una demostración académica.</p>
      </header>
      <form role="search" aria-label="Buscar ofertas" className="card shadow-sm mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          setEstado({});
          setFiltros(Object.fromEntries([...new FormData(e.currentTarget)].map(([campo, valor]) => [campo, valor.trim()])));
        }}
        onReset={() => { setEstado({}); setFiltros({}); }}>
        <div className="card-body row g-3 m-0 pt-1">
          <label className="col-12 form-label mb-0">
            Cargo o palabra clave
            <input className="form-control" name="q" maxLength={100} type="search" />
          </label>
          <Filtro nombre="familia" etiqueta="Familia de cargo" opciones={familias.map(({ _id, nombre }) => ({ valor: _id, texto: nombre }))} />
          <Filtro nombre="area" etiqueta="Área" opciones={opciones("area")} />
          <Filtro nombre="region" etiqueta="Región" opciones={opciones("region")} />
          <Filtro nombre="modalidad" etiqueta="Modalidad" opciones={modalidades} />
          <div className="col-12 col-lg-auto d-flex gap-2 align-items-end">
            <button className="btn btn-primary">Buscar</button>
            <button className="btn btn-outline-secondary" type="reset">Limpiar filtros</button>
          </div>
        </div>
      </form>
      {estado.error && (
        <div className="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
          <span>No pudimos cargar las ofertas. Revisa tu conexión e inténtalo de nuevo.</span>
          <button type="button" className="btn btn-outline-danger btn-sm" onClick={reintentar}>Reintentar</button>
        </div>
      )}
      {!estado.error && !estado.ofertas && <p role="status">Cargando ofertas…</p>}
      {estado.ofertas?.length === 0 && (
        <div className="estado-vacio mb-4" role="status">
          <p className="fw-semibold mb-1">{hayFiltros ? "No hay ofertas que coincidan con la búsqueda." : "Por ahora no hay ofertas publicadas."}</p>
          <p className="small mb-0">{hayFiltros ? "Prueba con otros filtros o límpialos para ver todas las vacantes." : "Vuelve a revisar este portal más adelante."}</p>
        </div>
      )}
      <div className="d-flex align-items-baseline justify-content-between gap-2">
        <h2 className="section-title">{hayFiltros ? "Resultados de la búsqueda" : "Vacantes disponibles"}</h2>
        {estado.ofertas && <span role="status" className="text-secondary">{estado.ofertas.length} {estado.ofertas.length === 1 ? "oferta" : "ofertas"}</span>}
      </div>
      <div className="row g-3">
        {estado.ofertas?.map((oferta) => (
          <div className="col-md-6 col-xl-4" key={oferta._id}>
            <article className="card job-card h-100">
              <div className="card-body d-flex flex-column">
                <span className="job-status">Publicada</span>
                <p className="small fw-semibold text-primary-emphasis mb-2">{oferta.area || oferta.familiaDeCargo?.nombre}</p>
                <h2 className="h5">{oferta.cargo}</h2>
                <p className="small text-body-secondary">{ubicacionOferta(oferta)} · {etiquetasModalidad[oferta.modalidad]}
                  {oferta.fechaPublicacion && <> · <time dateTime={oferta.fechaPublicacion}>{fechaOferta.format(new Date(oferta.fechaPublicacion))}</time></>}
                </p>
                {oferta.fechaLimitePostulacion && <p className="small mb-2">Postula hasta el <strong>{formatearFechaLimite(oferta.fechaLimitePostulacion)}</strong></p>}
                <p className="text-break">{oferta.descripcion.length > 180 ? oferta.descripcion.slice(0, 177).trimEnd() + "…" : oferta.descripcion}</p>
                <div className="d-flex flex-wrap gap-2 mt-auto"><Link className="btn btn-outline-primary" aria-label={`Ver oferta: ${oferta.cargo}`}
                  to={`/ofertas/${oferta._id}`}>Ver oferta</Link>
                  <Link className="btn btn-primary" aria-label={`Postular a ${oferta.cargo}`} to={`/ofertas/${oferta._id}/postular`}>Postular</Link>
                </div>
              </div>
            </article>
          </div>
        ))}
      </div>
    </>
  );
}

export function DetalleOfertaPublica({ postular = false }) {
  const { id } = useParams();
  const [estado, setEstado] = useState({});
  useEffect(() => {
    let vigente = true;
    obtenerOferta(id, true)
      .then((oferta) => { if (vigente) setEstado({ id, oferta }); })
      .catch((error) => {
        if (vigente) setEstado({ id, error: error.response?.status === 404
          ? "Esta oferta ya no está disponible." : "No se pudo cargar la oferta." });
      });
    return () => { vigente = false; };
  }, [id]);

  if (estado.id !== id) return <p role="status">Cargando oferta…</p>;
  if (estado.error) return <><p role="alert">{estado.error}</p><Link to="/ofertas">Ver ofertas</Link></>;
  const { oferta } = estado;
  if (postular) return <Postular key={id} oferta={oferta} />;
  return (
    <>
      <NavegacionContextual migas={[{ texto: "Ofertas", a: "/ofertas" }, { texto: "Detalle de oferta" }]}
        regreso={{ texto: "Volver a las ofertas", a: "/ofertas" }} />
      <article className="card offer-detail shadow-sm mt-3">
        <header className="card-header ocean-hero p-4">
          <p className="fw-semibold text-primary-emphasis mb-2">{oferta.area || oferta.familiaDeCargo?.nombre}</p>
          <h1>{oferta.cargo}</h1>
          <p className="mb-1">{ubicacionOferta(oferta)} · {etiquetasModalidad[oferta.modalidad]}</p>
          {oferta.area && oferta.familiaDeCargo?.nombre && <p className="mb-1 small">Familia de cargo · {oferta.familiaDeCargo.nombre}</p>}
          <p className="mb-0 small">{oferta.cupos} {oferta.cupos === 1 ? "cupo" : "cupos"}
            {oferta.fechaPublicacion && <> · Publicada el <time dateTime={oferta.fechaPublicacion}>{fechaOferta.format(new Date(oferta.fechaPublicacion))}</time></>}
          </p>
        </header>
        <div className="offer-layout"><aside className="apply-panel">
          <p className="kicker">Postulación</p><h2 className="h5">{oferta.ubicacion}</h2>
          <p>{etiquetasModalidad[oferta.modalidad]} · {oferta.cupos} {oferta.cupos === 1 ? "cupo" : "cupos"}</p>
          {oferta.fechaLimitePostulacion && <p>Postula hasta el <strong>{formatearFechaLimite(oferta.fechaLimitePostulacion)}</strong></p>}
          <Link className="btn btn-primary" to={`/ofertas/${id}/postular`}>Iniciar postulación</Link>
        </aside><div className="offer-copy">
          <p className="text-break">{oferta.descripcion}</p>
          {[
            ["Objetivo del cargo", oferta.objetivo],
            ["Funciones principales", oferta.funciones],
            ["Requisitos", oferta.requisitos],
            ["Experiencia requerida", oferta.experiencia],
            ["Estudios requeridos", oferta.estudios],
            ["Conocimientos técnicos", oferta.conocimientos],
            ["Beneficios", oferta.beneficios],
            ["Sueldo o rango salarial", oferta.sueldo],
          ].filter(([, contenido]) => contenido).map(([titulo, contenido]) => (
            <section key={titulo} className="border-top pt-3">
              <h2 className="h5">{titulo}</h2>
              <p className="text-break" style={{ whiteSpace: "pre-line" }}>{contenido}</p>
            </section>
          ))}
          <Link className="btn btn-primary" to={`/ofertas/${id}/postular`}>Postular</Link>
        </div></div>
      </article>
    </>
  );
}
