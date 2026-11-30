import api from "./api";

// Principal y respaldo del backend <=135 s; ruta <=140 s; margen de transporte 5 s.
export const LIMITE_CLIENTE_IA_MS = 145_000;
const configGeneracion = { timeout: LIMITE_CLIENTE_IA_MS };

export async function generarPreguntasEntrevista(id) {
  const { data } = await api.post(`/solicitudes/${id}/preguntas-entrevista/generar`, undefined, configGeneracion);
  return data;
}

export async function obtenerInforme(solicitudId) {
  const { data } = await api.get(`/solicitudes/${solicitudId}/informe`);
  return data;
}

export async function generarInforme(solicitudId, apuntes, instrucciones) {
  const { data } = await api.post(`/solicitudes/${solicitudId}/informe/revision/generar`, {
    apuntes,
    instrucciones,
  }, configGeneracion);
  return data;
}

export async function guardarInforme(
  solicitudId,
  { secciones, apuntes, instrucciones, modeloIa, estado, generacionIa }
) {
  const { data } = await api.put(`/solicitudes/${solicitudId}/informe/revision`, {
    secciones,
    apuntes,
    instrucciones,
    modeloIa,
    estado,
    ...(generacionIa && { generacionIa }),
  });
  return data;
}

// Evaluación de apoyo con nota (CV + informe de entrevista).
export async function obtenerEvaluacionIa(solicitudId) {
  const { data } = await api.get(`/solicitudes/${solicitudId}/informe/evaluacion`);
  return data;
}

export async function generarEvaluacionIa(solicitudId, apuntes) {
  const { data } = await api.post(`/solicitudes/${solicitudId}/informe/evaluacion/revision/generar`, { apuntes }, configGeneracion);
  return data;
}

export async function guardarEvaluacionIa(
  solicitudId,
  { puntajeGlobal, competencias, fortalezas, areasDeMejora, recomendaciones, resumen, modeloIa, generacionIa }
) {
  const { data } = await api.put(`/solicitudes/${solicitudId}/informe/evaluacion/revision`, {
    puntajeGlobal,
    competencias,
    fortalezas,
    areasDeMejora,
    recomendaciones,
    resumen,
    modeloIa,
    ...(generacionIa && { generacionIa }),
  });
  return data;
}
