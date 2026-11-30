import { Link } from "react-router-dom";
import "./NavegacionContextual.css";

export default function NavegacionContextual({ migas, regreso }) {
  return <div className="context-navigation">
    <nav aria-label="Ruta de navegación">
      <ol className="context-breadcrumb">
        {migas.map(({ texto, a }, indice) => <li key={`${texto}-${indice}`}>
          {a ? <Link to={a}>{texto}</Link> : <span aria-current="page">{texto}</span>}
        </li>)}
      </ol>
    </nav>
    {regreso && <Link className="context-back btn btn-outline-secondary" to={regreso.a}>
      <span aria-hidden="true">←</span><span>{regreso.texto}</span>
    </Link>}
  </div>;
}
