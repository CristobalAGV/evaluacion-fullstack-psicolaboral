import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { request } from "node:http";
import { mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { crearRouterOAuthCalendario } from "../src/routes/oauthCalendarioRoutes.js";
import { CALLBACK_CALENDARIO, crearOAuthCalendario, SCOPE_CALENDARIO } from "../src/services/oauthCalendario.js";

const entorno = {
  NODE_ENV: "test", GOOGLE_CALENDAR_OAUTH_LOCAL: "true", GOOGLE_CLIENT_ID: "demo.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "secreto-ficticio", GOOGLE_CALENDAR_ID: "agenda-ficticia@group.calendar.google.com",
  GOOGLE_REDIRECT_URI: CALLBACK_CALENDARIO,
};
const tokens = { access_token: "acceso-ficticio", refresh_token: "renovacion-ficticia", expires_in: 3600, scope: SCOPE_CALENDARIO };
const datosRetorno = ({ url, navegador }) => ({ state: new URL(url).searchParams.get("state"), navegador, code: "codigo-ficticio" });

test("state vinculado a navegador, de un solo uso y con caducidad; PKCE se verifica en el intercambio", async () => {
  let tiempo = 0;
  const peticiones = [];
  const oauth = crearOAuthCalendario({ entorno, ahora: () => tiempo, peticion: async (url, config) => {
    peticiones.push({ url, ...Object.fromEntries(config.body) });
    return Response.json(tokens);
  } });
  const vencido = datosRetorno(oauth.iniciar("admin"));
  tiempo = 300_000;
  await assert.rejects(oauth.completar(vencido), { codigo: "STATE_INVALIDO" });
  const inicio = oauth.iniciar("admin");
  const retorno = datosRetorno(inicio);
  assert.throws(() => oauth.iniciar("otro"), { codigo: "OAUTH_OCUPADO" });
  await assert.rejects(oauth.completar({ ...retorno, navegador: "otra-cookie" }), { codigo: "STATE_INVALIDO" });
  await assert.rejects(oauth.completar({ ...retorno, state: "otro-state" }), { codigo: "STATE_INVALIDO" });
  await oauth.completar(retorno);
  await assert.rejects(oauth.completar(retorno), { codigo: "STATE_INVALIDO" });
  assert.equal(peticiones.length, 1);
  assert.equal(peticiones[0].url, "https://oauth2.googleapis.com/token");
  assert.equal(peticiones[0].grant_type, "authorization_code");
  const autorizacion = new URL(inicio.url);
  assert.equal(autorizacion.searchParams.get("scope"), SCOPE_CALENDARIO);
  assert.equal(autorizacion.searchParams.get("code_challenge_method"), "S256");
  assert.equal(autorizacion.searchParams.get("code_challenge"), createHash("sha256").update(peticiones[0].code_verifier).digest("base64url"));
  assert.throws(() => oauth.estado("otro"), { codigo: "CONEXION_RESTRINGIDA" });
  assert.deepEqual(await oauth.obtenerAcceso("admin"), { accessToken: tokens.access_token, calendarId: entorno.GOOGLE_CALENDAR_ID });
});

test("renueva en backend, conserva el refresh token y lo elimina al desconectar", async () => {
  let tiempo = 0;
  const solicitudes = [];
  const oauth = crearOAuthCalendario({ entorno, ahora: () => tiempo, peticion: async (url, config) => {
    solicitudes.push({ url, ...Object.fromEntries(config.body) });
    if (url.endsWith("/revoke")) return new Response(null, { status: 200 });
    if (config.body.get("grant_type") === "refresh_token") return Response.json({ access_token: "renovado", expires_in: 3600 });
    return Response.json(tokens);
  } });
  await oauth.completar(datosRetorno(oauth.iniciar("admin")));
  tiempo = 3600_000;
  assert.equal((await oauth.obtenerAcceso("admin")).accessToken, "renovado");
  assert.equal(solicitudes[1].refresh_token, tokens.refresh_token);
  assert.deepEqual(await oauth.desconectar("admin"), { conectada: false, revocada: true });
  assert.equal(solicitudes[2].token, tokens.refresh_token);
  await assert.rejects(oauth.obtenerAcceso("admin"), { codigo: "CUENTA_NO_CONECTADA" });
});

test("bloquea calendario principal, producción, OAuth rechazado y respuestas con alcance adicional", async () => {
  for (const [config, codigo] of [
    [{ GOOGLE_CALENDAR_ID: "primary" }, "CONFIGURACION_INCOMPLETA"],
    [{ GOOGLE_REDIRECT_URI: "http://localhost:5173" }, "CONFIGURACION_INCOMPLETA"],
    [{ NODE_ENV: "production" }, "OAUTH_DESHABILITADO"],
  ]) {
    assert.throws(() => crearOAuthCalendario({ entorno: { ...entorno, ...config } }).iniciar("admin"), { codigo });
  }
  for (const [peticion, codigo] of [
    [async () => new Response("datos privados", { status: 401 }), "OAUTH_RECHAZADO"],
    [async () => { throw new Error("datos privados"); }, "OAUTH_NO_DISPONIBLE"],
    [async () => Response.json({ ...tokens, scope: `${SCOPE_CALENDARIO} extra` }), "TOKEN_INVALIDO"],
  ]) {
    const oauth = crearOAuthCalendario({ entorno, peticion });
    await assert.rejects(oauth.completar(datosRetorno(oauth.iniciar("admin"))), { codigo });
    assert.equal(oauth.estado("admin").conectada, false);
  }
});

test("Express exige JWT de administrador, protege el callback y redirige sin código ni tokens", async (t) => {
  const secreto = "jwt-ficticio-local";
  const config = { ...entorno, JWT_SECRET: secreto, CALENDAR_TEST_REAL_SEND: "false" };
  const anteriores = Object.fromEntries(Object.keys(config).map((clave) => [clave, process.env[clave]]));
  Object.assign(process.env, config);
  t.after(() => {
    for (const [clave, valor] of Object.entries(anteriores)) {
      if (valor === undefined) delete process.env[clave];
      else process.env[clave] = valor;
    }
  });
  const proveedor = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/revoke")) return new Response(null, { status: 400 });
    if (url.startsWith("https://www.googleapis.com/")) return Response.json({ summary: "AquaChile EA3 - Pruebas", accessRole: "owner" });
    return Response.json(tokens);
  });
  const app = express();
  app.use(express.json());
  const carpeta = await mkdtemp(join(tmpdir(), "ea3-oauth-prueba-"));
  t.after(() => rmdir(carpeta));
  app.use("/api/calendario/oauth", crearRouterOAuthCalendario({ rutaRegistro: join(carpeta, "intento.log") }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolver) => server.once("listening", resolver));
  t.after(() => new Promise((resolver) => server.close(resolver)));
  const pedir = (ruta, { rol, metodo = "GET", cookie, host = "localhost:4000", headers = {}, cuerpo } = {}) =>
    new Promise((resolver, rechazar) => {
      const req = request(`http://127.0.0.1:${server.address().port}/api/calendario/oauth${ruta}`, {
        method: metodo, agent: false, headers: { Host: host, ...headers, ...(cuerpo && { "Content-Type": "application/json" }),
          ...(rol && { Authorization: `Bearer ${jwt.sign({ id: rol, rol }, secreto)}` }), ...(cookie && { Cookie: cookie }) },
      }, async (respuesta) => {
        const partes = [];
        for await (const parte of respuesta) partes.push(parte);
        resolver(new Response(Buffer.concat(partes), { status: respuesta.statusCode, headers: respuesta.headers }));
      });
      req.on("error", rechazar);
      req.end(cuerpo ? JSON.stringify(cuerpo) : undefined);
    });
  assert.equal((await pedir("/estado", { rol: "admin", host: "otro.example.invalid" })).status, 404);
  assert.equal((await pedir("/iniciar", { metodo: "POST" })).status, 401);
  assert.equal((await pedir("/iniciar", { metodo: "POST", rol: "analista" })).status, 403);
  const cli = { "X-EA3-Calendar-Test": "cli" };
  const verificar = "/prueba/verificar";
  assert.equal((await pedir(verificar, { rol: "admin" })).status, 403);
  assert.equal((await pedir(verificar, { rol: "admin", headers: { ...cli, Origin: "http://localhost:5173" } })).status, 403);
  assert.equal((await pedir(`${verificar}?token=ficticio`, { rol: "admin", headers: cli })).status, 403);
  assert.equal((await pedir(verificar, { headers: { ...cli, Authorization: "Bearer inválido" } })).status, 401);
  for (const rol of ["analista", "evaluador"]) assert.equal((await pedir(verificar, { rol, headers: cli })).status, 403);
  assert.ok((await (await pedir(verificar, { rol: "admin", headers: cli })).json()).requisitos.includes("OAUTH_NO_CONECTADO"));
  const iniciar = () => pedir("/iniciar", { metodo: "POST", rol: "admin" });
  const denegada = await iniciar();
  const stateDenegado = new URL((await denegada.json()).url).searchParams.get("state");
  const salidaDenegada = await pedir(`/callback?state=${stateDenegado}&error=access_denied`, { cookie: denegada.headers.get("set-cookie").split(";")[0] });
  assert.match(salidaDenegada.headers.get("location"), /AUTORIZACION_INCOMPLETA$/);
  const inicio = await iniciar();
  assert.match(inicio.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
  const state = new URL((await inicio.json()).url).searchParams.get("state");
  const ruta = `/callback?state=${state}&code=codigo-ficticio`;
  assert.match((await pedir(ruta)).headers.get("location"), /STATE_INVALIDO$/);
  assert.equal(proveedor.mock.callCount(), 0);
  const cookie = inicio.headers.get("set-cookie").split(";")[0];
  const salida = await pedir(ruta, { cookie });
  assert.equal(salida.status, 303);
  assert.equal(salida.headers.get("location"), "http://localhost:5173/?calendarOAuth=conectada");
  assert.equal(salida.headers.get("referrer-policy"), "no-referrer");
  assert.match((await pedir(ruta, { cookie })).headers.get("location"), /STATE_INVALIDO$/);
  assert.deepEqual(await (await pedir("/estado", { rol: "admin" })).json(), { conectada: true, modo: "simulation" });
  const comprobada = await (await pedir(verificar, { rol: "admin", headers: cli })).json();
  assert.equal(comprobada.accesoComprobado, true);
  assert.doesNotMatch(JSON.stringify(comprobada), /acceso-ficticio|renovacion-ficticia/);
  const crear = (cuerpo) => pedir("/prueba/crear", { rol: "admin", metodo: "POST", headers: cli, cuerpo });
  assert.equal((await crear({ fechaLocal: "2027-07-11T10:00", confirmacion: "CREAR EVENTO FICTICIO" })).status, 403);
  assert.equal((await crear({ calendarId: "primary" })).status, 400);
  assert.deepEqual(await (await pedir("/conexion", { rol: "admin", metodo: "DELETE" })).json(), { conectada: false, revocada: false });
  assert.equal(proveedor.mock.callCount(), 3);
});
