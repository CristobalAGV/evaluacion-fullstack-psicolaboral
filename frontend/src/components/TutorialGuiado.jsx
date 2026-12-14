import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { pasosTutorial } from "../config/tutorial";

const MARGEN = 8;
const ANCHO = 360;

function rectVisible(selector) {
  if (!selector) return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? rect : null;
}

// Posición de la tarjeta: a la derecha del elemento si cabe; si no, debajo; si no hay elemento, centrada.
function posicionTarjeta(rect) {
  if (!rect) return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
  const ancho = Math.min(ANCHO, window.innerWidth - 2 * MARGEN);
  if (rect.right + MARGEN * 2 + ancho <= window.innerWidth) {
    return { top: Math.max(MARGEN, Math.min(rect.top, window.innerHeight - 260)), left: rect.right + MARGEN * 2 };
  }
  return {
    top: Math.min(rect.bottom + MARGEN * 2, window.innerHeight - 260),
    left: Math.max(MARGEN, Math.min(rect.left, window.innerWidth - ancho - MARGEN)),
  };
}

// Recorrido guiado sobre la interfaz: destaca un elemento por paso y explica qué hace.
// Se navega con Anterior/Siguiente; Escape u "Omitir" lo cierran.
export default function TutorialGuiado({ rol, onCerrar }) {
  const [pasos] = useState(() => pasosTutorial(rol));
  const [indice, setIndice] = useState(0);
  // Al cambiar el tamaño o desplazar la página se vuelve a dibujar para medir de nuevo el elemento.
  const [, setMedicion] = useState(0);
  const tarjeta = useRef(null);
  const idTitulo = useId();
  const paso = pasos[indice];
  const ultimo = indice === pasos.length - 1;
  const rect = rectVisible(paso.objetivo);

  useLayoutEffect(() => {
    if (paso.objetivo) document.querySelector(paso.objetivo)?.scrollIntoView?.({ block: "nearest" });
  }, [paso.objetivo]);

  useEffect(() => {
    const medir = () => setMedicion((n) => n + 1);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, []);

  useEffect(() => { tarjeta.current?.focus(); }, [indice]);

  useEffect(() => {
    const alTeclear = (e) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);

  return (
    <div className="tutorial-capa">
      {rect ? (
        <div className="tutorial-foco" aria-hidden="true" style={{
          top: rect.top - MARGEN / 2, left: rect.left - MARGEN / 2, width: rect.width + MARGEN, height: rect.height + MARGEN,
        }} />
      ) : <div className="tutorial-fondo" aria-hidden="true" />}
      <div ref={tarjeta} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1}
        className="card shadow tutorial-tarjeta" style={{ ...posicionTarjeta(rect), width: Math.min(ANCHO, window.innerWidth - 2 * MARGEN) }}>
        <div className="card-body d-grid gap-2">
          <p className="small text-secondary mb-0">Tutorial · paso {indice + 1} de {pasos.length}</p>
          <h2 id={idTitulo} className="h5 mb-0">{paso.titulo}</h2>
          <p className="mb-1">{paso.texto}</p>
          <div className="progress" role="progressbar" aria-label="Avance del tutorial"
            aria-valuenow={indice + 1} aria-valuemin={1} aria-valuemax={pasos.length} style={{ height: 4 }}>
            <div className="progress-bar" style={{ width: `${((indice + 1) / pasos.length) * 100}%` }} />
          </div>
          <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mt-1">
            <button type="button" className="btn btn-link btn-sm px-0" onClick={onCerrar}>
              {ultimo ? "Cerrar" : "Omitir tutorial"}
            </button>
            <div className="d-flex gap-2">
              {indice > 0 && (
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setIndice(indice - 1)}>Anterior</button>
              )}
              <button type="button" className="btn btn-primary btn-sm" onClick={() => (ultimo ? onCerrar() : setIndice(indice + 1))}>
                {ultimo ? "Finalizar" : "Siguiente"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
