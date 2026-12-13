import { useAuth } from "../context/AuthContext";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { obtenerDashboard } from "../services/dashboardService";
import { listarUsuarios } from "../services/usuarioService";
import AvisoSoloConsulta from "../components/AvisoSoloConsulta";

// Indicadores: tarjetas blancas iguales, con la cifra en marino; el estado no se codifica por color.
// tituloPropio: lo que ve el evaluador, cuyos datos son solo los de sus asignaciones.
const TARJETAS = [
  { clave: "totalCandidatos", titulo: "Total candidatos", tituloPropio: "Tus candidatos" },
  { clave: "solicitudesPendientes", titulo: "Solicitudes pendientes", tituloPropio: "Tus solicitudes pendientes" },
  { clave: "solicitudesEnProceso", titulo: "Solicitudes en proceso", tituloPropio: "Tus solicitudes en proceso" },
  { clave: "solicitudesFinalizadas", titulo: "Solicitudes finalizadas", tituloPropio: "Tus solicitudes finalizadas" },
];
// Indicadores de gestión (solo se muestran si el backend los entrega).
const TARJETAS_GESTION = [
  { clave: "postulaciones", titulo: "Postulaciones del portal", tituloPropio: "Postulaciones del portal asignadas" },
  { clave: "entrevistasAgendadas", titulo: "Entrevistas agendadas", tituloPropio: "Tus entrevistas agendadas" },
  { clave: "solicitudesAtrasadas", titulo: "Casos atrasados", tituloPropio: "Tus casos atrasados" },
];
const SIN_FILTROS = { evaluador: "", desde: "", hasta: "" };

