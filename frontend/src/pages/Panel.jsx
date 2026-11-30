import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  listarSolicitudes,
  actualizarEstadoSolicitud,
  eliminarSolicitud,
} from "../services/solicitudService";

import SolicitudFormulario from "../components/SolicitudFormulario";
import EtiquetaPostulacionPublica, {
  esPostulacionPublica,
} from "../components/EtiquetaPostulacionPublica";
import FiltrosPanel from "../components/FiltrosPanel";
import NavegacionContextual from "../components/NavegacionContextual";
import { estadosPreseleccion, filtrarPorPreseleccion } from "../config/preseleccion";
import InsigniaResultado from "../components/InsigniaResultado";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { formatearFechaHora } from "../utils/fechas";

import {
  FILTROS_INICIALES,
  filtrarSolicitudes,
  hayFiltrosActivos,
  opcionesUnicas,
} from "../utils/filtrosPanel";

const COLUMNAS = [
  {
    estado: "Pendiente",
    siguiente: "En proceso",
    etiquetaBoton: "Mover a En proceso",
  },
  {
    estado: "En proceso",
    siguiente: "Finalizada",
    etiquetaBoton: "Marcar finalizada",
  },
  {
    estado: "Finalizada",
    siguiente: null,
    etiquetaBoton: null,
  },
];

function colorLineaEstado(estado) {
  if (estado === "Pendiente") return "#d6a72c";
  if (estado === "En proceso") return "#4f7fcf";
  if (estado === "Finalizada") return "#4f9b74";

  return "#adb5bd";
}

function estiloEstado(estado) {
  if (estado === "Pendiente") {
    return {
      backgroundColor: "#f3df9a",
      color: "#5f4700",
    };
  }

  if (estado === "En proceso") {
    return {
      backgroundColor: "#d9e6fb",
      color: "#234a8a",
    };
  }

  if (estado === "Finalizada") {
    return {
      backgroundColor: "#d8eadf",
      color: "#225c3f",
    };
  }

  return {
    backgroundColor: "#e9ecef",
    color: "#495057",
  };
}

