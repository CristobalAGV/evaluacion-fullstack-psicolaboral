// Tutorial guiado de la zona privada: aparece la primera vez, se repite desde la barra superior
// y muestra pasos distintos según el rol.
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import AppLayout from "../layouts/AppLayout";
import { pasosTutorial, claveTutorialVisto } from "../config/tutorial";
import { iniciarSesionSimulada, limpiarSesion, USUARIOS } from "./ayudantes";

function renderizarLayout() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<h1>Inicio de prueba</h1>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const dialogo = () => screen.queryByRole("dialog");

afterEach(() => { limpiarSesion(); localStorage.clear(); });

describe("pasos por rol", () => {
  it("cada rol ve solo los pasos de sus secciones", () => {
    const titulos = (rol) => pasosTutorial(rol).map((p) => p.titulo);
    expect(titulos("analista")).toEqual(["Bienvenida", "Menú lateral", "Inicio", "Panel", "Gestionar ofertas", "Nueva solicitud", "Detalle de una solicitud", "Vuelve cuando quieras"]);
    expect(titulos("admin")).toContain("Usuarios");
    expect(titulos("evaluador")).not.toContain("Gestionar ofertas");
    expect(titulos("jefatura")).not.toContain("Nueva solicitud");
    expect(pasosTutorial("jefatura").find((p) => p.titulo === "Detalle de una solicitud").texto).toMatch(/No puedes editar/);
    expect(pasosTutorial("evaluador")[0].texto).toMatch(/informe psicolaboral/);
  });
});

describe("TutorialGuiado en el layout", () => {
  it("se abre la primera vez, avanza, retrocede y no vuelve a aparecer al finalizar", async () => {
    iniciarSesionSimulada(USUARIOS.evaluador);
    const { unmount } = renderizarLayout();
    const total = pasosTutorial("evaluador").length;
    expect(within(dialogo()).getByText(`Tutorial · paso 1 de ${total}`)).toBeTruthy();
    expect(within(dialogo()).getByRole("heading", { name: "Bienvenida" })).toBeTruthy();
    expect(within(dialogo()).queryByRole("button", { name: "Anterior" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(within(dialogo()).getByRole("heading", { name: "Menú lateral" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(within(dialogo()).getByRole("heading", { name: "Bienvenida" })).toBeTruthy();
    for (let i = 1; i < total; i++) await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(within(dialogo()).getByRole("heading", { name: "Vuelve cuando quieras" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Finalizar" }));
    expect(dialogo()).toBeNull();
    expect(localStorage.getItem(claveTutorialVisto(USUARIOS.evaluador))).toBe("1");

    unmount();
    renderizarLayout();
    expect(dialogo()).toBeNull();
  });

  it("se omite con el botón o con Escape y se repite desde la barra superior", async () => {
    iniciarSesionSimulada(USUARIOS.analista);
    renderizarLayout();
    await userEvent.click(screen.getByRole("button", { name: "Omitir tutorial" }));
    expect(dialogo()).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Tutorial" }));
    expect(within(dialogo()).getByRole("heading", { name: "Bienvenida" })).toBeTruthy();
    expect(document.activeElement).toBe(dialogo());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialogo()).toBeNull();
  });

  it("destaca el elemento visible del paso y centra los pasos sin elemento", async () => {
    iniciarSesionSimulada(USUARIOS.admin);
    localStorage.setItem(claveTutorialVisto(USUARIOS.admin), "1");
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      return this.dataset?.tutorial ? { top: 100, left: 20, right: 220, bottom: 140, width: 200, height: 40 } : original.call(this);
    };
    try {
      renderizarLayout();
      await userEvent.click(screen.getByRole("button", { name: "Tutorial" }));
      expect(document.querySelector(".tutorial-fondo")).toBeTruthy();
      expect(dialogo().style.transform).toBe("translate(-50%, -50%)");
      await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
      expect(within(dialogo()).getByRole("heading", { name: "Usuarios" })).toBeTruthy();
      const foco = document.querySelector(".tutorial-foco");
      expect(foco.style.top).toBe("96px");
      expect(foco.style.width).toBe("208px");
      expect(dialogo().style.left).toBe("236px");
      // Pantalla angosta: la tarjeta va debajo del elemento.
      window.innerWidth = 400;
      fireEvent(window, new Event("resize"));
      expect(dialogo().style.top).toBe("156px");
    } finally {
      Element.prototype.getBoundingClientRect = original;
      window.innerWidth = 1024;
    }
  });
});
