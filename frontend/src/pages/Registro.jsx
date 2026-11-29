import { useState } from "react";

import { useAuth } from "../context/AuthContext";
import CampoPassword from "../components/CampoPassword";

export default function Registro() {
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState("analista");
  const [error, setError] = useState("");
  const { registrarUsuario } = useAuth();
  const [guardando, setGuardando] = useState(false);
  const [exito, setExito] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    setError("");
    setExito("");
    try {
      await registrarUsuario(nombre, correo, password, rol);
      setExito("Usuario creado correctamente");
    } catch (err) {
      setError(err.response?.data?.mensaje || "Error al registrar usuario");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="admin-form-shell">
      <div className="admin-form">
        <div className="card shadow-sm">
          <div className="card-body p-4">
            <p className="kicker">Administración de accesos</p>
            <h1 className="h4 mb-4">Crear usuario</h1>
            {exito && <div className="alert alert-success" role="status">{exito}</div>}
            <form onSubmit={handleSubmit} className="d-grid gap-3">
              <div>
                <label htmlFor="registro-nombre" className="form-label">
                  Nombre
                </label>
                <input
                  id="registro-nombre"
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  required
                  className="form-control"
                />
              </div>
              <div>
                <label htmlFor="registro-correo" className="form-label">
                  Correo
                </label>
                <input
                  id="registro-correo"
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  className="form-control"
                />
              </div>
              <CampoPassword
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
              />
              <div>
                <label htmlFor="registro-rol" className="form-label">
                  Rol
                </label>
                <select
                  id="registro-rol"
                  value={rol}
                  onChange={(e) => setRol(e.target.value)}
                  className="form-select"
                >
                  <option value="analista">Analista</option>
                  <option value="evaluador">Evaluador</option>
                </select>
              </div>
              {error && (
                <div className="alert alert-danger mb-0" role="alert">
                  {error}
                </div>
              )}
              <button type="submit" disabled={guardando} className="btn btn-primary">
                {guardando ? "Creando usuario…" : "Crear usuario"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
