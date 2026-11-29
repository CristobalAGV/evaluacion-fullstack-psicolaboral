export class ErrorResend extends Error {
  constructor(codigo, estado) {
    super(codigo);
    this.codigo = codigo;
    this.estado = estado;
  }
}

export function crearTransporteResend(peticion, timeoutMs = 4000) {
  return async ({ apiKey, from, to, mensaje, claveIdempotencia }) => {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const respuesta = await peticion("https://api.resend.com/emails", {
        method: "POST", redirect: "error", signal,
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": claveIdempotencia },
        body: JSON.stringify({ from, to: [to], subject: mensaje.subject, html: mensaje.html, text: mensaje.text }),
      });
      if (!respuesta.ok) throw new ErrorResend("PROVEEDOR_RECHAZO", respuesta.status);
      const { id } = await respuesta.json();
      if (typeof id !== "string" || !/^[a-z0-9-]{1,100}$/i.test(id)) throw new ErrorResend("RESPUESTA_INVALIDA");
      return id;
    } catch (error) {
      if (signal.aborted || error.name === "TimeoutError") throw new ErrorResend("TIMEOUT");
      if (error instanceof ErrorResend) throw error;
      throw new ErrorResend(error instanceof SyntaxError ? "RESPUESTA_INVALIDA" : "ERROR_TRANSPORTE");
    }
  };
}
