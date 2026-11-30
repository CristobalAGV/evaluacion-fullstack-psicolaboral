import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import api from "../services/api";
import OrigenIa from "../components/OrigenIa";
import EvaluacionIa from "../components/EvaluacionIa";
import InformePsicolaboral from "../components/InformePsicolaboral";
import PreguntasEntrevista from "../components/PreguntasEntrevista";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const modelo = "openai/gpt-oss-20b";

it.each([
  [modelo, "Generado por Groq · openai/gpt-oss-20b"],
  ["openai/gpt-oss-120b", "Generado por Groq · openai/gpt-oss-120b"],
  ["gemini-3.8-flash", "Generado por Gemini · gemini-3.8-flash"],
  ["simulador-local-demo", "Simulación local · sin generación real de IA"],
  ["modelo-historico", "Modelo: modelo-historico"],
])("identifica la procedencia informada de %s sin cambiar la identidad visual", (modeloIa, texto) => {
  render(<OrigenIa modelo={modeloIa} />);
  expect(screen.getByText(texto).className).toContain("text-secondary");
});

it("sin modelo no atribuye procedencia", () => {
  const { container } = render(<OrigenIa />);
  expect(container.textContent).toBe("");
});

it("preguntas Groq consume el mismo contrato y conserva revisión humana", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { modelo, preguntas: ["¿Cómo organizarías un turno ficticio?"], preguntasVerificacion: [] } });
  render(<PreguntasEntrevista id="ficticia" />);
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Sugerir preguntas" }));
  expect(await screen.findByText(`Generado por Groq · ${modelo}`)).toBeTruthy();
  expect(screen.getByText(/decisión de selección es humana/)).toBeTruthy();
  expect(post.mock.calls[0][0]).toBe("/solicitudes/ficticia/preguntas-entrevista/generar");
});

it("borrador Groq de evaluación requiere confirmar y permite descartar sin persistir", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: null });
  vi.spyOn(api, "post").mockResolvedValue({ data: { modeloIa: modelo, puntajeGlobal: 60, competencias: [], fortalezas: [], areasDeMejora: [], recomendaciones: [], resumen: "Caso ficticio" } });
  const put = vi.spyOn(api, "put").mockResolvedValue({ data: {} });
  render(<EvaluacionIa solicitudId="ficticia" puedeEditar tieneCv tieneInforme />);
  fireEvent.click(await screen.findByRole("button", { name: "Generar evaluación con IA" }));
  expect(await screen.findByText(`Generado por Groq · ${modelo}`)).toBeTruthy();
  expect(screen.getByText(/Borrador sin guardar: revísalo y confírmalo/)).toBeTruthy();
  expect(put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Descartar borrador" }));
  expect(screen.queryByText("Caso ficticio")).toBeNull();
  expect(put).not.toHaveBeenCalled();
});

it("informe Groq muestra origen, permite editar y guarda sólo por acción humana", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: null });
  const respuesta = { modeloIa: modelo, secciones: [{ titulo: "Fortalezas", contenido: "Texto ficticio de borrador" }] };
  vi.spyOn(api, "post").mockResolvedValue({ data: respuesta });
  const put = vi.spyOn(api, "put").mockResolvedValue({ data: { ...respuesta, generadoPor: { nombre: "Evaluador ficticio" } } });
  render(<InformePsicolaboral solicitudId="ficticia" puedeEditar tieneCv tieneInforme />);
  const apuntes = await screen.findByLabelText(/Apuntes de la entrevista/);
  fireEvent.change(apuntes, { target: { value: "Apuntes ficticios" } });
  fireEvent.click(screen.getByRole("button", { name: "Generar borrador con IA" }));
  expect(await screen.findByText(`Generado por Groq · ${modelo}`)).toBeTruthy();
  expect(put).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Fortalezas"), { target: { value: "Corregido por el profesional" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar informe" }));
  expect(await screen.findByText("Informe guardado.")).toBeTruthy();
  expect(put.mock.calls[0][1].secciones[0].contenido).toBe("Corregido por el profesional");
});
