import { ErrorIa } from "./errorIa.js";
import { depurarErrorTransporte } from "./diagnosticoTransporte.js";
import { registro } from "../../utils/registro.js";

export const URL_GROQ = "https://api.groq.com/openai/v1/chat/completions";
export const MODELO_GROQ = "openai/gpt-oss-20b";
export const PRESUPUESTO_GROQ_MS = 90_000;
export const LIMITE_INTENTO_GROQ_MS = 45_000;
// Compatibilidad de JSON Schema estricto y reasoning_effort contrastada en GroqDocs.
const MODELOS_COMPATIBLES = new Set([MODELO_GROQ, "openai/gpt-oss-120b"]);

function cancelacion() {
  return new ErrorIa("La generación con IA fue cancelada. Tus apuntes se mantienen.", 499, { origen: "cancelacion_local" });
}

function comprobarSignal(signal) { if (signal?.aborted) throw cancelacion(); }

export function esperasGroq() {
  const valor = process.env.GROQ_ESPERAS_REINTENTO_MS;
  if (valor === undefined) return [1000, 2000];
  return valor.split(",").map((s) => s.trim()).filter(Boolean).map(Number)
    .filter((ms) => Number.isFinite(ms) && ms >= 0 && ms <= 5000).slice(0, 2);
}

export function maxTokensGroq() {
  const valor = process.env.GROQ_MAX_COMPLETION_TOKENS;
  const tokens = valor === undefined ? 4096 : Number(valor);
  if (!Number.isInteger(tokens) || tokens < 128 || tokens > 8192) {
    throw new ErrorIa("El límite de tokens de IA no es válido. Usa un entero entre 128 y 8192 en GROQ_MAX_COMPLETION_TOKENS.", 503);
  }
  return tokens;
}

// Nuestros esquemas usan un subconjunto de JSON Schema. Cerrar objetos y exigir todos
// los campos permite strict:true sin cambiar los campos que consumen los controladores.
export function esquemaEstricto(esquema) {
  const resultado = { ...esquema };
  if (esquema.type === "object") {
    resultado.properties = Object.fromEntries(Object.entries(esquema.properties).map(([k, v]) => [k, esquemaEstricto(v)]));
    resultado.required = Object.keys(resultado.properties);
    resultado.additionalProperties = false;
  }
  if (esquema.type === "array") resultado.items = esquemaEstricto(esquema.items);
  // enum vacío no es JSON Schema válido. La normalización de negocio conserva la
  // lista solicitada de competencias/secciones y descarta nombres no pedidos.
  if (Array.isArray(resultado.enum) && !resultado.enum.length) delete resultado.enum;
  return resultado;
}

function cumpleEsquema(dato, esquema) {
  if (esquema.enum && !esquema.enum.includes(dato)) return false;
  if (esquema.type === "string") return typeof dato === "string";
  if (esquema.type === "integer") return Number.isInteger(dato);
  if (esquema.type === "array") return Array.isArray(dato) && dato.every((v) => cumpleEsquema(v, esquema.items));
  if (esquema.type === "object") return dato !== null && typeof dato === "object" && !Array.isArray(dato) &&
    esquema.required.every((k) => Object.hasOwn(dato, k)) &&
    Object.keys(dato).every((k) => Object.hasOwn(esquema.properties, k) && cumpleEsquema(dato[k], esquema.properties[k]));
  return false;
}

async function esperar(ms, signal) {
  comprobarSignal(signal);
  await new Promise((resolve, reject) => {
    const limpiar = () => { clearTimeout(timer); signal?.removeEventListener("abort", cancelar); };
    const cancelar = () => { limpiar(); reject(cancelacion()); };
    const timer = setTimeout(() => { limpiar(); resolve(); }, ms);
    signal?.addEventListener("abort", cancelar, { once: true });
  });
}

function errorHttp(status) {
  const mensajes = {
    400: "Groq rechazó el formato o los parámetros de la petición. Revisa la configuración del modelo.",
    401: "El servidor no pudo autenticarse con Groq. Revisa la clave autorizada en el backend.",
    403: "Groq rechazó el acceso. Revisa los permisos y restricciones del proyecto.",
    404: "El modelo de Groq configurado no está disponible para esta petición. Revisa GROQ_MODEL y su acceso.",
    429: "Groq alcanzó su límite de uso o cuota. Espera antes de volver a intentarlo.",
  };
  const transitorio = [408, 500, 502, 503, 504].includes(status);
  const estado = status === 429 ? 429 : [408, 504].includes(status) ? 504 : transitorio ? 503 : 502;
  return new ErrorIa(mensajes[status] ?? (transitorio
    ? "Groq tuvo un error temporal. Tus apuntes se mantienen. Vuelve a intentarlo en unos minutos."
    : "Groq rechazó la petición de IA. Revisa la configuración antes de volver a intentarlo."), estado,
  { origen: "proveedor", estadoProveedor: status, reintentable: transitorio });
}

