import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import CampoPassword from "../components/CampoPassword";
import AyudaDominio from "../components/AyudaDominio";
import useDominioCorporativo from "../hooks/useDominioCorporativo";
import AccesoEntra from "../components/AccesoEntra";

export default function Login() {
  const politicaDominio = useDominioCorporativo();
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const { iniciarSesion, mensajeSesion } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setError("");
    try {
      await iniciarSesion(correo, password);
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.mensaje || "Error al iniciar sesión");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="login-grid">
      <section className="login-story">
        <p className="kicker">Portal de talento</p>
        <p className="story-title">Personas y oportunidades <em>desde el sur.</em></p>
        <Link to="/ofertas" className="story-link">Explorar oportunidades <span aria-hidden="true">↗</span></Link>
        <img src="/fiordo.svg" alt="" />
      </section>
      <div className="login-form">
        <div className="card shadow-sm">
          <div className="card-body p-4">
            <span className="kicker">Acceso interno</span>
            <h1 className="h4 mb-4">Iniciar sesión</h1>
            {mensajeSesion && (
              <div className="alert alert-warning" role="alert">
                {mensajeSesion}
              </div>
            )}
            <form onSubmit={handleSubmit} className="d-grid gap-3">
              <div>
                <label htmlFor="login-correo" className="form-label">
                  Correo
                </label>
                <input
                  id="login-correo"
                  aria-describedby={politicaDominio ? "login-ayuda-dominio" : undefined}
                  type="email" autoComplete="username"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  className="form-control"
                />
                <AyudaDominio id="login-ayuda-dominio" politica={politicaDominio} />
              </div>
              <CampoPassword
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              {error && (
                <div className="alert alert-danger mb-0" role="alert">
                  {error}
                </div>
              )}
              <button type="submit" disabled={enviando} className="btn btn-primary">
                {enviando ? "Ingresando…" : "Ingresar"}
              </button>
            </form>
            <div className="mt-3"><AccesoEntra /></div>
            <p className="mt-4 mb-0 small text-body-secondary">
              ¿Quieres postular a un cargo? <Link to="/postular">Postula aquí</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
