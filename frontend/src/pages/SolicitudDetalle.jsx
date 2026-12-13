import { IA_HABILITADA } from "../config/funcionalidades";
import { useEffect, useId, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { obtenerSolicitud, subirInformeEntrevista, actualizarEstadoSolicitud } from "../services/solicitudService";
import { listarEvaluaciones, crearEvaluacion, actualizarEvaluacion } from "../services/evaluacionService";
import InformePsicolaboral from "../components/InformePsicolaboral";
import { claseEstado } from "../config/estadosSolicitud";
import PreguntasEntrevista from "../components/PreguntasEntrevista";
import SolicitudFormulario from "../components/SolicitudFormulario";
import EtiquetaPostulacionPublica, { esPostulacionPublica } from "../components/EtiquetaPostulacionPublica";
import InsigniaResultado from "../components/InsigniaResultado";
import InsigniaPreseleccion from "../components/InsigniaPreseleccion";
import MotivoPreseleccion from "../components/MotivoPreseleccion";
import SelectorCv from "../components/SelectorCv";
import ExpedientePostulante from "../components/ExpedientePostulante";
import BitacoraSolicitud from "../components/BitacoraSolicitud";
import TranscripcionEntrevista from "../components/TranscripcionEntrevista";
import AgendaEntrevista from "../components/AgendaEntrevista";
import PreseleccionDetalle from "../components/PreseleccionDetalle";
import { requiereContinuidad } from "../config/preseleccion";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { formatearFechaCalendario, formatearFechaHora, hoyLocal } from "../utils/fechas";
import NavegacionContextual from "../components/NavegacionContextual";
import AvisoSoloConsulta from "../components/AvisoSoloConsulta";
import FormularioProtegido from "../components/FormularioProtegido";

const ESTADOS_EVALUACION = ["Pendiente", "En proceso", "Finalizada"];
const ESTADOS_CORREO = { simulada: "Simulado", pendiente: "Pendiente", enviada: "Enviado por Resend", fallida: "Fallido" };
const TIPOS_CORREO = {
  postulacion: "Confirmación de postulación", nueva_postulacion: "Aviso de nueva postulación al analista",
  asignacion: "Asignación de evaluador", avance: "Avance al postulante", rechazo: "Resultado al postulante",
  cierre: "Cierre al postulante",
};
const MOTIVOS_CORREO = {
  ENVIO_NO_HABILITADO: "envío real no configurado", DESTINATARIO_NO_AUTORIZADO: "destinatario no autorizado para pruebas",
  ERROR_PROVEEDOR: "Resend rechazó el envío",
};
// Misma clase de estado que el panel (config/estadosSolicitud.js).
function InsigniaEstado({ estado }) {
  return <span className={`badge ${claseEstado(estado)}`}>{estado}</span>;
}

function EvaluacionFormulario({ evaluacion, solicitudId, onGuardado, onCancelar }) {
  const esEdicion = Boolean(evaluacion);
  const prefijoId = useId();
  const [fechaEvaluacion, setFechaEvaluacion] = useState(
    evaluacion?.fechaEvaluacion ? evaluacion.fechaEvaluacion.slice(0, 10) : hoyLocal()
  );
  const [resultado, setResultado] = useState(evaluacion?.resultado || "");
  const [estado, setEstado] = useState(evaluacion?.estado || "Pendiente");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      const datos = { fechaEvaluacion, resultado, estado };
      const resultadoGuardado = esEdicion
        ? await actualizarEvaluacion(evaluacion._id, datos)
        : await crearEvaluacion(solicitudId, datos);
      onGuardado(resultadoGuardado);
    } catch (err) {
      setError(err.response?.data?.mensaje || "Error al guardar la evaluación");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <FormularioProtegido onSubmit={handleSubmit} className="border rounded bg-body-tertiary p-3">
      <div className="row g-3">
        <div className="col-12 col-sm-6">
          <label htmlFor={`${prefijoId}-fecha`} className="form-label">
            Fecha de evaluación
          </label>
          <input
            id={`${prefijoId}-fecha`}
            type="date"
            value={fechaEvaluacion}
            onChange={(e) => setFechaEvaluacion(e.target.value)}
            className="form-control"
          />
        </div>
        <div className="col-12 col-sm-6">
          <label htmlFor={`${prefijoId}-estado`} className="form-label">
            Estado
          </label>
          <select
            id={`${prefijoId}-estado`}
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            className="form-select"
          >
            {ESTADOS_EVALUACION.map((valor) => (
              <option key={valor} value={valor}>
                {valor}
              </option>
            ))}
          </select>
        </div>
        <div className="col-12">
          <label htmlFor={`${prefijoId}-resultado`} className="form-label">
            Resultado / observaciones
          </label>
          <textarea
            id={`${prefijoId}-resultado`}
            value={resultado}
            onChange={(e) => setResultado(e.target.value)}
            rows={3}
            className="form-control"
          />
        </div>
        {error && (
          <div className="col-12">
            <div className="alert alert-danger mb-0" role="alert">
              {error}
            </div>
          </div>
        )}
        <div className="col-12 d-flex gap-2">
          <button type="submit" disabled={guardando} className="btn btn-primary">
            {guardando && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {guardando ? "Guardando..." : esEdicion ? "Guardar cambios" : "Crear evaluación"}
          </button>
          <button type="button" data-descartar-cambios onClick={onCancelar} disabled={guardando} className="btn btn-outline-secondary">
            Cancelar
          </button>
        </div>
      </div>
    </FormularioProtegido>
  );
}

const EXTENSIONES_INFORME = [".doc", ".docx"];
const TAMANO_MAXIMO_ARCHIVO = 5 * 1024 * 1024;

function SubirInforme({ solicitudId, tieneInforme, onSubido }) {
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [revisionGuardada, setRevisionGuardada] = useState(0);

  function validar(seleccionado) {
    if (!seleccionado) return "";
    const nombre = seleccionado.name.toLowerCase();
    if (!EXTENSIONES_INFORME.some((extension) => nombre.endsWith(extension))) {
      return "El informe debe ser un archivo Word (DOC o DOCX).";
    }
    if (seleccionado.size > TAMANO_MAXIMO_ARCHIVO) return "El informe supera el tamaño máximo de 5 MB.";
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubiendo(true);
    try {
      const { informeArchivo } = await subirInformeEntrevista(solicitudId, archivo);
      onSubido(informeArchivo);
      setArchivo(null);
      setRevisionGuardada((revision) => revision + 1);
    } catch (err) {
      setError(err.response?.data?.mensaje || "Error al subir el informe");
    } finally {
      setSubiendo(false);
    }
  }

  const errorArchivo = validar(archivo);

  return (
    <FormularioProtegido onSubmit={handleSubmit} revisionGuardada={revisionGuardada} className="d-flex flex-column gap-2">
      <SelectorCv
        etiqueta={tieneInforme ? "Reemplazar informe de entrevista" : "Subir informe de entrevista"}
        archivo={archivo}
        onChange={setArchivo}
        accept=".doc,.docx"
        textoSeleccionar="Haz clic para seleccionar el informe"
        formatos="Word (DOC o DOCX) · máx. 5MB"
      />
      {(errorArchivo || error) && (
        <div className="alert alert-danger py-2 mb-0" role="alert">
          {errorArchivo || error}
        </div>
      )}
      {archivo && (
        <button
          type="submit"
          disabled={subiendo || Boolean(errorArchivo)}
          className="btn btn-primary align-self-start"
        >
          {subiendo && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          {subiendo ? "Subiendo..." : "Guardar informe"}
        </button>
      )}
    </FormularioProtegido>
  );
}

export default function SolicitudDetalle() {
  const { usuario } = useAuth();
  const { id } = useParams();
  const [solicitud, setSolicitud] = useState(null);
  const [evaluaciones, setEvaluaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mostrarFormularioNueva, setMostrarFormularioNueva] = useState(false);
  const [evaluacionEnEdicion, setEvaluacionEnEdicion] = useState(null);
  const [editandoSolicitud, setEditandoSolicitud] = useState(false);
  const [guardandoResultado, setGuardandoResultado] = useState(false);
  const [errorResultado, setErrorResultado] = useState("");
  const [revisionEdicion, setRevisionEdicion] = useState(0);

  useEffect(() => {
    // Si el efecto se repite (cambio de id o doble montaje de StrictMode), la respuesta de la
    // carga anterior se descarta: si llegara tarde, borraría una evaluación recién creada.
    let vigente = true;
    cargarDatos(() => vigente);
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function cargarDatos(esVigente) {
    setCargando(true);
    setError("");
    try {
      const [solicitudData, evaluacionesData] = await Promise.all([
        obtenerSolicitud(id),
        listarEvaluaciones(id),
      ]);
      if (!esVigente()) return;
      setSolicitud(solicitudData);
      setEvaluaciones(evaluacionesData);
    } catch (err) {
      if (!esVigente()) return;
      setError(err.response?.data?.mensaje || "Error al cargar la solicitud");
    } finally {
      if (esVigente()) setCargando(false);
    }
  }

  // Registra (o quita, con null) el resultado final. Reutiliza el endpoint del estado: la solicitud
  // sigue "Finalizada" y solo cambia el resultado. Se actualizan solo esos dos datos porque la
  // respuesta no trae los archivos del candidato ni al analista poblados.
  async function registrarResultado(resultado) {
    setErrorResultado("");
    setGuardandoResultado(true);
    try {
      const actualizada = await actualizarEstadoSolicitud(id, "Finalizada", resultado);
      setSolicitud((anterior) => ({ ...anterior, estado: actualizada.estado, resultado: actualizada.resultado ?? null }));
    } catch (err) {
      setErrorResultado(err.response?.data?.mensaje || "No se pudo registrar el resultado");
    } finally {
      setGuardandoResultado(false);
    }
  }

  function manejarEvaluacionCreada(nueva) {
    setEvaluaciones((prev) => [nueva, ...prev]);
    setMostrarFormularioNueva(false);
  }

  function manejarEvaluacionEditada(actualizada) {
    setEvaluaciones((prev) => prev.map((e) => (e._id === actualizada._id ? actualizada : e)));
    setEvaluacionEnEdicion(null);
  }

  if (cargando) {
    return (
      <div className="d-flex align-items-center gap-2 text-secondary" role="status">
        <div className="spinner-border spinner-border-sm" aria-hidden="true" />
        <span>Cargando solicitud...</span>
      </div>
    );
  }
  if (error) {
    return (
      <>
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Solicitudes", a: "/panel" }, { texto: "Detalle de solicitud" }]}
        regreso={{ texto: "Volver al panel", a: "/panel" }} />
      <div className="alert alert-danger" role="alert">
        {error}
      </div>
      </>
    );
  }
  if (!solicitud) return null;

  // Mismas reglas que aplica el backend: el analista y el admin gestionan la solicitud; las
  // evaluaciones las gestiona el evaluador responsable (o un admin).
  const esResponsable =
    usuario?.rol === "evaluador" && solicitud.profesionalResponsable?._id === usuario.id;
  const puedeGestionarSolicitud = ["analista", "admin"].includes(usuario?.rol);
  const finalizada = solicitud.estado === "Finalizada";
  const puedeGestionarEvaluaciones = !finalizada && (usuario?.rol === "admin" || esResponsable);
  const iaPendienteDeContinuidad = requiereContinuidad(solicitud.preseleccion);
  const puedeUsarIa = puedeGestionarEvaluaciones && !iaPendienteDeContinuidad;
  const creandoEvaluacion = puedeGestionarEvaluaciones && mostrarFormularioNueva;
  const puedeSubirInforme = puedeGestionarSolicitud || esResponsable;
  // Jefatura no abre el contenido del informe psicolaboral (el backend responde 403).
  const puedeVerInforme = IA_HABILITADA && usuario?.rol !== "jefatura";
  const cvArchivo = solicitud.cvPostulacion ?? (solicitud.oferta ? null : solicitud.candidato?.cvArchivoId);
  const informeArchivo = solicitud.oferta ? solicitud.informePostulacion : solicitud.candidato?.informeArchivoId;

  // Cambia cada vez que la página guarda algo que la bitácora registra.
  const claveBitacora = JSON.stringify([
    solicitud.estado, solicitud.resultado, solicitud.profesionalResponsable?._id, solicitud.observaciones,
    solicitud.fechaEvaluacion, solicitud.calendarioEntrevista?.evento?.estado, solicitud.preseleccion,
    solicitud.cvPostulacion?._id, informeArchivo?._id, solicitud.transcripcionPostulacion?._id, evaluaciones.map((e) => [e._id, e.estado, e.updatedAt]),
    revisionEdicion,
  ]);

  const secciones = [
    ["resumen", "Resumen"],
    ...(solicitud.oferta || solicitud.preseleccion ? [["titulo-preseleccion", "Preselección"]] : []),
    ...(puedeSubirInforme ? [["documentos", "Documentos privados"]] : []),
    ["agenda", "Agenda de entrevista"],
    ...(IA_HABILITADA && puedeUsarIa ? [["preguntas-ia", "Preguntas IA"]] : []),
    ...(puedeVerInforme ? [["informe", "Informe y apoyo IA"]] : []),
    ["evaluaciones", "Evaluaciones humanas"],
    ["bitacora", "Bitácora"],
  ];

  return (
    <div>
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Solicitudes", a: "/panel" }, { texto: "Detalle de solicitud" }]} />
      <div className="case-heading d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <p className="kicker w-100 mb-0">Expediente de candidato</p><h1 className="h3 mb-0">{solicitud.candidato?.nombre}</h1>
          {esPostulacionPublica(solicitud) && <EtiquetaPostulacionPublica />}
          <InsigniaEstado estado={solicitud.estado} />
          {solicitud.estado === "Finalizada" && <InsigniaResultado resultado={solicitud.resultado} />}
          <InsigniaPreseleccion preseleccion={solicitud.preseleccion} />
          <MotivoPreseleccion preseleccion={solicitud.preseleccion} />
        </div>
        <Link to="/panel" className="context-back btn btn-outline-secondary btn-sm">
          <span aria-hidden="true">←</span> Volver al panel
        </Link>
        <select className="case-jump form-select" aria-label="Ir a una sección del expediente" value=""
          onChange={e => { if (e.target.value) window.location.hash = e.target.value; }}>
          <option value="">Ir a una sección…</option>
          {secciones.map(([ancla, titulo]) => <option key={ancla} value={ancla}>{titulo}</option>)}
        </select>
      </div>
      <AvisoSoloConsulta className="mb-3" />

      <div className="case-layout">
        <nav className="case-index" aria-label="Secciones del expediente">
          <span className="kicker">En este expediente</span>
          {secciones.map(([ancla, titulo]) => <a key={ancla} href={`#${ancla}`}>{titulo}</a>)}
        </nav>
        <div className="case-sections">
          <section id="resumen" className="card shadow-sm">
            <div className="card-header">
              <h2 className="h6 fw-semibold mb-0">Datos de la solicitud</h2>
            </div>
            <dl className="case-facts list-group list-group-flush mb-0">
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Correo del candidato</dt>
                <dd className="mb-0 text-break">{solicitud.candidato?.correo}</dd>
              </div>
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Teléfono del candidato</dt>
                <dd className="mb-0">{solicitud.candidato?.telefono}</dd>
              </div>
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Cargo</dt>
                <dd className="mb-0">{solicitud.oferta && puedeGestionarSolicitud
                  ? <Link to={`/gestion/ofertas/${solicitud.oferta}`}>{solicitud.cargo}</Link>
                  : solicitud.cargo}</dd>
              </div>
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Familia de cargo</dt>
                <dd className="mb-0">{solicitud.familiaDeCargo?.nombre}</dd>
              </div>
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Profesional responsable</dt>
                <dd className="mb-0">
                  {solicitud.profesionalResponsable?.nombre || (
                    <span className="small text-secondary">Sin evaluador asignado</span>
                  )}{" "}
                  {puedeGestionarSolicitud && (
                    <button
                      type="button"
                      onClick={() => setEditandoSolicitud(true)}
                      className="btn btn-link btn-sm p-0 align-baseline"
                    >
                      {solicitud.profesionalResponsable ? "Cambiar" : "Asignar"}
                    </button>
                  )}
                </dd>
              </div>
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Origen</dt>
                <dd className="mb-0">
                  {esPostulacionPublica(solicitud)
                    ? "Postulación pública del candidato"
                    : `Creada por ${solicitud.analistaId?.nombre || "el equipo"}`}
                </dd>
              </div>
              {solicitud.estado === "Finalizada" && (
                <div className="list-group-item">
                  <dt className="small text-secondary fw-normal">Resultado final</dt>
                  <dd className="mb-0 d-flex flex-column gap-2">
                    <div>
                      {solicitud.resultado ? (
                        <InsigniaResultado resultado={solicitud.resultado} />
                      ) : (
                        <span className="text-secondary">Sin definir</span>
                      )}
                    </div>
                    {puedeGestionarSolicitud && (
                      <div className="d-flex flex-wrap gap-1" role="group" aria-label="Registrar resultado final">
                        {solicitud.resultado !== "Aprobada" && (
                          <button
                            type="button"
                            disabled={guardandoResultado}
                            onClick={() => registrarResultado("Aprobada")}
                            className="btn btn-sm btn-outline-secondary"
                          >
                            Marcar aprobada
                          </button>
                        )}
                        {solicitud.resultado !== "Rechazada" && (
                          <button
                            type="button"
                            disabled={guardandoResultado}
                            onClick={() => registrarResultado("Rechazada")}
                            className="btn btn-sm btn-outline-secondary"
                          >
                            Marcar rechazada
                          </button>
                        )}
                        {solicitud.resultado && (
                          <button
                            type="button"
                            disabled={guardandoResultado}
                            onClick={() => registrarResultado(null)}
                            className="btn btn-sm btn-link"
                          >
                            Quitar resultado
                          </button>
                        )}
                      </div>
                    )}
                    {errorResultado && (
                      <div className="alert alert-danger py-2 mb-0" role="alert">
                        {errorResultado}
                      </div>
                    )}
                  </dd>
                </div>
              )}
              {solicitud.mensajeAdicional && (
                <div className="list-group-item">
                  <dt className="small text-secondary fw-normal">Mensaje adicional del candidato</dt>
                  <dd className="mb-0 text-break" style={{ whiteSpace: "pre-wrap" }}>
                    {solicitud.mensajeAdicional}
                  </dd>
                </div>
              )}
              <div className="list-group-item">
                <dt className="small text-secondary fw-normal">Observaciones</dt>
                <dd className="mb-0" style={{ whiteSpace: "pre-wrap" }}>
                  {solicitud.observaciones || "-"}
                </dd>
              </div>
              {solicitud.notificacionesEmail?.length > 0 && (
                <div className="list-group-item">
                  <dt className="small text-secondary fw-normal">Notificaciones por correo</dt>
                  <dd className="mb-0">
                    <ul className="list-unstyled mb-0">
                      {solicitud.notificacionesEmail.map(({ tipo, estado, motivoError, redirigidoA }) => (
                        <li key={tipo}>
                          {TIPOS_CORREO[tipo] ?? tipo}: {ESTADOS_CORREO[estado] ?? estado}
                          {redirigidoA && <span className="text-secondary"> (a la bandeja de prueba {redirigidoA})</span>}
                          {estado === "fallida" && motivoError && <span className="text-secondary"> ({MOTIVOS_CORREO[motivoError] ?? motivoError})</span>}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
              <div id="agenda" className="list-group-item agenda-block">
                <dt className="small text-secondary fw-normal">Fecha y hora de evaluación</dt>
                <dd className="mb-0">
                  {(!solicitud.calendarioEntrevista || finalizada) && <>
                  {solicitud.fechaEvaluacion ? (
                    formatearFechaHora(solicitud.fechaEvaluacion)
                  ) : (
                    <span className="text-secondary">Sin programar</span>
                  )}{" "}
                  </>}
                  {solicitud.calendarioEntrevista && (
                    <AgendaEntrevista key={id} id={id} agenda={{ ...solicitud.calendarioEntrevista, fechaEvaluacion: solicitud.fechaEvaluacion }}
                      cargo={solicitud.cargo} usuario={usuario?.nombre} evaluador={solicitud.profesionalResponsable?.nombre} soloEstado={finalizada}
                      puedeGestionar={puedeGestionarSolicitud && !finalizada}
                      onActualizar={(calendarioEntrevista) => setSolicitud((anterior) => anterior?._id === id ? {
                        ...anterior, calendarioEntrevista, fechaEvaluacion: calendarioEntrevista.fechaEvaluacion,
                      } : anterior)} />
                  )}
                </dd>
              </div>
            </dl>
          </section>

          {puedeSubirInforme && <section id="documentos" className="card shadow-sm">
            <div className="card-header">
              <h2 className="h6 fw-semibold mb-0">Expediente del postulante</h2>
            </div>
            <div className="card-body d-flex flex-column gap-3">
              <ExpedientePostulante
                key={JSON.stringify([id, solicitud.candidato?.nombre, solicitud.estado, solicitud.familiaDeCargo?._id,
                  revisionEdicion, informeArchivo?._id ?? informeArchivo])}
                solicitudId={id}
                puedeGestionar={puedeGestionarSolicitud}
                onCvReemplazado={(cvPostulacion) => setSolicitud((anterior) =>
                  anterior?._id === id ? { ...anterior, cvPostulacion } : anterior
                )}
              />
              <SubirInforme
                  solicitudId={id}
                  tieneInforme={Boolean(informeArchivo)}
                  onSubido={(informeArchivo) =>
                    setSolicitud((anterior) => anterior.oferta ? { ...anterior, informePostulacion: informeArchivo } : ({
                      ...anterior,
                      candidato: { ...anterior.candidato, informeArchivoId: informeArchivo, informeEntrevistaUrl: "" },
                    }))
                  }
              />
              <TranscripcionEntrevista
                key={`transcripcion-${id}`}
                solicitudId={id}
                archivo={solicitud.transcripcionPostulacion}
                autorizacion={solicitud.autorizacionTranscripcion}
                onCambio={(transcripcionPostulacion, autorizacionTranscripcion) => setSolicitud((anterior) =>
                  anterior?._id === id ? { ...anterior, transcripcionPostulacion, autorizacionTranscripcion } : anterior
                )}
              />
            </div>
          </section>}
          {finalizada && (
            <p className="small text-secondary border rounded px-3 py-2 mb-0">
              Proceso finalizado. La agenda, la preselección y las evaluaciones están cerradas para cambios. Puedes consultar los antecedentes. Las acciones sobre el resultado final, la asignación y los documentos dependen de tus permisos.
            </p>
          )}
          {(solicitud.oferta || solicitud.preseleccion) && (
            <PreseleccionDetalle
              key={`preseleccion-${id}`}
              id={id}
              resultado={solicitud.preseleccion}
              permiteRecalcular={Boolean(solicitud.oferta)}
              puedeGestionar={puedeGestionarSolicitud && !finalizada}
              onActualizar={(preseleccion) => setSolicitud((anterior) => anterior?._id === id ? { ...anterior, preseleccion } : anterior)}
            />
          )}
          {IA_HABILITADA && puedeUsarIa && <PreguntasEntrevista id={id} key={id} />}
          {puedeVerInforme && <section id="informe" className="card shadow-sm">
            <div className="card-header">
              <h2 className="h6 fw-semibold mb-0">Informe psicolaboral</h2>
            </div>
            <div className="card-body">
              <p className="ai-notice">La IA es una herramienta de apoyo. La contratación o el descarte requiere una decisión humana.</p>
              <InformePsicolaboral
                solicitudId={id}
                puedeEditar={puedeUsarIa}
                iaPendienteDeContinuidad={iaPendienteDeContinuidad}
                estadoSolicitud={solicitud.estado}
                tieneCv={Boolean(cvArchivo)}
                tieneInforme={Boolean(informeArchivo)}
              />
            </div>
          </section>}

          <section id="evaluaciones" className="card shadow-sm">
            <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
              <h2 className="h6 fw-semibold mb-0">Evaluaciones del evaluador</h2>
              {puedeGestionarEvaluaciones && !creandoEvaluacion && (
                <button
                  type="button"
                  onClick={() => setMostrarFormularioNueva(true)}
                  className="btn btn-primary btn-sm"
                >
                  + Nueva evaluación
                </button>
              )}
            </div>
            <div className="card-body d-flex flex-column gap-3">
              {creandoEvaluacion && (
                <EvaluacionFormulario
                  solicitudId={id}
                  onGuardado={manejarEvaluacionCreada}
                  onCancelar={() => setMostrarFormularioNueva(false)}
                />
              )}

              {evaluaciones.length === 0 && !creandoEvaluacion && (
                <p className="text-secondary mb-0">Todavía no hay evaluaciones registradas.</p>
              )}
              {evaluaciones.map((evaluacion) =>
                puedeGestionarEvaluaciones && evaluacionEnEdicion?._id === evaluacion._id ? (
                  <EvaluacionFormulario
                    key={evaluacion._id}
                    evaluacion={evaluacion}
                    solicitudId={id}
                    onGuardado={manejarEvaluacionEditada}
                    onCancelar={() => setEvaluacionEnEdicion(null)}
                  />
                ) : (
                  <div key={evaluacion._id} className="card">
                    <div className="card-body py-3">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <span className="fw-medium">{formatearFechaCalendario(evaluacion.fechaEvaluacion)}</span>
                        <div className="d-flex align-items-center gap-2">
                          <InsigniaEstado estado={evaluacion.estado} />
                          {puedeGestionarEvaluaciones && (
                            <button
                              type="button"
                              onClick={() => setEvaluacionEnEdicion(evaluacion)}
                              className="btn btn-outline-primary btn-sm"
                            >
                              Editar
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-secondary mt-2 mb-0" style={{ whiteSpace: "pre-wrap" }}>
                        {evaluacion.resultado || "-"}
                      </p>
                    </div>
                  </div>
                )
              )}
            </div>
          </section>

          <BitacoraSolicitud id={id} actualizacion={claveBitacora} />
        </div>
      </div>

      {editandoSolicitud && (
        <Modal etiqueta="Editar solicitud" tamano="modal-lg" onCerrar={() => setEditandoSolicitud(false)}>
          <SolicitudFormulario
            solicitud={solicitud}
            alGuardar={(actualizada) => {
              // La respuesta del PUT no trae analistaId populado; se conserva el que ya teníamos.
              setSolicitud((anterior) => ({ ...anterior, ...actualizada, analistaId: anterior.analistaId }));
              setRevisionEdicion((actual) => actual + 1);
              setEditandoSolicitud(false);
            }}
            alCancelar={() => setEditandoSolicitud(false)}
          />
        </Modal>
      )}
    </div>
  );
}
