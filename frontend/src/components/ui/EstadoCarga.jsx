// Indicador de carga accesible (role="status") con el spinner de Bootstrap.
export default function EstadoCarga({ children, className = "" }) {
  return (
    <div className={`estado-carga ${className}`.trim()} role="status">
      <span className="spinner-border spinner-border-sm text-primary" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
