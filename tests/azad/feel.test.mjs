// Timing and movement rules of the feel tuning, and the device preferences.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { T, ON } from '../../games/azad/js/tuning.js';
import { Rig, shape, clearRun } from '../../games/azad/js/rig.js';
import { ACTIONS, DEFAULTS, loadPrefs, savePrefs, keyFor } from '../../games/azad/js/prefs.js';
import { TRACKS } from '../../games/azad/js/tracks.js';
import { fracture, scatter, tumble } from '../../games/azad/js/fracture.js';
import { rng } from '../../games/azad/core/board.js';

const root = new URL('../../games/azad/', import.meta.url);
const rig = () => { const r = new Rig(); r.reset(14, 19, 0, 10); return r; };
const run = (r, sec, inp, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) r.update(1 / hz, inp); return r; };
const speed = r => Math.hypot(r.vx, r.vz);

test('every tuning value is used and every switch is read', () => {
  const files = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${d}${e.name}/`) : [`${d}${e.name}`]));
  const src = files('js/').filter(f => !f.endsWith('tuning.js')).map(f => readFileSync(new URL(f, root), 'utf8')).join('\n');
  for (const k of Object.keys(T)) assert.match(src, new RegExp(`\\b(T|TUNE)\\.${k}\\b`), k);
  for (const k of Object.keys(ON)) assert.match(src, new RegExp(`\\bON\\.${k}\\b`), k);
});

test('walking starts quickly, stops sooner and covers the same ground at any frame rate', () => {
  const far = [30, 60, 144].map(hz => { const r = run(rig(), 1, { y: 1 }, hz); assert.ok(Math.abs(speed(r) - T.walkMps) < 0.05); return 10 - r.z; });
  assert.ok(Math.max(...far) - Math.min(...far) < 0.15, far.join());
  const r = run(rig(), 0.25, { y: 1 }); assert.ok(speed(r) > T.walkMps * 0.9);
  assert.ok(T.stopPerS > T.accelPerS);
  run(r, 0.25, {}); assert.ok(speed(r) < T.walkMps * 0.05);
  assert.ok(speed(run(rig(), 1, { x: 1, y: 1 })) <= T.walkMps + 1e-6, 'diagonals are no faster');
  assert.ok(speed(run(rig(), 1, { y: 1, run: true })) > T.walkMps * 1.5);
  const edge = run(rig(), 10, { y: -1, run: true }); assert.ok(Math.hypot(edge.x, edge.z) <= edge.roam + 1e-6);
});

test('the stick has a dead zone and a gentle centre', () => {
  assert.equal(shape(T.stickDead - 0.01), 0); assert.ok(shape(T.stickDead + 0.01) > 0);
  assert.ok(shape(0.5) < 0.5); assert.equal(shape(1), 1); assert.equal(shape(-1), -1);
});

test('the view blends between foot and seat in its set time', () => {
  const r = run(rig(), 0.1, {}); r.setMode('seat');
  run(r, T.viewBlendS - 0.1, {}); assert.ok(r.blend < 1);
  run(r, 0.2, {}); assert.equal(r.blend, 1);
  r.zoom(100); assert.ok(r.seat.tdist <= r.fitDist * T.seatMaxK + 6); r.zoom(0.001); assert.equal(r.seat.tdist, T.seatMinM);
  r.look(0, 10); assert.equal(r.seat.tpitch, T.seatMaxPitch);
});

test('the eye stays inside the hall', () => {
  const inside = (x, y, z) => Math.hypot(x, z) < 20 && y < 12;
  assert.equal(clearRun(inside, 0, 0, 0, 5, 5, 5), 1);
  const k = clearRun(inside, 0, 1, 0, 40, 1, 0); assert.ok(k > 0.49 && k <= 0.5);
  const r = rig(); r.inside = inside; r.x = 0; r.z = 18; r.dist = 11;
  let o = run(r, 0.1, {}).cam; assert.ok(inside(o.x, o.y, o.z));
  r.setMode('seat', true); r.zoom(5); o = run(r, 2, {}).cam; assert.ok(inside(o.x, o.y, o.z));
});

test('shake dies away and can be turned off', () => {
  const still = { ...run(rig(), 0.5, {}).cam };
  const r = run(rig(), 0.5, {}); r.addTrauma(5); assert.equal(r.trauma, 1);
  r.update(1 / 60, {}); assert.notEqual(r.cam.roll, 0);
  run(r, 1 / T.traumaDrainPerS + 0.05, {}); assert.equal(r.trauma, 0); assert.ok(r.cam.roll === 0);
  r.shake = 0; r.addTrauma(1); r.update(1 / 60, {}); assert.ok(r.cam.roll === 0); assert.ok(Math.abs(r.cam.x - still.x) < 1e-9);
});

test('impact is weighed and the player is answered first', () => {
  assert.ok(T.windupS <= 0.1 && T.foeWindupS > T.windupS * 2);
  assert.ok(T.hitStopMs >= 40 && T.killStopMs > T.hitStopMs && T.killStopMs <= 200);
  assert.ok(T.traumaHit < T.traumaKill && T.traumaKill < T.traumaBig && T.traumaBig <= 1);
  assert.ok(T.moveMinS < T.moveMaxS && T.moveMaxS <= 1);
  assert.ok(T.bufferMs <= 800 && T.pickTouchK > 1);
});

test('preferences survive damage and stay in range', () => {
  const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: k => { delete mem[k]; } };
  assert.deepEqual(loadPrefs(), DEFAULTS);
  mem['azad.prefs-v1'] = '{broken'; assert.deepEqual(loadPrefs(), DEFAULTS);
  mem['azad.prefs-v1'] = JSON.stringify({ voice: 9, shake: -2, ui: 50, speed: 3, diff: 7, keys: [], sk: { n: 4 }, extra: 1 });
  const p = loadPrefs();
  assert.deepEqual([p.voice, p.shake, p.ui, p.speed, p.diff, p.sk.n, p.sk.rounds, p.extra], [1, 0, 1.3, 1, 1, 4, 10, undefined]);
  p.keys.hint = 'KeyJ'; savePrefs(p); assert.equal(keyFor(loadPrefs(), 'hint'), 'KeyJ');
  const codes = Object.values(ACTIONS).map(a => a[1]); assert.equal(new Set(codes).size, codes.length);
  delete globalThis.localStorage;
});

test('every piece of the score is shipped', () => {
  const have = readdirSync(new URL('assets/audio/', root)).map(f => f.replace('.mp3', '')).sort();
  assert.deepEqual(have, [...Object.keys(TRACKS), 'victory', 'defeat'].sort());
  for (const k of have) if (k.endsWith('2')) assert.ok(Math.abs(TRACKS[k] - TRACKS[k.slice(0, -1)]) < 0.05, `${k} keeps time with its base`);
});

// A closed box, two of them side by side, standing in for a piece.
function boxes() {
  const P = [], N = [], C = [], X = [], I = [];
  for (const [cx, cy, cz, s] of [[0, 0.5, 0, 0.5], [0.7, 0.2, 0, 0.08]]) {
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, sg = f & 1 ? -1 : 1, o = P.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = sg; p[(ax + 1) % 3] = u; p[(ax + 2) % 3] = v * sg; n[ax] = sg;
        P.push(cx + p[0] * s, cy + p[1] * s, cz + p[2] * s); N.push(...n); C.push(0.8, 0.5, 0.3, 1); X.push(0.4, 0, 1, 0);
      }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), X: Float32Array.from(X), I: Uint16Array.from(I) };
}

test('a broken piece keeps all of its surface and closes its cuts', () => {
  const f = fracture(boxes(), T.chunks, 3);
  assert.ok(f.chunks.length > T.chunks / 2 && f.chunks.length <= T.chunks);
  assert.ok(Math.abs(f.chunks.reduce((a, c) => a + c.area, 0) - 6 * (1 + 0.16 ** 2)) < 1e-3);
  assert.ok(f.K.some((v, i) => i & 1 && v > 0), 'cut faces are capped');
  assert.ok(f.P.every(Number.isFinite) && f.N.every(Number.isFinite));
  assert.deepEqual(fracture(boxes(), T.chunks, 3).P, f.P);
});

test('wreckage flies with the blow, settles on the floor and clears away', () => {
  const { chunks } = fracture(boxes(), T.chunks, 3), opt = { g: T.debrisG, bounce: T.debrisBounce, sink: T.debrisSinkS };
  const floor = x => (x > 1 ? 0.34 : 0);
  const body = scatter(chunks, [0, 0, 0], 0.4, T.pieceScale, { dir: [1, 0], power: T.burstMps, life: T.debrisS, rnd: rng(5) });
  for (let t = 0; t < 1.5; t += 1 / 60) for (const b of body) { tumble(b, 1 / 60, floor, opt); assert.ok(b.y >= floor(b.x) - 1e-6); }
  assert.ok(body.reduce((a, b) => a + b.x, 0) / body.length > 0.3);
  assert.ok(body.every(b => b.still), 'everything has come to rest');
  for (let t = 0; t < T.debrisS * 1.3; t += 1 / 30) for (const b of body) tumble(b, 1 / 30, floor, opt);
  assert.ok(body.every(b => b.s === 0));
  assert.ok(T.killBeatS < 0.3 && T.trapKillS < 0.3 && T.witherS < 1.2 && T.contactM < T.cellM);
});
