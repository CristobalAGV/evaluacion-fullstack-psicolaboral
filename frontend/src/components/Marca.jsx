import logo from "../assets/aquachile-logo.png";

// Marca: logo oficial de AquaChile (solo recortado en sus márgenes transparentes) y el
// nombre del producto. El tamaño lo fija .marca-logo en styles/tema.css (altura fija, ancho auto).
export default function Marca() {
  return <span className="marca">
    <img src={logo} alt="AquaChile" className="marca-logo" />
    <small className="marca-producto">Evaluación Psicolaboral</small>
  </span>;
}
