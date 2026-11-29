// Iconografía del prototipo: trazos simples de 24×24, sin dependencias externas.
// Son decorativos (aria-hidden): el texto que los acompaña es el que se anuncia.
const TRAZOS = {
  inicio: "M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9",
  panel: "M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z",
  ofertas: "M4 7h16v12H4zM9 7V5h6v2M4 12h16",
  nueva: "M12 5v14M5 12h14",
  usuario: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5",
  usuarioMas: "M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 20c1.4-3.3 4.2-5 7.5-5 1.6 0 3 .4 4.2 1.1M18 14v6M15 17h6",
  salir: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  buscar: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  ubicacion: "M12 21s-6-5.3-6-10.5A6 6 0 0 1 18 10.5C18 15.7 12 21 12 21zM12 12.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  modalidad: "M3 5h18v11H3zM8 20h8M12 16v4",
  calendario: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  documento: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  subir: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  descargar: "M12 4v12M7 11l5 5 5-5M4 20h16",
  check: "M5 12.5l4.5 4.5L19 7",
  checkCirculo: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.7 2.7L16 9.8",
  alerta: "M12 3 2.5 20h19zM12 10v4M12 17h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  ia: "M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM18.5 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9zM6 15l.7 1.6 1.6.7-1.6.7L6 19.6l-.7-1.6-1.6-.7 1.6-.7z",
  persona: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5",
  equipo: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 11a2.5 2.5 0 1 0 0-5M3 19c1-3 3.4-4.5 6-4.5s5 1.5 6 4.5M16 14.6c2.2.2 3.9 1.6 4.6 4.4",
  correo: "M3 6h18v12H3zM3 7l9 6 9-6",
  telefono: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z",
  maletin: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  lista: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  filtro: "M4 5h16l-6 7.5V19l-4-2v-4.5z",
  carpeta: "M3 6h6l2 2h10v11H3z",
  escudo: "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z",
  bandera: "M5 21V4M5 4h12l-2 4 2 4H5",
  flecha: "M5 12h14M13 6l6 6-6 6",
  volver: "M19 12H5M11 6l-6 6 6 6",
  ojo: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  ojoCerrado: "M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2",
  candado: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  ola: "M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M7 10l5-6 5 6",
  dinero: "M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 10v4M18 10v4",
  estrella: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  objetivo: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  libro: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16M8 7h7",
  herramienta: "M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.5-2.5z",
  regalo: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1zm0 0c1.5-3 5-3 5-1s-3 1-5 1z",
  editar: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  archivo: "M4 4h16v4H4zM5 8v12h14V8M10 12h4",
  publicar: "M12 15V4M7 9l5-5 5 5M5 20h14",
  ocultar: "M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6",
  menu: "M4 7h16M4 12h16M4 17h16",
  grafico: "M4 20V10M10 20V4M16 20v-7M22 20H2",
};

export default function Icono({ nombre, tamano = 18, className = "", grosor = 1.8 }) {
  const trazo = TRAZOS[nombre];
  if (!trazo) return null;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || undefined}
      aria-hidden="true"
      focusable="false"
    >
      <path d={trazo} />
    </svg>
  );
}
