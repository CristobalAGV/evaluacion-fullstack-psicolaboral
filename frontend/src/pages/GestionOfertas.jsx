import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { listarFamilias } from "../services/familiaService";
import { listarOfertas, obtenerOferta, guardarOferta, cambiarPublicacion, archivarOferta, cerrarOferta } from "../services/ofertaService";
import { formatearFechaLimite, hoyLocal } from "../utils/fechas";
import { ofertasDemostracion } from "../config/ofertasDemostracion";
import CamposPreseleccion from "../components/CamposPreseleccion";
import { leerCamposPreseleccion } from "../config/camposPreseleccion";
import { etiquetasModalidad } from "../config/modalidadesOferta";
import NavegacionContextual from "../components/NavegacionContextual";
import FormularioProtegido from "../components/FormularioProtegido";

const alcance = [
  ["descripcion", "Descripción", 4000, true], ["objetivo", "Objetivo del cargo", 4000],
  ["funciones", "Funciones principales", 4000, true],
];
const perfil = [
  ["requisitos", "Requisitos", 4000, true], ["experiencia", "Experiencia requerida", 1000],
  ["estudios", "Estudios requeridos", 1000], ["conocimientos", "Conocimientos técnicos", 2000],
];
const errorApi = (error) => error.response?.data?.mensaje || "No se pudo completar la operación.";
const nombresEstado = { borrador: "Borrador", publicada: "Publicada", cerrada: "Cerrada", archivada: "Archivada" };
const MOTIVOS_CIERRE = { cupos_completos: "Cupos completos", decision_administrativa: "Decisión administrativa" };
const fechaHora = (fecha) => new Date(fecha).toLocaleDateString("es-CL", { timeZone: "America/Santiago" });

// Texto del cierre: "Cerrada el 13-12-2026 · Cupos completos · detalle".
function resumenCierre(cierre) {
  if (!cierre) return "";
  return [`Cerrada el ${fechaHora(cierre.fecha)}`, MOTIVOS_CIERRE[cierre.motivo], cierre.detalle].filter(Boolean).join(" · ");
}

