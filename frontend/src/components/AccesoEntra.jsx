import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { obtenerConfiguracionEntra } from "../services/authService";
import { iniciarPkce } from "../utils/pkce";

// Botón "Ingresar con cuenta corporativa". Solo aparece si el servidor tiene habilitado Entra ID
// (en este MVP, en modo simulado). Inicia el flujo OIDC con PKCE hacia el proveedor.
export default function AccesoEntra() {
  const [config, setConfig] = useState(null);
  const [iniciando, setIniciando] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let activo = true;
    obtenerConfiguracionEntra()
      .then((datos) => { if (activo && datos?.modo) setConfig(datos); })
      .catch(() => {});
    return () => { activo = false; };
  }, []);

  if (!config) return null;

  async function iniciar() {
    setIniciando(true);
    const { codeChallenge, state } = await iniciarPkce();
    const parametros = new URLSearchParams({ code_challenge: codeChallenge, code_challenge_method: "S256", state });
    navigate(`/entra/simulado?${parametros}`);
  }

  return (
    <div className="d-grid gap-2">
      <div className="d-flex align-items-center gap-2 text-body-secondary small" aria-hidden="true">
        <hr className="flex-grow-1 my-0" /> o <hr className="flex-grow-1 my-0" />
      </div>
      <button type="button" className="btn btn-outline-primary" onClick={iniciar} disabled={iniciando}>
        Ingresar con Microsoft Entra ID
      </button>
      <p className="small text-body-secondary mb-0">
        Inicio de sesión único <strong>simulado</strong> para la demostración: no se conecta a Microsoft.
      </p>
    </div>
  );
}
