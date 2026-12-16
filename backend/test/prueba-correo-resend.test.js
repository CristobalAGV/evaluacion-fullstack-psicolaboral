import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ejecutarPruebaResend } from "../scripts/prueba-correo-resend.js";
import { crearTransporteResend } from "../src/services/transporteResend.js";

const destino = "prueba@example.invalid";
const entorno = {
  MAIL_MODE: "resend", MAIL_ENABLE_REAL_SEND: "true", MAIL_TEST_RECIPIENT: destino,
  MAIL_FROM: "remitente@example.invalid", RESEND_API_KEY: "valor-ficticio",
};
const enviar = ["--enviar", "--destinatario", destino];

test("verificación y simulación no usan red, enmascaran el destinatario y muestran la plantilla", async () => {
  const peticion = () => assert.fail("No se esperaba una petición");
  const verificada = await ejecutarPruebaResend(["--verificar"], { entorno, peticion });
  assert.deepEqual(verificada.errores, []);
  assert.equal(verificada.vistaPrevia.destinatario, "p***@e***");
  assert.equal(verificada.vistaPrevia.remitente, entorno.MAIL_FROM);
  assert.match(verificada.vistaPrevia.texto, /prueba técnica/);
  const simulada = await ejecutarPruebaResend([], { entorno: {}, peticion });
  assert.equal(simulada.estado, "simulada");
  assert.doesNotMatch(JSON.stringify(verificada), /valor-ficticio|prueba@example\.invalid/);
});

test("el envío explícito exige configuración completa y coincidencia exacta del destinatario", async () => {
  const peticion = () => assert.fail("La petición debe quedar bloqueada");
  for (const [config, argumentos, error] of [
    [{}, enviar, "ENVIO_NO_HABILITADO"],
    [{ ...entorno, MAIL_ENABLE_REAL_SEND: "false" }, enviar, "ENVIO_NO_HABILITADO"],
    [{ ...entorno, RESEND_API_KEY: "" }, enviar, "CLAVE_AUSENTE"],
    [{ ...entorno, MAIL_FROM: "inválido" }, enviar, "REMITENTE_INVALIDO"],
    [{ ...entorno, MAIL_TEST_RECIPIENT: "" }, enviar, "DESTINATARIO_DE_PRUEBA_INVALIDO"],
    [{ ...entorno, MAIL_TEST_RECIPIENT: `${destino},otro@example.invalid` }, enviar, "DESTINATARIO_DE_PRUEBA_INVALIDO"],
    [entorno, ["--enviar"], "ARGUMENTOS_INVALIDOS"],
    [entorno, ["--enviar", "--destinatario", destino.toUpperCase()], "DESTINATARIO_NO_AUTORIZADO"],
  ]) {
    const resultado = await ejecutarPruebaResend(argumentos, { entorno: config, peticion });
    assert.equal(resultado.estado, "bloqueada");
    assert.ok(resultado.errores.includes(error));
  }
});

test("dos ejecuciones concurrentes solo realizan una petición y registran aceptación sin secretos", async (t) => {
  const temporal = await mkdtemp(join(tmpdir(), "ea3-resend-"));
  const rutaRegistro = join(temporal, "intento.log");
  t.after(async () => { await rm(rutaRegistro, { force: true }); await rmdir(temporal); });
  const peticiones = [];
  const peticion = async (url, config) => {
    peticiones.push({ url, config });
    return Response.json({ id: "correo-ficticio" });
  };
  const resultados = await Promise.all([1, 2].map(() => ejecutarPruebaResend(enviar, { entorno, peticion, rutaRegistro })));
  assert.deepEqual(resultados.map((r) => r.estado).sort(), ["bloqueada", "enviada"]);
  assert.equal(peticiones.length, 1);
  const [{ url, config }] = peticiones;
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(config.method, "POST");
  assert.equal(config.headers.Authorization, `Bearer ${entorno.RESEND_API_KEY}`);
  assert.equal(config.headers["Content-Type"], "application/json");
  assert.match(config.headers["Idempotency-Key"], /^aquachile-ea3\/prueba-correo-v1\/[a-f0-9]{64}$/);
  const cuerpo = JSON.parse(config.body);
  assert.deepEqual(cuerpo.to, [destino]);
  assert.equal(cuerpo.from, entorno.MAIL_FROM);
  assert.equal(cuerpo.subject, "Prueba de notificaciones — AquaChile Talent");
  assert.match(cuerpo.html, /entorno controlado/);
  assert.match(cuerpo.text, /entorno controlado/);
  const registro = JSON.parse(await readFile(rutaRegistro, "utf8"));
  assert.equal(registro.estado, "enviada");
  assert.equal(registro.proveedorId, "correo-ficticio");
  assert.doesNotMatch(JSON.stringify(registro), /valor-ficticio|example\.invalid|entregada/);
});

test("Resend 401, 403, 429 y 500 se sanitizan y un timeout impide otra petición", async (t) => {
  const temporal = await mkdtemp(join(tmpdir(), "ea3-resend-fallo-"));
  t.after(async () => {
    await Promise.all(["401", "403", "429", "500", "timeout"].map((nombre) => rm(join(temporal, `${nombre}.log`), { force: true })));
    await rmdir(temporal);
  });
  for (const http of [401, 403, 429, 500]) {
    const resultado = await ejecutarPruebaResend(enviar, {
      entorno, rutaRegistro: join(temporal, `${http}.log`),
      peticion: async () => new Response("detalle reservado", { status: http }),
    });
    assert.deepEqual(resultado, { estado: "fallida", error: "PROVEEDOR_RECHAZO", http });
  }
  const rutaRegistro = join(temporal, "timeout.log");
  let llamadas = 0;
  const peticion = async () => { llamadas++; throw new DOMException("detalle reservado", "TimeoutError"); };
  const primera = await ejecutarPruebaResend(enviar, { entorno, rutaRegistro, peticion });
  const segunda = await ejecutarPruebaResend(enviar, { entorno, rutaRegistro, peticion });
  assert.equal(primera.estado, "indeterminada");
  assert.equal(primera.error, "TIMEOUT");
  assert.deepEqual(segunda.errores, ["PRUEBA_YA_RESERVADA"]);
  assert.equal(llamadas, 1);
});

test("el adaptador propaga la señal de timeout y rechaza una aceptación malformada", async () => {
  const datos = { apiKey: "ficticia", from: entorno.MAIL_FROM, to: destino,
    mensaje: { subject: "Prueba", html: "<p>Prueba</p>", text: "Prueba" }, claveIdempotencia: "ficticia" };
  const transporte = crearTransporteResend(async (_url, { signal }) => {
    assert.ok(signal instanceof AbortSignal);
    return Response.json({ id: null });
  });
  await assert.rejects(transporte(datos), { codigo: "RESPUESTA_INVALIDA" });
  const vencido = crearTransporteResend((_url, { signal }) => new Promise((_resolver, rechazar) => {
    const respaldo = setTimeout(() => rechazar(new Error("La señal no se activó")), 500);
    signal.addEventListener("abort", () => {
      clearTimeout(respaldo);
      rechazar(signal.reason);
    }, { once: true });
  }), 10);
  await assert.rejects(vencido(datos), { codigo: "TIMEOUT" });
});
