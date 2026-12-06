// Registro de los servicios (IA y correo). En desarrollo y producción escribe en la consola igual
// que antes. Con NODE_ENV=test (npm test) no imprime nada, para que la salida de las pruebas quede
// limpia; las pruebas que verifican los mensajes inyectan su propio destino con usarRegistro().
let destino = null;

// Reemplaza el destino del registro ({ info, warn }); null vuelve a la consola.
export function usarRegistro(nuevo) {
  destino = nuevo;
}

const emitir = (nivel) => (...argumentos) => {
  if (destino) return destino[nivel]?.(...argumentos);
  if (process.env.NODE_ENV !== "test") console[nivel](...argumentos);
};

export const registro = { info: emitir("info"), warn: emitir("warn") };

// Opciones de pdf.js: en pruebas solo muestra errores, sin avisos como "Indexing all PDF objects".
// No cambia cómo se lee el PDF.
export const opcionesPdf = () => (process.env.NODE_ENV === "test" ? { verbosity: 0 } : {});
