// Registro y Dashboard. El backend se reemplaza con spies sobre la instancia de axios.
import { screen, fireEvent, within, waitFor } from "@testing-library/react";
import api from "../services/api";
import Registro from "../pages/Registro";
import Dashboard from "../pages/Dashboard";
import { renderizar, limpiarSesion, iniciarSesionSimulada, errorAxios, USUARIOS } from "./ayudantes";

describe("Registro", () => {
  beforeEach(() => limpiarSesion());
  afterEach(() => limpiarSesion());

  function abrirRegistro() {
    renderizar(<Registro />, {
      ruta: "/registro",
      rutaDelElemento: "/registro",
      rutasExtra: [{ path: "/", texto: "Pantalla de inicio" }],
    });
  }

  function completar({ nombre = "Eva Nueva", correo = "eva@ejemplo.cl", password = "secreto123", rol } = {}) {
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: nombre } });
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: correo } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: password } });
    if (rol) fireEvent.change(screen.getByLabelText("Rol"), { target: { value: rol } });
  }

  it("muestra el formulario con analista como rol por defecto", () => {
    abrirRegistro();

    expect(screen.getByRole("heading", { name: "Crear usuario" })).toBeTruthy();
    expect(screen.getByLabelText("Rol").value).toBe("analista");
    expect(screen.queryByRole("link", { name: "Iniciar sesión" })).toBeNull();
  });

  it("el selector de rol NO ofrece admin", () => {
    abrirRegistro();

    const opciones = within(screen.getByLabelText("Rol")).getAllByRole("option").map((o) => o.value);

    expect(opciones).toEqual(["analista", "evaluador", "jefatura"]);
  });

  it("declara la contraseña como obligatoria y de al menos 6 caracteres", () => {
    // El navegador solo aplica minlength a lo que la persona escribe con el teclado; si el valor
    // se asigna desde un script nunca marca "tooShort". Por eso aquí se verifica la regla
    // declarada en el campo (el backend además rechaza contraseñas de menos de 6 caracteres).
    abrirRegistro();

    const password = screen.getByLabelText("Contraseña");

    expect(password.type).toBe("password");
    expect(password.required).toBe(true);
    expect(password.minLength).toBe(6);
  });

  it("no envía si faltan campos obligatorios", () => {
    const post = vi.spyOn(api, "post").mockImplementation(() => undefined);
    abrirRegistro();

    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(screen.getByLabelText("Nombre").validity.valueMissing).toBe(true);
    expect(post).not.toHaveBeenCalled();
  });

  it("no envía con el correo mal escrito", () => {
    const post = vi.spyOn(api, "post").mockImplementation(() => undefined);
    abrirRegistro();
    completar({ correo: "esto-no-es-un-correo" });

    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(screen.getByLabelText("Correo").validity.typeMismatch).toBe(true);
    expect(post).not.toHaveBeenCalled();
  });

  it("crea el usuario y conserva la sesión del admin", async () => {
    // Arrange
    const post = vi.spyOn(api, "post").mockResolvedValue({
      data: { token: "jwt-nuevo", usuario: { ...USUARIOS.evaluador, nombre: "Eva Nueva" } },
    });
    iniciarSesionSimulada(USUARIOS.admin);
    abrirRegistro();
    completar({ rol: "evaluador" });

    // Act
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    // Assert
    expect(await screen.findByText("Usuario creado correctamente")).toBeTruthy();
    expect(post).toHaveBeenCalledExactlyOnceWith("/auth/registro", {
      nombre: "Eva Nueva",
      correo: "eva@ejemplo.cl",
      password: "secreto123",
      rol: "evaluador",
    });
    expect(localStorage.getItem("token")).toBe("token-de-prueba");
    expect(JSON.parse(localStorage.getItem("usuario"))).toEqual(USUARIOS.admin);
  });

  it("muestra el error del servidor (correo ya registrado) y no inicia sesión", async () => {
    vi.spyOn(api, "post").mockRejectedValue(errorAxios(409, "Ya existe un usuario con ese correo"));
    abrirRegistro();
    completar();

    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(await screen.findByText("Ya existe un usuario con ese correo")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("si el servidor no envía mensaje, muestra uno genérico", async () => {
    vi.spyOn(api, "post").mockRejectedValue(new Error("Network Error"));
    abrirRegistro();
    completar();

    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(await screen.findByText("Error al registrar usuario")).toBeTruthy();
  });
});

describe("Dashboard", () => {
  it("muestra las cuatro tarjetas con los totales del backend", async () => {
    // Arrange
    const get = vi.spyOn(api, "get").mockResolvedValue({
      data: { totalCandidatos: 12, solicitudesPendientes: 5, solicitudesEnProceso: 4, solicitudesFinalizadas: 3 },
    });

    // Act
    renderizar(<Dashboard />);

    // Assert
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(get).toHaveBeenCalledExactlyOnceWith("/dashboard");
    const valorDe = (titulo) => screen.getByText(titulo).nextElementSibling.textContent;
    expect(valorDe("Total candidatos")).toBe("12");
    expect(valorDe("Solicitudes pendientes")).toBe("5");
    expect(valorDe("Solicitudes en proceso")).toBe("4");
    expect(valorDe("Solicitudes finalizadas")).toBe("3");
  });

  it("muestra ceros cuando todavía no hay datos", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      data: { totalCandidatos: 0, solicitudesPendientes: 0, solicitudesEnProceso: 0, solicitudesFinalizadas: 0 },
    });

    renderizar(<Dashboard />);

    await screen.findByRole("heading", { name: "Dashboard" });
    expect(screen.getAllByText("0").length).toBe(4);
  });

  it('muestra "Cargando..." mientras espera la respuesta', () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));

    renderizar(<Dashboard />);

    expect(screen.getByText("Cargando dashboard...")).toBeTruthy();
  });

  it("muestra el error y ninguna tarjeta si el backend falla", async () => {
    vi.spyOn(api, "get").mockRejectedValue(errorAxios(500, "Error al calcular el dashboard"));

    renderizar(<Dashboard />);

    expect(await screen.findByText("Error al calcular el dashboard")).toBeTruthy();
    expect(screen.queryByText("Total candidatos")).toBeNull();
  });

  it("si el error no trae mensaje, muestra uno genérico", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));

    renderizar(<Dashboard />);

    expect(await screen.findByText("Error al cargar el dashboard")).toBeTruthy();
  });

  it("cada cantidad aparece junto a su título, con datos distintos entre sí", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      data: { totalCandidatos: 1234, solicitudesPendientes: 7, solicitudesEnProceso: 21, solicitudesFinalizadas: 100 },
    });

    renderizar(<Dashboard />);

    await screen.findByRole("heading", { name: "Dashboard" });
    const valorDe = (titulo) => screen.getByText(titulo).nextElementSibling.textContent;
    expect(valorDe("Total candidatos")).toBe("1234");
    expect(valorDe("Solicitudes pendientes")).toBe("7");
    expect(valorDe("Solicitudes en proceso")).toBe("21");
    expect(valorDe("Solicitudes finalizadas")).toBe("100");
  });

  it("el estado de carga se anuncia como estado y muestra el indicador de carga", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));

    renderizar(<Dashboard />);

    const estado = screen.getByRole("status");
    expect(within(estado).getByText("Cargando dashboard...")).toBeTruthy();
    expect(estado.querySelector(".spinner-border")).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
  });

  it("el error se muestra como alerta, con el título de la página", async () => {
    vi.spyOn(api, "get").mockRejectedValue(errorAxios(500, "Error al calcular el dashboard"));

    renderizar(<Dashboard />);

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toBe("Error al calcular el dashboard");
    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeTruthy();
  });

  it("usa una grilla responsiva: una tarjeta por columna (1 en móvil, 2 en tablet, 4 en escritorio)", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      data: { totalCandidatos: 1, solicitudesPendientes: 2, solicitudesEnProceso: 3, solicitudesFinalizadas: 4 },
    });

    renderizar(<Dashboard />);

    await screen.findByRole("heading", { name: "Dashboard" });
    const columnas = [...document.querySelectorAll(".row > div")];
    expect(columnas.length).toBe(4);
    for (const columna of columnas) {
      expect([...columna.classList]).toEqual(["col-12", "col-md-6", "col-xl-3"]);
      expect(columna.querySelectorAll(".card").length).toBe(1);
    }
  });
});

