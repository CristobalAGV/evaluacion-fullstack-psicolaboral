import api from "./api";

// filtros: { evaluador, desde, hasta } (opcionales). Sin filtros se pide /dashboard tal cual.
export async function obtenerDashboard(filtros = {}) {
  const params = Object.fromEntries(Object.entries(filtros).filter(([, valor]) => valor));
  const { data } = Object.keys(params).length
    ? await api.get("/dashboard", { params })
    : await api.get("/dashboard");
  return data;
}
