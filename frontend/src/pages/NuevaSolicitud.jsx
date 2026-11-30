import { useNavigate } from "react-router-dom";
import SolicitudFormulario from "../components/SolicitudFormulario";
import NavegacionContextual from "../components/NavegacionContextual";

export default function NuevaSolicitud() {
  const navigate = useNavigate();

  return (
    <div>
      <NavegacionContextual migas={[{ texto: "Dashboard", a: "/" }, { texto: "Solicitudes", a: "/panel" }, { texto: "Nueva solicitud" }]}
        regreso={{ texto: "Volver a solicitudes", a: "/panel" }} />
      <div className="row">
        <div className="col-12 form-width">
          <div className="card shadow-sm">
            <div className="card-body p-4">
              <SolicitudFormulario alGuardar={() => navigate("/panel")} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