describe("Dashboard de gestión (jefatura)", () => {
  afterEach(() => limpiarSesion());

  const GESTION = {
    totalCandidatos: 9, solicitudesPendientes: 3, solicitudesEnProceso: 4, solicitudesFinalizadas: 2,
    postulaciones: 6, entrevistasAgendadas: 2, solicitudesAtrasadas: 1, plazoDias: 15,
    porEvaluador: [
      { evaluadorId: "u-eva", nombre: "Eva Evaluadora", pendientes: 1, enProceso: 3, finalizadas: 2, atrasadas: 1, entrevistasAgendadas: 2, cargaActiva: 4 },
      { evaluadorId: null, nombre: "Sin evaluador asignado", pendientes: 2, enProceso: 0, finalizadas: 0, atrasadas: 0, entrevistasAgendadas: 0, cargaActiva: 2 },
    ],
    casosAtrasados: [{ _id: "s9", candidato: "Rosa Atrasada", cargo: "Operaria", estado: "En proceso", evaluador: "Eva Evaluadora", diasAbierta: 21 }],
  };

  function simularDashboard(respuesta = GESTION) {
    return vi.spyOn(api, "get").mockImplementation((ruta) => Promise.resolve({
      data: ruta === "/usuarios" ? [{ _id: "u-eva", nombre: "Eva Evaluadora" }] : respuesta,
    }));
  }

  it("jefatura ve indicadores de gestión, carga por evaluador y casos atrasados en modo consulta", async () => {
    iniciarSesionSimulada(USUARIOS.jefatura);
    const get = simularDashboard();
    renderizar(<Dashboard />);

    await screen.findByRole("heading", { name: "Carga de trabajo por evaluador" });
    expect(get).toHaveBeenCalledWith("/usuarios", { params: { rol: "evaluador" } });
    expect(screen.getByRole("note").textContent).toContain("solo consulta");
    const tarjetas = within(document.querySelectorAll(".metric-grid")[1]);
    const valorDe = (titulo) => tarjetas.getByText(titulo).nextElementSibling.textContent;
    expect(valorDe("Postulaciones del portal")).toBe("6");
    expect(valorDe("Entrevistas agendadas")).toBe("2");
    expect(valorDe("Casos atrasados")).toBe("1");

    const filas = within(screen.getAllByRole("table")[0]).getAllByRole("row");
    expect(filas.map((fila) => fila.textContent)).toEqual([
      "EvaluadorPendientesEn procesoFinalizadasEntrevistas agendadasAtrasadasCarga activa",
      "Eva Evaluadora132214",
      "Sin evaluador asignado200002",
    ]);
    // Tabla (escritorio) y lista (celular) enlazan al mismo detalle; CSS muestra solo una.
    const enlaces = screen.getAllByRole("link", { name: "Rosa Atrasada" });
    expect(enlaces.map((enlace) => enlace.getAttribute("href"))).toEqual(["/solicitudes/s9", "/solicitudes/s9"]);
    expect(screen.getByText(/más de 15 días/)).toBeTruthy();
    // Sin accesos de gestión para jefatura.
    expect(screen.queryByRole("link", { name: /Registrar solicitud/ })).toBeNull();
  });

  it("aplica y limpia los filtros por evaluador y período", async () => {
    iniciarSesionSimulada(USUARIOS.jefatura);
    const get = simularDashboard();
    renderizar(<Dashboard />);
    await screen.findByRole("option", { name: "Eva Evaluadora" });

    fireEvent.change(screen.getByLabelText("Evaluador"), { target: { value: "u-eva" } });
    fireEvent.change(screen.getByLabelText("Registradas desde"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    await screen.findByRole("button", { name: "Aplicar" });
    expect(get).toHaveBeenCalledWith("/dashboard", { params: { evaluador: "u-eva", desde: "2026-11-01" } });

    fireEvent.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByLabelText("Evaluador").value).toBe("");
    // waitFor de Testing Library (no el de Vitest) envuelve la recarga en act().
    await waitFor(() => expect(get.mock.calls.filter(([ruta, opciones]) => ruta === "/dashboard" && !opciones).length).toBe(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar" }).disabled).toBe(false));
  });

  it("no consulta si «Desde» es posterior a «Hasta» y lo explica junto al campo", async () => {
    iniciarSesionSimulada(USUARIOS.jefatura);
    const get = simularDashboard();
    renderizar(<Dashboard />);
    await screen.findByRole("heading", { name: "Casos atrasados" });
    const llamadas = get.mock.calls.length;

    fireEvent.change(screen.getByLabelText("Registradas desde"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

    expect(screen.getByText("La fecha «Desde» no puede ser posterior a «Hasta».")).toBeTruthy();
    expect(get.mock.calls.length).toBe(llamadas);
  });

  it("el evaluador ve su propia carga sin el filtro por evaluador", async () => {
    iniciarSesionSimulada(USUARIOS.evaluador);
    const get = simularDashboard({ ...GESTION, porEvaluador: [GESTION.porEvaluador[0]], casosAtrasados: [] });
    renderizar(<Dashboard />);
    await screen.findByRole("heading", { name: "Tu carga de trabajo" });
    expect(screen.getByRole("heading", { name: "Tus casos atrasados" })).toBeTruthy();
    expect(screen.getByText("Seguimiento de las solicitudes de evaluación asignadas a ti.")).toBeTruthy();
    expect(screen.getByText("Tus candidatos").nextElementSibling.textContent).toBe("9");
    expect(screen.getByText("Tus solicitudes pendientes")).toBeTruthy();
    expect(screen.queryByText("Total candidatos")).toBeNull();
    expect(screen.queryByLabelText("Evaluador")).toBeNull();
    expect(get).not.toHaveBeenCalledWith("/usuarios", expect.anything());
    expect(screen.getByText("No hay casos atrasados con los filtros actuales.")).toBeTruthy();
    expect(screen.queryByRole("note")).toBeNull();
  });
});
