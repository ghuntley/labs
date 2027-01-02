// Tentacle chains, swarm flocking, budgets and shipped assets of the machines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const GAME = join(import.meta.dirname, '../../../games/the-matrix');
const DIR = join(GAME, 'machines'), ASSETS = join(GAME, 'assets/machines');
const { Chains, MODES, lash, rng } = await import(join(DIR, 'chain.js'));
const { Flock, STRIDE, pack, makePath, SEWER, clearance } = await import(join(DIR, 'flock.js'));
const { TUNE, BUDGET, budgetFor } = await import(join(DIR, 'tuning.js'));
const { hullTop, section } = await import(join(DIR, 'hull.js'));

const arms = (n = 8) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2, d = [Math.cos(a) * 0.7, Math.sin(a) * 0.6, -1], l = Math.hypot(...d);
  return { root: [Math.cos(a) * 0.8, Math.sin(a) * 0.6, -1.1], dir: d.map(v => v / l), len: 7 + (i % 3), radius: 0.2, inner: i % 2 === 0 };
});
const mat = (x = 0, y = 0, z = 0, s = 1, yaw = 0) => { const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s; return [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1]; };
const run = (C, sec, m, dt = 1 / 30) => { for (let t = 0; t < sec - 1e-9; t += dt) C.update(dt, typeof m === 'function' ? m(t) : m); };
const finite = a => a.every(Number.isFinite);
const tips = C => C.arms.map((a, i) => { const o = C.local(i, new Float32Array(C.n * 3)); return [...o.slice(-3)]; });
const mean = (l, i) => l.reduce((s, v) => s + v[i], 0) / l.length;
function make(mode, m = mat(0, 20, 0), o = {}) { const C = new Chains(arms(), 16, 3); Object.assign(C, o); C.setMode(mode, true); C.reset(m); return C; }
function stretch(C) {
  let worst = 0;
  for (const a of C.arms) for (let k = 1; k < C.n; k++) {
    const i = (a.i * C.n + k) * 3, d = Math.hypot(C.p[i] - C.p[i - 3], C.p[i + 1] - C.p[i - 2], C.p[i + 2] - C.p[i - 1]);
    worst = Math.max(worst, Math.abs(d / (a.seg * C.scale) - 1));
  }
  return worst;
}

test('every pose is stable and keeps its links', () => {
  for (const mode of MODES) for (const dt of [1 / 60, 1 / 20, 0.25]) {
    const C = make(mode, mat(0, 20, 0), { floor: 0 });
    run(C, 1.5, t => mat(t * 10, 20, t * 25, 1, t), dt);
    assert.ok(finite(C.p), `${mode} at ${dt}`);
    if (mode !== 'crawl') assert.ok(stretch(C) < 0.02, `${mode} stretched ${stretch(C)}`);
  }
});

test('poses differ in the way they should', () => {
  const T = {}; for (const m of ['swim', 'open', 'attack']) T[m] = tips(make(m));
  const wide = l => l.reduce((s, v) => s + Math.hypot(v[0], v[1]), 0) / l.length;
  assert.ok(mean(T.swim, 2) < -6, 'swimming trails behind');
  assert.ok(wide(T.open) > wide(T.swim) * 1.8, 'opening spreads wide');
  assert.ok(mean(T.attack, 2) > mean(T.swim, 2) + 4, 'attacking reaches forward');
});

test('chains are deterministic and follow through', () => {
  const a = make('swim'), b = make('swim');
  run(a, 1, mat(0, 20, 0)); run(b, 1, mat(0, 20, 0));
  assert.deepEqual(a.p, b.p);
  // a sideways shove leaves the tips behind for a moment
  const before = mean(tips(a), 0);
  run(a, 0.2, t => mat(t * 20, 20, 0));
  assert.ok(mean(tips(a), 0) < before - 0.1, 'tips lag');
  run(a, 3, mat(4, 20, 0));
  assert.ok(Math.abs(mean(tips(a), 0) - before) < 1, 'and catch up');
});

test('a jump resets the chains', () => {
  const C = make('swim'); C.update(1 / 30, mat(500, 20, 0));
  assert.ok(Math.abs(C.p[C.p.length - 3] - 500) < 12);
});

