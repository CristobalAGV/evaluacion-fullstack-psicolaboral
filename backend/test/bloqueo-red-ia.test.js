import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("el preload bloquea fetch, HTTPS, sockets normalizados y DNS antes de despachar", () => {
  const guardia = fileURLToPath(new URL("../scripts/ia/bloqueo-red.cjs", import.meta.url));
  const codigo = `
    import assert from 'node:assert/strict';
    import http from 'node:http';
    import https from 'node:https';
    import net from 'node:net';
    import dns, { resolveSrv } from 'node:dns';
    assert.throws(() => fetch('https://example.invalid'), /bloqueada/);
    assert.throws(() => https.request('https://example.invalid'), /bloqueada/);
    assert.throws(() => http.get('http://example.invalid'), /bloqueada/);
    assert.throws(() => http.request('http://localhost', { hostname: 'example.invalid' }), /bloqueada/);
    assert.throws(() => net.connect(443, '192.0.2.1'), /bloqueada/);
    assert.throws(() => new net.Socket().connect(net._normalizeArgs([{ host: '192.0.2.1', port: 443 }])), /bloqueada/);
    assert.throws(() => resolveSrv('cluster.example.invalid', () => {}), /bloqueada/);
    assert.throws(() => dns.promises.resolveSrv('cluster.example.invalid'), /bloqueada/);
    assert.throws(() => dns.promises.lookup('example.invalid'), /bloqueada/);
    console.log('Bloqueos previos al transporte verificados');
  `;
  const resultado = spawnSync(process.execPath, ["--require", guardia, "--input-type=module", "-e", codigo], {
    encoding: "utf8", timeout: 10_000,
  });
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.match(resultado.stdout, /Bloqueos previos/);
});
