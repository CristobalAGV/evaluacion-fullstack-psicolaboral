import https from "node:https";
import { validateHeaderValue } from "node:http";
import { unzipSync, brotliDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { depurarErrorTransporte } from "../../src/services/proveedores/diagnosticoTransporte.js";

// Adaptador fetch para la futura demostración. Nunca se instala en el servidor.
// request y reservar son inyectables para probar todos los guardias sin red.
export function crearTransporteUnico({ modelo, apiKey, reservar, evidencia, request = https.request,
  proveedor = "gemini", maxTokens = 900, limiteMs = proveedor === "groq" ? 40_000 : 75_000 }) {
  if (!["groq", "gemini"].includes(proveedor) || !Number.isInteger(maxTokens) || maxTokens < 128 || maxTokens > 8192 ||
      !Number.isInteger(limiteMs) || limiteMs < 1 || limiteMs > (proveedor === "groq" ? 40_000 : 75_000)) throw new Error("Configuración de transporte no admitida");
  const destino = proveedor === "groq" ? "https://api.groq.com/openai/v1/chat/completions"
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`;
  let usado = false;
  return async (url, opciones = {}) => {
    if (String(url) !== destino || opciones.method !== "POST" || opciones.signal?.aborted) {
      throw new Error("Despacho bloqueado por destino, método o cancelación");
    }
    if (usado) throw new Error("La autorización de un POST ya fue consumida");
    const cuerpo = JSON.parse(opciones.body);
    if (proveedor === "groq") {
      if (cuerpo.model !== modelo) throw new Error("Modelo no autorizado para este despacho");
      cuerpo.max_completion_tokens = maxTokens;
    } else cuerpo.generationConfig.maxOutputTokens = maxTokens;
    const bytes = Buffer.from(JSON.stringify(cuerpo));
    const headers = { "Content-Type": "application/json", "Content-Length": bytes.length,
      "Accept-Encoding": "identity",
      ...(proveedor === "groq" ? { Authorization: `Bearer ${apiKey}` } : { "x-goog-api-key": apiKey }) };
    try {
      // La misma validación que usa ClientRequest, antes de consumir la reserva.
      for (const [nombre, valor] of Object.entries(headers)) validateHeaderValue(nombre, valor);
    } catch (error) {
      const diagnostico = depurarErrorTransporte(error);
      evidencia.codigoTransporte = diagnostico.codigo;
      evidencia.errorTransporte = { ...diagnostico, etapa: "validar_cabeceras" };
      throw error;
    }
    usado = true;
    // Una reserva persistente impide volver a ejecutar la misma autorización.
    await reservar();
    opciones.signal?.throwIfAborted();
    evidencia.despachos = 1;
    evidencia.iniciadoEn = new Date().toISOString();
    const inicio = performance.now();
    evidencia.fases = {};
    const marcar = (fase) => { evidencia.fases[fase] = Math.round(performance.now() - inicio); };
    return new Promise((resolve, reject) => {
      let req;
      let res;
      let terminado = false;
      let etapa = "crear_request";
      const limpiar = () => { clearTimeout(timer); opciones.signal?.removeEventListener("abort", cancelar); };
      const fallar = (error) => {
        if (terminado) return;
        terminado = true;
        limpiar();
        marcar("error");
        const diagnostico = depurarErrorTransporte(error);
        evidencia.codigoTransporte = diagnostico.codigo;
        evidencia.errorTransporte = { ...diagnostico, etapa };
        // Una instrumentación defectuosa no debe ocultar el error original al limpiar.
        try { req?.destroy?.(); } catch { /* Limpieza sin registrar excepciones crudas. */ }
        try { res?.destroy?.(); } catch { /* Conservar siempre la causa original. */ }
        reject(error);
      };
      const cancelar = () => { marcar("abort"); fallar(new DOMException("Cancelación local", "AbortError")); };
      const timer = setTimeout(() => { marcar("limiteLocal"); fallar(new DOMException("Plazo local de demostración", "TimeoutError")); }, limiteMs);
      opciones.signal?.addEventListener("abort", cancelar, { once: true });
      try {
        req = request(destino, {
          method: "POST", agent: false, rejectUnauthorized: true,
          headers,
        }, (respuesta) => {
          res = respuesta;
          etapa = "leer_respuesta";
          marcar("cabeceras");
          evidencia.estadoProveedor = respuesta.statusCode;
          const chunks = [];
          let largo = 0;
          respuesta.on("data", (chunk) => {
            largo += chunk.length;
            if (largo > 256 * 1024) return fallar(Object.assign(new Error("Respuesta mayor al límite de la demostración"), { code: "ERR_BUFFER_TOO_LARGE" }));
            chunks.push(chunk);
          });
          respuesta.once("error", fallar);
          respuesta.once("aborted", () => fallar(new Error("Cuerpo HTTP interrumpido")));
          respuesta.once("end", () => {
            if (terminado) return;
            try {
              const recibido = Buffer.concat(chunks);
              const codificacion = String(respuesta.headers["content-encoding"] ?? "identity").trim().toLowerCase();
              let body = recibido;
              if (["gzip", "deflate"].includes(codificacion)) body = unzipSync(recibido, { maxOutputLength: 256 * 1024 });
              else if (codificacion === "br") body = brotliDecompressSync(recibido, { maxOutputLength: 256 * 1024 });
              else if (codificacion !== "identity") throw Object.assign(new Error("Codificación no admitida"), { code: "ERR_HTTP_UNSUPPORTED_CONTENT_ENCODING" });
              marcar("cuerpoCompleto");
              evidencia.codificacionRespuesta = codificacion;
              evidencia.bytesTransportados = recibido.length;
              evidencia.sha256Respuesta = createHash("sha256").update(body).digest("hex");
              evidencia.bytesRespuesta = body.length;
              try {
                const json = JSON.parse(body.toString("utf8"));
                if (proveedor === "groq") {
                  if (["openai/gpt-oss-20b", "openai/gpt-oss-120b"].includes(json.model)) evidencia.modeloInformado = json.model;
                } else if (typeof json.modelVersion === "string" && /^[a-zA-Z0-9._-]{1,100}$/.test(json.modelVersion)) evidencia.modeloInformado = json.modelVersion;
              } catch { /* El servicio existente valida el JSON y devuelve un error seguro. */ }
              const resultado = new Response(body.length ? body : null, { status: respuesta.statusCode,
                headers: { "Content-Type": "application/json", ...(respuesta.headers["retry-after"] && { "Retry-After": respuesta.headers["retry-after"] }) } });
              terminado = true;
              limpiar();
              resolve(resultado);
            } catch (error) { fallar(error); }
          });
        });
        marcar("requestDevuelto");
        etapa = "configurar_listeners";
        req.once("error", fallar);
        req.once("socket", (socket) => {
          marcar("socketAsignado");
          socket.once("lookup", () => marcar("dns"));
          socket.once("connect", () => marcar("tcp"));
          socket.once("secureConnect", () => { marcar("tls"); evidencia.tlsVerificado = socket.authorized === true; });
          socket.once("close", () => marcar("socketCerrado"));
        });
        req.once("finish", () => marcar("escrituraLocal"));
        marcar("requestCreado");
        etapa = "enviar_cuerpo";
        req.end(bytes);
        etapa = "esperar_respuesta";
      } catch (error) { fallar(error); }
    });
  };
}
