// Marca del prototipo: símbolo de ola original + "AquaChile EA3" y el nombre del producto.
// No reproduce el logotipo corporativo: es una composición propia para la demostración académica.
export function SimboloOla({ tamano = 22 }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M2.5 14.5c2.4 0 2.4-2 4.8-2s2.4 2 4.7 2 2.4-2 4.7-2 2.4 2 4.8 2" />
      <path d="M2.5 19c2.4 0 2.4-2 4.8-2s2.4 2 4.7 2 2.4-2 4.7-2 2.4 2 4.8 2" opacity="0.6" />
      <path d="M6.5 10 12 4l5.5 6" />
    </svg>
  );
}

// "producto" es el texto que las pruebas y los lectores reconocen como nombre de la aplicación.
export default function Marca({ producto = "Evaluación Psicolaboral", clara = false }) {
  return (
    <span className={`marca${clara ? " marca-clara" : ""}`}>
      <span className="marca-simbolo"><SimboloOla /></span>
      <span className="marca-textos">
        <span className="marca-nombre">
          Aqua<span className="marca-acento">Chile</span> <span className="fw-normal">EA3</span>
        </span>
        <span className="marca-producto">{producto}</span>
      </span>
    </span>
  );
}
