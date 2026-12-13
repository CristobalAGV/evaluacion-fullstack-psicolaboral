import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App";
import { AuthProvider } from "../context/AuthContext";
import api from "../services/api";
import { iniciarSesionSimulada, limpiarSesion, USUARIOS } from "./ayudantes";

const familia = { _id: "f1", nombre: "Ventas" };
const oferta = { _id: "o1", cargo: "Oferta ficticia", descripcion: "Datos de demostración", funciones: "Atender", requisitos: "Comunicar", beneficios: "Formación", sueldo: "Referencial", ubicacion: "Puerto Montt", modalidad: "presencial", cupos: 1, estado: "borrador", familiaDeCargo: familia };
const solicitud = { _id: "s1", estado: "Pendiente", candidato: { nombre: "Persona ficticia", correo: "persona@example.invalid", origen: "postulacion_publica" }, cargo: "Ejecutivo de Ventas", familiaDeCargo: familia, profesionalResponsable: { _id: USUARIOS.evaluador.id, nombre: USUARIOS.evaluador.nombre } };

beforeEach(() => {
  limpiarSesion();
  vi.spyOn(window, "confirm").mockReturnValue(false);
  vi.spyOn(api, "get").mockImplementation(async (ruta) => {
    const respuestas = {
      "/dashboard": { totalCandidatos: 1, solicitudesPendientes: 1, solicitudesEnProceso: 0, solicitudesFinalizadas: 0 },
      "/solicitudes": [solicitud], "/solicitudes/s1": solicitud,
      "/solicitudes/s1/evaluaciones": [], "/solicitudes/s1/carpeta": { documentos: {} },
      "/solicitudes/s1/informe": null, "/solicitudes/s1/informe/evaluacion": null,
      "/familias": [familia], "/usuarios": [{ ...USUARIOS.evaluador, _id: USUARIOS.evaluador.id }], "/usuarios/gestion": [],
      "/ofertas": [oferta], "/ofertas/o1": oferta,
      "/ofertas/publicas": [oferta], "/ofertas/publicas/o1": oferta,
      "/postulaciones/familias": [familia],
    };
    if (!(ruta in respuestas)) throw new Error(`Ruta no simulada: ${ruta}`);
    return { data: respuestas[ruta] };
  });
});
afterEach(() => { cleanup(); limpiarSesion(); });

function abrir(ruta, rol = "analista") {
  if (rol) iniciarSesionSimulada(USUARIOS[rol]);
  render(<MemoryRouter initialEntries={[ruta]}><AuthProvider><App /></AuthProvider></MemoryRouter>);
}

it("navega desde el dashboard a solicitudes y regresa sin usar historial", async () => {
  abrir("/");
  await screen.findByRole("heading", { name: "Dashboard" });
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Panel de solicitudes" }));
  await screen.findByRole("heading", { name: "Panel de solicitudes" });
  fireEvent.click(screen.getByRole("link", { name: "Volver al dashboard" }));
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
});

