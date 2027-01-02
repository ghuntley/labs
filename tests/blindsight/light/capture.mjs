// Captures the generated geometry and lamps of interiors from the running game, for relight.py.
//   node tests/blindsight/light/capture.mjs <outdir> [set.look ...]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { createServer } from 'node:http';

const here = dirname(import.meta.filename), root = resolve(here, '../../..');
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const [out, ...ids] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const srv = createServer(async (q, res) => {
  try {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (q.method === 'POST') { const b = []; for await (const c of q) b.push(c); writeFileSync(resolve(out, p.slice(1)), Buffer.concat(b)); res.end('ok'); return; }
    let f = resolve(root, '.' + p); if ((await stat(f)).isDirectory()) f += '/index.html';
    const b = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(b);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const chrome = process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const browser = await pw.chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } }); page.setDefaultTimeout(300000);
page.on('pageerror', e => console.log(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/blindsight/?trailer=1&q=high&off=all`);
await page.waitForFunction(() => window.__TRAILER__);
for (const id of ids) {
  const n = await page.evaluate(async id => {
    const A = window.__TRAILER__, V = A.view, T = A.THREE, [set, look] = id.split('.');
    const { buildLayout } = await import('./js/places.js'), { lookFor } = await import('./js/looks.js');
    const L = buildLayout(set, look); await V.sc.build(L, lookFor(set, look), look);
    const S = V.sc; S.root.updateMatrixWorld(true);
    if (S.hooks.dome) { S.hooks.dome.k = S.hooks.dome.want = 1; S.update(0, 0); S.root.updateMatrixWorld(true); }
    const groups = {}, M = new T.Matrix4(), W = new T.Matrix4(), N3 = new T.Matrix3(), v = new T.Vector3(), c = new T.Color();
    S.root.traverseVisible(o => {
      const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || m.transparent || m.isShaderMaterial || !m.name) return;
      const g = o.geometry, P = g.attributes.position, Nn = g.attributes.normal, UV = g.attributes.uv, C = g.attributes.color; if (!P || !Nn) return;
      const G = groups[m.name] ||= { p: [], n: [], t: [], c: [], i: [], two: m.side === 2 };
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        W.copy(o.matrixWorld); c.setRGB(1, 1, 1);
        if (o.isInstancedMesh) { o.getMatrixAt(k, M); W.multiply(M); if (o.instanceColor) o.getColorAt(k, c); }
        N3.getNormalMatrix(W); const off = G.p.length / 3;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(W); G.p.push(v.x, v.y, v.z); v.fromBufferAttribute(Nn, i).applyMatrix3(N3).normalize(); G.n.push(v.x, v.y, v.z);
          G.t.push(UV ? UV.getX(i) : 0, UV ? UV.getY(i) : 0);
          G.c.push(C ? C.getX(i) * c.r : 1, C ? C.getY(i) * c.g : 1, C ? C.getZ(i) * c.b : 1);
        }
        const I = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i); for (let i = 0; i < I.length; i++) G.i.push(I[i] + off);
      }
    });
    const meta = { id, groups: [], lights: L.lights, extras: L.extras, bounds: L.bounds, ceil: L.ceil, rooms: L.rooms, circle: L.circle, marks: L.marks }, parts = [];
    for (const [name, G] of Object.entries(groups)) { meta.groups.push({ name, nv: G.p.length / 3, ni: G.i.length, two: G.two }); parts.push(Float32Array.from(G.p), Float32Array.from(G.n), Float32Array.from(G.t), Float32Array.from(G.c), Uint32Array.from(G.i)); }
    await fetch('/' + id + '.raw', { method: 'POST', body: new Blob(parts) }); await fetch('/' + id + '.json', { method: 'POST', body: JSON.stringify(meta) });
    return meta.groups.reduce((s, g) => s + g.ni / 3, 0);
  }, id);
  console.log(id, n);
}
await browser.close(); srv.close();
