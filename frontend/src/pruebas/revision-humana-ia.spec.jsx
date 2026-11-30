import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Link } from "react-router-dom";
import api from "../services/api";
import EvaluacionIa from "../components/EvaluacionIa";
import InformePsicolaboral from "../components/InformePsicolaboral";
import { generarInforme, guardarInforme, generarEvaluacionIa, guardarEvaluacionIa } from "../services/informeService";

const modeloIa = "openai/gpt-oss-20b";
const contenido = () => ({ puntajeGlobal: 62, competencias: [{ nombre: "Comunicación", puntaje: 70, justificacion: "Relato de un ejercicio ficticio" }, { nombre: "Liderazgo", puntaje: null, justificacion: "Sin evidencia suficiente" }], fortalezas: ["Descripción de una API"], areasDeMejora: ["Falta experiencia acuícola"], recomendaciones: ["Verificar ejemplos"], resumen: "Antecedentes ficticios declarados" });
const recibo = (datos) => ({ original: { contenido: datos, modeloIa, proveedor: "groq", generadoEn: "2026-11-30T12:00:00Z" }, comprobante: "comprobante-ficticio-no-valido-para-servidor" });
const borrador = () => { const datos = contenido(); return { ...datos, modeloIa, generacionIa: recibo(datos) }; };
const revision = (original) => ({ original: recibo(original).original, originalVerificado: true, revisadoPor: { nombre: "Evaluador ficticio" }, revisadoEn: "2026-11-30T13:00:00Z" });
const generar = async () => { fireEvent.click(await screen.findByRole("button", { name: "Generar evaluación con IA" })); await screen.findByText(/Borrador sin guardar/); };
const propiedades = { solicitudId: "ficticia", puedeEditar: true, tieneCv: true, tieneInforme: true, estadoSolicitud: "En proceso" };

it.each([
  ["POST", "/solicitudes/ficticia/informe/revision/generar", () => generarInforme("ficticia", "Apuntes ficticios", "")],
  ["PUT", "/solicitudes/ficticia/informe/revision", () => guardarInforme("ficticia", { secciones: [] })],
  ["POST", "/solicitudes/ficticia/informe/evaluacion/revision/generar", () => generarEvaluacionIa("ficticia", "")],
  ["PUT", "/solicitudes/ficticia/informe/evaluacion/revision", () => guardarEvaluacionIa("ficticia", contenido())],
])("%s a %s no retrocede a una ruta antigua si el backend aún no se actualizó", async (metodo, ruta, ejecutar) => {
  const error = { response: { status: 404, data: "Ruta anterior sin protocolo de revisión" } };
  const post = vi.spyOn(api, "post").mockRejectedValue(error), put = vi.spyOn(api, "put").mockRejectedValue(error);
  await expect(ejecutar()).rejects.toBe(error);
  const llamadas = [...post.mock.calls, ...put.mock.calls];
  expect(llamadas).toHaveLength(1);
  expect(llamadas[0][0]).toBe(ruta);
  expect(metodo === "POST" ? post : put).toHaveBeenCalledTimes(1);
});

it.each(["informe", "evaluacion"])("la edición de %s permanece local si Vercel termina antes que Render", async tipo => {
  const secciones = [{ titulo: "Fortalezas", contenido: "Contenido ficticio guardado" }];
  vi.spyOn(api, "get").mockImplementation(async ruta => ({ data: tipo === "informe" ? (ruta.endsWith("/evaluacion") ? null : { secciones, modeloIa }) : { ...contenido(), modeloIa } }));
  const put = vi.spyOn(api, "put").mockRejectedValue({ response: { status: 404, data: {} } });
  const post = vi.spyOn(api, "post");
  render(tipo === "informe" ? <InformePsicolaboral {...propiedades} /> : <EvaluacionIa {...propiedades} />);
  fireEvent.click(await screen.findByRole("button", { name: tipo === "informe" ? "Editar informe" : "Editar revisión" }));
  const etiqueta = tipo === "informe" ? "Fortalezas" : "Resumen orientativo";
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: "Edición humana que debe conservarse" } });
  fireEvent.click(screen.getByRole("button", { name: tipo === "informe" ? "Guardar cambios" : "Confirmar y guardar revisión" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText(etiqueta).value).toBe("Edición humana que debe conservarse");
  expect(put).toHaveBeenCalledTimes(1); expect(post).not.toHaveBeenCalled();
  expect(put.mock.calls[0][0]).toContain("/revision");
});

