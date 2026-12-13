// Validación del dominio corporativo para el acceso interno (analista, evaluador, jefatura, admin).
// Con DOMINIO_CORPORATIVO=aquachile.cl solo se registran e inician sesión correos de ese dominio.
// Como no hay autorización para usar cuentas reales de AquaChile, CUENTAS_PRUEBA_INTERNAS lista las
// cuentas de prueba autorizadas fuera del dominio (separadas por comas). En una implementación
// corporativa esta validación la haría Microsoft Entra ID con el inquilino de AquaChile.
// Sin DOMINIO_CORPORATIVO no se valida (pruebas automatizadas, demo aislada y desarrollo local).
const normalizar = (valor) => String(valor ?? "").trim().toLowerCase();

export function configuracionDominio(entorno = process.env) {
  const dominio = normalizar(entorno.DOMINIO_CORPORATIVO).replace(/^@/, "");
  if (!dominio) return null;
  const excepciones = normalizar(entorno.CUENTAS_PRUEBA_INTERNAS).split(",").map((c) => c.trim()).filter(Boolean);
  return { dominio, excepciones };
}

export function tipoAccesoInterno(correo, config = configuracionDominio()) {
  if (!config) return "sin_validacion";
  const normalizado = normalizar(correo);
  if (normalizado.endsWith(`@${config.dominio}`)) return "corporativo";
  if (config.excepciones.includes(normalizado)) return "cuenta_prueba";
  return null;
}

export const mensajeDominio = (config) =>
  `El acceso interno requiere un correo corporativo @${config.dominio} o una cuenta de prueba autorizada.`;
