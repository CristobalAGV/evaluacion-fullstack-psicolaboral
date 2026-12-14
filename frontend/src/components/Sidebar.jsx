import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { enlacesPara } from "../layouts/enlaces";

// Menú lateral de escritorio. NavLink agrega la clase "active" al enlace de la ruta actual.
// "end" evita que Inicio ("/") quede activo en todas las rutas.
const iconos = {
  "/": "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "/panel": "M3 4h5v16H3z M10 4h5v11h-5z M17 4h4v8h-4z",
  "/gestion/ofertas": "M3 7h18v13H3z M8 7V4h8v3 M3 12q9 5 18 0",
  "/solicitudes/nueva": "M5 3h10l4 4v14H5z M8 13h8 M12 9v8",
  "/registro": "M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M3 20q1-10 13-5 M19 12v8 M15 16h8",
};

export default function Sidebar() {
  const { usuario } = useAuth();
  const enlaces = usuario ? enlacesPara(usuario.rol) : [];

  return (
    <aside className="sidebar bg-white border-end p-3" aria-label="Menú lateral" data-tutorial="menu">
      <p className="rail-label">Espacio de trabajo</p>
      <ul className="nav nav-pills flex-column gap-1">
        {enlaces.map((enlace) => (
          <li key={enlace.a} className="nav-item">
            <NavLink to={enlace.a} end className="nav-link" data-tutorial={`enlace-${enlace.a}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={iconos[enlace.a]} /></svg>
              {enlace.texto}
            </NavLink>
          </li>
        ))}
      </ul>
    </aside>
  );
}
