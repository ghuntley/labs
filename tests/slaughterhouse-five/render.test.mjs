// The data behind the renderer: relief maps, quality tiers, free edges and chamfers, decals and litter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { QUALITY, TIERS } from '../../games/slaughterhouse-five/core/quality.js';
import { MOMENTS } from '../../games/slaughterhouse-five/core/book.js';
import { getSet } from '../../games/slaughterhouse-five/core/sets.js';
import { TEX, SKIES } from '../../games/slaughterhouse-five/js/texmeta.js';
import { RELIEF } from '../../games/slaughterhouse-five/js/reliefmeta.js';
import { LOOKS } from '../../games/slaughterhouse-five/js/gfx/looks.js';
import { FINISHES, finishOf, marches, reliefCap } from '../../games/slaughterhouse-five/js/gfx/finish.js';
import { exposure, occupancy, emitBox, FACES } from '../../games/slaughterhouse-five/js/gfx/solids.js';
import { lampSources } from '../../games/slaughterhouse-five/js/gfx/lamps.js';
import { DECALS, placeDecals, placeClutter } from '../../games/slaughterhouse-five/js/gfx/scatter.js';

const asset = f => new URL('../../games/slaughterhouse-five/assets/' + f, import.meta.url);
const sets = [...new Set(MOMENTS.map(m => m.set))].map(getSet);

test('every surface has a height map and every look an HDRI', () => {
  for (const t of [...Object.keys(TEX), 'floral', 'damask', 'stripe']) {
    assert.ok(existsSync(asset(`h_${t}.webp`)), t); assert.ok(RELIEF[t][0] > 0 && RELIEF[t][0] < 1, t);
    assert.ok(FINISHES[t], `finish for ${t}`);
  }
  for (const f of ['wear', 'decals', 'scann0', 'scann1']) assert.ok(existsSync(asset(f + '.webp')), f);
  for (const [k, L] of Object.entries(LOOKS)) assert.ok(SKIES[L.mode ? L.hdri : L.sky], k);
});

test('relief and post effects scale down for phones', () => {
  const order = TIERS.map(t => QUALITY[t]);
  for (let i = 1; i < order.length; i++) for (const k of ['pom', 'pomShadow', 'pomFar', 'dof', 'contact', 'clutter']) assert.ok((order[i][k] || 0) >= (order[i - 1][k] || 0), `${TIERS[i]} ${k}`);
  assert.ok(!marches(0.05, QUALITY.min)); assert.ok(marches(RELIEF.cobble[0], QUALITY.low)); assert.ok(!marches(RELIEF.lino[0], QUALITY.high));
  assert.ok(QUALITY.low.pom <= 8 && !QUALITY.low.pomShadow && !QUALITY.low.gi);
  assert.ok(finishOf('stone').cut && !finishOf('plaster').cut); assert.ok(reliefCap(0.05) < 0.02);
});

test('only free edges are exposed', () => {
  const a = { x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 }, b = { x: 1, y: 0, z: 0, w: 1, h: 1, d: 1 };
  const e = exposure(a, occupancy([a, b], { ground: () => 0 }));
  assert.deepEqual(e.f, [2, 0, 0, 2]);   // left and top free; right abuts b; bottom on the ground
  assert.deepEqual(e.t, [2, 0, 2, 2]);
});

test('chamfered boxes stay closed and face outward', () => {
  const b = { x: 2, y: 1, z: -3, w: 1.2, h: 0.8, d: 0.6, ry: 0.4 }, exp = exposure(b), c = [2, 1.4, -3];
  let vol = 0, tris = 0;
  const tri = (p, n) => {
    const [A, B, C] = p.map(v => v.map((x, i) => x - c[i])), u = B.map((x, i) => x - A[i]), v = C.map((x, i) => x - A[i]);
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(g[0] * A[0] + g[1] * A[1] + g[2] * A[2] > 0, 'outward');
    vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6; tris++;
  };
  const add = (...v) => v.reduce((s, x) => s.map((y, i) => y + x[i]), [0, 0, 0]);
  const sink = { grid: (k, o, u, v) => { tri([o, add(o, u), add(o, u, v)]); tri([o, add(o, u, v), add(o, v)]); }, tri };
  emitBox(b, exp, { bevel: 0.02 }, sink);
  const full = 1.2 * 0.8 * 0.6; assert.ok(vol < full && vol > full * 0.98, `${vol}`); assert.equal(tris, 44);
  // partly chamfered boxes close too
  vol = 0; emitBox(b, { ...exp, f: [2, 0, 2, 0] }, { bevel: 0.02 }, sink); assert.ok(vol < full && vol > full * 0.98);
  const clips = []; emitBox({ ...b, ry: 0 }, exp, { cut: true }, { grid: (k, o, u, v, n, e) => clips.push(e.clip), tri });
  assert.deepEqual(clips, FACES.map(() => 31));
});

test('models carry their edges', () => {
  const buf = gunzipSync(readFileSync(asset('kit.bin'))), head = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString());
  let edged = 0;
  for (const [k, h] of Object.entries(head)) { const n = h.p[1] / 3; assert.equal(h.x[1], n * 4, k); if (h.e) { assert.equal(h.e[1], n * 4, k); edged++; } }
  assert.ok(edged > 150);
});

test('decals and litter are placed sensibly and repeatably', () => {
  let decals = 0, bits = 0;
  for (const s of sets) {
    const L = { ...LOOKS[s.look], ...s.over }, o = { age: 0.7, snow: L.snow || 0, holes: s.holes || [] };
    const d = placeDecals(s, o), c = placeClutter(s, o); decals += d.length; bits += c.length;
    for (const x of [...d, ...c]) assert.ok(Number.isFinite(x.x + x.y + x.z + x.ry), `${s.id} ${x.k}`);
    for (const x of d) { assert.ok(DECALS.includes(x.k)); assert.ok(x.a > 0 && x.a <= 1 && x.w > 0 && x.h > 0, `${s.id} ${x.k}`); }
    if (s.shell) for (const x of c) assert.ok(Math.abs(x.x - s.shell.x) <= s.shell.w / 2 && Math.abs(x.z - s.shell.z) <= s.shell.d / 2, s.id);
    assert.ok(c.length <= 800);
  }
  assert.ok(decals > 300 && bits > 5000);
  const s = getSet('factory'); assert.deepEqual(placeClutter(s), placeClutter(s));
  assert.ok(placeClutter(getSet('field'), { density: 0.4 }).length < placeClutter(getSet('field')).length);
});

test('haze gathers only around real lamps', () => {
  let n = 0;
  for (const s of sets) lampSources(s).forEach((g, i) => {
    if (!g) return; n++; const l = s.lights[i];
    assert.ok(!l.win && !l.id && g.r > 0 && g.k > 0 && Math.hypot(g.x - l.x, g.y - l.y, g.z - l.z) < 12, s.id);
  });
  assert.ok(n > 100);
  assert.ok(lampSources(getSet('suburb:night')).every(g => !g));
  assert.ok(lampSources(getSet('study')).some(Boolean));
});