test('changing pose blends over the tuned time', () => {
  const C = make('swim'); C.setMode('open');
  run(C, 0.1, mat(0, 20, 0)); assert.ok(C.arms.every(a => a.w[1] < 0.5));
  run(C, TUNE.staggerSec + 3 / TUNE.blendPerSec, mat(0, 20, 0)); assert.ok(C.arms.every(a => a.w[1] > 0.9));
});

test('the dead fall and rest on the floor; crawlers plant their feet', () => {
  const C = make('dead', mat(0, 1, 0), { floor: 0 }); run(C, 2, mat(0, 1, 0));
  let low = 0; for (let i = 1; i < C.p.length; i += 3) { assert.ok(C.p[i] >= -1e-3); if (C.p[i] < 0.4) low++; }
  assert.ok(low > C.p.length / 3 * 0.5);
  // killed mid-attack and rolled onto its side, it still lies down
  const side = (y, r) => { const c = Math.cos(r), s = Math.sin(r); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, y, 0, 1]; };
  const K = make('attack', mat(0, 5, 0), { floor: 0, cam: { x: 0, y: 2, z: 4 } }); K.setMode('dead');
  run(K, 4, t => side(Math.max(1, 5 - t * 8), Math.min(1.4, t * 2.5)));
  let high = 0; for (let i = 1; i < K.p.length; i += 3) if (K.p[i] > 1.8) high++;
  assert.ok(high < K.p.length / 3 * 0.05, `${high} nodes still in the air`);
  const W = make('crawl', mat(0, 2.4, 0), { floor: 0 }); run(W, 1, mat(0, 2.4, 0));
  for (const a of W.arms.filter(a => a.leg)) { const e = (a.i * W.n + W.n - 1) * 3; assert.ok(W.p[e + 1] < 0.8, `foot at ${W.p[e + 1]}`); }
});

test('searching sends probes ahead and keeps them behind the glass', () => {
  const C = make('swim', mat(0, 20, 0), { scan: 1 });
  const T = tips(C); assert.ok(T.some(t => t[2] > 2), 'a probe reaches ahead'); assert.ok(T.some(t => t[2] < -3), 'others trail');
  const G = make('swim', mat(0, 20, 8, 1, Math.PI), { scan: 1, wall: 4 }); run(G, 1, mat(0, 20, 8, 1, Math.PI));
  for (let i = 2; i < G.p.length; i += 3) assert.ok(G.p[i] > 3.9, `z ${G.p[i]}`);
  assert.ok(stretch(G) < 0.05);
});

test('scaled bodies keep their proportions', () => {
  const a = tips(make('swim', mat(0, 20, 0))), b = tips(make('swim', mat(0, 20, 0, 0.5)));
  assert.ok(Math.abs(mean(a, 2) - mean(b, 2)) < 0.5);
});

test('arms keep out of the lens', () => {
  const cam = { x: 0, y: 20, z: -5 }, C = make('swim', mat(0, 20, 0), { cam }); run(C, 1, mat(0, 20, 0));
  let near = Infinity; for (let i = 0; i < C.p.length; i += 3) near = Math.min(near, Math.hypot(C.p[i] - cam.x, C.p[i + 1] - cam.y, C.p[i + 2] - cam.z));
  assert.ok(near > TUNE.camKeepM * 0.4, `${near}`);
});

test('the strike is faster than the wind-up', () => {
  let up = 0, down = 0, prev = lash(0);
  for (let t = 0.005; t < TUNE.lashPeriodSec; t += 0.005) { const v = lash(t); assert.ok(v >= -1.001 && v <= 1.001); if (v > prev + 1e-6) up++; if (v < prev - 1e-6 && v < 0) down++; prev = v; }
  assert.ok(up * 2 < down);
});

// ------------------------------------------------------------------ swarm
function flock(n = 120) { const F = new Flock(n, { seed: 5 }); F.cam = [0, 500, 0]; F.F.c = [0, 8, -200]; F.F.v = [0, 0, 30]; F.place(); return F; }
const pos = (F, i) => [...F.s.slice(i * STRIDE, i * STRIDE + 3)];
const centre = F => [0, 1, 2].map(j => { let s = 0; for (let i = 0; i < F.n; i++) s += F.s[i * STRIDE + j]; return s / F.n; });

