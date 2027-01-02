// Unit tests for the renderer's pure logic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LOOKS, MATERIALS, SURFACES } from '../../../games/the-matrix/core/vocab.js';
import { MATLIB, resolveMaterial } from '../../../games/the-matrix/gfx/matlib.js';
import { TEX } from '../../../games/the-matrix/gfx/texmanifest.js';
import { LOOK_DEFS, resolveLook, normalizeEnv } from '../../../games/the-matrix/gfx/looks.js';
import { filmic, buildLUT, gradeColor, resolveGrade, MEASURED } from '../../../games/the-matrix/gfx/grade.js';
import { Governor, TIERS, QUALITY, tierForGpu } from '../../../games/the-matrix/gfx/tiers.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';
import { FlashLimiter, Lightning, comfortPost, comfortOf } from '../../../games/the-matrix/gfx/comfort.js';
import { Voxels, lightVoxels, gather, evalSH, encodeGI, decodeGI } from '../../../games/the-matrix/gfx/gi.js';
import { flicker } from '../../../games/the-matrix/gfx/lights.js';
import { SKIES } from '../../../games/the-matrix/gfx/sky.js';
import { libTable } from './dump_lib.mjs';

const GAME = new URL('../../../games/the-matrix/', import.meta.url);

test('every material exists with its textures', () => {
  for (const id of [...MATERIALS, ...SURFACES]) assert.ok(resolveMaterial(id), id);
  for (const [id, d] of Object.entries(MATLIB)) {
    assert.ok(SURFACES.includes(d.surf), `${id} surface`);
    if (!d.tex) continue;
    assert.ok(TEX[d.tex], `${id} texture set`);
    for (const m of TEX[d.tex].maps) assert.ok(existsSync(new URL(`assets/gfx/tex/${d.tex}_${m}.webp`, GAME)), `${d.tex}_${m}`);
  }
  assert.equal(resolveMaterial('lib_brick__north.001'), 'brick');
  assert.equal(resolveMaterial('floor_wood'), 'wood_floor');
  assert.equal(resolveMaterial('nope'), null);
});

test('matlib.json for Blender is current', () => {
  assert.deepEqual(JSON.parse(readFileSync(new URL('./matlib.json', import.meta.url))), JSON.parse(JSON.stringify(libTable())), 'run node tests/the-matrix/gfx/dump_lib.mjs');
});

test('every look resolves', () => {
  for (const id of LOOKS) {
    assert.ok(LOOK_DEFS[id], id);
    const l = resolveLook(id);
    assert.equal(l.id, id); assert.ok(SKIES[l.sky], `${id} sky`);
    assert.ok(l.ev[0] <= l.ev[1] && l.key > 0);
    if (l.grade.from) assert.ok(MEASURED[l.grade.from], id);
  }
  assert.equal(resolveLook('unknown').id, 'neutral');
});

test('env accepts loose forms', () => {
  const e = normalizeEnv({ fog: 0.02, sun: false, wet: true, sky: { type: 'storm', clouds: 0.5 }, saturation: 0.5, contrast: 1.2, autoExposure: false, vol: true });
  assert.deepEqual(e.fog, { density: 0.02 }); assert.equal(e.sun.intensity, 0); assert.equal(e.wet, 1);
  assert.equal(e.sky, 'storm'); assert.equal(e.skyParams.clouds, 0.5);
  assert.deepEqual(e.grade, { sat: 0.5, contrast: 1.2 }); assert.deepEqual(e.ev, [0, 0]);
  const l = resolveLook('lobby', { fog: { density: 0.1 }, dim: 0.5 }, { fog: { color: '#fff' } });
  assert.equal(l.fog.density, 0.1); assert.equal(l.fog.color, '#fff'); assert.equal(l.dimK, 0.5);
  assert.equal(resolveLook('code', { sun: { intensity: 5 } }).sun.intensity, LOOK_DEFS.code.sun.intensity);
});

test('tone curve is monotonic and grades lean the right way', () => {
  let prev = -1;
  for (let ev = -12; ev < 10; ev += 0.25) { const y = filmic(0.18 * 2 ** ev); assert.ok(y >= prev && y <= 1); prev = y; }
  assert.ok(Math.abs(filmic(0.18) - 0.46) < 0.03);
  const mid = id => gradeColor(0.1, 0.1, 0.1, resolveGrade(resolveLook(id).grade));
  for (const id of ['matrix-day', 'lobby', 'office', 'subway', 'matrix-night']) { const [r, g, b] = mid(id); assert.ok(g > r && g > b, `${id} is green`); }
  { const [r, , b] = mid('real-world'); assert.ok(b > r, 'real world is cold'); }
  for (const id of ['oracle', 'dojo', 'warm-interior']) { const [r, , b] = mid(id); assert.ok(r > b, `${id} is warm`); }
  const lut = buildLUT(resolveLook('lobby').grade, 8);
  assert.ok(lut.every(v => v >= 0 && v <= 1));
});