it("edita todos los textos, conserva puntajes/procedencia/original y persiste tras recargar sin regenerar", async () => {
  let guardada = null;
  const original = borrador();
  vi.spyOn(api, "get").mockImplementation(async () => ({ data: guardada }));
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: original });
  const put = vi.spyOn(api, "put").mockImplementation(async (_ruta, datos) => {
    guardada = { ...datos, generacionIa: undefined, revisionIa: revision(original), generadoPor: { nombre: "Evaluador ficticio" } };
    return { data: guardada };
  });
  const vista = render(<EvaluacionIa {...propiedades} />);
  await generar();
  fireEvent.click(screen.getByRole("button", { name: "Editar borrador" }));
  for (const [etiqueta, valor] of [["Resumen orientativo", "Información insuficiente; profundizar"], ["Justificación de Comunicación", "Descripción declarada, no verificada"], ["Justificación de Liderazgo", "Explorar ejemplos de coordinación"], ["Fortalezas", "Describe un ejercicio académico"], ["Áreas de mejora", "No hay evidencia suficiente de experiencia acuícola"], ["Recomendaciones para el evaluador", "Profundizar en entrevista"]]) {
    fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
  }
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(screen.getByLabelText("Nota global: 62 de 100")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ver borrador" }));
  expect(screen.getByText("Información insuficiente; profundizar")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Editar borrador" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar revisión" }));
  await screen.findByText("Evaluación guardada en la solicitud.");
  const cierreGuardado = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(cierreGuardado); expect(cierreGuardado.defaultPrevented).toBe(false);
  const datos = put.mock.calls[0][1];
  expect(datos.puntajeGlobal).toBe(62);
  expect(datos.competencias.map(c => c.puntaje)).toEqual([70, null]);
  expect(datos.generacionIa).toEqual(original.generacionIa);
  expect(datos.modeloIa).toBe(modeloIa);
  expect(datos.resumen).toBe("Información insuficiente; profundizar");
  expect(datos.areasDeMejora).toEqual(["No hay evidencia suficiente de experiencia acuícola"]);
  expect(post).toHaveBeenCalledTimes(1);
  vista.unmount();
  render(<EvaluacionIa {...propiedades} />);
  expect(await screen.findByText("Información insuficiente; profundizar")).toBeTruthy();
  expect(screen.getByText(/Revisión registrada por Evaluador ficticio/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Comparar con el contenido original conservado" }));
  expect(screen.getByRole("region", { name: "Contenido original conservado" }).textContent).toContain("Antecedentes ficticios declarados");
  expect(post).toHaveBeenCalledTimes(1);
});

it("editar una evaluación guardada permite cancelar y volver al contenido persistido sin llamadas IA", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: { ...contenido(), modeloIa, revisionIa: revision(contenido()) } });
  const post = vi.spyOn(api, "post"), put = vi.spyOn(api, "put");
  render(<EvaluacionIa {...propiedades} />);
  fireEvent.click(await screen.findByRole("button", { name: "Editar revisión" }));
  fireEvent.change(screen.getByLabelText("Resumen orientativo"), { target: { value: "Cambio sin guardar" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancelar edición" }));
  expect(screen.getByText("Antecedentes ficticios declarados")).toBeTruthy();
  expect(screen.queryByText("Cambio sin guardar")).toBeNull();
  expect(post).not.toHaveBeenCalled(); expect(put).not.toHaveBeenCalled();
});

it("borrador pendiente protege navegación/recarga; descartar retira la protección", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: null });
  vi.spyOn(api, "post").mockResolvedValue({ data: borrador() });
  const confirmar = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<MemoryRouter><Link to="/otra">Salir del caso</Link><EvaluacionIa {...propiedades} /></MemoryRouter>);
  await generar();
  const cierre = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(cierre); expect(cierre.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("link", { name: "Salir del caso" }));
  expect(confirmar).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Descartar borrador" }));
  const limpio = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(limpio); expect(limpio.defaultPrevented).toBe(false);
});

