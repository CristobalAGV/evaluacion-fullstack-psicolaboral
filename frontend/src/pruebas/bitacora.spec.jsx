// Bitácora del proceso en el detalle de la solicitud.
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BitacoraSolicitud from "../components/BitacoraSolicitud";
import { renderizar, iniciarSesionSimulada, limpiarSesion, USUARIOS, errorAxios, simularGet } from "./ayudantes";

const registro = (n, extra = {}) => ({
  _id: `b${n}`, fecha: `2026-12-${String(n).padStart(2, "0")}T13:05:00.000Z`, autor: "Ana Analista", rol: "analista",
  accion: "estado", detalle: `Registro ${n}`, ...extra,
});

describe("BitacoraSolicitud", () => {
  beforeEach(() => iniciarSesionSimulada(USUARIOS.jefatura));
  afterEach(() => limpiarSesion());

  it("muestra fecha, autor con su rol, tipo de acción y detalle", async () => {
    simularGet({ "/solicitudes/s1/bitacora": [
      registro(2, { accion: "asignacion", detalle: "Evaluador asignado: Eva." }),
      registro(1, { autor: "Postulante (portal público)", rol: "", accion: "postulacion", detalle: "Postulación recibida." }),
    ] });
    renderizar(<BitacoraSolicitud id="s1" actualizacion="0" />);

    const items = await screen.findAllByRole("listitem");
    expect(screen.getByRole("heading", { name: "Bitácora del proceso" })).toBeTruthy();
    expect(within(items[0]).getByText(/Ana Analista · Analista/)).toBeTruthy();
    expect(within(items[0]).getByText("Asignación")).toBeTruthy();
    expect(within(items[0]).getByText(/Evaluador asignado: Eva\./)).toBeTruthy();
    expect(within(items[0]).getByText(/02-12-2026/).getAttribute("datetime")).toBe("2026-12-02T13:05:00.000Z");
    expect(within(items[1]).getByText(/Postulante \(portal público\)$/)).toBeTruthy();
    expect(within(items[1]).getByText("Postulación")).toBeTruthy();
  });

  it("muestra los 8 más recientes y permite ver todos", async () => {
    simularGet({ "/solicitudes/s1/bitacora": Array.from({ length: 11 }, (_, i) => registro(11 - i)) });
    renderizar(<BitacoraSolicitud id="s1" actualizacion="0" />);

    expect(await screen.findAllByRole("listitem")).toHaveLength(8);
    await userEvent.click(screen.getByRole("button", { name: "Ver los 11 registros" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(11);
    await userEvent.click(screen.getByRole("button", { name: "Ver menos" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
  });

  it("sin registros lo indica y ante un error muestra el mensaje del servidor", async () => {
    simularGet({ "/solicitudes/s1/bitacora": [], "/solicitudes/s2/bitacora": errorAxios(403, "Solicitud no asignada") });
    const { unmount } = renderizar(<BitacoraSolicitud id="s1" actualizacion="0" />);
    expect(await screen.findByText("Todavía no hay registros.")).toBeTruthy();
    unmount();

    renderizar(<BitacoraSolicitud id="s2" actualizacion="0" />);
    expect((await screen.findByRole("alert")).textContent).toBe("Solicitud no asignada");
  });

  it("vuelve a consultar cuando cambia la clave de actualización", async () => {
    const get = simularGet({ "/solicitudes/s1/bitacora": [registro(1)] });
    const { rerender } = render(<BitacoraSolicitud id="s1" actualizacion="a" />);
    await screen.findByText(/Registro 1/);
    rerender(<BitacoraSolicitud id="s1" actualizacion="b" />);
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
