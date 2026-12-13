// Obtiene, una sola vez, el refresh token de la cuenta de Google de demostración que será dueña
// de los eventos de entrevista. Uso (desde backend/):
//
//   npm run calendar:token
//
// Requiere GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en backend/.env. Sirve con dos tipos de cliente:
// - "Aplicación web": usa GOOGLE_REDIRECT_URI (por ejemplo
//   http://localhost:4000/api/calendario/oauth/callback, registrada en el cliente). El backend
//   debe estar detenido, porque el script escucha en ese mismo puerto.
// - "App de escritorio": sin GOOGLE_REDIRECT_URI, usa un puerto libre de 127.0.0.1.
// El script recibe la autorización de Google y muestra el refresh token para copiarlo en Render
// como GOOGLE_REFRESH_TOKEN. El token no se guarda en ningún archivo.
import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
if (!clientId || !clientSecret) {
  console.error("Configura GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en backend/.env antes de ejecutar este comando.");
  process.exit(1);
}

const aleatorio = () => randomBytes(32).toString("base64url");
const state = aleatorio();
const verifier = aleatorio();

const fija = process.env.GOOGLE_REDIRECT_URI?.trim();
let destino;
try {
  destino = fija ? new URL(fija) : null;
} catch {
  console.error("GOOGLE_REDIRECT_URI no es una URL válida.");
  process.exit(1);
}
if (destino && (destino.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(destino.hostname))) {
  console.error("GOOGLE_REDIRECT_URI debe apuntar a http://localhost o http://127.0.0.1 para este comando.");
  process.exit(1);
}
// "localhost" puede resolverse como 127.0.0.1 o ::1 según el navegador: se escucha en ambas.
const direcciones = destino?.hostname === "localhost" ? ["127.0.0.1", "::1"] : ["127.0.0.1"];
const servidores = [];
async function escuchar(host, puerto) {
  const servidor = http.createServer();
  await new Promise((resolve, reject) => {
    servidor.once("error", reject);
    servidor.listen(puerto, host, resolve);
  });
  servidores.push(servidor);
  return servidor.address().port;
}
let puerto = destino ? Number(destino.port || 80) : 0;
try {
  for (const host of direcciones) puerto = await escuchar(host, puerto);
} catch (error) {
  if (error.code === "EADDRINUSE") {
    console.error(`El puerto ${puerto} está ocupado: detén el backend (npm run dev) y vuelve a intentarlo.`);
    process.exit(1);
  }
  // Sin IPv6 en el equipo basta con 127.0.0.1.
  if (!servidores.length || error.code !== "EADDRNOTAVAIL") { console.error(error.message); process.exit(1); }
}
const rutaCallback = destino ? destino.pathname : "/callback";
const redirectUri = destino ? destino.href : `http://127.0.0.1:${puerto}/callback`;
const autorizar = new URL("https://accounts.google.com/o/oauth2/v2/auth");
autorizar.search = new URLSearchParams({
  client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: SCOPE,
  access_type: "offline", prompt: "consent", state,
  code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
});

console.log("\n1. Abre este enlace en el navegador e inicia sesión con la cuenta de Google de la demo:\n");
console.log(autorizar.href);
console.log("\n2. Acepta el permiso de Google Calendar. Esta ventana mostrará el token al terminar.\n");

const plazo = setTimeout(() => {
  console.error("No se recibió la autorización en 5 minutos. Vuelve a ejecutar el comando.");
  process.exit(1);
}, 5 * 60_000);

const atender = async (req, res) => {
  const direccion = new URL(req.url, redirectUri);
  if (direccion.pathname !== rutaCallback) { res.writeHead(404).end(); return; }
  const responder = (mensaje) => res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
    .end(`<!doctype html><meta charset="utf-8"><p style="font:16px sans-serif">${mensaje}</p>`);
  try {
    if (direccion.searchParams.get("state") !== state) throw new Error("La respuesta de Google no corresponde a esta solicitud.");
    if (direccion.searchParams.get("error")) throw new Error(`Google rechazó la autorización: ${direccion.searchParams.get("error")}`);
    const respuesta = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        grant_type: "authorization_code", code: direccion.searchParams.get("code") ?? "", code_verifier: verifier,
        client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri,
      }),
    });
    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.refresh_token) {
      throw new Error(`Google no entregó un refresh token (${datos.error ?? respuesta.status}). Revisa el tipo de cliente OAuth.`);
    }
    responder("Listo. Vuelve a la terminal para copiar el token. Ya puedes cerrar esta pestaña.");
    console.log("Refresh token (cópialo en Render como GOOGLE_REFRESH_TOKEN; no lo compartas ni lo subas a GitHub):\n");
    console.log(datos.refresh_token);
    console.log("");
  } catch (error) {
    responder("No se pudo completar la autorización. Revisa la terminal.");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    clearTimeout(plazo);
    for (const servidor of servidores) servidor.close();
  }
};
for (const servidor of servidores) servidor.on("request", atender);
