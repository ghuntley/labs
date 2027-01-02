import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { MATS, RELIEF, PROBES, SKIES } from '../../games/ready-player-one/js/gfx/manifest.js';
import { ZONE_IDS, layout } from '../../games/ready-player-one/core/zones.js';

const root = new URL('../../games/ready-player-one/', import.meta.url);
const has = f => existsSync(new URL('assets/' + f, root));
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: new URL('../skyspine/vendor/three.module.min.js', root).href, shortCircuit: true } : next(s, c)) });
const { Geo, Solids } = await import('../../games/ready-player-one/js/gfx/geo.js');
const { LOOKS, resolve } = await import('../../games/ready-player-one/js/gfx/sky.js');

test('every surface ships its colour, normal and height maps', () => {
  for (const k in MATS) assert.ok(has(`mat/${k}.webp`) && has(`mat/${k}_n.webp`), k);
  for (const k in RELIEF) { assert.ok(MATS[k] && has(`mat/${k}_h.webp`), k); assert.ok(RELIEF[k] > 0 && RELIEF[k] < 0.3, k); }
  for (const f of ['wear.webp', 'detail.webp', 'decals.webp', 'noise.webp']) assert.ok(has(f), f);
});

test('every place is lit by a photographed environment', () => {
  for (const k in LOOKS) { const r = resolve(k); assert.ok(r.sky ? SKIES[r.sky] && has(`env/${r.sky}.webp`) : PROBES[r.probe] && has(`env/p_${r.probe}.webp`), k); }
  for (const id of ZONE_IDS) assert.ok(LOOKS[layout(id).look], id);
});

const edges = g => { const a = g.build().attributes; assert.equal(a.aEdge.count, a.position.count); assert.equal(a.aSlab.count, a.position.count); return a.aEdge.array; };

test('only exposed edges are carved', () => {
  const S = new Solids(), g = new Geo().relief(S);
  g.box(0, 0, 0, 2, 2, 2); g.box(2, 0, 0, 2, 2, 2);
  const e = edges(g), at = (v, c) => e[v * 4 + c];
  assert.equal(at(0, 0), 0); // outer left edge of the front face
  assert.ok(at(1, 1) > 1000); // the edge shared with the neighbour
  assert.ok(at(0, 2) > 1000); // the foot
  assert.equal(at(2, 3), 0); // the top
});

test('bevelled boxes are closed and face outward', () => {
  const g = new Geo().relief(new Solids(), { bevel: 0.05 }); g.box(0, 0, 0, 2, 1, 1, { bottom: true });
  const b = g.build(), p = b.attributes.position, I = b.index.array;
  assert.ok(I.length / 3 > 12);
  for (let i = 0; i < I.length; i += 3) {
    const [A, B, C] = [0, 1, 2].map(j => [p.getX(I[i + j]), p.getY(I[i + j]) - 0.5, p.getZ(I[i + j])]);
    const u = B.map((v, k) => v - A[k]), v = C.map((w, k) => w - A[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(n[0] * A[0] + n[1] * A[1] + n[2] * A[2] > 0, 'triangle ' + i / 3);
  }
});

test('columns record their curvature', () => {
  const g = new Geo().relief(new Solids()); g.cyl(0, 0, 0, 0.5, 0.5, 3, 16);
  assert.ok(Math.abs(g.build().attributes.aSlab.getY(0) - 2) < 1e-6);
});

test('cheaper tiers spend less on every effect', () => {
  const src = readFileSync(new URL('js/gfx/stage.js', root), 'utf8');
  const Q = new Function(`return ${src.match(/export const QUALITY = (\{[\s\S]*?\n\});/)[1]}`)();
  const tiers = ['low', 'medium', 'high', 'ultra'].map(k => Q[k]);
  for (const k of ['pom', 'ao', 'contact', 'vol', 'dof', 'bloom', 'bevels', 'clutter']) for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i][k] >= tiers[i - 1][k], k);
  for (const t of tiers) assert.ok(t.post && t.pom > 0 && t.ao > 0 && t.contact > 0 && t.clutter > 0);
});
