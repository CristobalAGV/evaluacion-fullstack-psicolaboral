import { appendFile, open, readFile } from "node:fs/promises";
import { crearGoogleCalendar, ErrorCalendario } from "./googleCalendar.js";
import { ErrorOAuth } from "./oauthCalendario.js";
import {
  calendarioDedicado, CONFIRMACION_CALENDAR, huellaCalendario, ID_EVENTO_PRUEBA, NOMBRE_CALENDARIO_PRUEBA,
  ocultarCalendario, OPERACION_CALENDAR, vistaPruebaGoogle,
} from "../utils/pruebaGoogleCalendar.js";

const rutaLocal = new URL("../../scripts/.prueba-google-calendar.log", import.meta.url);
const coincide = (remoto, evento) => remoto.marca === OPERACION_CALENDAR && remoto.titulo === evento.titulo
  && remoto.descripcion === evento.descripcion && +new Date(remoto.inicio) === +new Date(evento.inicio)
  && +new Date(remoto.termino) === +new Date(evento.termino) && !remoto.incluyeExtras;

export function crearPruebaGoogleCalendar({ oauth, entorno = process.env, rutaRegistro = rutaLocal,
  peticion = (...args) => fetch(...args), ahora = Date.now }) {
  const habilitada = () => entorno.CALENDAR_TEST_REAL_SEND === "true"
    && (entorno.CALENDAR_MODE ?? "simulation") === "simulation" && (entorno.CALENDAR_ENABLE_REAL_EVENTS ?? "false") === "false";
  const calendario = () => entorno.GOOGLE_CALENDAR_ID?.trim();
  const error = (codigo, http) => { throw new ErrorOAuth(codigo, http); };

  async function registro() {
    try {
      const [reserva, resultado] = (await readFile(rutaRegistro, "utf8")).split("\n");
      const datos = JSON.parse(reserva);
      try { return resultado ? { ...datos, ...JSON.parse(resultado) } : datos; }
      catch { return datos; } // La reserva sigue disponible aunque se interrumpa la escritura del resultado.
    }
    catch (err) { if (err.code === "ENOENT") return null; error("REGISTRO_NO_DISPONIBLE", 503); }
  }

  async function destino(usuario) {
    const configurado = calendario();
    if (!calendarioDedicado(configurado)) error("CALENDARIO_INVALIDO", 503);
    const acceso = await oauth.obtenerAcceso(usuario);
    if (acceso.calendarId !== configurado) error("CALENDARIO_NO_PERMITIDO", 403);
    const api = crearGoogleCalendar({ calendarId: configurado, obtenerToken: () => acceso.accessToken, peticion });
    const remoto = await api.verificarDestino();
    if (remoto.nombre !== NOMBRE_CALENDARIO_PRUEBA || remoto.rol !== "owner") error("CALENDARIO_NO_PERMITIDO", 403);
    return api;
  }

  async function buscar(api) {
    try { return await api.consultarPrueba(); }
    catch (err) { if (err.codigo === "NO_ENCONTRADO") return null; throw err; }
  }

  function resumen(datos, estado, detalle) {
    return { operacion: OPERACION_CALENDAR, eventId: ID_EVENTO_PRUEBA, inicio: datos.inicio, termino: datos.termino, estado, ...detalle };
  }

  return {
    async verificar(usuario) {
      const datos = await registro();
      const requisitos = [];
      if (!habilitada()) requisitos.push("HABILITACION_REAL_FALTANTE");
      let estadoOAuth;
      try { estadoOAuth = oauth.estado(usuario); }
      catch (err) {
        if (err.codigo !== "CONFIGURACION_INCOMPLETA") throw err;
        estadoOAuth = { conectada: false, modo: "simulation" };
        requisitos.push("CONFIGURACION_OAUTH_INCOMPLETA");
      }
      if (!estadoOAuth.conectada) requisitos.push("OAUTH_NO_CONECTADO");
      if (!calendarioDedicado(calendario())) requisitos.push("CALENDARIO_INVALIDO");
      if (datos) requisitos.push("INTENTO_YA_RESERVADO");
      if (estadoOAuth.conectada && calendarioDedicado(calendario())) await destino(usuario);
      return { ...estadoOAuth, calendario: ocultarCalendario(calendario()), accesoComprobado: estadoOAuth.conectada && calendarioDedicado(calendario()), requisitos };
    },
    async crear(usuario, { fechaLocal, confirmacion } = {}) {
      if (!habilitada() || confirmacion !== CONFIRMACION_CALENDAR) error("PRUEBA_REAL_BLOQUEADA", 403);
      const evento = vistaPruebaGoogle(fechaLocal, ahora());
      if (evento.error) error(evento.error, 400);
      if (await registro()) error("INTENTO_YA_RESERVADO", 409);
      const api = await destino(usuario);
      const previo = await buscar(api);
      if (+new Date(evento.inicio) <= ahora()) error("La fecha de prueba debe estar en el futuro.", 400);
      const datos = { ...evento, destino: huellaCalendario(calendario()), operacion: OPERACION_CALENDAR,
        eventId: ID_EVENTO_PRUEBA, estado: "pendiente", fechaIntento: new Date(ahora()).toISOString() };
      try {
        const archivo = await open(rutaRegistro, "wx", 0o600);
        try {
          await archivo.writeFile(JSON.stringify(datos));
          await archivo.sync();
        } finally { await archivo.close(); }
      } catch (err) { error(err.code === "EEXIST" ? "INTENTO_YA_RESERVADO" : "REGISTRO_NO_DISPONIBLE", err.code === "EEXIST" ? 409 : 503); }

      let resultado;
      try {
        const remoto = previo ?? await api.crearPrueba(evento);
        resultado = coincide(remoto, evento)
          ? resumen(datos, remoto.cancelado ? "cancelado" : previo ? "conciliado" : "creado")
          : resumen(datos, previo ? "conflicto" : "indeterminado");
      } catch (err) {
        if (err.codigo === "CONFLICTO") {
          try {
            const remoto = await buscar(api);
            resultado = resumen(datos, remoto && coincide(remoto, evento) ? (remoto.cancelado ? "cancelado" : "conciliado") : remoto ? "conflicto" : "indeterminado", { googleHttp: 409 });
          } catch { resultado = resumen(datos, "indeterminado", { googleHttp: 409 }); }
        } else {
          resultado = resumen(datos, err.codigo === "RESPUESTA_INDETERMINADA" ? "indeterminado" : "fallido",
            { error: err instanceof ErrorCalendario ? err.codigo : "ERROR_INTERNO", googleHttp: err.http });
        }
      }
      try { await appendFile(rutaRegistro, `\n${JSON.stringify(resultado)}`); }
      catch { resultado.aviso = "RESULTADO_NO_PERSISTIDO"; }
      return resultado;
    },
    async consultar(usuario) {
      const datos = await registro();
      if (!datos) error("SIN_INTENTO", 404);
      if (!calendarioDedicado(calendario()) || datos.destino !== huellaCalendario(calendario())
        || datos.operacion !== OPERACION_CALENDAR || datos.eventId !== ID_EVENTO_PRUEBA) error("REGISTRO_NO_COINCIDE", 409);
      const api = await destino(usuario);
      const remoto = await buscar(api);
      return resumen(datos, !remoto ? "no_encontrado" : !coincide(remoto, datos) ? "conflicto"
        : remoto.cancelado ? "cancelado" : "confirmado", { estadoRegistrado: datos.estado });
    },
  };
}
