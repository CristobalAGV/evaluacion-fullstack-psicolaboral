import { useEffect, useId, useRef, useState } from "react";
import api from "../services/api";

const estados = {
  simulado: "Evento simulado", pendiente: "Evento pendiente de actualización",
  sincronizado: "Evento en Google Calendar", error: "Error de Google Calendar", cancelado: "Evento cancelado",
};
const erroresGoogle = {
  CONFIGURACION_INCOMPLETA: "Faltan las credenciales de Google Calendar en el servidor.",
  OAUTH_REQUERIDO: "Google rechazó la autorización de la cuenta de demostración; hay que renovar el token.",
  ACCESO_DENEGADO: "La cuenta de Google no tiene permiso sobre el calendario configurado.",
  LIMITE_PROVEEDOR: "Google limitó las solicitudes. Intenta de nuevo en unos minutos.",
  CANCELADO_EN_GOOGLE: "El evento fue cancelado directamente en Google Calendar.",
};
const roles = { candidato: "Candidato", evaluador: "Evaluador" };
const estadosEntrevista = { programada: "Programada", reprogramada: "Reprogramada", cancelada: "Cancelada" };
const estadosCorreo = { simulada: "Simulada", pendiente: "Pendiente", enviada: "Enviada por Resend", fallida: "Fallida" };
const fechaChile = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

