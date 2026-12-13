import { useEffect, useState } from "react";
import { obtenerBitacora } from "../services/solicitudService";
import { formatearFechaHora } from "../utils/fechas";
import { NOMBRES_ROL } from "../layouts/enlaces";

const ETIQUETAS = {
  postulacion: "Postulación", creacion: "Creación", asignacion: "Asignación", estado: "Estado",
  resultado: "Resultado", observaciones: "Observaciones", datos: "Datos", preseleccion: "Preselección",
  agenda: "Agenda", archivo: "Documento", evaluacion: "Evaluación", informe: "Informe",
};
const VISIBLES = 8;

// Bitácora de la solicitud: quién hizo qué y cuándo, del registro más reciente al más antiguo.
// "actualizacion" cambia cuando la página guarda algo, para volver a pedir los registros.
export default function BitacoraSolicitud({ id, actualizacion }) {
  const [registros, setRegistros] = useState(null);
  const [error, setError] = useState("");
  const [verTodo, setVerTodo] = useState(false);

  useEffect(() => {
    let vigente = true;
    obtenerBitacora(id)
      .then((datos) => { if (vigente) { setRegistros(datos); setError(""); } })
      .catch((err) => { if (vigente) setError(err.response?.data?.mensaje || "No se pudo cargar la bitácora."); });
    return () => { vigente = false; };
  }, [id, actualizacion]);

  const mostrados = verTodo ? registros : registros?.slice(0, VISIBLES);
  return (
    <section id="bitacora" className="card shadow-sm" aria-labelledby="titulo-bitacora">
      <div className="card-header">
        <h2 id="titulo-bitacora" className="h6 fw-semibold mb-0">Bitácora del proceso</h2>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
        {!error && !registros && <p className="text-secondary mb-0" role="status">Cargando bitácora...</p>}
        {!error && registros?.length === 0 && <p className="text-secondary mb-0">Todavía no hay registros.</p>}
        {!error && registros?.length > 0 && (
          <>
            <ol className="list-unstyled mb-0 d-flex flex-column gap-3">
              {mostrados.map((registro) => (
                <li key={registro._id} className="border-start border-2 ps-3">
                  <div className="small text-secondary">
                    <time dateTime={registro.fecha}>{formatearFechaHora(registro.fecha)}</time>
                    {" · "}{registro.autor}{registro.rol && ` · ${NOMBRES_ROL[registro.rol] ?? registro.rol}`}
                  </div>
                  <div>
                    <span className="badge text-bg-light border me-2">{ETIQUETAS[registro.accion] ?? registro.accion}</span>
                    {registro.detalle}
                  </div>
                </li>
              ))}
            </ol>
            {registros.length > VISIBLES && (
              <button type="button" className="btn btn-link btn-sm px-0 mt-3" onClick={() => setVerTodo((actual) => !actual)}>
                {verTodo ? "Ver menos" : `Ver los ${registros.length} registros`}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
