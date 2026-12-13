// Enlaces de navegación de la zona privada. Los usan el Sidebar (escritorio) y el menú
// desplegable del Navbar (móvil), así los dos muestran siempre lo mismo para cada rol.
// roles: si se indica, solo esos roles ven el enlace (igual que en las rutas de App.jsx).
// icono: nombre del icono decorativo que acompaña al texto (ver components/ui/Icono.jsx).
const ENLACES = [
  { a: "/registro", texto: "Crear usuario", icono: "usuarioMas", roles: ["admin"] },
  { a: "/", texto: "Inicio", icono: "inicio" },
  { a: "/panel", texto: "Panel", icono: "panel" },
  { a: "/gestion/ofertas", texto: "Gestionar ofertas", icono: "ofertas", roles: ["analista", "admin"] },
  { a: "/solicitudes/nueva", texto: "Nueva solicitud", icono: "nueva", roles: ["analista", "admin"] },
];

export function enlacesPara(rol) {
  return ENLACES.filter((enlace) => !enlace.roles || enlace.roles.includes(rol));
}

// Nombre visible de cada rol en la interfaz.
export const NOMBRES_ROL = { admin: "Administrador", analista: "Analista", evaluador: "Evaluador", jefatura: "Jefatura" };