test('the swarm travels with its leaders inside the tunnels', () => {
  const F = flock();
  for (let i = 0; i < 90; i++) { F.F.c[2] += 1; F.step(1 / 30); }
  assert.ok(finite(F.s));
  const c = centre(F); assert.ok(c[2] > F.F.c[2] - F.F.length && c[2] < F.F.c[2] + 10, `${c}`);
  for (let i = 0; i < F.n; i++) { const [x, y, z] = pos(F, i); assert.ok(Math.hypot(x, y - SEWER.axis) <= clearance(SEWER, z) + 0.01); }
});

test('the swarm gathers around its target and dies outward from the pulse', () => {
  const F = flock(); F.F.target = [0, -10, 0]; F.F.gather = 1; F.place();
  for (let i = 0; i < 30; i++) F.step(1 / 30);
  const d = i => Math.hypot(pos(F, i)[0], pos(F, i)[1] + 10, pos(F, i)[2]);
  for (let i = 0; i < F.n; i++) assert.ok(d(i) < F.F.radius * 2.6);
  const order = [...Array(F.n).keys()].sort((a, b) => d(a) - d(b));
  F.kill([0, -10, 0], { delay: 0.3 });
  F.step(0.1); assert.equal(F.s[10], 1, 'nothing dies before the delay');
  assert.ok(F.die[order[0]] < F.die[order.at(-1)]);
  for (let i = 0; i < 240; i++) F.step(1 / 30);
  for (let i = 0; i < F.n; i++) { assert.equal(F.s[i * STRIDE + 10], 0); assert.ok(pos(F, i)[1] < SEWER.floor + 1.5); }
  F.revive(); F.place(); assert.equal(F.s[10], 1);
});

test('the swarm keeps clear of the camera and the subject', () => {
  const F = flock(), c = centre(F); F.cam = c; F.F.v = [0, 0, 0];
  F.sight = [c[0], c[1], c[2] - 15, 7]; F.part();
  for (let i = 0; i < F.n; i++) assert.ok(!F.aside(...pos(F, i), 0.99));
  F.sight = null; for (let i = 0; i < 60; i++) F.step(1 / 30);
  for (let i = 0; i < F.n; i++) { const p = pos(F, i); assert.ok(Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > F.clear * 0.55); }
});

test('streams follow a path; packs summarise leaders', () => {
  const F = new Flock(40, { bounds: null }); F.F.path = makePath([[0, 0, 0], [100, 0, 0], [100, 0, 100]]); F.F.mode = 'stream'; F.F.spread = 4; F.cam = [0, 900, 0]; F.place();
  for (let i = 0; i < 30; i++) F.step(1 / 30);
  assert.ok(finite(F.s)); assert.equal(makePath([[0, 0, 0]]), null);
  const P = pack([{ p: [0, 0, 0], v: [0, 0, 20], d: [0, 0, 1] }, { p: [0, 0, 10], v: [0, 0, 20], d: [0, 0, 1] }]);
  assert.deepEqual(P.c, [0, 0, 5]); assert.equal(P.front, 5); assert.equal(P.extent, 10);
});

test('simulation stays free of three.js', () => {
  for (const f of ['chain.js', 'flock.js', 'hull.js', 'tuning.js']) assert.doesNotMatch(readFileSync(join(DIR, f), 'utf8'), /vendor|\/gfx\/|\/app\//);
  const a = rng(4), b = rng(4); assert.equal(a(), b());
});

// ------------------------------------------------------------------ budgets and assets
test('budgets grow with quality and phones stay modest', () => {
  const L = ['min', 'low', 'handheld', 'medium', 'high', 'ultra'].map(k => BUDGET[k]);
  for (let i = 1; i < L.length; i++) for (const k of ['tex', 'arms', 'nodes', 'swarm', 'sparks']) assert.ok(L[i][k] >= L[i - 1][k], k);
  assert.equal(budgetFor({ detail: 0 }), BUDGET.min);
  assert.equal(budgetFor({ detail: 2, handheld: true }), BUDGET.handheld);
  assert.equal(budgetFor({ detail: 3 }), BUDGET.high);
  assert.ok(BUDGET.handheld.level >= 1 && BUDGET.handheld.tex <= 1024 && !BUDGET.handheld.shadow);
  assert.equal(BUDGET.min.level, 2);
});

function glb(name) {
  const b = readFileSync(join(ASSETS, name + '.glb')); assert.equal(b.readUInt32LE(0), 0x46546c67);
  const J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), parts = {};
  for (const m of J.meshes) { const p = m.primitives[0], a = J.accessors[p.attributes.POSITION]; parts[m.name] = { tris: J.accessors[p.indices].count / 3, min: a.min, max: a.max, aux: !!p.attributes._AUX }; }
  return { meta: J.scenes[0].extras, parts };
}

