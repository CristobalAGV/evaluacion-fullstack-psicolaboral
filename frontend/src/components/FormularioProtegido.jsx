import { useLayoutEffect, useRef } from "react";
import { useInRouterContext, useLocation } from "react-router-dom";

function contenido(formulario) {
  return JSON.stringify([...formulario.elements]
    .filter((campo) => ["INPUT", "SELECT", "TEXTAREA"].includes(campo.tagName) && campo.type !== "hidden")
    .map((campo) => {
      if (campo.type === "file") return [...campo.files].map(({ name, size, lastModified }) => [name, size, lastModified]);
      if (["checkbox", "radio"].includes(campo.type)) return [campo.value, campo.checked];
      if (campo.multiple) return [...campo.selectedOptions].map(({ value }) => value);
      return campo.value;
    }));
}

// Protege los enlaces de salida y el cierre/recarga del documento. El diálogo nativo
// conserva teclado y foco; los enlaces siguen siendo Link con destinos explícitos.
export default function FormularioProtegido(props) {
  const enRouter = useInRouterContext();
  return enRouter ? <FormularioEnRouter {...props} /> : <FormularioBase {...props} />;
}

function FormularioEnRouter(props) {
  const ubicacion = useLocation();
  return <FormularioBase {...props} ubicacion={ubicacion} />;
}

function FormularioBase({ revisionGuardada = 0, ubicacion, elemento: Elemento = "form", habilitado = true, cambiosPendientes = false, children, ...props }) {
  const formularioRef = useRef(null);
  const base = useRef("");
  const ubicacionRef = useRef(ubicacion);
  const habilitadoRef = useRef(habilitado);
  const pendientesRef = useRef(cambiosPendientes);
  useLayoutEffect(() => { ubicacionRef.current = ubicacion; habilitadoRef.current = habilitado; pendientesRef.current = cambiosPendientes; });
  useLayoutEffect(() => {
    base.current = contenido(formularioRef.current);
  }, [revisionGuardada]);

  useLayoutEffect(() => {
    const formulario = formularioRef.current;
    const tieneCambios = () => habilitadoRef.current && (pendientesRef.current || contenido(formulario) !== base.current);
    const confirmar = (evento) => {
      if (evento.aquachileSalidaConfirmada || !tieneCambios()) return;
      if (window.confirm("Tienes cambios sin guardar. ¿Quieres salir y descartarlos?")) {
        evento.aquachileSalidaConfirmada = true;
      } else {
        evento.preventDefault();
        evento.stopImmediatePropagation();
      }
    };
    const alNavegar = (evento) => {
      if (evento.defaultPrevented || evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
      const enlace = evento.target.closest?.("a[href]");
      if (enlace) {
        if ((enlace.target && enlace.target !== "_self") || enlace.hasAttribute("download")) return;
        const destino = new URL(enlace.href, window.location.href);
        const actual = ubicacionRef.current || window.location;
        if (enlace.getAttribute("href").startsWith("#") || (destino.origin === window.location.origin && destino.pathname === actual.pathname && destino.search === actual.search)) return;
        confirmar(evento);
        return;
      }
      const cancelar = evento.target.closest?.("[data-descartar-cambios], .btn-close");
      const modal = formulario.closest('[role="dialog"]');
      if ((cancelar && (formulario.contains(cancelar) || modal?.contains(cancelar))) || modal === evento.target) confirmar(evento);
    };
    const alCerrarDocumento = (evento) => {
      if (tieneCambios()) { evento.preventDefault(); evento.returnValue = ""; }
    };
    const alCerrarModal = (evento) => {
      if (evento.key === "Escape" && formulario.closest('[role="dialog"]')) confirmar(evento);
    };
    document.addEventListener("click", alNavegar, true);
    document.addEventListener("keydown", alCerrarModal, true);
    window.addEventListener("beforeunload", alCerrarDocumento);
    return () => {
      document.removeEventListener("click", alNavegar, true);
      document.removeEventListener("keydown", alCerrarModal, true);
      window.removeEventListener("beforeunload", alCerrarDocumento);
    };
  }, []);
  return <Elemento ref={formularioRef} {...props}>{children}</Elemento>;
}