function FormularioCierre({ oferta, ocupada, alConfirmar, alCancelar }) {
  const [motivo, setMotivo] = useState("cupos_completos");
  const [detalle, setDetalle] = useState("");
  const [error, setError] = useState("");
  const idBase = `cierre-${oferta._id}`;
  function confirmar(e) {
    e.preventDefault();
    if (motivo === "decision_administrativa" && !detalle.trim()) {
      setError("Explica brevemente la decisión administrativa.");
      return;
    }
    alConfirmar(motivo, detalle.trim());
  }
  return (
    <form className="w-100 border-top pt-3 mt-1" onSubmit={confirmar} aria-label={`Cerrar oferta ${oferta.cargo}`} noValidate>
      <p className="mb-2">La oferta dejará de recibir postulaciones y saldrá del portal. Las solicitudes ya recibidas siguen su proceso.</p>
      <fieldset className="mb-2">
        <legend className="form-label fs-6 mb-1">Motivo del cierre</legend>
        {Object.entries(MOTIVOS_CIERRE).map(([valor, texto]) => (
          <div className="form-check form-check-inline" key={valor}>
            <input className="form-check-input" type="radio" id={`${idBase}-${valor}`} name={`${idBase}-motivo`} value={valor}
              checked={motivo === valor} onChange={() => { setMotivo(valor); setError(""); }} />
            <label className="form-check-label" htmlFor={`${idBase}-${valor}`}>{texto}</label>
          </div>
        ))}
      </fieldset>
      <label className="form-label w-100" htmlFor={`${idBase}-detalle`}>
        Detalle {motivo === "decision_administrativa" ? "(obligatorio)" : "(opcional)"}
      </label>
      <textarea id={`${idBase}-detalle`} className={`form-control${error ? " is-invalid" : ""}`} rows="2" maxLength={500} value={detalle}
        aria-describedby={error ? `${idBase}-error` : undefined} onChange={(e) => { setDetalle(e.target.value); setError(""); }} />
      {error && <div id={`${idBase}-error`} className="invalid-feedback">{error}</div>}
      <div className="d-flex flex-wrap gap-2 mt-2">
        <button type="submit" disabled={ocupada} className="btn btn-sm btn-danger">Confirmar cierre</button>
        <button type="button" disabled={ocupada} className="btn btn-sm btn-secondary" onClick={alCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

function CampoOferta({ campo: [nombre, etiqueta, maxLength, requerido = false], datos }) {
  const Control = maxLength > 160 ? "textarea" : "input";
  return <label className={Control === "textarea" ? "col-12 form-label" : "col-md-4 form-label"}>
    {etiqueta}
    <Control className="form-control" name={nombre} required={requerido} maxLength={maxLength} defaultValue={datos?.[nombre]} />
  </label>;
}

export function GestionOfertas() {
  const [estado, setEstado] = useState({});
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupada, setOcupada] = useState(false);
  const [confirmar, setConfirmar] = useState(null);
  const [cerrando, setCerrando] = useState(null);

  async function cargar() {
    try {
      setEstado({ ofertas: await listarOfertas() });
    } catch (err) {
      setEstado({ error: errorApi(err) });
    }
  }
  useEffect(() => {
    let vigente = true;
    listarOfertas()
      .then((ofertas) => { if (vigente) setEstado({ ofertas }); })
      .catch((err) => { if (vigente) setEstado({ error: errorApi(err) }); });
    return () => { vigente = false; };
  }, []);

  async function ejecutar(operacion, mensaje) {
    setAviso("");
    setOcupada(true);
    setError("");
    try {
      await operacion();
      setAviso(mensaje);
      setConfirmar(null);
      await cargar();
    } catch (err) {
      setError(errorApi(err));
    } finally {
      setOcupada(false);
    }
  }

  return (
    <>
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Gestión de ofertas" }]}
        regreso={{ texto: "Volver al dashboard", a: "/" }} />
      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
        <h1>Gestión de ofertas</h1>
        <Link className="btn btn-primary" to="/gestion/ofertas/nueva">Nueva oferta</Link>
      </div>
      {estado.ofertas?.length > 0 && <ul className="list-unstyled d-flex flex-wrap gap-3" aria-label="Ofertas por estado">
        {Object.entries(nombresEstado).map(([valor, nombre]) => <li key={valor}>{nombre} · <strong>{estado.ofertas.filter(o => o.estado === valor).length}</strong></li>)}
      </ul>}
      {aviso && <p className="alert alert-success" role="status">{aviso}</p>}
      {(error || estado.error) && <p className="alert alert-danger" role="alert">{error || estado.error}</p>}
      {!estado.ofertas && !estado.error && <p role="status">Cargando ofertas…</p>}
      {estado.ofertas?.length === 0 && <div><p>Aún no hay ofertas registradas.</p><Link to="/gestion/ofertas/nueva">Crear la primera oferta</Link></div>}
      {estado.ofertas?.map((oferta) => (
        <article className="card managed-offer mb-3" key={oferta._id}>
          <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <h2 className="h5 mb-1"><Link to={`/gestion/ofertas/${oferta._id}`}>{oferta.cargo}</Link></h2>
              <span className="text-body-secondary">
                {[oferta.area || oferta.familiaDeCargo?.nombre, oferta.ubicacion, oferta.region].filter(Boolean).join(" · ")}
              </span>
              <span className={`badge offer-state ms-2 ${oferta.estado}`}>{nombresEstado[oferta.estado]}</span>
              {oferta.estado === "cerrada" && <p className="small text-body-secondary mb-0 mt-1">{resumenCierre(oferta.cierre)}</p>}
              {oferta.fechaLimitePostulacion && !["cerrada", "archivada"].includes(oferta.estado) && (
                <p className="small text-body-secondary mb-0 mt-1">
                  {oferta.fechaLimitePostulacion < hoyLocal() ? "Plazo vencido el " : "Recibe postulaciones hasta el "}
                  {formatearFechaLimite(oferta.fechaLimitePostulacion)}
                </p>
              )}
            </div>
            {/* El backend no permite editar ni publicar una oferta cerrada o archivada. Una cerrada solo se archiva. */}
            {oferta.estado === "cerrada" && <div className="d-flex flex-wrap gap-2 mw-100">
              {confirmar === oferta._id ? <>
                <button disabled={ocupada} className="btn btn-sm btn-danger" onClick={() => ejecutar(() => archivarOferta(oferta._id), "La oferta se movió al archivo.")}>Confirmar archivo</button>
                <button disabled={ocupada} className="btn btn-sm btn-secondary" onClick={() => setConfirmar(null)}>Cancelar</button>
              </> : <button disabled={ocupada} className="btn btn-sm btn-outline-danger" onClick={() => setConfirmar(oferta._id)}>Archivar</button>}
            </div>}
            {!["archivada", "cerrada"].includes(oferta.estado) && <div className="d-flex flex-wrap gap-2 mw-100">
              <Link className="btn btn-sm btn-outline-secondary" to={`/gestion/ofertas/${oferta._id}`}
                aria-label={`Editar oferta ${oferta.cargo}`}>Editar</Link>
              <button disabled={ocupada} className="btn btn-sm btn-outline-primary" onClick={() =>
                ejecutar(() => cambiarPublicacion(oferta._id, oferta.estado !== "publicada"), oferta.estado === "publicada" ? "La oferta volvió a borrador y dejó de mostrarse en el portal." : "La oferta ya es visible en el portal público.")}>
                {oferta.estado === "publicada" ? "Despublicar" : "Publicar"}
              </button>
              {confirmar === oferta._id ? <>
                <button disabled={ocupada} className="btn btn-sm btn-danger" onClick={() => ejecutar(() => archivarOferta(oferta._id), "La oferta se movió al archivo.")}>Confirmar archivo</button>
                <button disabled={ocupada} className="btn btn-sm btn-secondary" onClick={() => setConfirmar(null)}>Cancelar</button>
              </> : <button disabled={ocupada} className="btn btn-sm btn-outline-danger" onClick={() => setConfirmar(oferta._id)}>Archivar</button>}
              {cerrando !== oferta._id && <button disabled={ocupada} className="btn btn-sm btn-outline-danger" onClick={() => { setCerrando(oferta._id); setConfirmar(null); }}>Cerrar oferta</button>}
            </div>}
            {cerrando === oferta._id && <FormularioCierre oferta={oferta} ocupada={ocupada} alCancelar={() => setCerrando(null)}
              alConfirmar={(motivo, detalle) => ejecutar(async () => { await cerrarOferta(oferta._id, motivo, detalle); setCerrando(null); },
                "La oferta quedó cerrada y ya no recibe postulaciones.")} />}
          </div>
        </article>
      ))}
    </>
  );
}

export function FormularioOferta() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [estado, setEstado] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [ejemplo, setEjemplo] = useState("");

  useEffect(() => {
    let vigente = true;
    Promise.all([listarFamilias(), id ? obtenerOferta(id) : null])
      .then(([familias, oferta]) => { if (vigente) setEstado({ id, familias, oferta }); })
      .catch((err) => { if (vigente) setEstado({ id, error: errorApi(err) }); });
    return () => { vigente = false; };
  }, [id]);

  async function guardar(e) {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    const requisitosEstructurados = leerCamposPreseleccion(formulario, "excluyentes");
    const requisitosDeseables = leerCamposPreseleccion(formulario, "deseables");
    const datos = Object.fromEntries(formulario);
    setGuardando(true);
    setError("");
    try {
      await guardarOferta({ ...datos, cupos: Number(datos.cupos), requisitosEstructurados, requisitosDeseables }, id);
      navegar("/gestion/ofertas");
    } catch (err) {
      setError(errorApi(err));
      setGuardando(false);
    }
  }

  const { oferta, familias } = estado;
  // Una oferta archivada o cerrada se consulta, pero ya no se edita.
  const archivada = ["archivada", "cerrada"].includes(oferta?.estado);
  const borrador = id ? oferta : ofertasDemostracion.find(({ cargo }) => cargo === ejemplo);
  const familiaInicial = oferta?.familiaDeCargo?._id ??
    familias?.find(({ nombre }) => nombre === borrador?.familia)?._id ?? "";
  return (
    <div className="offer-editor">
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Gestión de ofertas", a: "/gestion/ofertas" }, { texto: id ? "Editar oferta" : "Nueva oferta" }]}
        regreso={{ texto: "Volver a gestión de ofertas", a: "/gestion/ofertas" }} />
      <h1 className="mt-3">{oferta?.cargo || (id ? "Detalle de oferta" : "Nueva oferta")}</h1>
      {estado.id === id && estado.error && <p role="alert">{estado.error}</p>}
      {estado.id === id && familias ? <div className="card shadow-sm">
        {!id && <div className="offer-template">
          <label htmlFor="oferta-ejemplo" className="form-label">Cargar ejemplo ficticio</label>
          <select id="oferta-ejemplo" aria-describedby="ayuda-ejemplo" className="form-select" value={ejemplo} disabled={guardando} onChange={(e) => {
            setError("");
            setEjemplo(e.target.value);
          }}>
            <option value="">Empezar con formulario vacío</option>
            {ofertasDemostracion.map(({ cargo }) => <option key={cargo}>{cargo}</option>)}
          </select>
          <p id="ayuda-ejemplo" className="form-text mb-0">Al cambiar el ejemplo se reemplazan los campos del formulario.</p>
        </div>}
        <FormularioProtegido key={id} onSubmit={guardar}>
        <fieldset key={ejemplo} className="offer-fields card-body row g-3 m-0" disabled={guardando || archivada}>
          {id && <p className="mb-0">{nombresEstado[oferta.estado]}{oferta.fechaPublicacion &&
            ` · ${new Date(oferta.fechaPublicacion).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}`}</p>}
          {oferta?.estado === "cerrada" && <p className="alert alert-secondary mb-0" role="note">{resumenCierre(oferta.cierre)}</p>}
          <h2 className="h5 col-12 mb-0">Datos de la vacante</h2>
          {[
            ["cargo", "Cargo", 100, true], ["area", "Área", 100], ["region", "Región", 100],
            ["ubicacion", "Ubicación", 160, true],
          ].map((campo) => <CampoOferta key={campo[0]} campo={campo} datos={borrador} />)}
          <label className="col-md-3 form-label">
            Familia de cargo
            <select className="form-select" name="familiaDeCargo" required defaultValue={familiaInicial}>
              <option value="">Selecciona una familia</option>
              {familias.map((familia) => <option key={familia._id} value={familia._id}>{familia.nombre}</option>)}
            </select>
          </label>
          <label className="col-md-5 form-label">
            Modalidad
            <select className="form-select" name="modalidad" required defaultValue={borrador?.modalidad ?? "presencial"}>
              {Object.entries(etiquetasModalidad).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
            </select>
          </label>
          <label className="col-md-2 form-label">
            Cupos
            <input className="form-control" name="cupos" type="number" required min="1" max="10000" defaultValue={borrador?.cupos ?? 1} />
          </label>
          <h2 className="h5 col-12 border-top pt-3 mb-0">Alcance del cargo</h2>
          {alcance.map((campo) => <CampoOferta key={campo[0]} campo={campo} datos={borrador} />)}
          <h2 className="h5 col-12 border-top pt-3 mb-0">Perfil requerido</h2>
          {perfil.map((campo) => <CampoOferta key={campo[0]} campo={campo} datos={borrador} />)}
          <div className="col-12 border-top pt-3">
            <h2 className="h5">Requisitos para preselección</h2>
            <p className="small text-secondary">Usa criterios vinculados al cargo y evita los datos personales sensibles. Separa los elementos de una lista con comas.</p>
            <h3 className="h6">Excluyentes</h3>
            <CamposPreseleccion grupo="excluyentes" datos={borrador?.requisitosEstructurados} />
            <h3 className="h6 mt-3">Deseables</h3>
            <CamposPreseleccion grupo="deseables" datos={borrador?.requisitosDeseables} />
          </div>
          <h2 className="h5 col-12 border-top pt-3 mb-0">Condiciones</h2>
          <CampoOferta campo={["beneficios", "Beneficios", 4000, true]} datos={borrador} />
          <CampoOferta campo={["sueldo", "Sueldo o rango salarial", 160, true]} datos={borrador} />
          <div className="col-md-4">
            <label className="form-label" htmlFor="oferta-fecha-limite">Fecha límite de postulación (opcional)</label>
            <input id="oferta-fecha-limite" className="form-control" type="date" name="fechaLimitePostulacion" min={archivada ? undefined : hoyLocal()}
              defaultValue={oferta?.fechaLimitePostulacion ?? ""} aria-describedby="ayuda-fecha-limite" />
            <span id="ayuda-fecha-limite" className="form-text">Después de esta fecha la oferta sale del portal. Déjala vacía si no tiene plazo.</span>
          </div>
          {!archivada && <div><button className="btn btn-primary">{guardando ? "Guardando…" : "Guardar oferta"}</button></div>}
        </fieldset>
        {error && <p className="alert alert-danger m-3" role="alert">{error}</p>}
        </FormularioProtegido>
      </div> : !estado.error && <p role="status">Cargando formulario…</p>}
    </div>
  );
}