test('tiers and GPU choice', () => {
  for (const t of TIERS) for (const k of ['scale', 'maxPixels', 'shadows', 'texSize', 'lights', 'particles', 'debris', 'cloth', 'crowd', 'post', 'detail']) assert.equal(typeof QUALITY[t][k], 'number');
  assert.equal(tierForGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), 'min');
  assert.equal(tierForGpu('ANGLE (NVIDIA GeForce RTX 3080)'), 'high');
  assert.equal(tierForGpu('Mali-G52', { coarse: true }), 'low');
});

test('governor lowers resolution, then drops a tier, then recovers', () => {
  const g = new Governor(), seen = [];
  for (let t = 0; t < TUNE.govSettleSec - 0.1; t += 0.05) assert.equal(g.update(0.05), null, 'settles first');
  for (let i = 0; i < 600 && !seen.includes('drop'); i++) { const r = g.update(0.04); if (r) seen.push(r); }
  assert.equal(seen[0], 'scale'); assert.equal(seen.at(-1), 'drop');
  for (let i = 0; i < 3000; i++) g.update(1 / 120);
  assert.equal(g.scale, 1);
  assert.equal(g.update(5), null, 'ignores tab switches');
});

test('comfort settings reach zero and are read live', () => {
  const s = { flash: 1, motion: 1, shake: 1 }, p = { flash: 1, glitch: 1, slowmo: 1, damage: 1, whiteout: 0.5 };
  const on = comfortPost(p, s); assert.equal(on.flash, 1); assert.equal(on.motionBlur, 1);
  Object.assign(s, { flash: 0, motion: 0, shake: 0 });
  const off = comfortPost(p, s);
  for (const k of ['flash', 'glitch', 'glitchMove', 'glitchShake', 'warp', 'damagePulse', 'whiteoutBloom', 'motionBlur']) assert.equal(off[k], 0, k);
  assert.equal(off.whiteout, 0.5, 'story transitions still complete');
  assert.equal(comfortOf({}, 'flash'), 1); assert.equal(comfortOf({ flash: 7 }, 'flash'), 1);
  assert.equal(comfortPost({ fade: NaN }).fade, 0);
});

test('flashes are limited to three a second', () => {
  const f = new FlashLimiter(); let full = 0;
  for (let i = 0; i < 10; i++) { if (f.update(1, 0.05) > 0.5) full++; f.update(0, 0.04); }
  assert.equal(full, TUNE.maxFlashesPerSec);
  f.update(0, 1.1); assert.equal(f.update(1, 0.01), 1);
});

test('lightning and flicker are deterministic and bounded', () => {
  const run = c => { const l = new Lightning(3); let m = 0; for (let i = 0; i < 2000; i++) m = Math.max(m, l.update(1 / 30, 1, c)); return m; };
  assert.ok(run(1) > 0.3); assert.equal(run(1), run(1)); assert.equal(run(0), 0);
  for (const k of ['fire', 'candle', 'fluorescent', 'pulse', 'strobe', 'beacon', 'tv', 'police', 0.3]) for (let t = 0; t < 20; t += 0.37) { const v = flicker(k, t, 2); assert.ok(v >= 0 && v < 2, k); }
  let edges = 0, prev = flicker('strobe', 0, 0, 50);
  for (let t = 0; t < 10; t += 0.005) { const v = flicker('strobe', t, 0, 50); if (v > 0.5 && prev < 0.5) edges++; prev = v; }
  assert.ok(edges <= 10 * TUNE.strobeMaxHz + 1);
});

test('irradiance volume: open sky, enclosure and bounce', () => {
  const V = new Voxels([-5, -1, -5], [5, 5, 5], 0.25), red = [0.8, 0.1, 0.1, 0, 0, 0];
  const quad = (a, b, c, d) => { V.tri(...a, ...b, ...c, red); V.tri(...a, ...c, ...d, red); };
  quad([-5, 0, -5], [-5, 0, 5], [5, 0, 5], [5, 0, -5]);           // floor facing up
  quad([0, 3, -5], [5, 3, -5], [5, 3, 5], [0, 3, 5]);             // roof over +x
  V.finish();
  assert.ok(V.trace(2, 1, 0, 0, 1, 0, 10) >= 0); assert.equal(V.trace(-3, 1, 0, 0, 1, 0, 10), -1);
  lightVoxels(V, [], { d: [0, 1, 0], c: [3, 3, 3] });
  const P = { min: [-3, 1, -1], step: [6, 1, 2], n: [2, 2, 2] };
  const { sh } = gather(V, P, (x, y, z, o) => { o[0] = o[1] = o[2] = y > 0 ? 1 : 0; return o; });
  const open = evalSH(sh, 0, 0, 1, 0, []), shut = evalSH(sh, 1, 0, 1, 0, []), down = evalSH(sh, 0, 0, -1, 0, []);
  assert.ok(Math.abs(open[1] - Math.PI) < 0.6, `open sky ${open[1]}`);
  assert.ok(shut[1] < open[1] * 0.6);
  assert.ok(down[0] > down[1] * 2, 'red bounce from the floor');
  const back = decodeGI(encodeGI({ ...P, sh }));
  assert.deepEqual(back.n, P.n); assert.ok(Math.abs(back.sh[5] - sh[5]) < 1e-3);
});
