import { useAuth } from "../context/AuthContext";

// Jefatura solo consulta: lo dice en cada pantalla donde los demás roles ven acciones de gestión.
// El backend aplica la misma regla (403 en escrituras y documentos privados).
export default function AvisoSoloConsulta({ className = "" }) {
  const { usuario } = useAuth();
  if (usuario?.rol !== "jefatura") return null;
  return (
    <p className={`small text-secondary border rounded px-3 py-2 ${className}`.trim()} role="note">
      <strong>Acceso de jefatura: solo consulta.</strong> Puedes revisar el avance, la agenda, la carga de los
      evaluadores y los resultados. Los documentos privados (CV e informes) y las acciones de gestión quedan
      reservados a analistas y evaluadores.
    </p>
  );
}