it.each([
  ["/panel", "Solicitudes", "Volver al dashboard", "/", "Dashboard"],
  ["/solicitudes/nueva", "Nueva solicitud", "Volver a solicitudes", "/panel", "Panel de solicitudes"],
  ["/solicitudes/s1", "Detalle de solicitud", "Volver al panel", "/panel", "Panel de solicitudes"],
  ["/gestion/ofertas", "Gestión de ofertas", "Volver al dashboard", "/", "Dashboard"],
  ["/gestion/ofertas/nueva", "Nueva oferta", "Volver a gestión de ofertas", "/gestion/ofertas", "Gestión de ofertas"],
  ["/gestion/ofertas/o1", "Editar oferta", "Volver a gestión de ofertas", "/gestion/ofertas", "Gestión de ofertas"],
  ["/usuarios", "Usuarios", "Volver al dashboard", "/", "Dashboard"],
  ["/registro", "Crear usuario", "Volver a usuarios", "/usuarios", "Usuarios"],
])("al abrir %s directamente presenta migas funcionales y un solo regreso", async (ruta, actual, regreso, destino, titulo) => {
  abrir(ruta, "admin");
  const enlace = await screen.findByRole("link", { name: regreso });
  const migas = screen.getByRole("navigation", { name: "Ruta de navegación" });
  expect(migas.querySelector('[aria-current="page"]').textContent).toBe(actual);
  expect(migas.querySelector('[aria-current="page"]').tagName).toBe("SPAN");
  expect(within(migas).getByRole("link", { name: "Dashboard" }).getAttribute("href")).toBe("/");
  expect(screen.getAllByRole("link", { name: regreso }).length).toBe(1);
  expect(enlace.getAttribute("href")).toBe(destino);
  fireEvent.click(enlace);
  expect(await screen.findByRole("heading", { name: titulo })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
});

it.each(["/solicitudes/nueva", "/gestion/ofertas", "/gestion/ofertas/nueva", "/registro", "/usuarios"])("un evaluador no accede ni recibe enlaces a %s", async (ruta) => {
  abrir(ruta, "evaluador");
  await screen.findByRole("heading", { name: "Dashboard" });
  const main = screen.getByRole("main");
  expect(within(main).queryByRole("link", { name: /gestión de ofertas/i })).toBeNull();
  expect(within(main).queryByRole("link", { name: /Registrar solicitud/ })).toBeNull();
});

it("un evaluador puede volver del expediente al panel sin enlaces administrativos", async () => {
  abrir("/solicitudes/s1", "evaluador");
  await screen.findByRole("heading", { name: "Persona ficticia" });
  const migas = screen.getByRole("navigation", { name: "Ruta de navegación" });
  expect(within(migas).getAllByRole("link").map(a => a.getAttribute("href"))).toEqual(["/", "/panel"]);
  fireEvent.click(screen.getByRole("link", { name: /Volver al panel/ }));
  expect(await screen.findByRole("heading", { name: "Panel de solicitudes" })).toBeTruthy();
});

it.each([
  ["/ofertas/o1", "Volver a las ofertas", "/ofertas", "Oportunidades laborales"],
  ["/ofertas/o1/postular", "Volver al detalle de la oferta", "/ofertas/o1", oferta.cargo],
  ["/postular", "Volver a ofertas", "/ofertas", "Oportunidades laborales"],
])("el regreso público de %s mantiene el contexto de la oferta", async (ruta, regreso, destino, titulo) => {
  abrir(ruta, null);
  const enlace = await screen.findByRole("link", { name: regreso });
  expect(enlace.getAttribute("href")).toBe(destino);
  expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
  expect(screen.getAllByRole("link", { name: regreso }).length).toBe(1);
  fireEvent.click(enlace);
  expect(await screen.findByRole("heading", { name: titulo })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
});

it("cancelar el regreso de nueva solicitud conserva los datos; confirmar permite salir", async () => {
  const post = vi.spyOn(api, "post");
  abrir("/solicitudes/nueva");
  const nombre = await screen.findByLabelText("Nombre del candidato");
  fireEvent.change(nombre, { target: { value: "Persona ficticia" } });
  fireEvent.click(screen.getByRole("link", { name: "Volver a solicitudes" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(nombre.value).toBe("Persona ficticia");
  expect(screen.getByRole("heading", { name: "Nueva solicitud" })).toBeTruthy();
  vi.mocked(window.confirm).mockReturnValue(true);
  fireEvent.click(screen.getByRole("link", { name: "Volver a solicitudes" }));
  expect(await screen.findByRole("heading", { name: "Panel de solicitudes" })).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
});

it("volver a los valores iniciales no bloquea un formulario de solicitud vacío", async () => {
  abrir("/solicitudes/nueva");
  const nombre = await screen.findByLabelText("Nombre del candidato");
  fireEvent.change(nombre, { target: { value: "Borrador" } });
  fireEvent.change(nombre, { target: { value: "" } });
  fireEvent.click(screen.getByRole("link", { name: "Volver a solicitudes" }));
  expect(await screen.findByRole("heading", { name: "Panel de solicitudes" })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
});

it("las migas también protegen los cambios de nueva solicitud", async () => {
  abrir("/solicitudes/nueva");
  fireEvent.change(await screen.findByLabelText("Nombre del candidato"), { target: { value: "Borrador" } });
  fireEvent.click(within(screen.getByRole("navigation", { name: "Ruta de navegación" })).getByRole("link", { name: "Dashboard" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("heading", { name: "Nueva solicitud" })).toBeTruthy();
});

it("al elegir un ejemplo de oferta protege los datos y al vaciarlo deja regresar", async () => {
  abrir("/gestion/ofertas/nueva");
  const plantilla = await screen.findByLabelText("Cargar ejemplo ficticio");
  await screen.findByLabelText("Cargo", { exact: true });
  fireEvent.change(plantilla, { target: { value: "Analista de Operaciones" } });
  fireEvent.click(screen.getByRole("link", { name: "Volver a gestión de ofertas" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Cargo", { exact: true }).value).toBe("Analista de Operaciones");
  fireEvent.change(plantilla, { target: { value: "" } });
  vi.mocked(window.confirm).mockClear();
  fireEvent.click(screen.getByRole("link", { name: "Volver a gestión de ofertas" }));
  expect(await screen.findByRole("heading", { name: "Gestión de ofertas" })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
});

it("no pierde cambios de una oferta editada al cancelar su regreso", async () => {
  abrir("/gestion/ofertas/o1");
  fireEvent.change(await screen.findByLabelText("Cupos"), { target: { value: "4" } });
  fireEvent.click(screen.getByRole("link", { name: "Volver a gestión de ofertas" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Cupos").value).toBe("4");
});

it("el formulario público conserva su borrador al cancelar el regreso", async () => {
  abrir("/ofertas/o1/postular", null);
  const nombre = await screen.findByLabelText("Nombre completo *");
  fireEvent.change(nombre, { target: { value: "Persona ficticia" } });
  fireEvent.click(screen.getByRole("link", { name: "Volver al detalle de la oferta" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(nombre.value).toBe("Persona ficticia");
  expect(screen.getByLabelText("Años de experiencia *").max).toBe("70");
});

it("un fallo al guardar no descarta los cambios ni permite perderlos al regresar", async () => {
  vi.spyOn(api, "post").mockRejectedValue({ response: { data: { mensaje: "Error simulado" } } });
  abrir("/solicitudes/nueva");
  fireEvent.change(await screen.findByLabelText("Nombre del candidato"), { target: { value: "Persona ficticia" } });
  fireEvent.change(screen.getByLabelText("Correo del candidato"), { target: { value: "persona@example.invalid" } });
  fireEvent.change(screen.getByLabelText("Teléfono del candidato"), { target: { value: "+56 9 0000 0000" } });
  fireEvent.change(screen.getByLabelText("Cargo"), { target: { value: "Ejecutivo de Ventas" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear solicitud" }));
  await screen.findByText("Error simulado");
  fireEvent.click(screen.getByRole("link", { name: "Volver a solicitudes" }));
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Nombre del candidato").value).toBe("Persona ficticia");
});

it("al guardar un usuario permite volver sin advertir por cambios ya registrados", async () => {
  vi.spyOn(api, "post").mockResolvedValue({ data: { usuario: { nombre: "Cuenta ficticia" } } });
  abrir("/registro", "admin");
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Cuenta ficticia" } });
  fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "cuenta@example.invalid" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "solo-prueba-local" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));
  await screen.findByText("Usuario creado correctamente");
  fireEvent.click(screen.getByRole("link", { name: "Volver a usuarios" }));
  expect(await screen.findByRole("heading", { name: "Usuarios" })).toBeTruthy();
  expect(window.confirm).not.toHaveBeenCalled();
});
