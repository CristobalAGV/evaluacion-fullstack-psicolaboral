// Transcripción o anotaciones de la entrevista en el expediente privado.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import api from "../services/api";
import TranscripcionEntrevista from "../components/TranscripcionEntrevista";
import { renderizar, errorAxios } from "./ayudantes";

const archivoTxt = (nombre = "Transcripcion.txt", tamano = 20) => new File(["x".repeat(tamano)], nombre, { type: "text/plain" });
const guardada = { _id: "a1", nombreOriginal: "Transcripcion.txt" };
const autorizacion = { medio: "verbal_grabada", fecha: "2026-12-13T15:30:00Z", usuario: { _id: "u1", nombre: "Eva Evaluadora" } };

function montar(props = {}) {
  const onCambio = vi.fn();
  renderizar(<TranscripcionEntrevista solicitudId="s1" archivo={null} autorizacion={null} onCambio={onCambio} {...props} />);
  return onCambio;
}

const selector = () => screen.getByLabelText(/Haz clic para (seleccionar la transcripción|cambiar el archivo)/);
const elegir = (archivo) => userEvent.upload(selector(), archivo);

describe("TranscripcionEntrevista", () => {
  it("sin autorización declarada no permite guardar", async () => {
    const put = vi.spyOn(api, "put");
    montar();
    const guardar = screen.getByRole("button", { name: "Guardar transcripción" });
    expect(screen.getByText("No disponible")).toBeTruthy();
    expect(guardar.disabled).toBe(true);
    await elegir(archivoTxt());
    expect(guardar.disabled).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText("¿Cómo autorizó el candidato el registro?"), "escrita");
    expect(guardar.disabled).toBe(true);
    await userEvent.click(screen.getByLabelText(/Confirmo que el candidato autorizó/));
    expect(guardar.disabled).toBe(false);
    await userEvent.click(screen.getByLabelText(/Confirmo que el candidato autorizó/));
    expect(guardar.disabled).toBe(true);
    expect(put).not.toHaveBeenCalled();
  });

  it("rechaza formatos y tamaños no permitidos antes de enviar", async () => {
    montar();
    await userEvent.upload(selector(), new File(["a"], "audio.mp3", { type: "audio/mpeg" }), { applyAccept: false });
    expect(screen.getByRole("alert").textContent).toMatch(/TXT, PDF o Word/);
    await elegir(archivoTxt("larga.txt", 5 * 1024 * 1024 + 1));
    expect(screen.getByRole("alert").textContent).toMatch(/5 MB/);
  });

  it("sube con la autorización, muestra quién la registró y permite reemplazar", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({ data: { transcripcionArchivo: guardada, autorizacionTranscripcion: autorizacion } });
    const onCambio = montar();
    await elegir(archivoTxt());
    await userEvent.selectOptions(screen.getByLabelText("¿Cómo autorizó el candidato el registro?"), "verbal_grabada");
    await userEvent.click(screen.getByLabelText(/Confirmo que el candidato autorizó/));
    await userEvent.click(screen.getByRole("button", { name: "Guardar transcripción" }));

    const [ruta, datos] = put.mock.calls[0];
    expect(ruta).toBe("/solicitudes/s1/transcripcion");
    expect(datos.get("autorizacionCandidato")).toBe("true");
    expect(datos.get("medioAutorizacion")).toBe("verbal_grabada");
    expect(datos.get("transcripcion").name).toBe("Transcripcion.txt");
    expect(onCambio).toHaveBeenCalledWith(guardada, autorizacion);
    expect((await screen.findByRole("status")).textContent).toBe("Transcripción guardada en el expediente privado.");
    expect(screen.queryByRole("button", { name: "Guardar transcripción" })).toBeNull();
  });

  it("con transcripción guardada muestra la autorización, reemplaza y elimina con confirmación", async () => {
    const borrar = vi.spyOn(api, "delete").mockRejectedValueOnce(errorAxios(403, "Solo el evaluador responsable puede eliminar la transcripción de esta solicitud"))
      .mockResolvedValueOnce({ data: {} });
    const onCambio = montar({ archivo: guardada, autorizacion });
    expect(screen.getByText("Transcripcion.txt")).toBeTruthy();
    expect(screen.getByText(/Verbal, al inicio de la entrevista grabada · registrada por Eva Evaluadora el 13-12-2026/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar transcripción" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Reemplazar" }));
    expect(screen.getByText("Reemplazar transcripción")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    await userEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar eliminación" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Solo el evaluador responsable/);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar eliminación" }));
    await waitFor(() => expect(onCambio).toHaveBeenCalledWith(null, null));
    expect(borrar).toHaveBeenCalledWith("/solicitudes/s1/transcripcion");
    expect((await screen.findByRole("status")).textContent).toBe("Transcripción eliminada.");
    expect(selector()).toBeTruthy();
  });

  it("muestra el error del servidor al guardar", async () => {
    vi.spyOn(api, "put").mockRejectedValue(errorAxios(400, "El contenido del archivo no corresponde a un TXT válido."));
    montar();
    await elegir(archivoTxt());
    await userEvent.selectOptions(screen.getByLabelText("¿Cómo autorizó el candidato el registro?"), "correo");
    await userEvent.click(screen.getByLabelText(/Confirmo que el candidato autorizó/));
    await userEvent.click(screen.getByRole("button", { name: "Guardar transcripción" }));
    expect((await screen.findByRole("alert")).textContent).toBe("El contenido del archivo no corresponde a un TXT válido.");
  });
});
