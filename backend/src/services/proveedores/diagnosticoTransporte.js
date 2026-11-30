// Sólo vocabulario permitido. Nunca devolver message, stack, direcciones, rutas,
// cabeceras o valores arbitrarios de excepciones (pueden contener secretos).
const CATEGORIAS = {
  RED_EXTERNA_BLOQUEADA: "bloqueo_local",
  EACCES: "permiso_local", EPERM: "permiso_local", ERR_ACCESS_DENIED: "permiso_local",
  ERR_INVALID_CHAR: "validacion_local", ERR_HTTP_INVALID_HEADER_VALUE: "validacion_local",
  ERR_INVALID_HTTP_TOKEN: "validacion_local", ERR_INVALID_URL: "validacion_local",
  ERR_UNESCAPED_CHARACTERS: "validacion_local", ERR_INVALID_PROTOCOL: "validacion_local",
  ERR_INVALID_ARG_TYPE: "validacion_local", ERR_INVALID_ARG_VALUE: "validacion_local",
  ERR_OUT_OF_RANGE: "validacion_local",
  ERR_HTTP_UNSUPPORTED_CONTENT_ENCODING: "formato_respuesta",
  ERR_BUFFER_TOO_LARGE: "limite_respuesta", Z_DATA_ERROR: "formato_respuesta", Z_BUF_ERROR: "formato_respuesta",
  ENOTFOUND: "dns", EAI_AGAIN: "dns",
  ECONNRESET: "conexion", ECONNREFUSED: "conexion", ECONNABORTED: "conexion",
  ENETUNREACH: "conexion", EHOSTUNREACH: "conexion", EPIPE: "conexion",
  EMFILE: "recursos_locales", ENFILE: "recursos_locales",
  ETIMEDOUT: "timeout", UND_ERR_CONNECT_TIMEOUT: "timeout",
  UND_ERR_HEADERS_TIMEOUT: "timeout", UND_ERR_BODY_TIMEOUT: "timeout",
  CERT_HAS_EXPIRED: "tls", CERT_NOT_YET_VALID: "tls",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "tls", UNABLE_TO_GET_ISSUER_CERT: "tls",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "tls", DEPTH_ZERO_SELF_SIGNED_CERT: "tls",
  SELF_SIGNED_CERT_IN_CHAIN: "tls", ERR_TLS_CERT_ALTNAME_INVALID: "tls",
  ERR_SSL_WRONG_VERSION_NUMBER: "tls", ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE: "tls",
  ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION: "tls", ERR_TLS_HANDSHAKE_TIMEOUT: "tls",
  ERR_OSSL_PEM_NO_START_LINE: "tls",
};
const NOMBRES = new Set(["Error", "TypeError", "RangeError", "SyntaxError", "AggregateError", "SystemError", "AbortError", "TimeoutError", "ErrorIa"]);

export function depurarErrorTransporte(error) {
  const tipoError = NOMBRES.has(error?.name) ? error.name : "Error";
  const pendientes = [error];
  const vistos = new Set();
  const codigos = [];
  // Causas y AggregateError se inspeccionan con un límite, incluso con ciclos.
  for (let i = 0; i < pendientes.length && i < 8; i++) {
    const actual = pendientes[i];
    if (!actual || typeof actual !== "object" || vistos.has(actual)) continue;
    vistos.add(actual);
    if (Object.hasOwn(CATEGORIAS, actual.code) && !codigos.includes(actual.code)) codigos.push(actual.code);
    if (actual.cause) pendientes.push(actual.cause);
    if (Array.isArray(actual.errors)) pendientes.push(...actual.errors.slice(0, 4));
  }
  const codigo = codigos[0] ?? (["AbortError", "TimeoutError"].includes(tipoError) ? tipoError : "TRANSPORTE");
  return { tipoError, codigo, codigosDetectados: codigos,
    categoria: CATEGORIAS[codigo] ?? (codigo === "TimeoutError" ? "timeout" : codigo === "AbortError" ? "cancelacion" : "sin_clasificar") };
}
