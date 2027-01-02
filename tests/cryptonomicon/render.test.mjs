import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { FAR, SURF, KINDS, surface, slab, Grid, expose, boxMesh, inside } from '../../games/cryptonomicon/js/gfx/relief.js';
import { MATS } from '../../games/cryptonomicon/js/gfx/manifest.js';
import { QUALITY, TIERS, autoQuality, Governor } from '../../games/cryptonomicon/js/gfx/quality.js';
import { harmonics } from '../../games/cryptonomicon/js/gfx/lighting.js';
import { themeFor } from '../../games/cryptonomicon/js/gfx/dress.js';
import { NAMES, vistaFor } from '../../games/cryptonomicon/js/gfx/vista.js';
import { CHAPTERS } from '../../games/cryptonomicon/core/story.js';
import { T } from '../../games/cryptonomicon/core/tuning.js';

const root = new URL('../../games/cryptonomicon/', import.meta.url);
const has = f => existsSync(new URL('assets/' + f, root));
const read = f => readFileSync(new URL(f, root), 'utf8');
const at = (x, y, z, w, h, d) => slab([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], w, h, d);
const mesh = (s, faces, o = {}) => {
  const V = [], I = [];
  boxMesh(s.half, faces, o, (p, n, e, ch) => V.push({ p: [...p], n: [...n], e: [...e], ch }) - 1, (...t) => I.push(t));
  return { V, I };
};

test('every scanned surface ships colour, normal and relief maps', () => {
  for (const k of Object.keys(MATS)) {
    for (const s of ['', '_n', '_h']) assert.ok(has(`mat/${k}${s}.webp`), k + s);
    assert.ok(SURF[k], k); assert.ok(SURF[k].kind in KINDS); assert.ok(SURF[k].depth > 0 && SURF[k].depth < 0.05, k);
  }
  for (const f of ['props_n.webp', 'props_r.webp', 'foliage_n.webp', 'detail.webp', 'detail2.webp', 'wear.webp', 'decals.webp', 'fx.webp', 'vistas.webp']) assert.ok(has(f), f);
  for (const f of readdirSync(new URL('assets/cast/', root)).filter(f => f.endsWith('.bin'))) assert.ok(has(`cast/${f.replace('.bin', '_n.webp')}`), f);
});

test('metal stand-ins get panel seams and overrides win', () => {
  assert.equal(surface('concrete', { metal: 0.6 }).kind, 'metal');
  assert.ok(surface('concrete', { metal: 0.6 }).seam > 0);
  assert.equal(surface('plaster', { seam: 1.1 }).seam, 1.1);
  assert.equal(surface('brick', { relief: 0 }).depth, 0);
});

test('edges shared with a neighbour stay closed', () => {
  const a = at(0, 1, 0, 2, 2, 0.3), b = at(2, 1, 0, 2, 2, 0.3), g = new Grid([a, b]);
  assert.ok(inside(a, [0.5, 1, 0]) && !inside(a, [1.5, 1, 0]));
  const front = expose(a, g).find(F => F.f === 2 && F.sg === 1);
  assert.deepEqual(front.closed, [false, true, false, false]);
  const grounded = expose(a, g, { shut: p => p[1] < 0 }).find(F => F.f === 2 && F.sg === 1);
  assert.deepEqual(grounded.closed, [false, true, true, false]);
  const { V } = mesh(a, expose(a, g));
  for (const v of V.filter(v => v.n[2] === 1)) { assert.ok(v.e[1] >= FAR); assert.ok(Math.abs(v.e[0] - (v.p[0] + 1)) < 1e-9); }
});

test('boxes face outward with and without chamfers', () => {
  const s = at(0, 0, 0, 2, 1, 0.5), faces = expose(s, new Grid([s]));
  for (const [bevel, tris] of [[0, 12], [0.02, 44]]) {
    const { V, I } = mesh(s, faces, { bevel });
    assert.equal(I.length, tris);
    for (const [i, j, k] of I) {
      const [p, q, r] = [V[i].p, V[j].p, V[k].p], u = q.map((v, n) => v - p[n]), w = r.map((v, n) => v - p[n]);
      const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      assert.ok(c.reduce((t, v, n) => t + v * (p[n] + q[n] + r[n]), 0) > 0);
    }
    for (const v of V) v.p.forEach((x, n) => assert.ok(Math.abs(x) <= s.half[n] + 1e-9));
  }
});

test('quality tiers scale cost down for phones', () => {
  assert.equal(autoQuality({ mobile: true }), 'low');
  for (const k of ['pom', 'pomM', 'pomShade', 'bevel', 'clutter', 'detail', 'ao', 'contact', 'gi', 'vol', 'dof', 'maxPx'])
    for (let i = 1; i < TIERS.length; i++) assert.ok((QUALITY[TIERS[i]][k] || 0) >= (QUALITY[TIERS[i - 1]][k] || 0), `${k} ${TIERS[i]}`);
  for (const t of TIERS.slice(1)) for (const k of ['pom', 'ao', 'contact', 'vol', 'dof', 'bloom']) assert.ok(QUALITY[t][k] > 0, `${t} ${k}`);
  assert.ok(T.dofCombatK < T.dofPlayK && T.dofPlayK < T.dofTalkK);
});

test('harmonics of an even sky return its radiance', () => {
  const w = 64, h = 32, rgb = new Float32Array(w * h * 3).fill(0.5), sh = harmonics(rgb, w, h);
  assert.ok(Math.abs(sh[0][0] - 0.5) < 1e-3); for (let k = 1; k < 9; k++) assert.ok(Math.abs(sh[k][0]) < 1e-3);
  rgb.fill(0, w * h * 3 / 2); const half = harmonics(rgb, w, h);
  assert.ok(half[0][0] + half[1][0] > 0.4 && Math.abs(half[0][0] - half[1][0]) < 0.1);
});

test('every set has a dressing theme and no lit surface is unphysical', () => {
  const src = read('js/gfx/outdoor.js') + read('js/gfx/indoor.js');
  for (const [, s] of src.matchAll(/^  ([a-z]+)\(S\)/gm)) if (!['open', 'dive'].includes(s)) assert.notEqual(themeFor(s), 'none', s);
  for (const d of ['js/', 'js/gfx/', 'js/gfx/ext/', 'js/gfx/cast/']) for (const f of readdirSync(new URL(d, root)).filter(f => f.endsWith('.js'))) assert.ok(!/Mesh(Lambert|Phong|Toon)Material/.test(read(d + f)), f);
});

test('the governor eases off under load but respects a 30 fps power cap', () => {
  const run = dt => { const g = new Governor(), seen = new Set(); for (let i = 0; i < 40 / dt; i++) seen.add(g.sample(dt)); return [g.dyn, seen]; };
  const [slow, seen] = run(1 / 20); assert.ok(slow < 0.7 && seen.has('lower'));
  assert.equal(run(1 / 30)[0], 1); assert.equal(run(1 / 60)[0], 1);
});

test('every room looks out on a view that exists', () => {
  assert.equal(NAMES.length, 16);
  for (const ch of CHAPTERS) for (const sc of ch.scenes) for (const dark of [false, true]) assert.ok(NAMES.includes(vistaFor({ name: sc.set, v: sc.v, era: ch.era, seed: sc.seed }, 'city', dark)), sc.set);
  assert.equal(vistaFor({ name: 'hall', v: { kind: 'air', dusk: true }, era: 90, seed: 1 }, 'air', false), 'dusk');
});
