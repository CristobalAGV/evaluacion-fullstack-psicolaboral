import { useState } from "react";
import { Outlet } from "react-router-dom";
import TutorialGuiado from "../components/TutorialGuiado";
import { useAuth } from "../context/AuthContext";
import { claveTutorialVisto } from "../config/tutorial";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import Footer from "../components/Footer";
import "./AppLayout.css";

// Marco de la zona privada: barra superior, menú lateral, contenido de cada página y pie.
export default function AppLayout() {
  const { usuario } = useAuth();
  // El tutorial se abre solo la primera vez que cada usuario entra en este navegador.
  const [tutorial, setTutorial] = useState(() => Boolean(usuario) && !localStorage.getItem(claveTutorialVisto(usuario)));

  function cerrarTutorial() {
    localStorage.setItem(claveTutorialVisto(usuario), "1");
    setTutorial(false);
  }

  return (
    <div className="app-layout">
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <Navbar onAbrirTutorial={() => setTutorial(true)} />
      <div className="layout-body">
        <Sidebar />
        <main id="contenido" tabIndex={-1} className="layout-main bg-body-tertiary">
          <Outlet />
        </main>
      </div>
      <Footer />
      {tutorial && usuario && <TutorialGuiado rol={usuario.rol} onCerrar={cerrarTutorial} />}
    </div>
  );
}
