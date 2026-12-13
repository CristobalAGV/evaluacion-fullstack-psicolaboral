import { useEffect, useState } from "react";
import { obtenerPoliticaDominio } from "../services/authService";

// Si el servidor no responde, el formulario funciona igual: el backend sigue validando.
export default function useDominioCorporativo() {
  const [politica, setPolitica] = useState(null);
  useEffect(() => {
    let activo = true;
    obtenerPoliticaDominio()
      .then((datos) => { if (activo && datos?.dominio) setPolitica(datos); })
      .catch(() => {});
    return () => { activo = false; };
  }, []);
  return politica;
}
