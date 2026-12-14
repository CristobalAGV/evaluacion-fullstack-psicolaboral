import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { canjearCodigoEntra } from "../services/authService";
import { consumirPkce } from "../utils/pkce";

// Callback del flujo OIDC: comprueba el state, canjea el código con el verificador PKCE y abre la sesión.
export default function EntraCallback() {
  const [parametros] = useSearchParams();
  const [error, setError] = useState("");
  const { establecerSesion } = useAuth();
  const navigate = useNavigate();
  const iniciado = useRef(false);

  useEffect(() => {
    if (iniciado.current) return;
    iniciado.current = true;
    const code = parametros.get("code");
    const verificador = consumirPkce(parametros.get("state"));
    const canje = code && verificador
      ? canjearCodigoEntra(code, verificador)
      : Promise.reject(new Error("La respuesta del proveedor no corresponde a este inicio de sesión. Vuelve a intentarlo."));
    canje
      .then((data) => {
        establecerSesion(data);
        navigate("/", { replace: true });
      })
      .catch((err) => setError(err.response?.data?.mensaje || (err.response ? "" : err.message) || "No se pudo completar el inicio de sesión corporativo."));
  }, [parametros, establecerSesion, navigate]);

  return (
    <div className="d-flex justify-content-center py-5 px-3">
      <div className="card shadow-sm" style={{ maxWidth: 440, width: "100%" }}>
        <div className="card-body p-4">
          {error ? (
            <>
              <div className="alert alert-danger" role="alert">{error}</div>
              <Link to="/login">Volver al inicio de sesión</Link>
            </>
          ) : (
            <p className="mb-0" role="status">
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              Completando el inicio de sesión corporativo…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
