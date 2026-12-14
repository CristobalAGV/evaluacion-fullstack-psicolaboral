import { Routes, Route } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import PublicLayout from './layouts/PublicLayout'
import RutaProtegida from './components/RutaProtegida'
import Login from './pages/Login'
import Registro from './pages/Registro'
import Usuarios from './pages/Usuarios'
import Dashboard from './pages/Dashboard'
import Panel from './pages/Panel'
import NuevaSolicitud from './pages/NuevaSolicitud'
import SolicitudDetalle from './pages/SolicitudDetalle'
import Postular from './pages/Postular'
import { OfertasPublicas, DetalleOfertaPublica } from './pages/OfertasPublicas'
import { GestionOfertas, FormularioOferta } from './pages/GestionOfertas'
import NotFoundPage from './pages/NotFoundPage'
import EntraSimulado from './pages/EntraSimulado'
import EntraCallback from './pages/EntraCallback'

function App() {
  const { usuario } = useAuth()

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/entra/simulado" element={<EntraSimulado />} />
        <Route path="/auth/entra/callback" element={<EntraCallback />} />
        <Route path="/postular" element={<Postular />} />
        <Route path="/ofertas" element={<OfertasPublicas />} />
        <Route path="/ofertas/:id" element={<DetalleOfertaPublica />} />
        <Route path="/ofertas/:id/postular" element={<DetalleOfertaPublica postular />} />
      </Route>
      {/* Zona privada: sin sesión se redirige a /login; cada ruta con roles lo vuelve a exigir. */}
      <Route
        element={
          <RutaProtegida>
            <AppLayout />
          </RutaProtegida>
        }
      >
        <Route path="/registro" element={<RutaProtegida roles={['admin']}><Registro /></RutaProtegida>} />
        <Route path="/usuarios" element={<RutaProtegida roles={['admin']}><Usuarios /></RutaProtegida>} />
        <Route path="/" element={<Dashboard />} />
        <Route path="/panel" element={<Panel />} />
        <Route path="/gestion/ofertas" element={<RutaProtegida roles={['analista', 'admin']}><GestionOfertas /></RutaProtegida>} />
        <Route path="/gestion/ofertas/nueva" element={<RutaProtegida roles={['analista', 'admin']}><FormularioOferta /></RutaProtegida>} />
        <Route path="/gestion/ofertas/:id" element={<RutaProtegida roles={['analista', 'admin']}><FormularioOferta /></RutaProtegida>} />
        <Route
          path="/solicitudes/nueva"
          element={
            <RutaProtegida roles={['analista', 'admin']}>
              <NuevaSolicitud />
            </RutaProtegida>
          }
        />
        <Route path="/solicitudes/:id" element={<SolicitudDetalle />} />
      </Route>
      {/* 404: con sesión se ve dentro del marco privado; sin sesión, dentro del público. */}
      <Route path="*" element={usuario ? <AppLayout /> : <PublicLayout />}>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