async function pedirUnaVez({ cuerpo, modelo, clave, esquema, limiteMs, signal }) {
  comprobarSignal(signal);
  const control = new AbortController();
  const cancelar = () => control.abort();
  signal?.addEventListener("abort", cancelar, { once: true });
  const timer = setTimeout(cancelar, limiteMs);
  const inicio = performance.now();
  let estadoProveedor, modeloRespondiente, fallo;
  try {
    const respuesta = await fetch(URL_GROQ, {
      method: "POST", redirect: "error", signal: control.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${clave}` }, body: cuerpo,
    });
    estadoProveedor = respuesta.status;
    if (!respuesta.ok) {
      void respuesta.body?.cancel().catch(() => {});
      // No se interpreta ni se registra el cuerpo de error externo (puede contener datos).
      throw errorHttp(respuesta.status);
    }
    const datos = await respuesta.json().catch((error) => {
      if (error instanceof SyntaxError) throw new ErrorIa("Groq devolvió un cuerpo con JSON incorrecto. No se generó un borrador utilizable.", 502);
      throw error;
    });
    control.signal.throwIfAborted();
    const eleccion = datos?.choices?.[0];
    if (eleccion?.message?.refusal) throw new ErrorIa("Groq no pudo atender esta solicitud por sus controles de seguridad. Revisa el texto enviado.", 502);
    if (eleccion?.finish_reason !== "stop") throw new ErrorIa("Groq no completó la respuesta. No se guardó ningún resultado generado.", 502);
    const texto = eleccion.message?.content;
    if (typeof texto !== "string" || !texto.trim()) throw new ErrorIa("Groq devolvió una respuesta vacía. Tus apuntes se mantienen.", 502);
    let contenido;
    try { contenido = JSON.parse(texto); }
    catch { throw new ErrorIa("Groq devolvió contenido con JSON incorrecto. No se generó un borrador utilizable.", 502); }
    if (!cumpleEsquema(contenido, esquema)) throw new ErrorIa("Groq devolvió una respuesta que no cumple la estructura requerida. Revisa la generación antes de usarla.", 502);
    if (MODELOS_COMPATIBLES.has(datos.model)) modeloRespondiente = datos.model;
    return { contenido, modelo: modeloRespondiente ?? modelo, proveedor: "groq" };
  } catch (error) {
    const diagnostico = depurarErrorTransporte(error);
    // La clasificación y los reintentos mantienen exactamente su política previa.
    const codigo = error?.cause?.code ?? error?.code;
    if (signal?.aborted) fallo = cancelacion();
    else if (control.signal.aborted || ["AbortError", "TimeoutError"].includes(error?.name) || ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"].includes(codigo)) {
      fallo = new ErrorIa("La generación con IA alcanzó el límite de espera local. Tus apuntes se mantienen.", 504,
        { origen: "timeout_local", reintentable: true });
    } else if (error instanceof ErrorIa) fallo = error;
    else fallo = new ErrorIa("No se pudo conectar con Groq. Tus apuntes se mantienen. Revisa la conexión antes de reintentar.", 502,
      { origen: "transporte", reintentable: ["ECONNRESET", "EAI_AGAIN"].includes(codigo) });
    if (diagnostico.codigo !== "TRANSPORTE") fallo.codigo = diagnostico.codigo;
    fallo.tipoErrorTransporte = diagnostico.tipoError;
    fallo.codigosTransporte = diagnostico.codigosDetectados;
    if (estadoProveedor !== undefined) fallo.estadoProveedor = estadoProveedor;
    throw fallo;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancelar);
    registro.info(JSON.stringify({ evento: "groq_intento", proveedor: "groq", modelo,
      modeloRespondiente: modeloRespondiente ?? null, duracionMs: Math.round(performance.now() - inicio),
      modo: process.env.NODE_ENV === "test" ? "prueba_local" : "proveedor_configurado",
      estadoProveedor: estadoProveedor ?? null, resultado: fallo ? "error" : "json_validado",
      origen: fallo?.origen ?? (fallo ? "respuesta_proveedor" : "proveedor"), codigo: fallo?.codigo ?? null,
      tipoError: fallo?.tipoErrorTransporte ?? null, codigosDetectados: fallo?.codigosTransporte ?? [] }));
  }
}

export async function generarContenidoGroq({ instruccionSistema, entrada, esquema, signal }) {
  comprobarSignal(signal);
  const clave = process.env.GROQ_API_KEY?.trim();
  if (!clave || /^(tu_clave|pega_aqui|clave_ficticia)/i.test(clave)) throw new ErrorIa("El servicio de IA no está configurado. Falta una clave autorizada de Groq en el servidor.", 503);
  const modelo = process.env.GROQ_MODEL?.trim() || MODELO_GROQ;
  if (!MODELOS_COMPATIBLES.has(modelo)) throw new ErrorIa("GROQ_MODEL no tiene compatibilidad verificada con JSON Schema estricto en esta integración. Configura un modelo GPT-OSS admitido.", 503);
  const estricto = esquemaEstricto(esquema);
  const cuerpo = JSON.stringify({ model: modelo,
    messages: [{ role: "system", content: instruccionSistema }, { role: "user", content: entrada }],
    response_format: { type: "json_schema", json_schema: { name: "aquachile_ia", strict: true, schema: estricto } },
    max_completion_tokens: maxTokensGroq(), reasoning_effort: "low", stream: false,
  });
  const esperas = esperasGroq();
  const vence = performance.now() + PRESUPUESTO_GROQ_MS;
  let ultimoError;
  for (let intento = 0; ; intento++) {
    const restante = Math.floor(vence - performance.now());
    if (restante <= 0) throw ultimoError ?? new ErrorIa("La generación con IA alcanzó el límite de espera local.", 504, { origen: "timeout_local" });
    try {
      return await pedirUnaVez({ cuerpo, modelo, clave, esquema: estricto, limiteMs: Math.max(1, Math.min(restante, LIMITE_INTENTO_GROQ_MS)), signal });
    } catch (error) {
      ultimoError = error;
      const espera = esperas[intento];
      if (!error.reintentable || espera === undefined || espera >= vence - performance.now()) throw error;
      await esperar(espera, signal);
    }
  }
}
