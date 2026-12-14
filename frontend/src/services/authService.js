import api from "./api";

export async function login(correo, password) {
  const { data } = await api.post("/auth/login", { correo, password });
  return data;
}

export async function registrar(nombre, correo, password, rol) {
  const { data } = await api.post("/auth/registro", { nombre, correo, password, rol });
  return data;
}

export async function obtenerPerfil() {
  const { data } = await api.get("/auth/perfil");
  return data;
}

// Dominio corporativo exigido para el acceso interno (null si el servidor no lo valida).
export async function obtenerPoliticaDominio() {
  const { data } = await api.get("/auth/dominio");
  return data;
}

// Acceso corporativo con Microsoft Entra ID (simulado en este MVP; ver docs/migracion-entra-id.md).
export async function obtenerConfiguracionEntra() {
  const { data } = await api.get("/auth/entra");
  return data;
}

export async function autorizarEntraSimulado(datos) {
  const { data } = await api.post("/auth/entra/simulado/autorizar", datos);
  return data;
}

export async function canjearCodigoEntra(code, codeVerifier) {
  const { data } = await api.post("/auth/entra/token", { code, codeVerifier });
  return data;
}
