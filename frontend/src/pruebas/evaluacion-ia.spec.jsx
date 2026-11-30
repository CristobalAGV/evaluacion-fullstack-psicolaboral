// EvaluacionIa: tarjeta de evaluación de apoyo con nota (CV + informe de entrevista). El backend
// se reemplaza con spies sobre la instancia de axios.
import { render, screen, fireEvent, within } from "@testing-library/react";
import api from "../services/api";
import EvaluacionIa from "../components/EvaluacionIa";
import { MENSAJE_CUOTA_AGOTADA } from "../utils/mensajeErrorIa";
import { simularGet, errorAxios, esperarQue } from "./ayudantes";

const RUTA_GET = "/solicitudes/s1/informe/evaluacion";
const RUTA_GENERAR = "/solicitudes/s1/informe/evaluacion/revision/generar";
const AVISO = /Apoyo generado por IA; la decisión final es del evaluador/;

function crearEvaluacion(cambios = {}) {
  return {
    puntajeGlobal: 72,
    competencias: [
      { nombre: "Orientación a resultados", puntaje: 80, justificacion: "Superó metas de venta dos años seguidos." },
      { nombre: "Manejo del rechazo", puntaje: null, justificacion: "Sin evidencia suficiente" },
    ],
    fortalezas: ["Experiencia en ventas en terreno"],
    areasDeMejora: ["Uso de herramientas CRM"],
    recomendaciones: ["Profundizar en cómo maneja clientes que rechazan la oferta"],
    resumen: "Candidata con experiencia comercial relevante.\nFalta evidencia sobre manejo del rechazo.",
    modeloIa: "gemini-prueba",
    ...cambios,
  };
}

const GUARDADA = {
  ...crearEvaluacion({ puntajeGlobal: 65 }),
  generadoPor: { nombre: "Eva Evaluadora" },
  generadoEn: "2026-10-08T15:00:00.000Z",
};

async function abrir({ guardada = null, puedeEditar = true, estadoSolicitud = "En proceso", tieneCv = true, tieneInforme = true, apuntes = "" } = {}) {
  simularGet({ [RUTA_GET]: guardada });
  render(
    <EvaluacionIa
      solicitudId="s1"
      puedeEditar={puedeEditar}
      estadoSolicitud={estadoSolicitud}
      apuntes={apuntes}
      tieneCv={tieneCv}
      tieneInforme={tieneInforme}
    />
  );
  await esperarQue(() => !screen.queryByText("Cargando evaluación..."), "que termine de cargar");
}

const botonGenerar = () => screen.queryByRole("button", { name: "Generar evaluación con IA" });

