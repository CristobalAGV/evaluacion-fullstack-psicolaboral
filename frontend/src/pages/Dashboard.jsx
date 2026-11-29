import { useAuth } from "../context/AuthContext";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { obtenerDashboard } from "../services/dashboardService";

const TARJETAS = [
  { clave: "totalCandidatos", titulo: "Total candidatos", borde: "border-dark" },
  { clave: "solicitudesPendientes", titulo: "Solicitudes pendientes", borde: "border-warning" },
  { clave: "solicitudesEnProceso", titulo: "Solicitudes en proceso", borde: "border-primary" },
  { clave: "solicitudesFinalizadas", titulo: "Solicitudes finalizadas", borde: "border-success" },
];

export default function Dashboard() {
  const { usuario } = useAuth();
  const gestiona = ["analista", "admin"].includes(usuario?.rol);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    obtenerDashboard()
      .then(setDatos)
      .catch((err) => setError(err.response?.data?.mensaje || "Error al cargar el dashboard"))
      .finally(() => setCargando(false));
  }, []);

  if (cargando) {
    return (
      <div className="d-flex align-items-center gap-2 text-secondary" role="status">
        <div className="spinner-border spinner-border-sm" aria-hidden="true" />
        <span>Cargando dashboard...</span>
      </div>
    );
  }

  const total = datos ? datos.solicitudesPendientes + datos.solicitudesEnProceso + datos.solicitudesFinalizadas : 0;
  return (
    <div>
      <header className="ocean-hero dash-hero">
        <p className="kicker">Centro de reclutamiento</p><h1>Dashboard</h1>
        <p className="hero-copy">Seguimiento de candidatos y solicitudes de evaluación.</p>
      </header>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {datos && (
        <>
        <div className="row g-3 metric-grid">
          {TARJETAS.map((tarjeta) => (
            <div key={tarjeta.clave} className="col-12 col-md-6 col-xl-3">
              <div className="card h-100 border-0 shadow-sm overflow-hidden">
                <div className={`card-body border-top border-4 ${tarjeta.borde}`}>
                  <p className="text-secondary mb-1">{tarjeta.titulo}</p>
                  <p className="display-6 fw-bold mb-0">{datos[tarjeta.clave]}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="dashboard-lower">
          <section className="card card-body"><h2>Distribución por estado</h2><p className="text-secondary">{total} solicitudes en total</p>
            {TARJETAS.slice(1).map(({ clave, titulo }) => {

              const porcentaje = total ? Math.round(datos[clave] / total * 100) : 0;
              return <div className="distribution" key={clave}><span>{titulo.replace("Solicitudes ", "")}</span>
                <strong>{porcentaje}%</strong><progress value={porcentaje} max="100" aria-label={titulo} /></div>;
            })}
          </section>
          <section className="quick-links card card-body"><h2>Accesos rápidos</h2>
            <Link to="/panel">Panel de solicitudes <span aria-hidden="true">→</span></Link>
            {gestiona && <>
              <Link to="/solicitudes/nueva">Registrar solicitud <span aria-hidden="true">→</span></Link>
              <Link to="/gestion/ofertas">Ir a gestión de ofertas <span aria-hidden="true">→</span></Link>
            </>}
            <Link to="/ofertas">Portal de empleos <span aria-hidden="true">↗</span></Link>
          </section>
        </div></>
      )}
    </div>
  );
}
