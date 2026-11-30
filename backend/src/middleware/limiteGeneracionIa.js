// Servicio: principal <=90 s + respaldo <=45 s. Ruta: 140 s. Cliente: 145 s.
// Sólo se aplica a generaciones IA, sin cambiar los demás endpoints.
export const LIMITE_RUTA_IA_MS = 140_000;

export function limiteGeneracionIa(req, res, next) {
  const controlador = new AbortController();
  req.signalIa = controlador.signal;
  const cancelar = () => { if (!res.writableEnded) controlador.abort(); };
  const limpiar = () => {
    clearTimeout(timer);
    req.removeListener("aborted", cancelar);
    res.removeListener("close", cerrar);
    res.removeListener("finish", limpiar);
  };
  const cerrar = () => { cancelar(); limpiar(); };
  const timer = setTimeout(() => {
    controlador.abort();
    if (!res.headersSent && !res.destroyed) res.status(504).json({
      mensaje: "La generación con IA alcanzó el límite de tiempo local. Tus apuntes se mantienen. Vuelve a intentarlo.",
    });
    limpiar();
  }, LIMITE_RUTA_IA_MS);
  req.once("aborted", cancelar);
  res.once("close", cerrar);
  res.once("finish", limpiar);
  next();
}
