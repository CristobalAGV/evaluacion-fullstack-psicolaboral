import Marca from "./Marca";
import { Link, useLocation } from "react-router-dom";

// Barra de las páginas públicas: la marca y el enlace que corresponde a la pantalla actual
// Las cuentas internas las crea un admin desde la zona privada.
// En /postular entra un candidato externo, así que solo se muestra la marca.
export default function NavbarPublico() {
  const { pathname } = useLocation();
  const soloMarca = pathname === "/postular";
  const enRegistro = pathname === "/registro";
  const enLogin = pathname === "/login";

  return (
    <nav aria-label="Navegación pública" className="navbar bg-white border-bottom">
      <div className="container-fluid">
        <Link to={soloMarca ? "/postular" : "/login"} className="navbar-brand fw-semibold">
          <Marca />
        </Link>
        {!soloMarca && (
          <div className="d-flex align-items-center gap-2">
            <Link to="/ofertas" className="btn btn-outline-primary btn-sm">Ofertas laborales</Link>
            {!enLogin && (
              <Link to="/login" className={enRegistro ? "btn btn-primary btn-sm" : "btn btn-outline-primary btn-sm"}>
                Iniciar sesión
              </Link>
            )}

          </div>
        )}
      </div>
    </nav>
  );
}
