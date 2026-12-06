// Estados de preselección. clase: variante suave del tema (styles/tema.css); insignia: texto corto
// que se muestra junto al porcentaje de coincidencia ("Cumple · 90 %").
export const estadosPreseleccion = {
  cumple: { nombre: "Cumple", etiqueta: "Cumple requisitos mínimos", insignia: "Cumple", clase: "estado-finalizada" },
  revision: { nombre: "Revisión", etiqueta: "Requiere revisión", insignia: "Requiere revisión", clase: "estado-revision" },
  no_cumple: { nombre: "No cumple", etiqueta: "No cumple requisitos mínimos", insignia: "No cumple", clase: "estado-rechazada" },
};

// Motivo resumido de una preselección no superada: el primer requisito afectado y cuántos más hay.
export function motivoPreseleccion(preseleccion) {
  const [prefijo, lista] = preseleccion?.estadoPreseleccion === "no_cumple" ? ["Falta", preseleccion.requisitosNoCumplidos]
    : preseleccion?.estadoPreseleccion === "revision" ? ["Sin información", preseleccion.requisitosSinInformacion] : [];
  if (!prefijo || !lista?.length) return "";
  const otros = lista.length - 1;
  return `${prefijo}: ${lista[0]}${otros > 0 ? ` y ${otros} más` : ""}`;
}

export function requiereContinuidad(resultado) {
  return Boolean(resultado && resultado.estadoPreseleccion !== "cumple" && !resultado.continuidad);
}

export function filtrarPorPreseleccion(solicitudes, estado, nivel, ordenar) {
  const coincidencia = (solicitud) => solicitud.preseleccion?.porcentajeCoincidencia ?? -1;
  const visibles = solicitudes.filter((solicitud) => {
    const preseleccion = solicitud.preseleccion?.estadoPreseleccion ?? "sin_preseleccion";
    const puntos = coincidencia(solicitud);
    return (!estado || preseleccion === estado) && (!nivel || (puntos >= 0 && (nivel === "alta" ? puntos >= 80 : puntos < 80)));
  });
  return ordenar ? visibles.sort((a, b) => coincidencia(b) - coincidencia(a)) : visibles;
}
