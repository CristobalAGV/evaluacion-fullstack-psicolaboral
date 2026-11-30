import { useId } from "react";

export default function EditorEvaluacionIa({ evaluacion, onChange, disabled }) {
  const prefijo = useId();
  return <fieldset disabled={disabled} className="border-0 p-0 m-0 d-flex flex-column gap-3">
    <legend className="h6">Revisar contenido textual</legend>
    <p className="small text-secondary mb-0">Puntajes orientativos originales de IA: no se editan. Para una valoración propia usa la evaluación humana.</p>
    <p className="mb-0" aria-label={`Nota global: ${evaluacion.puntajeGlobal} de 100`}>Puntaje original: <strong>{evaluacion.puntajeGlobal}/100</strong></p>
    <div>
      <label htmlFor={`${prefijo}-resumen`} className="form-label">Resumen orientativo</label>
      <textarea id={`${prefijo}-resumen`} className="form-control" rows={4} maxLength={800} required value={evaluacion.resumen} onChange={(e) => onChange({ ...evaluacion, resumen: e.target.value })} />
    </div>
    {evaluacion.competencias.map((c, i) => <div key={c.nombre}>
      <label htmlFor={`${prefijo}-competencia-${i}`} className="form-label">Justificación de {c.nombre}</label>
      <p className="small text-secondary mb-1">Puntaje original: {c.puntaje === null ? "Sin evidencia suficiente" : `${c.puntaje}/100`}</p>
      <textarea id={`${prefijo}-competencia-${i}`} className="form-control" rows={2} maxLength={400} required value={c.justificacion} onChange={(e) => onChange({ ...evaluacion, competencias: evaluacion.competencias.map((item, j) => j === i ? { ...item, justificacion: e.target.value } : item) })} />
    </div>)}
    {[["fortalezas", "Fortalezas"], ["areasDeMejora", "Áreas de mejora"], ["recomendaciones", "Recomendaciones para el evaluador"]].map(([campo, etiqueta]) => <div key={campo}>
      <label htmlFor={`${prefijo}-${campo}`} className="form-label">{etiqueta}</label>
      <textarea id={`${prefijo}-${campo}`} className="form-control" rows={3} value={evaluacion[campo].join("\n")} onChange={(e) => onChange({ ...evaluacion, [campo]: e.target.value.split("\n") })} />
      <p className="small text-secondary mb-0">Una idea por línea; hasta 8 ideas de 400 caracteres.</p>
    </div>)}
  </fieldset>;
}
