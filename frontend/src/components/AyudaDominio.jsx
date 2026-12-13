// Texto de ayuda bajo el campo de correo cuando el servidor exige el dominio corporativo.
export default function AyudaDominio({ id, politica }) {
  if (!politica?.dominio) return null;
  return (
    <div id={id} className="form-text">
      Usa tu correo corporativo @{politica.dominio}
      {politica.cuentasPrueba && " o una cuenta de prueba autorizada"}.
    </div>
  );
}
