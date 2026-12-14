// Acceso corporativo con Microsoft Entra ID simulado: botón, proveedor simulado y callback PKCE.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import api from "../services/api";
import Login from "../pages/Login";
import EntraSimulado from "../pages/EntraSimulado";
import EntraCallback from "../pages/EntraCallback";
import { desafioDe, iniciarPkce, consumirPkce } from "../utils/pkce";
import { renderizar, errorAxios, limpiarSesion } from "./ayudantes";

const sesion = { token: "jwt-entra", usuario: { id: "u1", nombre: "Eva Evaluadora", correo: "eva@ejemplo.cl", rol: "evaluador", metodo: "entra_simulado" } };

afterEach(() => { sessionStorage.clear(); limpiarSesion(); });

describe("PKCE", () => {
  it("calcula el desafío S256 del RFC 7636 y consume el verificador una sola vez", async () => {
    expect(await desafioDe("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    const { codeChallenge, state } = await iniciarPkce();
    expect(codeChallenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(consumirPkce("otro-state")).toBeNull();
    const nuevo = await iniciarPkce();
    const verificador = consumirPkce(nuevo.state);
    expect(await desafioDe(verificador)).toBe(nuevo.codeChallenge);
    expect(consumirPkce(nuevo.state)).toBeNull();
    expect(state).not.toBe(nuevo.state);
  });
});

describe("Login con Entra ID simulado", () => {
  it("no muestra el botón si el servidor no lo habilita", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { modo: null } });
    renderizar(<Login />, { ruta: "/login" });
    await waitFor(() => expect(get).toHaveBeenCalledWith("/auth/entra"));
    expect(screen.queryByRole("button", { name: /Entra ID/ })).toBeNull();
  });

  it("inicia el flujo con PKCE y lleva al proveedor simulado", async () => {
    vi.spyOn(api, "get").mockImplementation(async (ruta) => ({ data: ruta === "/auth/entra" ? { modo: "simulado" } : { dominio: null } }));
    renderizar(<Login />, { ruta: "/login", rutasExtra: [{ path: "/entra/simulado", texto: "Proveedor simulado" }] });
    await userEvent.click(await screen.findByRole("button", { name: "Ingresar con Microsoft Entra ID" }));
    expect(await screen.findByText("Proveedor simulado")).toBeTruthy();
    expect(JSON.parse(sessionStorage.getItem("entra-pkce")).verificador).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe("Proveedor simulado", () => {
  it("rechaza una solicitud sin PKCE", () => {
    renderizar(<EntraSimulado />, { ruta: "/entra/simulado?state=abc" });
    expect(screen.getByRole("alert").textContent).toMatch(/Solicitud de inicio de sesión inválida/);
    expect(screen.getByRole("note").textContent).toMatch(/No es una página de Microsoft/);
  });

  it("autentica, muestra errores y redirige al callback con el código", async () => {
    const post = vi.spyOn(api, "post").mockRejectedValueOnce(errorAxios(401, "Credenciales inválidas"))
      .mockResolvedValueOnce({ data: { code: "codigo-1", state: "st" } });
    renderizar(<EntraSimulado />, {
      ruta: "/entra/simulado?code_challenge=desafio&code_challenge_method=S256&state=st",
      rutasExtra: [{ path: "/auth/entra/callback", texto: "Callback" }],
    });
    await userEvent.type(screen.getByLabelText("Correo corporativo"), "eva@ejemplo.cl");
    await userEvent.type(screen.getByLabelText("Contraseña"), "clave");
    await userEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Credenciales inválidas");
    await userEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(await screen.findByText("Callback")).toBeTruthy();
    expect(post).toHaveBeenLastCalledWith("/auth/entra/simulado/autorizar",
      { correo: "eva@ejemplo.cl", password: "clave", codeChallenge: "desafio", codeChallengeMethod: "S256", state: "st" });
  });
});

describe("Callback", () => {
  it("rechaza un state que no corresponde", async () => {
    await iniciarPkce();
    const post = vi.spyOn(api, "post");
    renderizar(<EntraCallback />, { ruta: "/auth/entra/callback?code=c&state=falso" });
    expect((await screen.findByRole("alert")).textContent).toMatch(/no corresponde/);
    expect(post).not.toHaveBeenCalled();
  });

  it("canjea el código con el verificador y abre la sesión", async () => {
    const { state } = await iniciarPkce();
    const { verificador } = JSON.parse(sessionStorage.getItem("entra-pkce"));
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: sesion });
    renderizar(<EntraCallback />, { ruta: `/auth/entra/callback?code=c1&state=${state}`, rutasExtra: [{ path: "/", texto: "Inicio" }] });
    expect(await screen.findByText("Inicio")).toBeTruthy();
    expect(post).toHaveBeenCalledWith("/auth/entra/token", { code: "c1", codeVerifier: verificador });
    expect(localStorage.getItem("token")).toBe("jwt-entra");
    expect(JSON.parse(localStorage.getItem("usuario")).metodo).toBe("entra_simulado");
    expect(sessionStorage.getItem("entra-pkce")).toBeNull();
  });

  it("muestra el error del servidor al canjear", async () => {
    const { state } = await iniciarPkce();
    vi.spyOn(api, "post").mockRejectedValue(errorAxios(401, "El código de autorización ya fue usado. Vuelve a iniciar sesión."));
    renderizar(<EntraCallback />, { ruta: `/auth/entra/callback?code=c1&state=${state}` });
    expect((await screen.findByRole("alert")).textContent).toMatch(/ya fue usado/);
    expect(localStorage.getItem("token")).toBeNull();
  });
});