test('the Sentinel keeps its size and its levels of detail', () => {
  const { meta, parts } = glb('sentinel');
  for (const p of ['head', 'head_1', 'upper', 'fore', 'wrist', 'finger0', 'finger1', 'dish', 'tipclaw', 'tipfeel', 'tipspike', 'far', 'far2']) assert.ok(parts[p]?.tris > 0 && parts[p].aux, p);
  const h = parts.head, w = h.max[0] - h.min[0];
  assert.ok(w > 2.2 && w < 3.6, `width ${w}`); assert.ok(h.min[2] < 0 && h.max[2] > 0 && h.min[1] < 0 && h.max[1] > 0);
  assert.ok(parts.head_1.tris < h.tris / 2.5 && parts.far.tris <= 1200 && parts.far2.tris <= 300);
  assert.ok(meta.roots.length >= 12 && meta.eyes.length >= 8 && meta.marks.laser[1] < -1);
});

test('every model has its maps and credits', () => {
  const files = readdirSync(ASSETS);
  for (const f of files.filter(f => f.endsWith('_c.webp'))) for (const s of ['detail_c.webp', 'plating_c.webp'].includes(f) ? ['o'] : ['o', 'n']) assert.ok(existsSync(join(ASSETS, f.replace('_c.', `_${s}.`))), f);
  for (const f of files.filter(f => f.endsWith('.glb'))) assert.ok(existsSync(join(ASSETS, f.replace('.glb', '_c.webp'))), f);
  assert.ok(files.reduce((s, f) => s + statSync(join(ASSETS, f)).size, 0) < 12 * 2 ** 20);
  const credits = readFileSync(join(ASSETS, 'CREDITS.md'), 'utf8'); assert.doesNotMatch(credits, /Nothing here yet/);
  const scans = [...readFileSync(join(import.meta.dirname, 'scans.py'), 'utf8').matchAll(/^\s+'(\w+)': \('/gm)].map(m => m[1]);
  assert.ok(scans.length > 2); for (const s of scans) assert.ok(credits.includes(s), `${s} is credited`);
});

test('the hull envelope matches the ship', () => {
  assert.ok(Math.abs(hullTop(0, 0) - 4.1) < 0.01); assert.equal(hullTop(10, 0), -Infinity); assert.equal(hullTop(0, 30), -Infinity);
  assert.ok(section(0)[0] > 3);
});

test('the Nebuchadnezzar keeps its size, pads and marks', () => {
  const { meta, parts } = glb('neb'), h = parts.hull;
  const L = h.max[2] - h.min[2], W = h.max[0] - h.min[0], H = h.max[1] - h.min[1];
  assert.ok(L > 38 && L < 45 && W > 12 && W < 17 && H > 10 && H < 14, `${W} x ${H} x ${L}`);
  assert.ok(h.min[1] > -6.5 && h.min[1] < -5, 'landing gear meets the base origin');
  assert.ok(parts.hull_1.tris < 40000 && parts.far.tris <= 6000);
  assert.equal(meta.pads.length, 16); assert.equal(meta.scales.length, 16);
  for (const m of ['emp', 'top', 'belly', 'nose', 'cockpit']) assert.equal(meta.marks[m]?.length, 3, m);
  for (const p of meta.pads) assert.ok(Math.abs(Math.hypot(p[3], p[4], p[5]) - 1) < 0.02 && p[0] * p[3] > 0);
});
