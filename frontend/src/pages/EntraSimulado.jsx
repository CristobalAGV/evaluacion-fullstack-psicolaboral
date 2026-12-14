import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import CampoPassword from "../components/CampoPassword";
import { autorizarEntraSimulado } from "../services/authService";

// Pantalla del PROVEEDOR DE IDENTIDAD SIMULADO. En producción esta página sería la de inicio de
// sesión de Microsoft (login.microsoftonline.com); aquí la sirve la propia aplicación, con un aviso
// visible, y autentica contra las cuentas locales con las mismas reglas que el login.
export default function EntraSimulado() {
  const [parametros] = useSearchParams();
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const codeChallenge = parametros.get("code_challenge");
  const state = parametros.get("state");
  const valida = codeChallenge && state && parametros.get("code_challenge_method") === "S256";

  async function handleSubmit(e) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    try {
      const { code } = await autorizarEntraSimulado({ correo, password, codeChallenge, codeChallengeMethod: "S256", state });
      navigate(`/auth/entra/callback?${new URLSearchParams({ code, state })}`, { replace: true });
    } catch (err) {
      setError(err.response?.data?.mensaje || "No se pudo iniciar sesión");
      setEnviando(false);
    }
  }

  return (
    <div className="d-flex justify-content-center py-5 px-3">
      <div className="card shadow-sm" style={{ maxWidth: 440, width: "100%" }}>
        <div className="card-body p-4 d-grid gap-3">
          <div className="alert alert-warning mb-0 small" role="note">
            <strong>Simulación.</strong> Esta pantalla representa al proveedor de identidad corporativo
            (Microsoft Entra ID, inquilino <code>aquachile.onmicrosoft.com</code>). No es una página de
            Microsoft y no envía datos fuera de esta aplicación.
          </div>
          <div>
            <span className="kicker">Proveedor de identidad · simulado</span>
            <h1 className="h4 mb-0">Inicia sesión con tu cuenta corporativa</h1>
          </div>
          {!valida ? (
            <div className="alert alert-danger mb-0" role="alert">
              Solicitud de inicio de sesión inválida. <Link to="/login">Vuelve al acceso interno</Link>.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="d-grid gap-3">
              <div>
                <label htmlFor="entra-correo" className="form-label">Correo corporativo</label>
                <input id="entra-correo" type="email" autoComplete="username" required className="form-control"
                  value={correo} onChange={(e) => setCorreo(e.target.value)} />
              </div>
              <CampoPassword value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
              <button type="submit" className="btn btn-primary" disabled={enviando}>
                {enviando ? "Verificando…" : "Iniciar sesión"}
              </button>
              <Link to="/login" className="small">Cancelar y volver</Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
