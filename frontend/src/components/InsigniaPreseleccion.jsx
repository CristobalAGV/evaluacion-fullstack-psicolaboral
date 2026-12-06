import { estadosPreseleccion } from "../config/preseleccion";

// Preselección y coincidencia en una sola insignia suave: "Cumple · 90 %".
export default function InsigniaPreseleccion({ preseleccion }) {
  const estado = estadosPreseleccion[preseleccion?.estadoPreseleccion];
  if (!estado) return null;
  return (
    <span className={`badge ${estado.clase}`}>
      {estado.insignia} · {preseleccion.porcentajeCoincidencia} %
    </span>
  );
}
