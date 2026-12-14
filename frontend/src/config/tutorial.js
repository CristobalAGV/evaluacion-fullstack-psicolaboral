// Pasos del tutorial guiado por rol. "objetivo" es el selector del elemento que se destaca; si no
// está visible (por ejemplo en celular, donde el menú lateral se oculta), el paso se muestra centrado.
const enlace = (ruta) => `[data-tutorial="enlace-${ruta}"]`;

const BIENVENIDA = {
  admin: "Como administrador tienes acceso a todo: usuarios, ofertas, solicitudes y reportes.",
  analista: "Como analista publicas ofertas, revisas postulaciones y coordinas el proceso con los evaluadores.",
  evaluador: "Como evaluador entrevistas a los candidatos que te asignan y redactas su informe psicolaboral.",
  jefatura: "Como jefatura supervisas el avance de los procesos en modo de solo consulta.",
};

const DETALLE = {
  admin: "Al abrir una solicitud ves la preselección, la asignación del evaluador, la agenda de entrevista, el expediente privado, el informe y la bitácora.",
  analista: "Al abrir una solicitud revisas la preselección, decides la continuidad, asignas al evaluador, agendas la entrevista con Google Calendar y Meet, y sigues la bitácora.",
  evaluador: "Al abrir una solicitud descargas el CV y la pauta, subes el informe y la transcripción autorizada, redactas el informe psicolaboral con apoyo de IA (siempre con tu revisión) y registras la evaluación.",
  jefatura: "Al abrir una solicitud ves el estado, la preselección, la agenda y la bitácora del proceso. No puedes editar ni descargar los documentos privados del candidato.",
};

export function pasosTutorial(rol) {
  const pasos = [
    { titulo: "Bienvenida", texto: `Este recorrido muestra cómo moverte por el sistema. ${BIENVENIDA[rol] ?? ""}`, objetivo: null },
    { titulo: "Menú lateral", texto: "Desde aquí llegas a cada sección. Solo ves las opciones que corresponden a tu rol.", objetivo: '[data-tutorial="menu"]' },
    { titulo: "Inicio", texto: rol === "jefatura"
      ? "El dashboard resume los procesos: solicitudes por estado, casos atrasados, entrevistas agendadas y resultados. Puedes filtrar por fechas."
      : "El dashboard resume tus indicadores: solicitudes por estado, entrevistas agendadas y casos atrasados. Puedes filtrar por fechas.", objetivo: enlace("/") },
    { titulo: "Panel", texto: "El panel muestra las solicitudes en columnas por estado (Pendiente, En proceso, Finalizada). Usa los filtros y abre una tarjeta para ver el detalle.", objetivo: enlace("/panel") },
  ];
  if (rol === "admin") {
    pasos.splice(1, 0, { titulo: "Usuarios", texto: "Crea cuentas internas, cambia roles y desactiva o reactiva usuarios.", objetivo: enlace("/usuarios") });
  }
  if (rol === "analista" || rol === "admin") {
    pasos.push(
      { titulo: "Gestionar ofertas", texto: "Crea ofertas en borrador, publícalas en el portal, define la fecha límite de postulación y ciérralas indicando el motivo.", objetivo: enlace("/gestion/ofertas") },
      { titulo: "Nueva solicitud", texto: "Registra a mano una solicitud de evaluación para un candidato que no postuló por el portal.", objetivo: enlace("/solicitudes/nueva") },
    );
  }
  pasos.push(
    { titulo: "Detalle de una solicitud", texto: DETALLE[rol] ?? DETALLE.analista, objetivo: null },
    { titulo: "Vuelve cuando quieras", texto: "Puedes repetir este tutorial con el botón Tutorial de la barra superior. El manual de usuario tiene el detalle de cada pantalla.", objetivo: '[data-tutorial="boton-tutorial"]' },
  );
  return pasos;
}

export const claveTutorialVisto = (usuario) => `tutorial-visto:${usuario?.id ?? "anonimo"}`;
