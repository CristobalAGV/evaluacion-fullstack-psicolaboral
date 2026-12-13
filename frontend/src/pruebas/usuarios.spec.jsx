// Administración de cuentas: desactivar, reactivar y eliminar (solo sin historial).
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import api from "../services/api";
import Usuarios from "../pages/Usuarios";
import { renderizar, iniciarSesionSimulada, limpiarSesion, USUARIOS, errorAxios } from "./ayudantes";

const cuentas = () => [
  { _id: USUARIOS.admin.id, nombre: USUARIOS.admin.nombre, correo: USUARIOS.admin.correo, rol: "admin", activo: true, solicitudesAbiertas: 0, registrosHistorial: 3, eliminable: false },
  { _id: "u-nueva", nombre: "Cuenta Nueva", correo: "jefatura@aquachile.cl", rol: "jefatura", activo: true, solicitudesAbiertas: 0, registrosHistorial: 0, eliminable: true },
  { _id: "u-eva", nombre: "Eva Evaluadora", correo: "eva@ejemplo.cl", rol: "evaluador", activo: true, solicitudesAbiertas: 2, registrosHistorial: 5, eliminable: false },
  { _id: "u-baja", nombre: "Ana Antigua", correo: "ana@ejemplo.cl", rol: "analista", activo: false, solicitudesAbiertas: 0, registrosHistorial: 4, eliminable: false },
];

function abrir(lista = cuentas()) {
  iniciarSesionSimulada(USUARIOS.admin);
  const get = vi.spyOn(api, "get").mockResolvedValue({ data: lista });
  renderizar(<Usuarios />, { ruta: "/usuarios", rutaDelElemento: "/usuarios" });
  return get;
}

const fila = async (nombre) => (await screen.findByRole("cell", { name: nombre })).closest("tr");

describe("Usuarios (admin)", () => {
  beforeEach(() => limpiarSesion());
  afterEach(() => limpiarSesion());

  it("lista las cuentas con su estado y uso, y protege la cuenta propia", async () => {
    const get = abrir();
    expect(get).toHaveBeenCalledWith("/usuarios/gestion");
    expect(await screen.findByText("3 cuentas activas de 4")).toBeTruthy();
    expect(within(await fila(USUARIOS.admin.nombre)).getByText("Tu cuenta")).toBeTruthy();
    expect(within(await fila(USUARIOS.admin.nombre)).queryByRole("button")).toBeNull();
    const eva = await fila("Eva Evaluadora");
    expect(within(eva).getByText("2 solicitudes abiertas · con historial")).toBeTruthy();
    expect(within(eva).queryByRole("button", { name: /Eliminar/ })).toBeNull();
    const baja = await fila("Ana Antigua");
    expect(within(baja).getByText("Desactivada")).toBeTruthy();
    expect(within(baja).getByRole("button", { name: "Reactivar a Ana Antigua" })).toBeTruthy();
    expect(within(await fila("Cuenta Nueva")).getByText("Sin historial")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Crear usuario" }).getAttribute("href")).toBe("/registro");
  });

  it("desactiva tras confirmar y muestra el rechazo del servidor", async () => {
    const usuario = userEvent.setup();
    abrir();
    const patch = vi.spyOn(api, "patch").mockRejectedValueOnce(errorAxios(409, "Tiene 2 solicitudes abiertas asignadas. Reasígnalas antes de continuar."))
      .mockResolvedValueOnce({ data: {} });
    const eva = await fila("Eva Evaluadora");
    await usuario.click(within(eva).getByRole("button", { name: "Desactivar a Eva Evaluadora" }));
    await usuario.click(within(eva).getByRole("button", { name: "Cancelar" }));
    expect(patch).not.toHaveBeenCalled();
    await usuario.click(within(eva).getByRole("button", { name: "Desactivar a Eva Evaluadora" }));
    await usuario.click(within(eva).getByRole("button", { name: "Confirmar desactivación" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Reasígnalas/);
    expect(patch).toHaveBeenCalledWith("/usuarios/u-eva/estado", { activo: false });
    await usuario.click(within(eva).getByRole("button", { name: "Confirmar desactivación" }));
    expect((await screen.findByRole("status")).textContent).toBe("Se desactivó la cuenta de Eva Evaluadora. Ya no puede iniciar sesión.");
  });

  it("reactiva directamente y elimina una cuenta sin historial tras confirmar", async () => {
    const usuario = userEvent.setup();
    const get = abrir();
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: {} });
    const borrar = vi.spyOn(api, "delete").mockResolvedValue({ data: { mensaje: "Usuario eliminado" } });
    await usuario.click(within(await fila("Ana Antigua")).getByRole("button", { name: "Reactivar a Ana Antigua" }));
    expect(patch).toHaveBeenCalledWith("/usuarios/u-baja/estado", { activo: true });
    expect((await screen.findByRole("status")).textContent).toBe("Se reactivó la cuenta de Ana Antigua.");
    const nueva = await fila("Cuenta Nueva");
    await usuario.click(within(nueva).getByRole("button", { name: "Eliminar a Cuenta Nueva" }));
    await usuario.click(within(nueva).getByRole("button", { name: "Confirmar eliminación" }));
    expect(borrar).toHaveBeenCalledExactlyOnceWith("/usuarios/u-nueva");
    expect((await screen.findByRole("status")).textContent).toBe("Se eliminó la cuenta de Cuenta Nueva.");
    expect(get.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("informa si no puede cargar las cuentas", async () => {
    iniciarSesionSimulada(USUARIOS.admin);
    vi.spyOn(api, "get").mockRejectedValue(errorAxios(500, "Error al listar usuarios"));
    renderizar(<Usuarios />, { ruta: "/usuarios", rutaDelElemento: "/usuarios" });
    expect((await screen.findByRole("alert")).textContent).toBe("Error al listar usuarios");
  });
});