describe("EvaluacionIa", () => {
  describe("render y permisos", () => {
    it("muestra el título y el aviso de apoyo de IA siempre visible", async () => {
      await abrir();

      expect(screen.getByRole("heading", { name: "Evaluación de apoyo con IA" })).toBeTruthy();
      expect(screen.getByText(AVISO)).toBeTruthy();
    });

    it("muestra la evaluación guardada: nota grande, competencias con barra, bloques y autoría", async () => {
      await abrir({ guardada: GUARDADA, puedeEditar: false });

      expect(screen.getByLabelText("Nota global: 65 de 100")).toBeTruthy();
      expect(screen.getByText("65")).toBeTruthy();
      expect(screen.getByRole("progressbar", { name: "Orientación a resultados" }).getAttribute("aria-valuenow")).toBe("80");
      expect(screen.getByText("80/100")).toBeTruthy();
      expect(screen.getByText("Superó metas de venta dos años seguidos.")).toBeTruthy();
      // La competencia sin evidencia no muestra un 0 (se leería como desempeño malo)
      const sinEvidencia = screen.getByText("Sin evidencia suficiente", { selector: ".badge" });
      expect(sinEvidencia.classList.contains("text-bg-secondary")).toBe(true);
      expect(screen.queryByRole("progressbar", { name: "Manejo del rechazo" })).toBeNull();
      expect(within(screen.getByText("Fortalezas").parentElement).getByText("Experiencia en ventas en terreno")).toBeTruthy();
      expect(within(screen.getByText("Áreas de mejora").parentElement).getByText("Uso de herramientas CRM")).toBeTruthy();
      expect(screen.getByText("Profundizar en cómo maneja clientes que rechazan la oferta")).toBeTruthy();
      expect(screen.getByText(/Guardada por Eva Evaluadora/)).toBeTruthy();
      expect(screen.getByText(/generada con gemini-prueba/)).toBeTruthy();
    });

    it("una lista vacía dice que no hay evidencia suficiente", async () => {
      await abrir({ guardada: { ...GUARDADA, fortalezas: [] }, puedeEditar: false });

      expect(within(screen.getByText("Fortalezas").parentElement).getByText("Sin evidencia suficiente.")).toBeTruthy();
    });

    it("sin permiso de edición no ofrece generar y explica quién puede hacerlo", async () => {
      await abrir({ puedeEditar: false });

      expect(botonGenerar()).toBeNull();
      expect(screen.getByText(/Solo el evaluador responsable \(o un admin\) puede generarla/)).toBeTruthy();
    });

    it("con permiso de edición muestra el botón habilitado", async () => {
      await abrir();

      expect(botonGenerar().disabled).toBe(false);
    });

    it("si falta el CV o el informe de entrevista, el botón queda deshabilitado con una explicación", async () => {
      await abrir({ tieneInforme: false });

      expect(botonGenerar().disabled).toBe(true);
      expect(screen.getByText(/debe tener cargados el CV y el informe de entrevista/)).toBeTruthy();
    });

    it("si no se puede cargar la evaluación guardada, muestra el error", async () => {
      vi.spyOn(api, "get").mockRejectedValue(errorAxios(500, "Error al obtener la evaluación"));
      render(<EvaluacionIa solicitudId="s1" puedeEditar tieneCv tieneInforme />);

      expect(await screen.findByText("Error al obtener la evaluación")).toBeTruthy();
    });
  });

  describe("generar", () => {
    it("muestra el estado de carga y luego el borrador sin guardarlo", async () => {
      // Arrange: la respuesta de la IA queda pendiente hasta que la prueba la libere
      let responder;
      const post = vi.spyOn(api, "post").mockReturnValue(new Promise((r) => (responder = r)));
      const put = vi.spyOn(api, "put").mockImplementation(() => undefined);
      await abrir({ apuntes: "Buena disposición" });

      // Act
      fireEvent.click(botonGenerar());

      // Assert: cargando
      expect(await screen.findByText("Generando… puede tardar hasta 2 minutos y 25 segundos.")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Generando..." }).disabled).toBe(true);
      expect(post).toHaveBeenCalledExactlyOnceWith(RUTA_GENERAR, { apuntes: "Buena disposición" }, { timeout: 145_000 });

      // Act: llega el borrador
      responder({ data: { ...crearEvaluacion(), avisos: ["El CV es largo: la IA solo analizó los primeros 15.000."] } });

      // Assert: se muestra como borrador, con los avisos y sin llamar a guardar
      expect(await screen.findByText(/Borrador sin guardar/)).toBeTruthy();
      expect(screen.getByLabelText("Nota global: 72 de 100")).toBeTruthy();
      expect(screen.getByText("El CV es largo: la IA solo analizó los primeros 15.000.")).toBeTruthy();
      expect(screen.getByText(AVISO)).toBeTruthy();
      expect(screen.queryByText("Generando… puede tardar hasta 2 minutos y 25 segundos.")).toBeNull();
      expect(put).not.toHaveBeenCalled();
    });

    it("ante cuota agotada (429) muestra un mensaje amable", async () => {
      vi.spyOn(api, "post").mockRejectedValue(errorAxios(429, "Se agoto la cuota gratuita"));
      await abrir();

      fireEvent.click(botonGenerar());

      expect(await screen.findByText(MENSAJE_CUOTA_AGOTADA)).toBeTruthy();
      expect(botonGenerar().disabled).toBe(false);
    });

    it("ante otros errores muestra el mensaje del servidor", async () => {
      vi.spyOn(api, "post").mockRejectedValue(errorAxios(422, "No se pudo leer el contenido del archivo (el CV)."));
      await abrir();

      fireEvent.click(botonGenerar());

      expect(await screen.findByText("No se pudo leer el contenido del archivo (el CV).")).toBeTruthy();
    });

    it("si el error no trae mensaje, muestra uno genérico", async () => {
      vi.spyOn(api, "post").mockRejectedValue(new Error("Network Error"));
      await abrir();

      fireEvent.click(botonGenerar());

      expect(await screen.findByText("No se pudo generar la evaluación. Intenta nuevamente.")).toBeTruthy();
    });

    it("regenerar una evaluación guardada requiere confirmar y descartar conserva el resultado anterior", async () => {
      const post = vi.spyOn(api, "post").mockResolvedValue({ data: crearEvaluacion({ puntajeGlobal: 90 }) });
      await abrir({ guardada: GUARDADA });
      expect(botonGenerar()).toBeNull();
      const regenerar = screen.getByRole("button", { name: "Volver a generar evaluación" });
      fireEvent.click(regenerar);
      expect(post).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(post).not.toHaveBeenCalled();
      fireEvent.click(regenerar);
      fireEvent.click(screen.getByRole("button", { name: "Generar nuevo borrador" }));
      await screen.findByLabelText("Nota global: 90 de 100");
      expect(screen.getByRole("button", { name: "Volver a generar con IA" })).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Descartar borrador" }));

      expect(screen.getByLabelText("Nota global: 65 de 100")).toBeTruthy();
      expect(screen.queryByText(/Borrador sin guardar/)).toBeNull();
    });

    it("una evaluación guardada en Pendiente se consulta sin opción de regenerar", async () => {
      await abrir({ guardada: GUARDADA, estadoSolicitud: "Pendiente" });
      expect(screen.getByLabelText("Nota global: 65 de 100")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /generar/i })).toBeNull();
    });
  });

  describe("confirmar y guardar", () => {
    it("guarda el borrador en la solicitud solo al confirmar", async () => {
      // Arrange
      const borrador = { ...crearEvaluacion(), avisos: [] };
      vi.spyOn(api, "post").mockResolvedValue({ data: borrador });
      const put = vi.spyOn(api, "put").mockResolvedValue({
        data: { ...crearEvaluacion(), generadoPor: { nombre: "Eva Evaluadora" }, generadoEn: "2026-10-09T12:00:00.000Z" },
      });
      await abrir();
      fireEvent.click(botonGenerar());
      await screen.findByText(/Borrador sin guardar/);
      expect(screen.getByRole("button", { name: "Volver a generar con IA" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Descartar borrador" })).toBeTruthy();

      // Act
      fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar revisión" }));

      // Assert
      expect(await screen.findByText("Evaluación guardada en la solicitud.")).toBeTruthy();
      const [ruta, cuerpo] = put.mock.lastCall;
      expect(ruta).toBe("/solicitudes/s1/informe/evaluacion/revision");
      expect(cuerpo).toEqual({
        puntajeGlobal: 72,
        competencias: borrador.competencias,
        fortalezas: borrador.fortalezas,
        areasDeMejora: borrador.areasDeMejora,
        recomendaciones: borrador.recomendaciones,
        resumen: borrador.resumen,
        modeloIa: "gemini-prueba",
      });
      expect(screen.queryByText(/Borrador sin guardar/)).toBeNull();
      expect(screen.queryByRole("button", { name: "Confirmar y guardar revisión" })).toBeNull();
      expect(screen.getByText(/Guardada por Eva Evaluadora/)).toBeTruthy();
    });

    it("si el servidor rechaza el guardado, mantiene el borrador y muestra el error", async () => {
      vi.spyOn(api, "post").mockResolvedValue({ data: crearEvaluacion() });
      vi.spyOn(api, "put").mockRejectedValue(errorAxios(400, "La evaluación no es válida: El puntaje global debe ser un entero entre 0 y 100."));
      await abrir();
      fireEvent.click(botonGenerar());
      await screen.findByText(/Borrador sin guardar/);

      fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar revisión" }));

      expect(await screen.findByText(/La evaluación no es válida/)).toBeTruthy();
      expect(screen.getByText(/Borrador sin guardar/)).toBeTruthy();
    });

    it("si el guardado falla sin mensaje, muestra uno genérico", async () => {
      vi.spyOn(api, "post").mockResolvedValue({ data: crearEvaluacion() });
      vi.spyOn(api, "put").mockRejectedValue(new Error("Network Error"));
      await abrir();
      fireEvent.click(botonGenerar());
      await screen.findByText(/Borrador sin guardar/);

      fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar revisión" }));

      expect(await screen.findByText("No se pudo guardar la evaluación.")).toBeTruthy();
    });
  });
});