export default function Panel() {
  const { usuario } = useAuth();

  const puedeGestionar = ["analista", "admin"].includes(usuario?.rol);
  const puedeEliminar = usuario?.rol === "admin";

  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [actualizandoId, setActualizandoId] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);
  const [solicitudEnEdicion, setSolicitudEnEdicion] = useState(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [estadoPreseleccion, setEstadoPreseleccion] = useState("");
  const [nivelCoincidencia, setNivelCoincidencia] = useState("");
  const [ordenCoincidencia, setOrdenCoincidencia] = useState(false);

  useEffect(() => {
    async function cargarSolicitudes() {
      setCargando(true);
      setError("");

      try {
        const data = await listarSolicitudes();
        setSolicitudes(data);
      } catch (err) {
        setError(
          err.response?.data?.mensaje ||
            "Error al cargar las solicitudes"
        );
      } finally {
        setCargando(false);
      }
    }
    cargarSolicitudes();
  }, []);

  async function moverEstado(id, siguienteEstado) {
    setActualizandoId(id);

    try {
      const actualizada = await actualizarEstadoSolicitud(
        id,
        siguienteEstado
      );

      setSolicitudes((prev) =>
        prev.map((s) =>
          s._id === id ? actualizada : s
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.mensaje ||
          "Error al actualizar la solicitud"
      );
    } finally {
      setActualizandoId(null);
    }
  }

  async function manejarEliminar(s) {
    const confirmado = window.confirm(
      `¿Eliminar la solicitud de ${s.candidato?.nombre} (${s.cargo})? Esta acción no se puede deshacer.`
    );

    if (!confirmado) return;

    setEliminandoId(s._id);

    try {
      await eliminarSolicitud(s._id);

      setSolicitudes((prev) =>
        prev.filter((sol) => sol._id !== s._id)
      );
    } catch (err) {
      setError(
        err.response?.data?.mensaje ||
          "Error al eliminar la solicitud"
      );
    } finally {
      setEliminandoId(null);
    }
  }

  function manejarSolicitudEditada(actualizada) {
    setSolicitudes((prev) =>
      prev.map((s) =>
        s._id === actualizada._id ? actualizada : s
      )
    );

    setSolicitudEnEdicion(null);
  }

  if (cargando) {
    return (
      <div
        className="d-flex align-items-center gap-2 text-secondary"
        role="status"
      >
        <div
          className="spinner-border spinner-border-sm"
          aria-hidden="true"
        />
        <span>Cargando panel...</span>
      </div>
    );
  }

  const visibles = filtrarPorPreseleccion(filtrarSolicitudes(solicitudes, filtros),
    estadoPreseleccion, nivelCoincidencia, ordenCoincidencia);

  const areas = opcionesUnicas(
    solicitudes,
    (s) => s.familiaDeCargo?.nombre
  );

  const responsables = opcionesUnicas(
    solicitudes,
    (s) => s.profesionalResponsable?.nombre
  );

  return (
    <div
      className="talent-panel"
    >
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Solicitudes" }]}
        regreso={{ texto: "Volver al dashboard", a: "/" }} />
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">
            Panel de solicitudes
          </h1>

          <p className="text-secondary mb-0">
            Seguimiento del proceso de evaluación psicolaboral.
          </p>
        </div>

        {puedeGestionar && (
          <Link
            to="/solicitudes/nueva"
            className="btn btn-primary"
          >
            + Nueva solicitud
          </Link>
        )}
      </div>

      {error && (
        <div
          className="alert alert-danger"
          role="alert"
        >
          {error}
        </div>
      )}

      <button type="button" className="filter-toggle btn btn-outline-primary mb-3"
        aria-expanded={filtrosAbiertos} aria-controls="panel-filtros" onClick={() => setFiltrosAbiertos(!filtrosAbiertos)}>
        {filtrosAbiertos ? "Ocultar búsqueda y filtros" : "Buscar y filtrar solicitudes"}
      </button>
      <div id="panel-filtros" className={filtrosAbiertos ? "filters-open" : ""}>
      <FiltrosPanel
        filtros={filtros}
        areas={areas}
        responsables={responsables}
        onCambiar={(campo, valor) =>
          setFiltros((actuales) => ({
            ...actuales,
            [campo]: valor,
          }))
        }
        onLimpiar={() => {
          setFiltros(FILTROS_INICIALES);
          setEstadoPreseleccion("");
          setNivelCoincidencia("");
          setOrdenCoincidencia(false);
        }}
      />

      <div className="advanced-filters d-flex flex-wrap gap-3 mb-3 align-items-end">
        <label className="form-label mb-0">Estado de preselección
          <select className="form-select" value={estadoPreseleccion} onChange={(e) => setEstadoPreseleccion(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(estadosPreseleccion).map(([valor, estado]) => <option key={valor} value={valor}>{estado.nombre}</option>)}
            <option value="sin_preseleccion">Sin preselección</option>
          </select>
        </label>
        <label className="form-label mb-0">Nivel de coincidencia
          <select className="form-select" value={nivelCoincidencia} onChange={(e) => setNivelCoincidencia(e.target.value)}>
            <option value="">Todos</option><option value="alta">80–100 %</option><option value="baja">0–79 %</option>
          </select>
        </label>
        <label className="form-check mb-2">
          <input className="form-check-input" type="checkbox" checked={ordenCoincidencia}
            onChange={(e) => setOrdenCoincidencia(e.target.checked)} /> Ordenar por coincidencia
        </label>
      </div>

      </div>
      <p className="small text-secondary mb-3">
        Mostrando {visibles.length} de{" "}
        {solicitudes.length} solicitudes
      </p>

      {solicitudes.length > 0 &&
        visibles.length === 0 &&
        (hayFiltrosActivos(filtros) || estadoPreseleccion || nivelCoincidencia) && (
          <div
            className="alert alert-info"
            role="alert"
          >
            Ninguna solicitud coincide con los filtros
          </div>
        )}

      <div className="kanban-board row g-3" tabIndex={0} role="region" aria-label="Columnas de solicitudes">
        {COLUMNAS.map((columna) => {
          const enColumna = visibles.filter(
            (s) => s.estado === columna.estado
          );

          return (
            <div
              key={columna.estado}
              className="col-12 col-lg-4"
            >
              <div
                className="border rounded-3 h-100 overflow-hidden"
                style={{
                  backgroundColor: "#f0f2f5",
                  borderColor: "#dde2e7",
                }}
              >
                <div
                  style={{
                    height: "4px",
                    backgroundColor:
                      colorLineaEstado(
                        columna.estado
                      ),
                  }}
                />

                <div
                  className="p-3 border-bottom"
                  style={{
                    backgroundColor: "#ffffff",
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between gap-2">
                    <h2 className="h6 fw-semibold mb-0">
                      {columna.estado}
                    </h2>

                    <span
                      className="badge rounded-pill"
                      style={estiloEstado(
                        columna.estado
                      )}
                    >
                      {enColumna.length}
                    </span>
                  </div>
                </div>

                <div className="p-3">
                  <div className="d-flex flex-column gap-3">
                    {enColumna.map((s) => (
                      <div
                        key={s._id}
                        className="card border-0 shadow-sm"
                      >
                        <div className="card-body p-3 d-flex flex-column gap-2">
                          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                            {esPostulacionPublica(s) ? (
                              <EtiquetaPostulacionPublica />
                            ) : (
                              <span
                                className="badge"
                                style={{
                                  backgroundColor: "#e2e6ea",
                                  color: "#495057",
                                }}
                              >
                                Registro interno
                              </span>
                            )}
                            {s.preseleccion && estadosPreseleccion[s.preseleccion.estadoPreseleccion] && (
                              <div className="d-flex flex-wrap gap-2 align-items-center mt-1">
                                <span className={`badge text-bg-${estadosPreseleccion[s.preseleccion.estadoPreseleccion].color}`}>
                                  {estadosPreseleccion[s.preseleccion.estadoPreseleccion].etiqueta}
                                </span>
                                <span className="small text-secondary">{s.preseleccion.porcentajeCoincidencia}% coincidencia</span>
                              </div>
                            )}

                            <span className="d-flex flex-wrap gap-1">
                              <span
                                className="badge"
                                style={estiloEstado(
                                  s.estado
                                )}
                              >
                                {s.estado}
                              </span>

                              {s.estado === "Finalizada" && (
                                <InsigniaResultado
                                  resultado={s.resultado}
                                />
                              )}
                            </span>
                          </div>

                          <Link
                            to={`/solicitudes/${s._id}`}
                            className="fw-semibold text-body text-decoration-none fs-6"
                          >
                            {s.candidato?.nombre}
                          </Link>

                          <div className="d-flex flex-column gap-1">
                            <p className="small text-secondary mb-0">
                              <span className="fw-semibold text-body">
                                Cargo:
                              </span>{" "}
                              {s.cargo}
                            </p>

                            <p className="small text-secondary mb-0">
                              <span className="fw-semibold text-body">
                                Área:
                              </span>{" "}
                              {s.familiaDeCargo?.nombre}
                            </p>

                            {s.fechaEvaluacion && (
                              <p className="small text-secondary mb-0">
                                <span className="fw-semibold text-body">
                                  Evaluación:
                                </span>{" "}
                                {formatearFechaHora(
                                  s.fechaEvaluacion
                                )}
                              </p>
                            )}

                            {s.profesionalResponsable?.nombre ? (
                              <p className="small text-secondary mb-0">
                                <span className="fw-semibold text-body">
                                  Responsable:
                                </span>{" "}
                                {s.profesionalResponsable.nombre}
                              </p>
                            ) : (
                              <span
                                className="badge align-self-start mt-1"
                                style={{
                                  backgroundColor: "#f3df9a",
                                  color: "#5f4700",
                                }}
                              >
                                Sin evaluador asignado
                              </span>
                            )}
                          </div>

                          <div className="d-flex flex-wrap gap-1 mt-2">
                            <Link
                              to={`/solicitudes/${s._id}`}
                              className="btn btn-sm btn-dark"
                            >
                              Ver detalle
                            </Link>

                            {puedeGestionar && (
                              <>
                                {s.profesionalResponsable && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolicitudEnEdicion(s)
                                    }
                                    className="btn btn-sm btn-outline-primary"
                                  >
                                    Editar
                                  </button>
                                )}

                                {puedeEliminar && (
                                  <button
                                    type="button"
                                    disabled={eliminandoId === s._id}
                                    onClick={() =>
                                      manejarEliminar(s)
                                    }
                                    className="btn btn-sm btn-outline-danger"
                                  >
                                    {eliminandoId === s._id
                                      ? "Eliminando..."
                                      : "Eliminar"}
                                  </button>
                                )}

                                {!s.profesionalResponsable ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolicitudEnEdicion(s)
                                    }
                                    className="btn btn-sm"
                                    style={{
                                      backgroundColor: "#f3df9a",
                                      color: "#5f4700",
                                      borderColor: "#dfc975",
                                    }}
                                  >
                                    Asignar evaluador
                                  </button>
                                ) : (
                                  columna.siguiente && (
                                    <button
                                      type="button"
                                      disabled={
                                        actualizandoId ===
                                        s._id
                                      }
                                      onClick={() =>
                                        moverEstado(
                                          s._id,
                                          columna.siguiente
                                        )
                                      }
                                      className="btn btn-sm btn-primary"
                                    >
                                      {actualizandoId === s._id
                                        ? "Moviendo..."
                                        : columna.etiquetaBoton}
                                    </button>
                                  )
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}

                    {enColumna.length === 0 && (
                      <div className="text-center py-4">
                        <p className="small text-secondary mb-0">
                          Sin solicitudes
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {solicitudEnEdicion && (
        <Modal
          etiqueta="Editar solicitud"
          tamano="modal-lg"
          onCerrar={() =>
            setSolicitudEnEdicion(null)
          }
        >
          <SolicitudFormulario
            solicitud={solicitudEnEdicion}
            alGuardar={manejarSolicitudEditada}
            alCancelar={() =>
              setSolicitudEnEdicion(null)
            }
          />
        </Modal>
      )}
    </div>
  );
}
