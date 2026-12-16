// Agenda en modo Google: evento real con Meet, invitados autorizados, errores y reintento.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import api from "../services/api";
import AgendaEntrevista from "../components/AgendaEntrevista";

const FECHA = "2031-03-10T13:00:00.000Z";

function agendaGoogle(evento = {}) {
  return {
    modo: "google", fechaEvaluacion: FECHA, duracion: 45, timeZone: "America/Santiago", estadoEntrevista: "programada",
    notificacion: null,
    evento: {
      estado: "sincronizado", inicio: FECHA, meetUrl: "https://meet.google.com/abc-defg-hij",
      htmlLink: "https://calendar.google.com/event?eid=xyz",
      invitados: [{ rol: "candidato", email: "candidata@example.invalid" }, { rol: "evaluador", email: "eva@example.invalid" }],
      ...evento,
    },
  };
}

function abrir(agenda, { puedeGestionar = true, onActualizar = vi.fn() } = {}) {
  render(<AgendaEntrevista id="s1" cargo="Jefe/a de Turno" usuario="Ana Analista" evaluador="Eva Evaluadora"
    agenda={agenda} puedeGestionar={puedeGestionar} onActualizar={onActualizar} />);
  return onActualizar;
}

describe("AgendaEntrevista con Google Calendar", () => {
  it("muestra el enlace de Meet, el evento en Google y a quién invitó Google", () => {
    abrir(agendaGoogle());
    expect(screen.getByText("Evento en Google Calendar")).toBeTruthy();
    const meet = screen.getByRole("link", { name: "Unirse a Google Meet" });
    expect(meet.getAttribute("href")).toBe("https://meet.google.com/abc-defg-hij");
    expect(meet.getAttribute("target")).toBe("_blank");
    expect(meet.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByRole("link", { name: "Ver en Google Calendar" }).getAttribute("href")).toBe("https://calendar.google.com/event?eid=xyz");
    expect(screen.getByText(/Invitaciones enviadas por Google/).textContent)
      .toBe("Invitaciones enviadas por Google · Candidato (candidata@example.invalid) · Evaluador (eva@example.invalid)");
    // Sincronizado: no hay botón para volver a crear el evento.
    expect(screen.queryByRole("button", { name: /Crear evento|Actualizar evento|Reintentar/ })).toBeNull();
  });

  it("informa los invitados omitidos por no estar autorizados", () => {
    abrir(agendaGoogle({ invitados: [{ rol: "evaluador", email: "eva@example.invalid" }], invitadosOmitidos: ["candidato"] }));
    expect(screen.getByText("Sin invitación (correo no autorizado para pruebas) · Candidato")).toBeTruthy();
  });

  it("si Google falló, explica el error y permite reintentar la sincronización", async () => {
    const usuario = userEvent.setup();
    const actualizada = agendaGoogle();
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: actualizada });
    const onActualizar = abrir(agendaGoogle({ estado: "error", ultimoError: "LIMITE_PROVEEDOR", meetUrl: undefined, htmlLink: undefined }));

    expect(screen.getByText("Error de Google Calendar")).toBeTruthy();
    expect(screen.getByText(/Google limitó las solicitudes/).textContent).toContain("(LIMITE_PROVEEDOR)");
    expect(screen.queryByRole("link", { name: "Unirse a Google Meet" })).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Reintentar sincronización" }));
    expect(post).toHaveBeenCalledExactlyOnceWith("/solicitudes/s1/calendario/simular");
    expect(onActualizar).toHaveBeenCalledWith(actualizada);
  });

  it("sin permisos de gestión no ofrece reintentar", () => {
    abrir(agendaGoogle({ estado: "error", ultimoError: "CONFIGURACION_INCOMPLETA" }), { puedeGestionar: false });
    expect(screen.getByText(/Faltan las credenciales de Google Calendar/).textContent).not.toContain("Reintentar");
    expect(screen.queryByRole("button", { name: "Reintentar sincronización" })).toBeNull();
  });

  it("la revisión anuncia un evento real con Meet y la cancelación avisa que Google notificará", async () => {
    const usuario = userEvent.setup();
    abrir(agendaGoogle());
    await usuario.click(screen.getByRole("button", { name: "Cancelar programación" }));
    expect(screen.getByText("Google Calendar · Evento real con Google Meet e invitaciones")).toBeTruthy();
    expect(screen.getByText(/se eliminará el evento de Google Calendar; Google avisará a los invitados/)).toBeTruthy();
    expect(screen.getByText(/Se enviará un correo al evaluador cuando corresponda/)).toBeTruthy();
    expect(screen.queryByText(/notificación simulada/)).toBeNull();
  });

  it("en simulación mantiene los textos de simulación", async () => {
    const usuario = userEvent.setup();
    abrir({ ...agendaGoogle({ estado: "simulado", meetUrl: undefined }), modo: "simulation" });
    expect(screen.getByText("Evento simulado")).toBeTruthy();
    await usuario.click(screen.getByRole("button", { name: "Cancelar programación" }));
    expect(screen.getByText("Google Calendar · Simulación")).toBeTruthy();
    expect(screen.getByText(/Se registrará una notificación simulada para el evaluador/)).toBeTruthy();
  });
});
