import { useState } from "react";

export default function RevisionIa({ generacion, revision, pendiente = false }) {
  const [verOriginal, setVerOriginal] = useState(false);
  const original = generacion?.original ?? revision?.original;
  return <div className="small border-top pt-3 d-flex flex-column gap-2">
    <p className="mb-0 fw-semibold">{pendiente ? "Pendiente de revisión y guardado" : revision ? "Contenido revisado por el evaluador · Guardado" : "Registro histórico guardado"}</p>
    {revision && !pendiente && <p className="mb-0 text-secondary">Revisión registrada por {revision.revisadoPor?.nombre ?? "el usuario responsable"} · {new Date(revision.revisadoEn).toLocaleString()}</p>}
    {original ? <>
      <p className="mb-0 text-secondary">{generacion || revision.originalVerificado ? `Original conservado · ${original.proveedor} · ${original.modeloIa}` : "Original de IA no acreditado: se conserva el contenido histórico previo a la revisión."}</p>
      <button type="button" className="btn btn-link p-0 text-start align-self-start" onClick={() => setVerOriginal(!verOriginal)}>
        {verOriginal ? "Ocultar contenido original" : "Comparar con el contenido original conservado"}
      </button>
      {verOriginal && <div className="border rounded p-3 bg-light" role="region" aria-label="Contenido original conservado">
        {original.contenido.secciones ? original.contenido.secciones.map((s) => <p key={s.titulo} className="text-break"><strong>{s.titulo} original: </strong>{s.contenido}</p>) : <>
          <p className="text-break"><strong>Resumen original: </strong>{original.contenido.resumen}</p>
          {original.contenido.competencias.map((c) => <p key={c.nombre}><strong>{c.nombre} original ({c.puntaje ?? "sin evidencia"}): </strong>{c.justificacion}</p>)}
          {["fortalezas", "areasDeMejora", "recomendaciones"].map((campo) => <ul key={campo}>{original.contenido[campo].map((texto, i) => <li key={i}>{texto}</li>)}</ul>)}
        </>}
      </div>}
    </> : <p className="mb-0 text-secondary">Este registro anterior no conserva el original generado ni una revisión acreditada. El modelo es el informado históricamente.</p>}
  </div>;
}
