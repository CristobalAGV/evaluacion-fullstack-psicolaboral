// Error compartido por proveedores, servicio y controladores.
export class ErrorIa extends Error {
  constructor(mensaje, estado = 502, diagnostico = {}) {
    super(mensaje);
    this.name = "ErrorIa";
    this.estado = estado;
    Object.assign(this, diagnostico);
  }
}
