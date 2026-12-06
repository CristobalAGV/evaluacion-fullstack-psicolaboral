import { ErrorIa } from "./errorIa.js";
import { registro } from "../../utils/registro.js";

// Endpoint clasico generateContent (el modelo va en la ruta; la clave, en el header
// x-goog-api-key, nunca en la URL). Reemplaza a /v1beta/interactions, que es mas nuevo y
// no acepta todos los modelos.
const URL_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
// Catálogo público contrastado el 29-11-2026. No acredita acceso para una cuenta.
const MODELO_POR_DEFECTO = "gemini-3.8-flash";
const PRESUPUESTO_PRINCIPAL_MS = 90_000;
const LIMITE_INTENTO_CON_RESPALDO_MS = 60_000;
const PRESUPUESTO_RESPALDO_MS = 45_000;
const MAX_REINTENTOS = 2;

function extraerTexto(datos) {
  // generateContent entrega el texto en candidates[0].content.parts[].text. Se omiten las
  // partes de razonamiento ("thought"), que no son parte de la respuesta.
  const partes = datos?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(partes)) return "";

  return partes
    .filter((parte) => typeof parte?.text === "string" && !parte.thought)
    .map((parte) => parte.text)
    .join("")
    .trim();
}

// Los esquemas se escriben en estilo JSON Schema (type: "object"); generateContent usa su
// propio formato de Schema, con los tipos en mayusculas y format "enum" junto a enum.
function aEsquemaGemini(esquema) {
  if (Array.isArray(esquema)) return esquema.map(aEsquemaGemini);
  if (!esquema || typeof esquema !== "object") return esquema;

  const convertido = {};
  for (const [clave, valor] of Object.entries(esquema)) {
    if (clave === "type" && typeof valor === "string") convertido.type = valor.toUpperCase();
    else if (clave === "properties") {
      convertido.properties = Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aEsquemaGemini(v)]));
    } else if (clave === "items") convertido.items = aEsquemaGemini(valor);
    else convertido[clave] = valor;
  }
  if (Array.isArray(esquema.enum)) convertido.format = "enum";
  return convertido;
}

// Lanza 503 sin llamar a la API si la clave no esta configurada.
function obtenerClave() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey.startsWith("pega_aqui") || apiKey.startsWith("tu_clave")) {
    throw new ErrorIa(
      "El servicio de IA no esta configurado. Falta definir GEMINI_API_KEY en el servidor.",
      503
    );
  }
  return apiKey;
}

const MENSAJE_ALTA_DEMANDA =
  "El servicio de IA esta con alta demanda en este momento. Espera unos minutos y vuelve a intentarlo.";

function errorAltaDemanda() {
  return new ErrorIa(MENSAJE_ALTA_DEMANDA, 503);
}

function errorTiempo() {
  return new ErrorIa(
    "La generacion con IA tardo demasiado. Tus apuntes se mantienen en el formulario. Vuelve a intentarlo.",
    504
  );
}

function esTimeout(error) {
  return ["AbortError", "TimeoutError"].includes(error.name) ||
    ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]
      .includes(error.cause?.code ?? error.code);
}

// Esperas antes de reintentar por saturación o timeout. Una variable vacía desactiva los reintentos.
const ESPERAS_POR_DEFECTO_MS = [2000, 5000];

export function esperasDeReintento() {
  const valor = process.env.GEMINI_ESPERAS_REINTENTO_MS;
  if (valor === undefined) return ESPERAS_POR_DEFECTO_MS;
  return valor
    .split(",")
    .map((parte) => parte.trim())
    .filter(Boolean)
    .map(Number)
    .filter((ms) => Number.isFinite(ms) && ms >= 0)
    .slice(0, MAX_REINTENTOS);
}

function errorCancelacion() {
  return new ErrorIa("La generación con IA fue cancelada. Tus apuntes se mantienen.", 499, { origen: "cancelacion_local" });
}

function comprobarCancelacion(signal) {
  if (signal?.aborted) throw errorCancelacion();
}

async function esperar(ms, signal) {
  comprobarCancelacion(signal);
  await new Promise((resolve, reject) => {
    const terminar = () => { clearTimeout(timer); signal?.removeEventListener("abort", cancelar); };
    const cancelar = () => { terminar(); reject(errorCancelacion()); };
    const timer = setTimeout(() => { terminar(); resolve(); }, ms);
    signal?.addEventListener("abort", cancelar, { once: true });
  });
}

// Nivel de razonamiento ("thinking") de los modelos Gemini 3, en
// generationConfig.thinkingConfig.thinkingLevel (ai.google.dev, guia de thinking de
// generateContent). Por defecto "low": el mas bajo que acepta gemini-3.8-flash ("minimal" da
// error en ese modelo) y que tambien acepta gemini-3.6-flash. Baja la latencia; con el valor
// por defecto del modelo ("medium") una evaluacion llego a pasar de 90 s.
// GEMINI_NIVEL_RAZONAMIENTO lo cambia; vacia, no se envia el campo (el modelo usa su defecto).
const NIVEL_RAZONAMIENTO_POR_DEFECTO = "low";
const NIVELES_RAZONAMIENTO = ["minimal", "low", "medium", "high"];

