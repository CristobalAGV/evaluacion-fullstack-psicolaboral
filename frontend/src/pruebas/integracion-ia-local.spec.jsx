import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import api from "../services/api";
import * as servicio from "../services/informeService";
import { mensajeErrorIa } from "../utils/mensajeErrorIa";
import PreguntasEntrevista from "../components/PreguntasEntrevista";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("sólo los tres POST generadores fijan 145 s; no envían secretos ni cambian el guardado", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { ficticio: true } });
  const put = vi.spyOn(api, "put").mockResolvedValue({ data: {} });
  await servicio.generarPreguntasEntrevista("ficticia");
  await servicio.generarInforme("ficticia", "Apuntes ficticios", "Breve");
  await servicio.generarEvaluacionIa("ficticia", "Apuntes ficticios");
  for (const llamada of post.mock.calls) {
    expect(llamada[2]).toEqual({ timeout: 145_000 });
    expect(JSON.stringify(llamada)).not.toMatch(/GEMINI_API_KEY|x-goog-api-key|generativelanguage/);
  }
  expect(put).not.toHaveBeenCalled();
  await servicio.guardarInforme("ficticia", { secciones: [{ titulo: "Fortalezas", contenido: "Revisado" }], estado: "borrador" });
  expect(put.mock.calls[0]).toHaveLength(2);
});

it.each(["ECONNABORTED", "ETIMEDOUT"])("%s explica que la espera terminó localmente", (code) => {
  expect(mensajeErrorIa({ code }, "Fallo")).toMatch(/espera local.*apuntes se mantienen/i);
});

it("cancelación conserva un mensaje propio y errores sin detalle usan el mensaje genérico", () => {
  expect(mensajeErrorIa({ code: "ERR_CANCELED" }, "Fallo")).toMatch(/cancelada/);
  expect(mensajeErrorIa(undefined, "Fallo")).toBe("Fallo");
});

it("las preguntas simuladas y las verificaciones deterministas identifican su origen", async () => {
  vi.spyOn(servicio, "generarPreguntasEntrevista").mockResolvedValue({
    modelo: "simulador-local-demo", preguntas: ["¿Cómo organizarías un turno ficticio?"],
    preguntasVerificacion: [{ requisito: "Experiencia", motivo: "Pendiente", pregunta: "Describe tus prácticas ficticias" }],
  });
  render(<PreguntasEntrevista id="ficticia" />);
  fireEvent.click(screen.getByRole("button", { name: "Sugerir preguntas" }));
  expect(await screen.findByText(/Simulación local · sin generación real/)).toBeTruthy();
  expect(screen.getByText(/Preparadas por el sistema/)).toBeTruthy();
  expect(screen.getByText(/decisión de selección es humana/)).toBeTruthy();
});

it("las preguntas muestran el modelo informado y errores de transporte sin inventar preguntas", async () => {
  const generar = vi.spyOn(servicio, "generarPreguntasEntrevista");
  generar.mockResolvedValueOnce({ modelo: "modelo-ficticio", preguntas: ["Pregunta de prueba"] });
  render(<PreguntasEntrevista id="ficticia" />);
  fireEvent.click(screen.getByRole("button", { name: "Sugerir preguntas" }));
  expect(await screen.findByText("Modelo: modelo-ficticio")).toBeTruthy();
  generar.mockRejectedValueOnce({ code: "ECONNABORTED" });
  fireEvent.click(screen.getByRole("button", { name: "Sugerir preguntas" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("espera local"));
  expect(screen.queryByText("Pregunta de prueba")).toBeNull();
});
