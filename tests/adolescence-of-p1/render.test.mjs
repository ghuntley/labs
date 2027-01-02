// Surfaces, baked light and the budgets that keep phones playable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { MATS, AGE, DECALS, decalUv, carved } from '../../games/adolescence-of-p1/js/gfx/surfaces.js';
import { findEdges, contactMap, bounceLights } from '../../games/adolescence-of-p1/js/gfx/bake.js';
import { Geo, FAR, lamp } from '../../games/adolescence-of-p1/js/gfx/geo.js';
import { QUALITY, TIERS, renderScale, autoQuality, lowerTier, Governor, validQuality } from '../../games/adolescence-of-p1/js/gfx/quality.js';

const G = new URL('../../games/adolescence-of-p1/', import.meta.url);
const has = f => existsSync(new URL('assets/' + f, G));
const code = readdirSync(new URL('js/gfx/', G)).map(f => readFileSync(new URL('js/gfx/' + f, G), 'utf8')).join('\n');

test('every surface has colour, normal and height maps and a way of ageing', () => {
  const used = new Set(['wear', 'wear2', 'grain', 'decals']);
  for (const [k, m] of Object.entries(MATS)) {
    assert.ok(AGE[m.w], k); if (!m.tex) continue;
    assert.ok(m.d > 0 && m.d < 0.1 && m.size > 0, k);
    for (const s of ['', '_n', '_h']) { assert.ok(has(`mat/${m.tex}${s}.webp`), m.tex + s); used.add(m.tex + s); }
  }
  for (const f of readdirSync(new URL('assets/mat/', G))) assert.ok(used.has(f.replace('.webp', '')), `${f} is unused`);
  for (const [, k] of code.matchAll(/\b(?:g|this\.g)\.set\('([a-z]+)'/g)) assert.ok(MATS[k] || ['sign', 'add', 'cut', 'decal'].includes(k), k);
});

test('decals and lighting environments exist', () => {
  const names = [...code.matchAll(/\bmark\('([a-z]+)'/g)].map(m => m[1]);
  for (const [, list] of code.matchAll(/(?:wall|ground): \[([^\]]*)\]/g)) if (!list.includes('#')) names.push(...[...list.matchAll(/'([a-z]+)'/g)].map(m => m[1]));
  assert.ok(names.length > 20); for (const n of names) assert.ok(DECALS.includes(n), n);
  for (const n of DECALS) assert.ok(decalUv(n).every(v => v > 0 && v < 1));
  const envs = new Set([...code.matchAll(/\benv: '([a-z]+)'/g)].map(m => m[1])); assert.ok(envs.size >= 6);
  for (const e of envs) assert.ok(has(`env/${e}.webp`), e);
});

test('outer corners are found so relief can cut its own silhouette', () => {
  assert.ok(carved('brick'));
  const g = new Geo(2); g.set('brick').box(0, 0, 0, 1, 1, 1);
  findEdges(g.faces, g.solids);
  assert.deepEqual(g.bufs.get('brick').e.slice(0, 4), [0, 1, 1, 0]);
  // two boxes side by side share no outer corner between them
  const h = new Geo(2); h.set('brick').box(0, 0, 0, 1, 1, 1).box(1, 0, 0, 2, 1, 1); findEdges(h.faces, h.solids);
  assert.deepEqual(h.bufs.get('brick').e.slice(0, 4), [0, FAR, 1, 0]);
  // the inside of a room has none
  const r = new Geo(2); r.set('brick').room(0, 0, 0, 4, 3, 4, ''); findEdges(r.faces, r.solids);
  assert.ok(r.bufs.get('brick').e.every(v => v === FAR));
});

test('shallow boxes get bevels that face outward', () => {
  const g = new Geo(2); g.plain('#888888').box(0, 0, 0, 1, 0.5, 0.5);
  const b = g.bufs.get('plain'); assert.ok(b.i.length / 3 > 12);
  for (let t = 0; t < b.i.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map(k => b.p.slice(b.i[t + k] * 3, b.i[t + k] * 3 + 3)), u = B.map((v, i) => v - A[i]), v = C.map((w, i) => w - A[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], out = [A[0] - 0.5, A[1] - 0.25, A[2] - 0.25];
    assert.ok(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0);
  }
  const lo = new Geo(0); lo.plain('#888888').box(0, 0, 0, 1, 0.5, 0.5); assert.equal(lo.bufs.get('plain').i.length, 36);
});

test('things shade the floor they stand on and bounce tinted light', () => {
  const g = new Geo(2); g.set('carpet', '#ff2010').floor(-5, -5, 5, 5); g.set('brick').cbox(0, 0, 0, 1, 1, 1);
  const m = contactMap(g.bufs, [-5, -5, 5, 5]);
  assert.equal(m.at(0, 0), 1); assert.ok(m.at(0.6, 0, 0) > 0.1); assert.ok(m.at(1, 0, 1) > 0); assert.equal(m.at(4, 4, 1), 0);
  const lamps = [lamp(2, 2, 2, '#ffffff', 6, 8)], v = bounceLights(g.bufs, lamps, null, 1, 2);
  assert.ok(v.length > 0); const f = v.find(l => l.n[1] > 0.9); assert.ok(f.c[0] > f.c[2] * 3);
  g.set('plaster').ceil(-5, -5, 5, 5, 3);
  const sum = a => a.reduce((s, x) => s + x, 0);
  assert.ok(sum(g.bake(lamps, 0, v).get('plaster')) > sum(g.bake(lamps).get('plaster')));
  assert.ok(g.bake(lamps).dir.get('carpet').some(x => x > 60));
});

test('cost falls with each lower tier and phones keep every technique', () => {
  for (let i = 1; i < TIERS.length; i++) {
    const a = QUALITY[TIERS[i - 1]], b = QUALITY[TIERS[i]];
    for (const k of ['maxPx', 'lights', 'shadow', 'bloom', 'ao', 'tex', 'pomShadow', 'pomReach', 'contact', 'gi', 'vol', 'volSteps', 'dof', 'dress']) assert.ok(b[k] >= a[k], `${TIERS[i]} ${k}`);
    assert.ok(b.pom[1] > a.pom[1]);
    for (const k of ['shadow', 'bloom', 'ao', 'contact', 'vol', 'dof', 'dress']) assert.ok(b[k] > 0, `${TIERS[i]} ${k}`);
  }
  for (const t of TIERS) for (const [w, h, d] of [[390, 844, 3], [1024, 1366, 2], [1920, 1080, 2]]) { const s = renderScale(QUALITY[t], w, h, d); assert.ok(w * h * s * s <= QUALITY[t].maxPx + 1); }
  assert.equal(autoQuality({ gpu: 'llvmpipe' }), 'min'); assert.equal(autoQuality({ gpu: 'Mali-G52', mobile: true }), 'low');
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true, side: 393 }), 'medium'); assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true, side: 393, cap: 'low' }), 'low');
  assert.equal(autoQuality({ gpu: 'NVIDIA', cores: 8 }), 'high'); assert.equal(lowerTier('low'), 'low'); assert.ok(validQuality('auto') && !validQuality('x'));
  const gov = new Governor(); let r; for (let i = 0; i < 1000 && r !== 'lower'; i++) r = gov.sample(0.06);
  assert.equal(r, 'lower');
});
