import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Routes, Route } from "react-router-dom";
import FormularioProtegido from "../components/FormularioProtegido";
import Modal from "../components/Modal";

beforeEach(() => { vi.spyOn(window, "confirm").mockReturnValue(false); });
afterEach(cleanup);

function Editor({ modal = false, elemento }) {
  const [guardado, setGuardado] = useState(0);
  const [abierto, setAbierto] = useState(true);
  const formulario = <FormularioProtegido revisionGuardada={guardado} elemento={elemento} onSubmit={(e) => e.preventDefault()}>
    <label>Texto<input defaultValue="" /></label>
    <label>Archivo<input type="file" /></label>
    <label><input type="checkbox" />Opción</label>
    <label>Modalidades<select multiple defaultValue={[]}><option value="presencial">Presencial</option><option value="remota">Remota</option></select></label>
    <label>Observaciones<textarea defaultValue="" /></label>
    <button type="button" onClick={() => setGuardado(v => v + 1)}>Marcar guardado</button>
    <button type="button" data-descartar-cambios onClick={() => setAbierto(false)}>Cancelar</button>
  </FormularioProtegido>;
  return <>
    <Link to="/otro">Regresar</Link>
    <Link to="/editar#resumen">Resumen</Link>
    <a href="#resumen">Ancla local</a>
    <Link to="/otro" target="_blank">Nueva pestaña</Link>
    <a href="/ficticio.pdf" download>Descargar</a>
    {abierto && (modal ? <Modal etiqueta="Editar" onCerrar={() => setAbierto(false)}>{formulario}</Modal> : formulario)}
  </>;
}

function abrir(props = {}) {
  render(<MemoryRouter initialEntries={["/editar"]}><Routes>
    <Route path="/editar" element={<Editor {...props} />} />
    <Route path="/otro" element={<h1>Destino</h1>} />
  </Routes></MemoryRouter>);
}
const editar = () => fireEvent.change(screen.getByLabelText("Texto"), { target: { value: "Borrador" } });

it("no pregunta por un formulario sin cambios y limpia los listeners al desmontar", () => {
  abrir();
  fireEvent.click(screen.getByRole("link", { name: "Regresar" }));
  expect(screen.getByRole("heading", { name: "Destino" })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
});

it("protege la recarga solo mientras existan diferencias reales", () => {
  abrir();
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
  editar();
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
  fireEvent.change(screen.getByLabelText("Texto"), { target: { value: "" } });
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
});

it("cancelar la salida conserva datos y confirmar sigue el destino explícito", () => {
  abrir(); editar();
  fireEvent.click(screen.getByRole("link", { name: "Regresar" }));
  expect(screen.getByLabelText("Texto").value).toBe("Borrador");
  expect(window.confirm).toHaveBeenCalledWith("Tienes cambios sin guardar. ¿Quieres salir y descartarlos?");
  vi.mocked(window.confirm).mockReturnValue(true);
  fireEvent.click(screen.getByRole("link", { name: "Regresar" }));
  expect(screen.getByRole("heading", { name: "Destino" })).toBeTruthy();
});

it("después de guardar ya no bloquea regresar", () => {
  abrir(); editar();
  fireEvent.click(screen.getByRole("button", { name: "Marcar guardado" }));
  fireEvent.click(screen.getByRole("link", { name: "Regresar" }));
  expect(screen.getByRole("heading", { name: "Destino" })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
});

it.each(["archivo", "opción", "selección", "texto largo"])("detecta cambios en %s sin depender de atributos name", (tipo) => {
  abrir();
  if (tipo === "archivo") fireEvent.change(screen.getByLabelText("Archivo"), { target: { files: [new File(["demo"], "ficticio.pdf", { type: "application/pdf" })] } });
  if (tipo === "opción") fireEvent.click(screen.getByLabelText("Opción"));
  if (tipo === "selección") { screen.getByRole("option", { name: "Remota" }).selected = true; fireEvent.change(screen.getByLabelText("Modalidades")); }
  if (tipo === "texto largo") fireEvent.change(screen.getByLabelText("Observaciones"), { target: { value: "Cambios ficticios" } });
  fireEvent.click(screen.getByRole("link", { name: "Regresar" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("heading", { name: "Destino" })).toBeNull();
});

it("permite anclas locales, la misma ruta y enlaces que abren otra pestaña", () => {
  abrir(); editar();
  fireEvent.click(screen.getByRole("link", { name: "Resumen" }));
  fireEvent.click(screen.getByRole("link", { name: "Ancla local" }));
  fireEvent.click(screen.getByRole("link", { name: "Nueva pestaña" }));
  const regreso = screen.getByRole("link", { name: "Regresar" });
  regreso.addEventListener("click", evento => evento.preventDefault(), { once: true });
  fireEvent.click(regreso, { ctrlKey: true });
  expect(window.confirm).not.toHaveBeenCalled();
});

it.each(["Cancelar", "Cerrar", "Escape", "fondo"])("protege el cierre del editor mediante %s", (accion) => {
  abrir({ modal: true }); editar();
  if (accion === "Escape") fireEvent.keyDown(document, { key: "Escape" });
  else if (accion === "fondo") fireEvent.click(screen.getByRole("dialog"));
  else fireEvent.click(screen.getByRole("button", { name: accion }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByLabelText("Texto").value).toBe("Borrador");
});

it("protege también un editor sin etiqueta form", () => {
  abrir({ elemento: "fieldset" }); editar();
  fireEvent.click(screen.getByRole("link", { name: "Regresar" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
});
