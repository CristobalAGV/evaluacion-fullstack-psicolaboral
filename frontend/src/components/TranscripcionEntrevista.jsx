import { useState } from "react";
import ArchivoDescargable from "./ArchivoDescargable";
import SelectorCv from "./SelectorCv";
import FormularioProtegido from "./FormularioProtegido";
import { eliminarTranscripcion, subirTranscripcion } from "../services/solicitudService";
import { formatearFechaHora } from "../utils/fechas";

const EXTENSIONES = [".txt", ".pdf", ".doc", ".docx"];
const TAMANO_MAXIMO = 5 * 1024 * 1024;
const MEDIOS_AUTORIZACION = {
  verbal_grabada: "Verbal, al inicio de la entrevista grabada",
  escrita: "Por escrito (consentimiento firmado)",
  correo: "Por correo electrónico",
};

function validar(archivo) {
  if (!archivo) return "";
  if (!EXTENSIONES.some((extension) => archivo.name.toLowerCase().endsWith(extension))) {
    return "La transcripción debe ser un archivo TXT, PDF o Word (DOC o DOCX).";
  }
  return archivo.size > TAMANO_MAXIMO ? "La transcripción supera el tamaño máximo de 5 MB." : "";
}

// Anotaciones o transcripción de la entrevista. Solo se guarda si se declara cómo autorizó el
// candidato su registro y uso; se puede eliminar si retira esa autorización.
export default function TranscripcionEntrevista({ solicitudId, archivo, autorizacion, onCambio }) {
  const [formulario, setFormulario] = useState(!archivo);
  const [seleccionado, setSeleccionado] = useState(null);
  const [medio, setMedio] = useState("");
  const [autorizada, setAutorizada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [revisionGuardada, setRevisionGuardada] = useState(0);

  const errorArchivo = validar(seleccionado);
  const listo = seleccionado && !errorArchivo && medio && autorizada;

  async function guardar(e) {
    e.preventDefault();
    if (!listo) return;
    setError("");
    setAviso("");
    setOcupado(true);
    try {
      const { transcripcionArchivo, autorizacionTranscripcion } = await subirTranscripcion(solicitudId, seleccionado, medio);
      onCambio(transcripcionArchivo, autorizacionTranscripcion);
      setSeleccionado(null);
      setMedio("");
      setAutorizada(false);
      setFormulario(false);
      setRevisionGuardada((revision) => revision + 1);
      setAviso("Transcripción guardada en el expediente privado.");
    } catch (err) {
      setError(err.response?.data?.mensaje || "No se pudo guardar la transcripción.");
    } finally {
      setOcupado(false);
    }
  }

  async function eliminar() {
    setError("");
    setAviso("");
    setOcupado(true);
    try {
      await eliminarTranscripcion(solicitudId);
      onCambio(null, null);
      setConfirmarEliminar(false);
      setFormulario(true);
      setAviso("Transcripción eliminada.");
    } catch (err) {
      setError(err.response?.data?.mensaje || "No se pudo eliminar la transcripción.");
    } finally {
      setOcupado(false);
    }
  }

  const acciones = archivo && !formulario && (
    <div className="d-flex flex-wrap align-items-center gap-2">
      {autorizacion && (
        <p className="small text-secondary w-100 mb-1">
          Autorización: {MEDIOS_AUTORIZACION[autorizacion.medio] ?? autorizacion.medio}
          {" · registrada por "}{autorizacion.usuario?.nombre ?? "un usuario"}{" el "}{formatearFechaHora(autorizacion.fecha)}
        </p>
      )}
      {confirmarEliminar ? <>
        <button type="button" className="btn btn-danger btn-sm" disabled={ocupado} onClick={eliminar}>Confirmar eliminación</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={ocupado} onClick={() => setConfirmarEliminar(false)}>Cancelar</button>
      </> : <>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { setFormulario(true); setAviso(""); }}>Reemplazar</button>
        <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setConfirmarEliminar(true)}>Eliminar</button>
      </>}
    </div>
  );

  return (
    <div className="d-flex flex-column gap-2">
      <ArchivoDescargable etiqueta="Transcripción o anotaciones de la entrevista" archivo={archivo} textoNoDisponible="No disponible" acciones={acciones} />
      {aviso && <p role="status" className="alert alert-success py-2 mb-0">{aviso}</p>}
      {error && !formulario && <p role="alert" className="alert alert-danger py-2 mb-0">{error}</p>}
      {formulario && (
        <FormularioProtegido onSubmit={guardar} revisionGuardada={revisionGuardada} className="d-flex flex-column gap-2">
          <SelectorCv
            etiqueta={archivo ? "Reemplazar transcripción" : "Subir transcripción o anotaciones"}
            archivo={seleccionado}
            onChange={setSeleccionado}
            accept={EXTENSIONES.join(",")}
            textoSeleccionar="Haz clic para seleccionar la transcripción"
            formatos="TXT, PDF o Word · máx. 5MB"
          />
          <label className="form-label mb-0" htmlFor={`medio-${solicitudId}`}>¿Cómo autorizó el candidato el registro?</label>
          <select id={`medio-${solicitudId}`} className="form-select" value={medio} onChange={(e) => setMedio(e.target.value)}>
            <option value="">Selecciona el medio</option>
            {Object.entries(MEDIOS_AUTORIZACION).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
          <div className="form-check">
            <input id={`autorizada-${solicitudId}`} className="form-check-input" type="checkbox" checked={autorizada}
              onChange={(e) => setAutorizada(e.target.checked)} />
            <label className="form-check-label" htmlFor={`autorizada-${solicitudId}`}>
              Confirmo que el candidato autorizó el registro y el uso de la transcripción para esta evaluación.
            </label>
          </div>
          {(errorArchivo || error) && <div className="alert alert-danger py-2 mb-0" role="alert">{errorArchivo || error}</div>}
          <div className="d-flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary" disabled={ocupado || !listo}>
              {ocupado && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {ocupado ? "Guardando..." : "Guardar transcripción"}
            </button>
            {archivo && <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => setFormulario(false)}>Cancelar</button>}
          </div>
        </FormularioProtegido>
      )}
    </div>
  );
}
