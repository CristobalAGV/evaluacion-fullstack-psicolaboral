import { cleanup, fireEvent, screen } from "@testing-library/react";
import Postular from "../pages/Postular";
import CamposPreseleccion from "../components/CamposPreseleccion";
import api from "../services/api";
import { renderizar, archivoDePrueba } from "./ayudantes";

const oferta = { _id: "oferta-demo", cargo: "Operador ficticio" };
const requeridos = ["CV", "Nivel de estudios", "Años de experiencia", "Disponibilidad para el cargo"];
const opcionales = [
  "Título o carrera", "Conocimientos técnicos", "Certificaciones", "Licencia de conducir",
  "Modalidades disponibles", "Industrias en las que tienes experiencia",
];
const campo = (etiqueta) => screen.getByLabelText(`${etiqueta} *`);
const cambiar = (etiqueta, value) => fireEvent.change(campo(etiqueta), { target: { value } });
const enviar = () => fireEvent.click(screen.getByRole("button", { name: "Enviar postulación" }));

afterEach(cleanup);

function abrir() {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { mensaje: "Postulación recibida" } });
  renderizar(<Postular oferta={oferta} />);
  return post;
}

function completar({ experiencia = "0", disponibilidad = "no", cv = true } = {}) {
  cambiar("Nombre completo", "Persona de demostración");
  cambiar("Correo", "persona@example.invalid");
  cambiar("Teléfono", "+56 9 0000 0000");
  cambiar("Nivel de estudios", "media");
  cambiar("Años de experiencia", experiencia);
  cambiar("Disponibilidad para el cargo", disponibilidad);
  if (cv) fireEvent.change(campo("CV"), { target: { files: [archivoDePrueba("ficticio.pdf", "application/pdf")] } });
}

it("identifica los cuatro requisitos y los seis opcionales sin errores iniciales", () => {
  abrir();
  expect(screen.getByText("* Campos obligatorios")).toBeTruthy();
  for (const etiqueta of requeridos) {
    expect(campo(etiqueta).required).toBe(true);
    expect(campo(etiqueta).getAttribute("aria-invalid")).toBe("false");
  }
  for (const etiqueta of opcionales) {
    expect(screen.getByLabelText(`${etiqueta} (opcional)`).required).toBe(false);
  }
  expect(document.querySelectorAll(".invalid-feedback").length).toBe(0);
});

it("el nivel de estudios ofrece las mismas etiquetas que muestra el motivo de preselección", () => {
  abrir();
  const opciones = [...campo("Nivel de estudios").options].filter(({ value }) => value)
    .map(({ value, textContent }) => [value, textContent]);
  expect(opciones).toEqual([["media", "Educación media"], ["tecnico", "Técnico"], ["profesional", "Profesional"], ["postgrado", "Postgrado"]]);
});

it.each([
  ["Nivel de estudios", "Selecciona tu nivel de estudios.", "media"],
  ["Años de experiencia", "Indica tus años de experiencia. Si no tienes, ingresa 0.", "0"],
  ["Disponibilidad para el cargo", "Selecciona tu disponibilidad para el cargo.", "no"],
])("bloquea %s vacío, anuncia su error y permite corregirlo", async (etiqueta, mensaje, valor) => {
  const post = abrir();
  completar();
  cambiar(etiqueta, "");
  enviar();
  const input = campo(etiqueta);
  expect(post).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(input.getAttribute("aria-describedby")).textContent).toBe(mensaje);
  cambiar(etiqueta, valor);
  expect(screen.queryByText(mensaje)).toBeNull();
  expect(input.getAttribute("aria-invalid")).toBe("false");
  enviar();
  await screen.findByRole("heading", { name: "Postulación recibida" });
  expect(post).toHaveBeenCalledTimes(1);
});

it.each(["-1", "71", "abc", "1e309", "NaN"])("rechaza experiencia inválida %s sin contactar con la API", (valor) => {
  const post = abrir();
  completar({ experiencia: valor });
  enviar();
  const input = campo("Años de experiencia");
  expect(post).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(input.getAttribute("aria-describedby")).textContent).toBe(
    input.value === "" ? "Indica tus años de experiencia. Si no tienes, ingresa 0." : "Los años de experiencia deben estar entre 0 y 70."
  );
});

it.each([
  ["0", "no", 0, false],
  ["1", "si", 1, true],
  ["70", "no", 70, false],
  ["2.5", "si", 2.5, true],
])("conserva el payload con experiencia %s y disponibilidad %s, sin exigir opcionales", async (experiencia, disponibilidad, numero, booleano) => {
  const post = abrir();
  completar({ experiencia, disponibilidad });
  enviar();
  await screen.findByRole("heading", { name: "Postulación recibida" });
  const [ruta, datos] = post.mock.lastCall;
  expect(ruta).toBe("/postulaciones");
  expect(datos).toBeInstanceOf(FormData);
  expect(datos.get("ofertaId")).toBe(oferta._id);
  expect(datos.has("familiaDeCargo")).toBe(false);
  expect(datos.has("cargo")).toBe(false);
  expect(datos.get("cv").name).toBe("ficticio.pdf");
  expect(JSON.parse(datos.get("antecedentes"))).toEqual({ nivelEstudios: "media", experienciaAnios: numero, disponibilidad: booleano });
});

it("conserva el error específico del CV y el foco en el archivo faltante", () => {
  const post = abrir();
  completar({ cv: false });
  enviar();
  expect(post).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(campo("CV"));
  expect(campo("CV").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText("Debes adjuntar tu CV.")).toBeTruthy();
});

it("bloquea 75 antes de contactar con la API y permite corregirlo a 70", async () => {
  const post = abrir();
  completar({ experiencia: "75" });
  expect(campo("Años de experiencia").min).toBe("0");
  expect(campo("Años de experiencia").max).toBe("70");
  enviar();
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByText("Los años de experiencia deben estar entre 0 y 70.")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Postulación recibida" })).toBeNull();
  cambiar("Años de experiencia", "70");
  expect(screen.queryByText("Los años de experiencia deben estar entre 0 y 70.")).toBeNull();
  enviar();
  await screen.findByRole("heading", { name: "Postulación recibida" });
  expect(post).toHaveBeenCalledTimes(1);
  expect(JSON.parse(post.mock.lastCall[1].get("antecedentes")).experienciaAnios).toBe(70);
});

it("asocia la ayuda de la oferta al campo sin convertirlo en obligatorio", () => {
  vi.spyOn(api, "post");
  renderizar(<Postular oferta={{ ...oferta, requisitosEstructurados: { conocimientos: ["Excel"] } }} />);
  const input = screen.getByLabelText("Conocimientos técnicos (opcional)");
  expect(input.required).toBe(false);
  expect(document.getElementById(input.getAttribute("aria-describedby")).textContent).toBe("La oferta solicita: Excel");
});

it.each(["antecedentes", "excluyentes"])("mantiene los campos del grupo %s opcionales en los otros flujos", (grupo) => {
  renderizar(<CamposPreseleccion grupo={grupo} datos={{ experienciaAnios: 0 }} />);
  const input = screen.getByLabelText(grupo === "antecedentes" ? "Años de experiencia" : "Años mínimos de experiencia");
  expect(input.value).toBe("0");
  expect(input.max).toBe("70");
  expect([...document.querySelectorAll("input, select")].every((elemento) => !elemento.required)).toBe(true);
});
