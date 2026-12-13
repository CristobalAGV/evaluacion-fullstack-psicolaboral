// Cierre de ofertas (motivo y fecha) y fecha límite de postulación.
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FormularioOferta, GestionOfertas } from "../pages/GestionOfertas";
import { OfertasPublicas, DetalleOfertaPublica } from "../pages/OfertasPublicas";
import { formatearFechaLimite, hoyLocal } from "../utils/fechas";
import api from "../services/api";

const familia = { _id: "familia-demo", nombre: "Operaciones" };
const base = {
  _id: "o1", cargo: "Técnico de Cultivo", familiaDeCargo: familia, modalidad: "presencial", cupos: 2, estado: "publicada",
  fechaPublicacion: "2026-12-01T12:00:00Z", ubicacion: "Castro", descripcion: "Vacante ficticia", funciones: "Monitorear",
  requisitos: "Técnico", beneficios: "Capacitación", sueldo: "$900.000 CLP", area: "Cultivo", region: "Los Lagos",
};
const cerrada = {
  ...base, _id: "o2", cargo: "Operario cerrado", estado: "cerrada",
  cierre: { motivo: "cupos_completos", detalle: "Se completaron los cupos", fecha: "2026-12-10T15:00:00Z", usuario: "u1" },
};

afterEach(cleanup);

function gestion(ruta = "/gestion/ofertas") {
  return render(<MemoryRouter initialEntries={[ruta]}><Routes>
    <Route path="/gestion/ofertas" element={<GestionOfertas />} />
    <Route path="/gestion/ofertas/:id" element={<FormularioOferta />} />
  </Routes></MemoryRouter>);
}
const tarjeta = (cargo) => within(screen.getByRole("link", { name: cargo }).closest("article"));

it("formatea la fecha límite y la omite si no es válida", () => {
  expect(formatearFechaLimite("2026-12-31")).toBe("31-12-2026");
  expect(formatearFechaLimite(null)).toBe("");
  expect(formatearFechaLimite("31/12/2026")).toBe("");
});

it("cierra una oferta por cupos completos y muestra el motivo y la fecha", async () => {
  const usuario = userEvent.setup();
  let ofertas = [base];
  vi.spyOn(api, "get").mockImplementation(async () => ({ data: ofertas }));
  const patch = vi.spyOn(api, "patch").mockImplementation(async (ruta, datos) => {
    ofertas = [{ ...base, estado: "cerrada", cierre: { ...datos, fecha: "2026-12-13T15:00:00Z", usuario: "u1" } }];
    return { data: ofertas[0] };
  });
  gestion();

  await usuario.click(await screen.findByRole("button", { name: "Cerrar oferta" }));
  const formulario = screen.getByRole("form", { name: "Cerrar oferta Técnico de Cultivo" });
  expect(within(formulario).getByLabelText("Cupos completos").checked).toBe(true);
  expect(within(formulario).getByLabelText("Detalle (opcional)")).toBeTruthy();
  await usuario.click(within(formulario).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("form")).toBeNull();

  await usuario.click(screen.getByRole("button", { name: "Cerrar oferta" }));
  await usuario.type(screen.getByLabelText("Detalle (opcional)"), "  Se completaron los 2 cupos ");
  await usuario.click(screen.getByRole("button", { name: "Confirmar cierre" }));

  expect(patch).toHaveBeenCalledWith("/ofertas/o1/cierre", { motivo: "cupos_completos", detalle: "Se completaron los 2 cupos" });
  expect((await screen.findByRole("status")).textContent).toMatch(/quedó cerrada/);
  const card = tarjeta("Técnico de Cultivo");
  expect(card.getByText("Cerrada", { exact: true })).toBeTruthy();
  expect(card.getByText("Cerrada el 13-12-2026 · Cupos completos · Se completaron los 2 cupos")).toBeTruthy();
  expect(card.queryByRole("button", { name: "Publicar" })).toBeNull();
  expect(card.queryByRole("link", { name: /Editar/ })).toBeNull();
  expect(screen.queryByRole("form")).toBeNull();
});

