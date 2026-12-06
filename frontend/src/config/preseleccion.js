// Estados de preselección. clase: variante suave del tema (styles/tema.css); insignia: texto corto
// que se muestra junto al porcentaje de coincidencia ("Cumple · 90 %").
export const estadosPreseleccion = {
  cumple: { nombre: "Cumple", etiqueta: "Cumple requisitos mínimos", insignia: "Cumple", clase: "estado-finalizada" },
  revision: { nombre: "Revisión", etiqueta: "Requiere revisión", insignia: "Requiere revisión", clase: "estado-revision" },
  no_cumple: { nombre: "No cumple", etiqueta: "No cumple requisitos mínimos", insignia: "No cumple", clase: "estado-rechazada" },
};

// Valor de requisito a partir del cual el motivo muestra solo el nombre ("Carrera aceptada").
export const LARGO_MAXIMO_VALOR_MOTIVO = 40;

// "Carrera aceptada: A o B o C…" se acorta a "Carrera aceptada" si el valor es largo;
// "Experiencia mínima: 1 año" o "Licencia de conducir" se muestran completos.
function requisitoResumido(requisito) {
  const separador = requisito.indexOf(": ");
  if (separador < 0) return requisito;
  return requisito.slice(separador + 2).length > LARGO_MAXIMO_VALOR_MOTIVO ? requisito.slice(0, separador) : requisito;
}

// Motivo resumido de una preselección no superada: el primer requisito afectado y cuántos más hay.
export function motivoPreseleccion(preseleccion) {
  const [prefijo, lista] = preseleccion?.estadoPreseleccion === "no_cumple" ? ["Falta", preseleccion.requisitosNoCumplidos]
    : preseleccion?.estadoPreseleccion === "revision" ? ["Sin información", preseleccion.requisitosSinInformacion] : [];
  if (!prefijo || !lista?.length) return "";
  const otros = lista.length - 1;
  return `${prefijo}: ${requisitoResumido(lista[0])}${otros > 0 ? ` y ${otros} más` : ""}`;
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
