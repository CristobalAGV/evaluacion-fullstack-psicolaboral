import { motivoPreseleccion } from "../config/preseleccion";

// Motivo de una preselección no superada, en una línea pequeña: "Falta: Licencia de conducir y 1 más"
// o "Sin información: Experiencia mínima: 3 años". No muestra nada cuando cumple.
// bloque: como párrafo (tarjetas del panel); si no, en línea junto a la insignia (cabecera del detalle).
export default function MotivoPreseleccion({ preseleccion, bloque = false }) {
  const motivo = motivoPreseleccion(preseleccion);
  if (!motivo) return null;
  const Etiqueta = bloque ? "p" : "span";
  return <Etiqueta className={`small motivo-preseleccion${bloque ? " mb-0" : ""}`}>{motivo}</Etiqueta>;
}
