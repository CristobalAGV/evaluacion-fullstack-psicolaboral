// Resultado final de una solicitud finalizada. Usa las variantes suaves del tema (styles/tema.css).
const CLASES = { Aprobada: "estado-finalizada", Rechazada: "estado-rechazada" };

export default function InsigniaResultado({ resultado }) {
  if (!resultado) return null;
  return (
    <span className={`badge ${CLASES[resultado] || "estado-neutro"}`}>
      {resultado}
    </span>
  );
}
