import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import NavegacionContextual from "../components/NavegacionContextual";
import { NOMBRES_ROL } from "../layouts/enlaces";
import { cambiarEstadoUsuario, eliminarUsuario, listarGestionUsuarios } from "../services/usuarioService";

const errorApi = (error) => error.response?.data?.mensaje || "No se pudo completar la operación.";

// Administración de cuentas internas. Desactivar conserva el nombre en el historial de las
// solicitudes; eliminar solo se ofrece para cuentas que no aparecen en ningún registro.
export default function Usuarios() {
  const { usuario: actual } = useAuth();
  const [usuarios, setUsuarios] = useState(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(null);

  const cargar = useCallback(() => listarGestionUsuarios()
    .then((datos) => setUsuarios(datos))
    .catch((err) => setError(errorApi(err))), []);

  useEffect(() => { cargar(); }, [cargar]);

  async function ejecutar(accion, mensaje) {
    setOcupado(true);
    setError("");
    setAviso("");
    try {
      await accion();
      setAviso(mensaje);
      setConfirmar(null);
      await cargar();
    } catch (err) {
      setError(errorApi(err));
    } finally {
      setOcupado(false);
    }
  }

  const activos = usuarios?.filter((u) => u.activo).length ?? 0;

  function acciones(u) {
    if (u._id === actual?.id) return <span className="text-secondary small">Tu cuenta</span>;
    if (confirmar?.id === u._id) {
      const eliminar = confirmar.accion === "eliminar";
      return (
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm btn-danger" disabled={ocupado}
            onClick={() => ejecutar(eliminar ? () => eliminarUsuario(u._id) : () => cambiarEstadoUsuario(u._id, false),
              eliminar ? `Se eliminó la cuenta de ${u.nombre}.` : `Se desactivó la cuenta de ${u.nombre}. Ya no puede iniciar sesión.`)}>
            {eliminar ? "Confirmar eliminación" : "Confirmar desactivación"}
          </button>
          <button type="button" className="btn btn-sm btn-secondary" disabled={ocupado} onClick={() => setConfirmar(null)}>Cancelar</button>
        </div>
      );
    }
    return (
      <div className="d-flex flex-wrap gap-2">
        {u.activo
          ? <button type="button" className="btn btn-sm btn-outline-secondary" disabled={ocupado}
            aria-label={`Desactivar a ${u.nombre}`} onClick={() => setConfirmar({ id: u._id, accion: "desactivar" })}>Desactivar</button>
          : <button type="button" className="btn btn-sm btn-outline-primary" disabled={ocupado}
            aria-label={`Reactivar a ${u.nombre}`} onClick={() => ejecutar(() => cambiarEstadoUsuario(u._id, true), `Se reactivó la cuenta de ${u.nombre}.`)}>Reactivar</button>}
        {u.eliminable && <button type="button" className="btn btn-sm btn-outline-danger" disabled={ocupado}
          aria-label={`Eliminar a ${u.nombre}`} onClick={() => setConfirmar({ id: u._id, accion: "eliminar" })}>Eliminar</button>}
      </div>
    );
  }

  const estado = (u) => u.activo ? "Activa" : "Desactivada";
  const detalle = (u) => {
    const texto = [
      u.solicitudesAbiertas > 0 && `${u.solicitudesAbiertas} solicitud${u.solicitudesAbiertas === 1 ? "" : "es"} abierta${u.solicitudesAbiertas === 1 ? "" : "s"}`,
      !u.eliminable && "con historial",
    ].filter(Boolean).join(" · ");
    return texto && texto[0].toUpperCase() + texto.slice(1);
  };

  return (
    <>
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Usuarios" }]}
        regreso={{ texto: "Volver al dashboard", a: "/" }} />
      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-2">
        <h1>Usuarios</h1>
        <Link className="btn btn-primary" to="/registro">Crear usuario</Link>
      </div>
      <p className="text-secondary mb-3">
        Desactivar impide iniciar sesión y quita la cuenta de los selectores, pero conserva su nombre en el historial
        de las solicitudes. Solo se pueden eliminar las cuentas que no aparecen en ningún registro.
      </p>
      {usuarios && <p className="small mb-3">{activos} cuenta{activos === 1 ? "" : "s"} activa{activos === 1 ? "" : "s"} de {usuarios.length}</p>}
      {aviso && <p className="alert alert-success" role="status">{aviso}</p>}
      {error && <p className="alert alert-danger" role="alert">{error}</p>}
      {!usuarios && !error && <p role="status">Cargando usuarios…</p>}
      {usuarios && <div className="card shadow-sm">
        <div className="card-body">
          <ul className="list-unstyled mb-0 d-md-none lista-dashboard" aria-label="Usuarios">
            {usuarios.map((u) => (
              <li key={u._id} className="py-2">
                <strong>{u.nombre}</strong> <span className="text-secondary small">· {NOMBRES_ROL[u.rol] ?? u.rol} · {estado(u)}</span>
                <div className="small text-break">{u.correo}</div>
                {detalle(u) && <div className="small text-secondary">{detalle(u)}</div>}
                <div className="mt-2">{acciones(u)}</div>
              </li>
            ))}
          </ul>
          <div className="table-responsive d-none d-md-block">
            <table className="table align-middle mb-0">
              <caption className="visually-hidden">Cuentas internas</caption>
              <thead>
                <tr><th scope="col">Nombre</th><th scope="col">Correo</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Uso</th><th scope="col">Acciones</th></tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u._id} className={u.activo ? undefined : "text-secondary"}>
                    <td>{u.nombre}</td>
                    <td className="text-break">{u.correo}</td>
                    <td>{NOMBRES_ROL[u.rol] ?? u.rol}</td>
                    <td>{estado(u)}</td>
                    <td className="small">{detalle(u) || "Sin historial"}</td>
                    <td>{acciones(u)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>}
    </>
  );
}
