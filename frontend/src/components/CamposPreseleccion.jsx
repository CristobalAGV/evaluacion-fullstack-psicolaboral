import { useId } from "react";
import { grupos } from "../config/camposPreseleccion";

export default function CamposPreseleccion({
  grupo, datos = {}, requisitos = {}, mostrarOpcionales = false,
  obligatorios = {}, mensajes = {}, alCambiar,
}) {
  const prefijo = useId();
  return <div className="row g-2">
    {grupos[grupo].map(([campo, etiqueta, tipo, multiple]) => {
      const nombre = `${grupo}.${campo}`;
      const actual = datos[campo];
      if (tipo === "check") return <label key={campo} className="col-md-6">
        <input className="form-check-input me-2" type="checkbox" name={nombre} defaultChecked={actual} />{etiqueta}
      </label>;
      const opciones = tipo === "siNo" ? [["si", "Sí"], ["no", "No"]] : tipo;
      const obligatorio = Boolean(obligatorios[campo]);
      const error = mensajes[nombre];
      const id = `${prefijo}-${campo}`;
      const ayuda = requisitos[campo]?.length > 0;
      const atributos = {
        id, name: nombre, required: obligatorio,
        "aria-invalid": Boolean(error),
        "aria-describedby": [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
        "data-mensaje-requerido": obligatorios[campo]?.requerido,
        "data-mensaje-invalido": obligatorios[campo]?.invalido,
        onChange: () => alCambiar?.(nombre),
      };
      return <div key={campo} className="col-md-6">
        <label htmlFor={id} className="form-label mb-0">
          {etiqueta}{obligatorio ? " *" : mostrarOpcionales && " (opcional)"}
        </label>
        {Array.isArray(opciones) ? (
          <select {...atributos} className={`form-select${error ? " is-invalid" : ""}`} multiple={multiple}
            defaultValue={multiple ? (actual ?? []) : tipo === "siNo" ? (actual == null ? "" : actual ? "si" : "no") : actual ?? ""}>
            {!multiple && <option value="">Sin especificar</option>}
            {multiple && grupo === "antecedentes" && <option value="ninguna">Ninguna</option>}
            {opciones.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        ) : <input {...atributos} className={`form-control${error ? " is-invalid" : ""}`} type={tipo === "numero" ? "number" : "text"}
          {...(tipo === "numero" ? { min: 0, max: 70, step: "any" } : { maxLength: tipo === "lista" ? 2000 : 100 })}
          defaultValue={Array.isArray(actual) ? actual.length ? actual.join(", ") : grupo === "antecedentes" ? "Ninguno" : "" : actual} />}
        {error && <div id={`${id}-error`} className="invalid-feedback">{error}</div>}
        {ayuda && <span id={`${id}-ayuda`} className="form-text">La oferta solicita: {requisitos[campo].join(", ")}</span>}
      </div>;
    })}
  </div>;
}
