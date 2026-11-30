import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { limiteGeneracionIa, LIMITE_RUTA_IA_MS } from "../src/middleware/limiteGeneracionIa.js";
import { generarInforme, generarEvaluacionIa, generarPreguntas } from "../src/controllers/informeController.js";
import Solicitud from "../src/models/Solicitud.js";

function escenario() {
  const req = new EventEmitter();
  const res = Object.assign(new EventEmitter(), {
    writableEnded: false, headersSent: false, destroyed: false,
    status(estado) { this.estado = estado; return this; },
    json(cuerpo) { this.cuerpo = cuerpo; this.writableEnded = true; this.emit("finish"); },
  });
  let siguientes = 0;
  limiteGeneracionIa(req, res, () => siguientes++);
  assert.equal(siguientes, 1);
  return { req, res };
}

test("la ruta corta la generación a 140 s y devuelve un 504 local", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { req, res } = escenario();
  t.mock.timers.tick(LIMITE_RUTA_IA_MS - 1);
  assert.equal(req.signalIa.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(req.signalIa.aborted, true);
  assert.equal(res.estado, 504);
  assert.match(res.cuerpo.mensaje, /local/);
  assert.equal(req.listenerCount("aborted"), 0);
});

test("desconexión cancela y elimina listeners; terminar normalmente no cancela", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const cierre = escenario();
  cierre.res.emit("close");
  assert.equal(cierre.req.signalIa.aborted, true);
  assert.equal(cierre.req.listenerCount("aborted"), 0);
  const normal = escenario();
  normal.res.writableEnded = true;
  normal.res.emit("finish");
  normal.res.emit("close");
  t.mock.timers.tick(LIMITE_RUTA_IA_MS);
  assert.equal(normal.req.signalIa.aborted, false);
  assert.equal(normal.res.estado, undefined);
});

test("un fallo tardío de preparación no intenta otra respuesta después del timeout de ruta", async (t) => {
  t.mock.method(Solicitud, "findById", () => { throw new Error("Fallo de preparación simulado"); });
  for (const controlador of [generarInforme, generarEvaluacionIa, generarPreguntas]) {
    await controlador({ params: { id: "ficticio" }, body: { apuntes: "Apuntes ficticios" } }, {
      headersSent: true, status() { assert.fail("La ruta ya respondió el timeout"); },
    });
  }
});