export function nivelDeRazonamiento() {
  const valor = process.env.GEMINI_NIVEL_RAZONAMIENTO;
  if (valor === undefined) return NIVEL_RAZONAMIENTO_POR_DEFECTO;
  const nivel = valor.trim().toLowerCase();
  if (!nivel) return null;
  if (!NIVELES_RAZONAMIENTO.includes(nivel)) {
    registro.warn("GEMINI_NIVEL_RAZONAMIENTO no es válido: no se envía.");
    return null;
  }
  return nivel;
}

// Un solo pedido a un modelo. Devuelve el JSON generado o lanza ErrorIa.
async function pedirUnaVez({ modelo, apiKey, cuerpo, limiteMs, signal }) {
  comprobarCancelacion(signal);
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), limiteMs);
  const cancelar = () => controlador.abort();
  signal?.addEventListener("abort", cancelar, { once: true });
  const inicio = performance.now();
  let estadoProveedor;
  let fallo;

  try {
    const respuesta = await fetch(`${URL_BASE}/${encodeURIComponent(modelo)}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: cuerpo,
      signal: controlador.signal,
      redirect: "error",
    });
    estadoProveedor = respuesta.status;
    return await leerRespuesta(respuesta, modelo, controlador.signal);
  } catch (error) {
    if (signal?.aborted) fallo = errorCancelacion();
    else if (controlador.signal.aborted || esTimeout(error)) {
      fallo = errorTiempo();
      fallo.origen = "timeout_local";
    } else if (error instanceof ErrorIa) fallo = error;
    else fallo = new ErrorIa(
      "No se pudo conectar con el servicio de IA. Revisa tu conexion e intentalo de nuevo.",
      502, { origen: "transporte" }
    );
    const codigo = error.cause?.code ?? error.code;
    if (["ENOTFOUND", "EAI_AGAIN", "ECONNRESET", "ECONNREFUSED", "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UND_ERR_CONNECT_TIMEOUT"].includes(codigo)) fallo.codigo = codigo;
    if (estadoProveedor !== undefined) fallo.estadoProveedor = estadoProveedor;
    throw fallo;
  } finally {
    clearTimeout(temporizador);
    signal?.removeEventListener("abort", cancelar);
    // Sólo metadatos permitidos; jamás cuerpos, cabeceras, claves o error.message remoto.
    registro.info(JSON.stringify({ evento: "gemini_intento", modelo, duracionMs: Math.round(performance.now() - inicio),
      modo: process.env.NODE_ENV === "test" ? "prueba_local" : modelo.startsWith("simulador-") ? "simulacion" : "proveedor_configurado",
      estadoProveedor: estadoProveedor ?? null, resultado: fallo ? "error" : "json_recibido",
      origen: fallo?.origen ?? (fallo ? "respuesta_proveedor" : "proveedor"), codigo: fallo?.codigo ?? null }));
  }
}

async function leerRespuesta(respuesta, modelo, signal) {
  if (!respuesta.ok) {
    void respuesta.body?.cancel().catch(() => {});

    if (respuesta.status === 429) {
      throw new ErrorIa("El servicio de IA alcanzó su límite de uso. Espera unos minutos y vuelve a intentarlo.",
        429, { origen: "proveedor", esperarCuota: Boolean(respuesta.headers?.get("retry-after")) });
    }
    if ([500, 503].includes(respuesta.status)) throw errorAltaDemanda();
    if ([408, 504].includes(respuesta.status)) throw errorTiempo();
    if (respuesta.status === 401) {
      throw new ErrorIa(
        "El servidor no pudo autenticarse con el servicio de IA. Revisa la clave configurada.",
        502
      );
    }
    if (respuesta.status === 403) {
      // La clave puede ser valida y aun asi tener la generacion bloqueada a
      // nivel del proyecto de Google, que es un problema de la cuenta.
      throw new ErrorIa(
        "El servicio de IA rechazó el acceso. Revisa los permisos de la clave, las restricciones del proyecto y su facturación.",
        502
      );
    }
    if (respuesta.status === 404) {
      throw new ErrorIa(
        `El modelo de IA configurado ("${modelo}") no esta disponible. Revisa la variable GEMINI_MODEL.`,
        502
      );
    }
    throw new ErrorIa(
      `El servicio de IA respondio con un error (${respuesta.status}). Intentalo nuevamente en unos minutos.`,
      502
    );
  }

  const datos = await respuesta.json().catch((error) => {
    if (error instanceof SyntaxError) throw new ErrorIa("El servicio de IA devolvio una respuesta con formato inesperado. Vuelve a intentarlo.", 502);
    throw error;
  });
  signal.throwIfAborted();

  // Los filtros de seguridad de Gemini pueden bloquear el pedido o la respuesta.
  if (datos?.promptFeedback?.blockReason || datos?.candidates?.[0]?.finishReason === "SAFETY") {
    throw new ErrorIa(
      "El servicio de IA bloqueo la respuesta por sus filtros de seguridad. Revisa el texto enviado y vuelve a intentarlo.",
      502
    );
  }

  if (datos?.candidates?.[0]?.finishReason && datos.candidates[0].finishReason !== "STOP") {
    throw new ErrorIa("El servicio de IA no completó la respuesta. Revisa el texto y vuelve a intentarlo.", 502);
  }

  const texto = extraerTexto(datos);

  if (!texto) {
    throw new ErrorIa("El servicio de IA devolvio una respuesta vacia. Vuelve a intentarlo.", 502);
  }

  try {
    return JSON.parse(texto);
  } catch {
    throw new ErrorIa(
      "El servicio de IA devolvio una respuesta con formato inesperado. Vuelve a intentarlo.",
      502
    );
  }
}

// El principal comparte un presupuesto entre intentos y esperas. El respaldo tiene su propio límite.
export async function generarContenidoGemini({ instruccionSistema, entrada, esquema, temperatura, signal }) {
  comprobarCancelacion(signal);
  const apiKey = obtenerClave();
  const principal = process.env.GEMINI_MODEL?.trim() || MODELO_POR_DEFECTO;
  const respaldo = (process.env.GEMINI_MODEL_RESPALDO || "").trim();
  const tieneRespaldo = Boolean(respaldo && respaldo !== principal);
  if (![principal, respaldo].every((modelo) => !modelo || /^[a-zA-Z0-9._-]{1,100}$/.test(modelo))) {
    throw new ErrorIa("El identificador del modelo de IA no es válido. Revisa la configuración del servidor.", 503);
  }
  const nivel = nivelDeRazonamiento();
  // El respaldo puede pertenecer a otra familia. Construir su configuración por separado.
  const cuerpoPara = (modelo) => JSON.stringify({
    systemInstruction: { parts: [{ text: instruccionSistema }] },
    contents: [{ role: "user", parts: [{ text: entrada }] }],
    generationConfig: {
      ...(!/^gemini-[3-9]/.test(modelo) && { temperature: temperatura }),
      responseMimeType: "application/json",
      responseSchema: aEsquemaGemini(esquema),
      ...(nivel && !/^gemini-2\./.test(modelo) && { thinkingConfig: {
        thinkingLevel: modelo === "gemini-3.8-flash" && nivel === "minimal" ? "low" : nivel,
      } }),
    },
  });

  const esperas = esperasDeReintento();
  const vencePrincipal = performance.now() + PRESUPUESTO_PRINCIPAL_MS;
  const limiteIntento = tieneRespaldo ? LIMITE_INTENTO_CON_RESPALDO_MS : PRESUPUESTO_PRINCIPAL_MS;
  let errorPrincipal;
  for (let intento = 0; ; intento += 1) {
    const restante = Math.floor(vencePrincipal - performance.now());
    if (restante <= 0) break;
    try {
      const contenido = await pedirUnaVez({ modelo: principal, apiKey, cuerpo: cuerpoPara(principal), limiteMs: Math.min(restante, limiteIntento), signal });
      return { contenido, modelo: principal };
    } catch (error) {
      if (error.estado === 499 || error.esperarCuota) throw error;
      if (![429, 503, 504].includes(error.estado) && error.estadoProveedor !== 404) throw error;
      errorPrincipal = error;
      const espera = esperas[intento];
      // Un 429 normalmente indica cuota. Pasar al respaldo evita gastar intentos en el mismo modelo.
      if (error.estado === 429 || error.estadoProveedor === 404 || espera === undefined || espera >= vencePrincipal - performance.now()) break;
      registro.warn(`Gemini principal ${principal}: reintento ${intento + 1} de ${esperas.length} en ${espera} ms (aplicación ${error.estado}; proveedor ${error.estadoProveedor ?? "sin respuesta"}).`);
      await esperar(espera, signal);
    }
  }

  errorPrincipal ??= errorTiempo();
  const causa = { 429: "límite de uso", 503: "saturado", 504: "tiempo de espera agotado" }[errorPrincipal.estado] ?? "modelo no disponible";
  registro.warn(`Gemini principal ${principal}: ${causa}.`);
  if (tieneRespaldo) {
    registro.warn(`Intentando modelo de respaldo ${respaldo}.`);
    try {
      const contenido = await pedirUnaVez({ modelo: respaldo, apiKey, cuerpo: cuerpoPara(respaldo), limiteMs: PRESUPUESTO_RESPALDO_MS, signal });
      registro.info(`Gemini respaldo ${respaldo} respondió correctamente.`);
      return { contenido, modelo: respaldo };
    } catch (error) {
      registro.warn(`Modelo principal y respaldo no disponibles (aplicación ${errorPrincipal.estado}/${error.estado ?? 502}; proveedor ${errorPrincipal.estadoProveedor ?? "sin respuesta"}/${error.estadoProveedor ?? "sin respuesta"}).`);
      // Conservar el error del respaldo: un 401/404 no equivale a saturación.
      throw error;
    }
  }

  throw errorPrincipal;
}