it("la decisión administrativa exige detalle y muestra el error del servidor", async () => {
  const usuario = userEvent.setup();
  vi.spyOn(api, "get").mockResolvedValue({ data: [base] });
  const patch = vi.spyOn(api, "patch").mockRejectedValue({ response: { data: { mensaje: "La oferta está archivada y ya no se puede modificar." } } });
  gestion();

  await usuario.click(await screen.findByRole("button", { name: "Cerrar oferta" }));
  await usuario.click(screen.getByLabelText("Decisión administrativa"));
  const detalle = screen.getByLabelText("Detalle (obligatorio)");
  await usuario.click(screen.getByRole("button", { name: "Confirmar cierre" }));
  expect(screen.getByText("Explica brevemente la decisión administrativa.")).toBeTruthy();
  expect(detalle.getAttribute("aria-invalid") ?? detalle.className).toMatch(/is-invalid|true/);
  expect(patch).not.toHaveBeenCalled();

  await usuario.type(detalle, "Reestructuración");
  expect(screen.queryByText("Explica brevemente la decisión administrativa.")).toBeNull();
  await usuario.click(screen.getByRole("button", { name: "Confirmar cierre" }));
  expect(patch).toHaveBeenCalledWith("/ofertas/o1/cierre", { motivo: "decision_administrativa", detalle: "Reestructuración" });
  expect((await screen.findByRole("alert")).textContent).toBe("La oferta está archivada y ya no se puede modificar.");
  expect(screen.getByRole("form")).toBeTruthy();
});

it("una oferta cerrada solo se archiva, y su ficha se consulta sin editar", async () => {
  const usuario = userEvent.setup();
  vi.spyOn(api, "get").mockImplementation(async (ruta) => ({
    data: ruta === "/familias" ? [familia] : ruta === "/ofertas" ? [cerrada] : cerrada,
  }));
  const archivar = vi.spyOn(api, "delete").mockResolvedValue({});
  gestion();
  const card = await screen.findByRole("link", { name: "Operario cerrado" }).then(() => tarjeta("Operario cerrado"));
  expect(card.queryByRole("button", { name: "Cerrar oferta" })).toBeNull();
  await usuario.click(card.getByRole("button", { name: "Archivar" }));
  await usuario.click(card.getByRole("button", { name: "Cancelar" }));
  await usuario.click(card.getByRole("button", { name: "Archivar" }));
  await usuario.click(card.getByRole("button", { name: "Confirmar archivo" }));
  expect(archivar).toHaveBeenCalledWith("/ofertas/o2");

  cleanup();
  gestion("/gestion/ofertas/o2");
  expect((await screen.findByRole("note")).textContent).toBe("Cerrada el 10-12-2026 · Cupos completos · Se completaron los cupos");
  expect(screen.queryByRole("button", { name: "Guardar oferta" })).toBeNull();
  expect(screen.getByLabelText("Fecha límite de postulación (opcional)").closest("fieldset").disabled).toBe(true);
});

it("guarda la fecha límite y la muestra en la gestión y en el portal", async () => {
  const usuario = userEvent.setup();
  const hoy = hoyLocal();
  const conPlazo = { ...base, fechaLimitePostulacion: "2099-01-31" };
  const vencida = { ...base, _id: "o3", cargo: "Plazo vencido", fechaLimitePostulacion: "2020-01-01" };
  vi.spyOn(api, "get").mockImplementation(async (ruta) => ({
    data: ruta === "/familias" ? [familia] : ruta === "/ofertas" ? [conPlazo, vencida] : ruta.startsWith("/ofertas/publicas/") ? conPlazo
      : ruta === "/ofertas/publicas" ? [conPlazo] : ruta === "/postulaciones/familias" ? [familia] : conPlazo,
  }));
  const put = vi.spyOn(api, "put").mockResolvedValue({ data: conPlazo });

  gestion();
  expect(await screen.findByText("Recibe postulaciones hasta el 31-01-2099")).toBeTruthy();
  expect(screen.getByText("Plazo vencido el 01-01-2020")).toBeTruthy();
  cleanup();

  gestion("/gestion/ofertas/o1");
  const campo = await screen.findByLabelText("Fecha límite de postulación (opcional)");
  expect(campo.value).toBe("2099-01-31");
  expect(campo.min).toBe(hoy);
  await usuario.clear(campo);
  await usuario.click(screen.getByRole("button", { name: "Guardar oferta" }));
  expect(put).toHaveBeenCalledWith("/ofertas/o1", expect.objectContaining({ fechaLimitePostulacion: "" }));
  cleanup();

  render(<MemoryRouter initialEntries={["/ofertas"]}><Routes>
    <Route path="/ofertas" element={<OfertasPublicas />} />
    <Route path="/ofertas/:id" element={<DetalleOfertaPublica />} />
  </Routes></MemoryRouter>);
  const tarjetaPortal = (await screen.findByRole("heading", { name: "Técnico de Cultivo" })).closest("article");
  expect(within(tarjetaPortal).getByText("31-01-2099").closest("p").textContent).toBe("Postula hasta el 31-01-2099");
  await usuario.click(within(tarjetaPortal).getByRole("link", { name: "Ver oferta: Técnico de Cultivo" }));
  expect((await screen.findByText("31-01-2099")).closest("p").textContent).toBe("Postula hasta el 31-01-2099");
});
