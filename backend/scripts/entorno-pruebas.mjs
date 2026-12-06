// Se carga con --import antes de npm test: las pruebas corren con NODE_ENV=test, lo que silencia
// el registro de los servicios (src/utils/registro.js). Funciona igual en Windows y en Linux.
process.env.NODE_ENV = "test";
