// Preload exclusivo de validación. Permite HTTP y Mongo efímero sólo en loopback.
const net = require("node:net");
const dns = require("node:dns");
const tls = require("node:tls");
const http = require("node:http");
const https = require("node:https");
const permitidos = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "::ffff:127.0.0.1"]);
function comprobar(host = "localhost") {
  if (!permitidos.has(String(host).toLowerCase())) throw Object.assign(new Error("Red externa bloqueada en validación IA"), { code: "RED_EXTERNA_BLOQUEADA" });
}
// Bloquear antes de que ClientRequest programe la conexión asíncrona.
for (const modulo of [http, https]) {
  for (const metodo of ["request", "get"]) {
    const original = modulo[metodo];
    modulo[metodo] = function (...args) {
      if (typeof args[0] === "string" || args[0] instanceof URL) comprobar(new URL(args[0]).hostname);
      for (const opcion of args.filter((arg) => arg && typeof arg === "object" && !(arg instanceof URL))) {
        if (opcion.hostname) comprobar(opcion.hostname);
        if (opcion.host) comprobar(permitidos.has(opcion.host) ? opcion.host : String(opcion.host).replace(/:\d+$/, ""));
      }
      return original.apply(this, args);
    };
  }
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  // net.connect entrega a Socket.connect un array ya normalizado.
  const [opciones] = args.length === 1 && Array.isArray(args[0]) ? args[0] : net._normalizeArgs(args);
  comprobar(opciones.host);
  return connect.apply(this, args);
};
const tlsConnect = tls.connect;
tls.connect = function (...args) {
  const opciones = typeof args[0] === "object" ? args[0] : typeof args[1] === "object" ? args[1] : { host: args[1] };
  comprobar(opciones.host ?? opciones.servername);
  return tlsConnect.apply(this, args);
};
const lookup = dns.lookup;
dns.lookup = function (host, ...args) { comprobar(host); return lookup.call(this, host, ...args); };
const lookupPromesa = dns.promises.lookup;
dns.promises.lookup = function (host, ...args) { comprobar(host); return lookupPromesa.call(this, host, ...args); };
for (const metodo of ["resolve", "resolveSrv", "resolveTxt", "resolve4", "resolve6"]) {
  const original = dns[metodo];
  dns[metodo] = function (host, ...args) { comprobar(host); return original.call(this, host, ...args); };
  const promesa = dns.promises[metodo];
  dns.promises[metodo] = function (host, ...args) { comprobar(host); return promesa.call(this, host, ...args); };
}
if (globalThis.fetch) {
  const fetchLocal = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    comprobar(new URL(typeof input === "string" || input instanceof URL ? input : input.url).hostname);
    return fetchLocal(input, init);
  };
}
require("node:module").syncBuiltinESMExports();