export default function Dashboard() {
  const { usuario } = useAuth();
  const gestiona = ["analista", "admin"].includes(usuario?.rol);
  // Jefatura, analista y admin ven a todo el equipo y pueden filtrar; el evaluador ve solo lo suyo.
  const filtraPorEvaluador = Boolean(usuario) && usuario.rol !== "evaluador";
  const propio = usuario?.rol === "evaluador";
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState("");
  const [evaluadores, setEvaluadores] = useState([]);
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [errorFiltros, setErrorFiltros] = useState("");

  function cargar(consulta) {
    return obtenerDashboard(consulta)
      .then(setDatos)
      .catch((err) => setError(err.response?.data?.mensaje || "Error al cargar el dashboard"));
  }

  useEffect(() => {
    cargar().finally(() => setCargando(false));
  }, []);

  useEffect(() => {
    if (!filtraPorEvaluador) return;
    // Si la lista no carga, el filtro queda con "Todos los evaluadores" y el resto funciona igual.
    listarUsuarios("evaluador").then((lista) => setEvaluadores(Array.isArray(lista) ? lista : [])).catch(() => {});
  }, [filtraPorEvaluador]);

  async function aplicarFiltros(consulta) {
    if (consulta.desde && consulta.hasta && consulta.desde > consulta.hasta) {
      setErrorFiltros("La fecha «Desde» no puede ser posterior a «Hasta».");
      return;
    }
    setErrorFiltros("");
    setError("");
    setActualizando(true);
    await cargar(consulta);
    setActualizando(false);
  }

  if (cargando) {
    return (
      <div className="d-flex align-items-center gap-2 text-secondary" role="status">
        <div className="spinner-border spinner-border-sm" aria-hidden="true" />
        <span>Cargando dashboard...</span>
      </div>
    );
  }

  const total = datos ? datos.solicitudesPendientes + datos.solicitudesEnProceso + datos.solicitudesFinalizadas : 0;
  const conValor = (lista) => (datos ? lista.filter(({ clave }) => typeof datos[clave] === "number") : []);
  // Dos filas parejas: los cuatro estados (4 columnas) y los tres indicadores de gestión (3 columnas).
  const filasTarjetas = [
    { tarjetas: conValor(TARJETAS), columna: "col-12 col-md-6 col-xl-3" },
    { tarjetas: conValor(TARJETAS_GESTION), columna: "col-12 col-md-4" },
  ].filter(({ tarjetas }) => tarjetas.length);
  const cambiar = (campo) => (evento) => setFiltros((previos) => ({ ...previos, [campo]: evento.target.value }));

  return (
    <div>
      <header className="ocean-hero dash-hero">
        <p className="kicker">Centro de reclutamiento</p><h1>Dashboard</h1>
        <p className="hero-copy">{propio
          ? "Seguimiento de las solicitudes de evaluación asignadas a ti."
          : "Seguimiento de candidatos y solicitudes de evaluación."}</p>
      </header>
      <AvisoSoloConsulta className="mb-3" />
      {Array.isArray(datos?.porEvaluador) && (
        <form className="card card-body dashboard-filtros mb-3" aria-label="Filtros del dashboard"
          onSubmit={(evento) => { evento.preventDefault(); aplicarFiltros(filtros); }}>
          <div className="row g-2 align-items-end">
            {filtraPorEvaluador && (
              <div className="col-12 col-md-3">
                <label htmlFor="filtro-evaluador" className="form-label small mb-1">Evaluador</label>
                <select id="filtro-evaluador" className="form-select" value={filtros.evaluador} onChange={cambiar("evaluador")}>
                  <option value="">Todos los evaluadores</option>
                  {evaluadores.map((evaluador) => <option key={evaluador._id} value={evaluador._id}>{evaluador.nombre}</option>)}
                </select>
              </div>
            )}
            <div className="col-6 col-md-3">
              <label htmlFor="filtro-desde" className="form-label small mb-1">Registradas desde</label>
              <input id="filtro-desde" type="date" className={`form-control${errorFiltros ? " is-invalid" : ""}`}
                value={filtros.desde} onChange={cambiar("desde")} aria-describedby={errorFiltros ? "filtro-error" : undefined} />
            </div>
            <div className="col-6 col-md-3">
              <label htmlFor="filtro-hasta" className="form-label small mb-1">Hasta</label>
              <input id="filtro-hasta" type="date" className="form-control" value={filtros.hasta} onChange={cambiar("hasta")} />
            </div>
            <div className="col-12 col-md-3 d-flex gap-2">
              <button type="submit" className="btn btn-primary" disabled={actualizando}>Aplicar</button>
              <button type="button" className="btn btn-outline-secondary" disabled={actualizando}
                onClick={() => { setFiltros(SIN_FILTROS); aplicarFiltros(SIN_FILTROS); }}>Limpiar</button>
            </div>
          </div>
          {errorFiltros && <div id="filtro-error" className="invalid-feedback d-block">{errorFiltros}</div>}
          {actualizando && <p className="small text-secondary mb-0 mt-2" role="status">Actualizando indicadores…</p>}
        </form>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {datos && (
        <>
        {filasTarjetas.map(({ tarjetas, columna }, indice) => (
          <div key={columna} className={`row g-3 metric-grid${indice ? " mt-0" : ""}`}>
            {tarjetas.map((tarjeta) => (
              <div key={tarjeta.clave} className={columna}>
                <div className="card h-100 shadow-sm overflow-hidden">
                  <div className="card-body">
                    <p className="text-secondary mb-1">{propio ? tarjeta.tituloPropio : tarjeta.titulo}</p>
                    <p className="display-6 fw-bold mb-0 texto-marino">{datos[tarjeta.clave]}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
        <div className="dashboard-lower">
          <section className="card card-body"><h2>Distribución por estado</h2><p className="text-secondary">{total} solicitudes en total</p>
            {TARJETAS.slice(1).map(({ clave, titulo }) => {

              const porcentaje = total ? Math.round(datos[clave] / total * 100) : 0;
              return <div className="distribution" key={clave}><span>{titulo.replace("Solicitudes ", "")}</span>
                <strong>{porcentaje}%</strong><progress value={porcentaje} max="100" aria-label={titulo} /></div>;
            })}
          </section>
          <section className="quick-links card card-body"><h2>Accesos rápidos</h2>
            <Link to="/panel">Panel de solicitudes <span aria-hidden="true">→</span></Link>
            {gestiona && <>
              <Link to="/solicitudes/nueva">Registrar solicitud <span aria-hidden="true">→</span></Link>
              <Link to="/gestion/ofertas">Ir a gestión de ofertas <span aria-hidden="true">→</span></Link>
            </>}
            <Link to="/ofertas">Portal de empleos <span aria-hidden="true">↗</span></Link>
          </section>
        </div>
        {Array.isArray(datos.porEvaluador) && <CargaPorEvaluador filas={datos.porEvaluador} propio={propio} />}
        {Array.isArray(datos.casosAtrasados) && <CasosAtrasados casos={datos.casosAtrasados} plazoDias={datos.plazoDias} propio={propio} />}
        </>
      )}
    </div>
  );
}

// Carga de trabajo: una sola serie (solicitudes abiertas), así que una barra de un solo tono
// con la cifra visible al lado; la tabla misma es la vista accesible de los datos.
function CargaPorEvaluador({ filas, propio }) {
  const maximo = Math.max(1, ...filas.map((fila) => fila.cargaActiva));
  return (
    <section className="card card-body mt-3" aria-labelledby="titulo-carga">
      <h2 id="titulo-carga">{propio ? "Tu carga de trabajo" : "Carga de trabajo por evaluador"}</h2>
      <p className="text-secondary small">
        Carga activa = solicitudes pendientes + en proceso.{propio && " Solo ves tus asignaciones; jefatura ve la carga de todo el equipo."}
      </p>
      {filas.length === 0 ? <p className="mb-0">No hay solicitudes con los filtros actuales.</p> : (<>
        {/* Celular: una tarjeta por evaluador, con la barra siempre visible. */}
        <ul className="list-unstyled mb-0 d-md-none lista-dashboard">
          {filas.map((fila) => (
            <li key={fila.evaluadorId ?? "sin-evaluador"}>
              <p className="fw-semibold mb-1">{fila.nombre}</p>
              <BarraCarga fila={fila} maximo={maximo} />
              <p className="small text-secondary mb-0">
                {fila.pendientes} pendientes · {fila.enProceso} en proceso · {fila.finalizadas} finalizadas ·{" "}
                {fila.entrevistasAgendadas} entrevistas · {fila.atrasadas} atrasadas
              </p>
            </li>
          ))}
        </ul>
        <div className="table-responsive d-none d-md-block">
          <table className="table table-sm align-middle mb-0 tabla-carga">
            <thead>
              <tr>
                <th scope="col">Evaluador</th>
                <th scope="col" className="text-end">Pendientes</th>
                <th scope="col" className="text-end">En proceso</th>
                <th scope="col" className="text-end">Finalizadas</th>
                <th scope="col" className="text-end">Entrevistas agendadas</th>
                <th scope="col" className="text-end">Atrasadas</th>
                <th scope="col">Carga activa</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={fila.evaluadorId ?? "sin-evaluador"}>
                  <th scope="row" className="fw-semibold">{fila.nombre}</th>
                  <td className="text-end">{fila.pendientes}</td>
                  <td className="text-end">{fila.enProceso}</td>
                  <td className="text-end">{fila.finalizadas}</td>
                  <td className="text-end">{fila.entrevistasAgendadas}</td>
                  <td className="text-end">{fila.atrasadas}</td>
                  <td><BarraCarga fila={fila} maximo={maximo} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>)}
    </section>
  );
}

function BarraCarga({ fila, maximo }) {
  return (
    <div className="barra-carga" title={`${fila.nombre}: ${fila.cargaActiva} solicitudes abiertas`}>
      <span className="barra-carga-pista" aria-hidden="true">
        <span className="barra-carga-valor" style={{ width: `${(fila.cargaActiva / maximo) * 100}%` }} />
      </span>
      <strong>{fila.cargaActiva}</strong>
    </div>
  );
}

function CasosAtrasados({ casos, plazoDias, propio }) {
  return (
    <section className="card card-body mt-3" aria-labelledby="titulo-atrasados">
      <h2 id="titulo-atrasados">{propio ? "Tus casos atrasados" : "Casos atrasados"}</h2>
      <p className="text-secondary small">
        Solicitudes abiertas con más de {plazoDias} días desde su registro (se muestran las 10 más antiguas).
      </p>
      {casos.length === 0 ? <p className="mb-0">No hay casos atrasados con los filtros actuales.</p> : (<>
        <ul className="list-unstyled mb-0 d-md-none lista-dashboard">
          {casos.map((caso) => (
            <li key={caso._id}>
              <div className="d-flex justify-content-between gap-2">
                <Link to={`/solicitudes/${caso._id}`} className="fw-semibold">{caso.candidato || "Sin nombre"}</Link>
                <span className="text-nowrap">{caso.diasAbierta} días</span>
              </div>
              <p className="small mb-0">{caso.cargo}</p>
              <p className="small text-secondary mb-0">{caso.estado} · {caso.evaluador ?? "Sin evaluador asignado"}</p>
            </li>
          ))}
        </ul>
        <div className="table-responsive d-none d-md-block">
          <table className="table table-sm align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Candidato</th>
                <th scope="col">Cargo</th>
                <th scope="col">Estado</th>
                <th scope="col">Evaluador</th>
                <th scope="col" className="text-end">Días abierta</th>
              </tr>
            </thead>
            <tbody>
              {casos.map((caso) => (
                <tr key={caso._id}>
                  <th scope="row"><Link to={`/solicitudes/${caso._id}`}>{caso.candidato || "Sin nombre"}</Link></th>
                  <td>{caso.cargo}</td>
                  <td>{caso.estado}</td>
                  <td>{caso.evaluador ?? "Sin evaluador asignado"}</td>
                  <td className="text-end">{caso.diasAbierta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>)}
    </section>
  );
}
