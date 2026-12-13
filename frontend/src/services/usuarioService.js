import api from "./api";

export async function listarUsuarios(rol) {
  const { data } = await api.get("/usuarios", { params: rol ? { rol } : {} });
  return data;
}

// Administración de cuentas (solo admin).
export async function listarGestionUsuarios() {
  const { data } = await api.get("/usuarios/gestion");
  return data;
}

export async function cambiarEstadoUsuario(id, activo) {
  const { data } = await api.patch(`/usuarios/${id}/estado`, { activo });
  return data;
}

export async function eliminarUsuario(id) {
  const { data } = await api.delete(`/usuarios/${id}`);
  return data;
}