it.each([{ puedeEditar: false }, { estadoSolicitud: "Finalizada" }, { estadoSolicitud: "Pendiente" }])("conserva lectura y no ofrece editar evaluación guardada: %j", async (cambios) => {
  vi.spyOn(api, "get").mockResolvedValue({ data: { ...contenido(), modeloIa } });
  render(<EvaluacionIa {...propiedades} {...cambios} />);
  await screen.findByText("Antecedentes ficticios declarados");
  expect(screen.queryByRole("button", { name: "Editar revisión" })).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("un informe generado carga tres campos editables y guarda exactamente los textos revisados con su comprobante", async () => {
  let informe = null;
  const secciones = ["Fortalezas", "Áreas de mejora", "Conclusión"].map(titulo => ({ titulo, contenido: `${titulo} ficticio original` }));
  const generacionIa = recibo({ secciones });
  vi.spyOn(api, "get").mockImplementation(async ruta => ({ data: ruta.endsWith("/evaluacion") ? null : informe }));
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { secciones, modeloIa, generacionIa } });
  const put = vi.spyOn(api, "put").mockImplementation(async (_ruta, datos) => ({ data: informe = { ...datos, revisionIa: revision({ secciones }) } }));
  const vista = render(<InformePsicolaboral {...propiedades} />);
  fireEvent.change(await screen.findByLabelText("Apuntes de la entrevista"), { target: { value: "Apuntes completamente ficticios" } });
  fireEvent.click(screen.getByRole("button", { name: "Generar borrador con IA" }));
  await screen.findByLabelText("Conclusión");
  for (const seccion of secciones) {
    const campo = screen.getByLabelText(seccion.titulo);
    expect(campo.disabled).toBe(false); expect(campo.readOnly).toBe(false);
    fireEvent.change(campo, { target: { value: `Revisado: ${seccion.titulo}` } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Guardar informe" }));
  await screen.findByText("Informe guardado.");
  expect(put.mock.calls[0][1].secciones).toEqual(secciones.map(s => ({ ...s, contenido: `Revisado: ${s.titulo}` })));
  expect(put.mock.calls[0][1].generacionIa).toEqual(generacionIa);
  expect(post).toHaveBeenCalledTimes(1);
  vista.unmount();
  render(<InformePsicolaboral {...propiedades} />);
  expect(await screen.findByText("Revisado: Conclusión")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Comparar con el contenido original conservado" }));
  expect(screen.getByRole("region", { name: "Contenido original conservado" }).textContent).toContain("Conclusión ficticio original");
  fireEvent.click(screen.getByRole("button", { name: "Ocultar contenido original" }));
  expect(screen.queryByRole("region", { name: "Contenido original conservado" })).toBeNull();
});

it("muestra la falta de acreditación de un registro anterior sin atribuir la revisión a Groq", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: { ...contenido(), modeloIa, revisionIa: { ...revision(contenido()), originalVerificado: false } } });
  render(<EvaluacionIa {...propiedades} puedeEditar={false} />);
  expect(await screen.findByText(/Modelo informado: openai\/gpt-oss-20b · procedencia no acreditada/)).toBeTruthy();
  expect(screen.getByText(/Original de IA no acreditado/)).toBeTruthy();
  expect(screen.queryByText(/^Generado por Groq/)).toBeNull();
});

it("errores de validación mantienen la edición y el original sin regenerar", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: null });
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: borrador() });
  vi.spyOn(api, "put").mockRejectedValue({ response: { data: { mensaje: "El resumen no es válido" } } });
  render(<EvaluacionIa {...propiedades} />);
  await generar(); fireEvent.click(screen.getByRole("button", { name: "Editar borrador" }));
  fireEvent.change(screen.getByLabelText("Resumen orientativo"), { target: { value: "Mi corrección" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar revisión" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "El resumen no es válido");
  expect(screen.getByLabelText("Resumen orientativo").value).toBe("Mi corrección");
  expect(post).toHaveBeenCalledTimes(1);
});

it("cambiar de solicitud no conserva el borrador del caso anterior", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: null });
  vi.spyOn(api, "post").mockResolvedValue({ data: borrador() });
  const vista = render(<EvaluacionIa {...propiedades} />);
  await generar();
  await act(async () => vista.rerender(<EvaluacionIa {...propiedades} solicitudId="otra-ficticia" />));
  await waitFor(() => expect(screen.queryByText(/Borrador sin guardar/)).toBeNull());
  expect(screen.queryByText("Antecedentes ficticios declarados")).toBeNull();
});