export default function AgendaEntrevista({ id, cargo, usuario, agenda, puedeGestionar, evaluador, onActualizar, soloEstado = false }) {
  const campo = useId();
  const [edicion, setEdicion] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [fechaLocal, setFechaLocal] = useState("");
  const [duracion, setDuracion] = useState(60);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [consultaExitosa, setConsultaExitosa] = useState(false);
  const enCurso = useRef(false);
  const campoFecha = useRef(null);
  const revision = useRef(null);
  const ruta = `/solicitudes/${id}/calendario`;
  const fecha = agenda.fechaEvaluacion ? fechaChile.format(new Date(agenda.fechaEvaluacion)) : "";
  const estadoEntrevista = estadosEntrevista[agenda.estadoEntrevista] ?? (fecha ? "Programada" : "No programada");
  const estadoCorreo = estadosCorreo[agenda.notificacion?.estado] ?? "Sin registro";
  const google = agenda.modo === "google";
  const estado = agenda.evento?.estado === "simulado"
    && new Date(agenda.evento.inicio).getTime() !== new Date(agenda.fechaEvaluacion).getTime()
    ? "pendiente" : agenda.evento?.estado;

  useEffect(() => {
    if (confirmar) revision.current?.focus();
    else if (edicion) campoFecha.current?.focus();
  }, [confirmar, edicion]);

  async function ejecutar(peticion, esConsulta = false) {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError("");
    setConsultaExitosa(false);
    try {
      const { data } = await peticion();
      onActualizar(data);
      setConsultaExitosa(esConsulta);
      setEdicion(false);
      setConfirmar(false);
    } catch (err) {
      setError(err.response?.data?.mensaje || (esConsulta
        ? "No se pudo consultar el estado del calendario."
        : "No se pudo actualizar la agenda."));
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  }

  return <div className={`agenda-content d-grid gap-2 ${agenda.estadoEntrevista || ""}`} aria-busy={ocupado}>
    {!soloEstado && (
      <div>
        <p className="mb-1">{fecha ? `${fecha} · America/Santiago · ${agenda.duracion} min` : "Entrevista sin programar"}</p>
        {fecha && <p className="small text-secondary mb-0">{evaluador || "Sin evaluador asignado"}</p>}
      </div>
    )}
    <div className="small">
      <p className="mb-1">Estado de la entrevista · {estadoEntrevista}</p>
      <p className="mb-0">Notificación de entrevista · {estadoCorreo}</p>
    </div>
    {estado && <div>
      <span className="badge text-bg-secondary">{estados[estado]}</span>
      {estado === "simulado" && <p className="small text-secondary mb-0">El evento se registró en AquaChile Talent, pero todavía no fue creado en Google Calendar.</p>}
      {estado === "pendiente" && <p className="small text-secondary mb-0">El evento está pendiente de actualización.{puedeGestionar && " Usa Actualizar evento para reflejar la programación vigente."}</p>}
      {estado === "error" && <p className="small mb-0">
        {erroresGoogle[agenda.evento.ultimoError] ?? "No se pudo sincronizar con Google Calendar."} La fecha quedó guardada
        {puedeGestionar ? "; usa Reintentar sincronización." : "."}
        {agenda.evento.ultimoError && <span className="text-secondary"> ({agenda.evento.ultimoError})</span>}
      </p>}
      {estado === "sincronizado" && <div className="small d-grid gap-1 mt-1">
        <div className="d-flex flex-wrap gap-3">
          {agenda.evento.meetUrl && <a href={agenda.evento.meetUrl} target="_blank" rel="noopener noreferrer">Unirse a Google Meet</a>}
          {agenda.evento.htmlLink && <a href={agenda.evento.htmlLink} target="_blank" rel="noopener noreferrer">Ver en Google Calendar</a>}
        </div>
        {agenda.evento.invitados?.length > 0 && <p className="mb-0">Invitaciones enviadas por Google · {agenda.evento.invitados
          .map(({ rol, email }) => `${roles[rol] ?? rol} (${email})`).join(" · ")}</p>}
        {agenda.evento.invitadosOmitidos?.length > 0 && <p className="text-secondary mb-0">Sin invitación (correo no autorizado para pruebas) · {agenda.evento.invitadosOmitidos
          .map((rol) => roles[rol] ?? rol).join(", ")}</p>}
      </div>}
    </div>}
    {error && <p role="alert" className="alert alert-danger py-1 mb-0">{error}</p>}
    {consultaExitosa && <p role="status" className="alert alert-success py-1 mb-0">Estado del calendario actualizado.</p>}
    {ocupado && <p role="status" className="small mb-0">Procesando agenda…</p>}
    {!edicion && !confirmar && <div className="d-flex gap-2 flex-wrap">
      {puedeGestionar && (
        <button type="button" className="btn btn-link btn-sm px-0" disabled={ocupado} onClick={() => {
          setFechaLocal(fecha.replace(" ", "T"));
          setDuracion(agenda.duracion);
          setEdicion(true);
        }}>{fecha ? "Cambiar fecha" : "Programar fecha"}</button>
      )}
      {puedeGestionar && fecha && !["simulado", "sincronizado"].includes(estado) && (
        <button type="button" className="btn btn-outline-primary btn-sm" disabled={ocupado}
          onClick={() => ejecutar(() => api.post(`${ruta}/simular`))}>{estado === "error" ? "Reintentar sincronización"
            : estado === "pendiente" ? "Actualizar evento" : "Crear evento de calendario"}</button>
      )}
      {puedeGestionar && (fecha || estado === "pendiente") && <button type="button" className="btn btn-outline-secondary btn-sm" disabled={ocupado}
        onClick={() => setConfirmar("cancelar")}>Cancelar programación</button>}
      <button type="button" className="btn btn-link btn-sm px-0" disabled={ocupado}
        onClick={() => ejecutar(() => api.get(ruta), true)}>Consultar estado del calendario</button>
    </div>}
    {puedeGestionar && edicion && !confirmar && <form className="row g-2" onSubmit={(e) => {
      e.preventDefault();
      setError("");
      setConfirmar("programar");
    }}>
      <div className="col-12 col-sm-7">
        <label className="form-label" htmlFor={`${campo}-fecha`}>Fecha y hora en Chile</label>
        <input ref={campoFecha} className="form-control" id={`${campo}-fecha`} type="datetime-local" required value={fechaLocal}
          onChange={(e) => setFechaLocal(e.target.value)} disabled={ocupado} />
      </div>
      <div className="col-12 col-sm-5">
        <label className="form-label" htmlFor={`${campo}-duracion`}>Duración en minutos</label>
        <input className="form-control" id={`${campo}-duracion`} type="number" min="15" max="240" required value={duracion}
          onChange={(e) => setDuracion(e.target.value)} disabled={ocupado} />
      </div>
      <div className="col-12 d-flex flex-wrap gap-2">
        <button className="btn btn-primary btn-sm" disabled={ocupado}>Revisar programación</button>
        <button type="button" className="btn btn-outline-secondary btn-sm" disabled={ocupado} onClick={() => setEdicion(false)}>Volver</button>
      </div>
    </form>}
    {puedeGestionar && confirmar && <div ref={revision} tabIndex={-1} className="border rounded p-2" role="group" aria-label="Revisión de la entrevista">
      <p className="fw-semibold mb-1">Revisa la {confirmar === "cancelar" ? "cancelación" : "programación"}</p>
      <ul className="small ps-3 mb-2">
        <li className="text-break">Solicitud {id} · {cargo}</li>
        <li>{confirmar === "cancelar" ? fecha : fechaLocal.replace("T", " ")} · America/Santiago · {confirmar === "cancelar" ? agenda.duracion : duracion} min</li>
        <li>Estado actual · {estadoEntrevista}</li>
        <li>Evaluador · {evaluador || "Sin evaluador asignado"}</li>
        <li>Confirmación a cargo de {usuario || "tu sesión actual"}</li>
        <li>Google Calendar · {google ? "Evento real con Google Meet e invitaciones" : "Simulación"}</li>
        <li>Notificación actual · {estadoCorreo}</li>
      </ul>
      <p className="small mb-2">{google
        ? (confirmar === "cancelar"
          ? "Se quitará la fecha y se eliminará el evento de Google Calendar; Google avisará a los invitados."
          : "Se guardará el horario y se creará o actualizará el evento en Google Calendar con enlace de Meet; Google enviará la invitación a los invitados autorizados.")
        : (confirmar === "cancelar"
          ? "Se quitará la fecha y se conservará el evento cancelado."
          : "Se guardará el horario y se registrará o actualizará el evento simulado.")}{google
        ? " Se enviará un correo al evaluador cuando corresponda."
        : " Se registrará una notificación simulada para el evaluador cuando corresponda."}</p>
      <div className="d-flex flex-wrap gap-2">
        <button type="button" className={`btn btn-${confirmar === "cancelar" ? "danger" : "primary"} btn-sm`} disabled={ocupado}
          onClick={() => ejecutar(() => confirmar === "cancelar"
            ? api.delete(ruta, { data: { confirmarEntrevista: true } })
            : api.patch(ruta, { fechaLocal, duracion: Number(duracion), confirmarEntrevista: true }))}>
          {confirmar === "cancelar" ? "Confirmar cancelación" : "Confirmar programación"}
        </button>
        <button type="button" className="btn btn-outline-secondary btn-sm" disabled={ocupado} onClick={() => setConfirmar(false)}>Volver</button>
      </div>
    </div>}
  </div>;
}
