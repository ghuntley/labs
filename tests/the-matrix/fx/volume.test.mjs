// node --test tests/the-matrix/fx/volume.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeFx } from './harness.mjs';
import { TUNE } from '../../../games/the-matrix/fx/tuning.js';
import { VOLUME_SEQS, parseSeq, frameAt } from '../../../games/the-matrix/fx/volume.js';
import { blackbody, hotTable, HOT_N } from '../../../games/the-matrix/fx/blackbody.js';
import { plainRamp } from '../../../games/the-matrix/fx/grade.js';
import { webpSize } from '../../../games/the-matrix/fx/compat.js';

const asset = f => readFileSync(new URL(`../../../games/the-matrix/assets/fx/${f}`, import.meta.url));
const size = f => { const b = asset(f); return webpSize(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

// The choreography runs without a GPU on the real sequence metadata.
async function dry() {
  const t = await makeFx({ q: { particles: 0.5, debris: 0.5 } }), V = t.fx.ctx.vfx;
  V.dry = true;
  for (const n of VOLUME_SEQS) V.seqs.set(n, parseSeq(n, JSON.parse(asset(`vol_${n}.json`))));
  return { ...t, V };
}
function sane(V, what) {
  for (const g of V.groups) {
    assert.ok(Number.isFinite(g.energy) && g.lc.every(Number.isFinite), what);
    if (g.light) assert.ok(Number.isFinite(g.light.I) && g.light.p.every(Number.isFinite), `${what} light`);
    const live = g.items.filter(i => i.on);
    assert.ok(new Set(g.items.map(i => i.S.name)).size <= 2, `${what}: at most two sequences per group`);
    assert.ok(live.length <= 16, `${what}: ${live.length} bodies`);
    for (const i of live) {
      assert.ok([...i.p, ...i.sc, i.h, i.sm, i.er, i.ct, i.ch, i.bk, i.ft].every(Number.isFinite), what);
      assert.ok(i.sc.every(s => s > 0) && i.f0 >= 0 && i.f0 < i.S.n - 1 && i.ft >= 0 && i.ft <= 1, what);
    }
  }
}

test('volume sequences match their sheets and run forward', () => {
  for (const n of VOLUME_SEQS) {
    const j = JSON.parse(asset(`vol_${n}.json`)), S = parseSeq(n, j), [w, h] = size(`vol_${n}.webp`);
    assert.ok(w <= 4096 && h <= 4096, n);
    const rows = Math.ceil(S.n * S.dims[2] / S.cols);
    assert.deepEqual([w, h], [S.cols * S.dims[0], rows * S.dims[1]], n);
    for (const c of 'hd') assert.deepEqual(size(`vol_${n}_${c}.webp`), [w / j.split, h / j.split]);
    assert.equal(atob(j.flow).length, S.fdims[0] * S.fdims[1] * S.fdims[2] * S.n * 3);
    S.box.forEach(b => { for (let i = 0; i < 3; i++) assert.ok(b[i + 3] > b[i]); });
    let last = -1; for (let u = 0; u <= 1; u += 0.01) { const f = frameAt(S, u); assert.ok(f >= last && f <= S.n - 1); last = f; }
  }
  assert.deepEqual(size('vol_noise.webp'), [512, 512]);
  assert.deepEqual(size('vol_detail.webp'), [2048, 1024]);
});

test('black bodies whiten as they heat and overdriven fire keeps climbing', () => {
  const a = blackbody(1500), b = blackbody(6500);
  assert.ok(a[0] > a[1] && a[1] > a[2] && b[3] > a[3]);
  assert.ok(b[2] / b[0] > a[2] / a[0] * 5 && Math.abs(b[0] - b[2]) < 0.4);
  const ramp = plainRamp(), fn = (r, g, b) => [r, g, b].map(v => 1 - Math.exp(-v * 0.8));
  for (const T of [hotTable(ramp), hotTable(ramp, fn), hotTable(ramp, () => { throw new Error('x'); })]) {
    assert.equal(T.length, HOT_N);
    for (let i = 1; i < HOT_N; i++) { assert.ok(T[i].every(Number.isFinite)); assert.ok(T[i][0] >= T[i - 1][0] * 0.98, `red at ${i}`); }
    const top = T[HOT_N - 1], mid = T[40];
    assert.ok(top[2] / top[0] > mid[2] / mid[0]);
  }
});

test('every blast runs as a volume, ends and releases its lights', async () => {
  const { fx, run, V } = await dry();
  const cases = [['explosion', {}], ['explosion', { kind: 'ground' }], ['explosion', { kind: 'air', pos: [0, 8, 0], dir: [1, 0, 0] }], ['explosion', { kind: 'crash', pos: [0, 30, -20], normal: [0, 0, 1], scale: 5 }],
    ['explosion', { kind: 'crash', pos: [0, 30, -20], glass: false }], ['explosion', { kind: 'crash', pos: [0, 30, -20], normal: [0, 1, 0], dur: 1 }], ['explosion', { kind: 'elevator', pos: [0, 1, -3.5], dir: [0, 0, 1], scale: 2.5, reach: 14, size: [1.8, 2.6, 1] }],
    ['explosion', { kind: 'elevator', pos: [10, 1, 0], dir: [1, 0, 0], dur: 0.8 }], ['fireball', {}], ['fireball', { pos: [0, 8, 0], dir: [0, 0, 1], heat: 2 }]];
  for (const [n, o] of cases) {
    const what = `${n} ${JSON.stringify(o)}`;
    fx.spawn(n, { pos: [0, 0.5, 0], ...(/crash|elevator/.test(o.kind) ? {} : { volume: true }), ...o }); run(0.1, 1 / 30);
    assert.ok(V.groups.length > 0, what);
    for (let i = 0; i < 30; i++) { run(0.4, 1 / 10); sane(V, what); }
    assert.equal(V.groups.length, 0, what); assert.equal(fx.ctx.light.held.length, 0, what);
    fx.clear();
  }
});

test('the crash opens cold, peaks in a hot core and chars', async () => {
  const { fx, run, V } = await dry();
  fx.spawn('explosion', { kind: 'crash', pos: [0, 30, -20], normal: [0, 0, 1], scale: 5, dur: 2.4 });
  run(0.2, 1 / 30);
  const [cold, fire] = V.groups;
  assert.ok(cold.look.tintK > 0.5 && cold.energy > 0 && fire.energy === 0);
  run(0.6, 1 / 30); const peak = fire.energy; assert.ok(peak > 0 && V.burning > 0);
  run(2.4, 1 / 20); assert.ok(fire.energy < peak * 0.5);
  assert.ok(fire.items[0].ch > 0.5);
});

test('ordinary blasts, opt-outs and overflow fall back to flipbooks', async () => {
  const { fx, run, V } = await dry();
  const books = () => fx.ctx.vol.pool.live.filter(p => p.fire).length;
  fx.spawn('explosion', { pos: [0, 1, 0] }); run(0.1); assert.equal(V.groups.length, 0); assert.ok(books() > 0); fx.clear();
  fx.spawn('explosion', { pos: [0, 1, 0], kind: 'crash', volume: false }); run(0.1); assert.equal(V.groups.length, 0); assert.ok(books() > 0); fx.clear();
  for (let i = 0; i < 6; i++) { fx.spawn('explosion', { pos: [i * 5 - 12, 0.5, 0], volume: true }); run(0.05); }
  assert.equal(V.groups.length, TUNE.maxVolumeGroups); assert.ok(books() > 0);
  fx.clear(); assert.equal(V.groups.length, 0); assert.equal(fx.ctx.light.held.length, 0);
});

test('standing volumetric fire lives and dies with its emitter', async () => {
  const { fx, run, V } = await dry();
  const h = fx.emit('fire', { pos: [0, 0, 0], scale: 3, volume: true, persistent: true });
  run(3, 1 / 15); assert.equal(V.groups.length, 1); sane(V, 'fire');
  fx.clear(); run(0.2); assert.equal(V.groups.length, 1);
  fx.trim(); run(0.2); assert.equal(V.groups.length, 1, 'comes back after a trim');
  h.stop(); run(1); assert.equal(V.groups.length, 0);
});

test('emitters started just before an elevator blast wait for it too', async () => {
  const { fx, run } = await makeFx();
  fx.emit('smoke', { pos: [0, 2, -1] }); run(0.1, 1 / 30);
  const smoke = () => fx.ctx.vol.pool.live.filter(p => !p.fire && p.age >= 0).length;
  assert.ok(smoke() > 0);
  fx.spawn('explosion', { pos: [0, 1, -3], dir: [0, 0, 1], kind: 'elevator', dur: 1 });
  run(0.4, 1 / 30); assert.equal(smoke(), 0);
  run(1.5, 1 / 30); assert.ok(smoke() > 0);
});

test('blasts hold exposure where the renderer offers it', async () => {
  const { fx, run, R } = await makeFx();
  const r = R || fx.ctx.R; r.fxExposure = { hold: 0, bias: 0 };
  fx.spawn('explosion', { pos: [0, 0.5, 0] }); run(0.2, 1 / 30);
  assert.equal(r.fxExposure.hold, TUNE.blastExposureHold);
  run(2, 1 / 30); assert.equal(r.fxExposure.hold, 0);
  fx.spawn('explosion', { pos: [0, 0.5, 0] }); run(0.2, 1 / 30); fx.clear(); assert.equal(r.fxExposure.hold, 0);
});
