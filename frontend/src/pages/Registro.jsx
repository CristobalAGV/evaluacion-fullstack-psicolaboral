import { useState } from "react";

import { useAuth } from "../context/AuthContext";
import CampoPassword from "../components/CampoPassword";
import AyudaDominio from "../components/AyudaDominio";
import useDominioCorporativo from "../hooks/useDominioCorporativo";
import NavegacionContextual from "../components/NavegacionContextual";
import FormularioProtegido from "../components/FormularioProtegido";

export default function Registro() {
  const politicaDominio = useDominioCorporativo();
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState("analista");
  const [error, setError] = useState("");
  const { registrarUsuario } = useAuth();
  const [guardando, setGuardando] = useState(false);
  const [exito, setExito] = useState("");
  const [revisionGuardada, setRevisionGuardada] = useState(0);

  async function handleSubmit(e) {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    setError("");
    setExito("");
    try {
      await registrarUsuario(nombre, correo, password, rol);
      setExito("Usuario creado correctamente");
      setRevisionGuardada((revision) => revision + 1);
    } catch (err) {
      setError(err.response?.data?.mensaje || "Error al registrar usuario");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="admin-form-shell">
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Usuarios", a: "/usuarios" }, { texto: "Crear usuario" }]}
        regreso={{ texto: "Volver a usuarios", a: "/usuarios" }} />
      <div className="admin-form">
        <div className="card shadow-sm">
          <div className="card-body p-4">
            <p className="kicker">Administración de accesos</p>
            <h1 className="h4 mb-4">Crear usuario</h1>
            {exito && <div className="alert alert-success" role="status">{exito}</div>}
            <FormularioProtegido onSubmit={handleSubmit} revisionGuardada={revisionGuardada} className="d-grid gap-3">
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
                  aria-describedby={politicaDominio ? "registro-ayuda-dominio" : undefined}
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  className="form-control"
                />
                <AyudaDominio id="registro-ayuda-dominio" politica={politicaDominio} />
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
                  <option value="jefatura">Jefatura (solo consulta)</option>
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
            </FormularioProtegido>
          </div>
        </div>
      </div>
    </div>
  );
}
