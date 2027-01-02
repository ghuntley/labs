// Open coats part around the legs in the bullet-time dodge, kicks and lunges.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';
import { rig } from '../anim/harness.mjs';

const CLIPS = ['matrix_dodge', 'kick_front', 'kick_round', 'kick_high', 'charge_punch', 'land_hero', 'sit', 'idle', 'crouch_idle', 'knockdown'];

async function actor(cast, id = 'neo:coat') {
  const R = await rig({ cast: id }); await R.anim.preload(CLIPS); R.an.dispose();
  const fig = cast.create(id, { hero: true }), an = R.anim.bind(fig, R.a), p = fig.cloth.pieces.find(q => q.drape);
  const step = (sec, each, scale = 1) => {
    const dt = 1 / 60; R.g.scale = scale;
    for (let i = 0; i < Math.round(sec / dt); i++) { each?.(i * dt); R.g.step(dt * scale); R.g.scale = scale; an.update(dt * scale, R.a, R.ctx); fig.update(dt * scale, R.ctx); }
  };
  const hold = (clip, at, base = 'fight_idle') => {
    R.a.stopAnim(); R.a.pose(base); step(0.4);
    R.a.anim(clip, { speed: 0.0001, hold: true, fade: 0.05, root: false, upper: false });
    step(at + 0.2, t => { R.a.act.t = Math.min(at, t); });
  };
  const loop = clip => { R.a.stopAnim(); R.a.mode = /^sit/.test(clip) ? 'fixed' : 'ground'; R.a.pose(clip); step(1.5); };
  return { R, fig, p, pt: p.drape.parter, legs: fig.cloth.legs, step, hold, loop, done() { an.dispose(); fig.dispose(); } };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function segDist(p, a, b) { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d))); return Math.hypot(...sub(p, lerp(a, b, t))); }

/** Dense samples of the cloth surface below the waist. */
function surface(p, X = p.x) {
  const out = [], at = (r, c) => [X[(r * p.C + c) * 3], X[(r * p.C + c) * 3 + 1], X[(r * p.C + c) * 3 + 2]];
  for (let r = 2; r < p.R - 1; r++) for (let c = 0; c < p.C - 1; c++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    out.push(lerp(lerp(at(r, c), at(r, c + 1), i / 3), lerp(at(r + 1, c), at(r + 1, c + 1), i / 3), j / 3));
  return out;
}
/** Share of a leg, from mid thigh to ankle, that has cloth lying over or against it. */
function covered(p, leg) {
  const S = surface(p); let n = 0, hit = 0;
  for (let i = 0; i <= 10; i++) {
    const t = 0.5 + i / 10 * 1.4, q = t < 1 ? lerp(leg.hip, leg.knee, t) : lerp(leg.knee, leg.ankle, t - 1);
    n++; if (S.some(s => Math.hypot(s[0] - q[0], s[2] - q[2]) < 0.1 && s[1] > q[1] - 0.06 && s[1] < q[1] + 0.25)) hit++;
  }
  return hit / n;
}
const finite = p => assert.ok(p.x.every(Number.isFinite), 'cloth positions are finite');

test('in the bullet-time dodge the coat falls behind both legs, even in slow motion', async () => {
  for (const detail of [2, 1]) {
    const cast = await load(detail), A = await actor(cast);
    A.R.a.pose('idle_tense'); A.step(0.5);
    A.R.a.anim('matrix_dodge', { speed: 0.0001, hold: true, fade: 0.1, root: false });
    // as combat drives it: into the lean within 0.6 s while time runs at 6%
    A.step(1.2, t => { const u = Math.min(1, t / 0.6); A.R.a.act.t = 1.08 * (1 - (1 - u) ** 3); }, 0.06);
    finite(A.p);
    assert.ok(A.pt.rec > 0.95, `reclined drape ${A.pt.rec}`);
    for (const leg of A.legs) assert.ok(covered(A.p, leg) < 0.2, `leg covered ${covered(A.p, leg)}`);
    const hipZ = (A.legs[0].hip[2] + A.legs[1].hip[2]) / 2, S = surface(A.p);
    const ahead = S.filter(s => s[2] > hipZ + 0.12).length / S.length;
    assert.ok(ahead < 0.05, `${ahead} of the coat hangs in front of the hips`);
    assert.ok(Math.min(...S.map(s => s[1])) < 0.2, 'the hem reaches down toward the floor');
    let lag = 0; for (let i = 0; i < A.p.n * 3; i += 3) lag = Math.max(lag, Math.hypot(A.p.x[i] - A.p.g[i], A.p.x[i + 1] - A.p.g[i + 1], A.p.x[i + 2] - A.p.g[i + 2]));
    assert.ok(lag < 0.15, `simulated cloth lags its guide by ${lag}`);
    A.done(); cast.dispose();
  }
});

test('kicks and lunges free the leading leg', async () => {
  const cast = await load(2), A = await actor(cast);
  for (const [clip, at] of [['kick_front', 0.22], ['kick_round', 0.28], ['kick_high', 0.3], ['charge_punch', 0.6], ['land_hero', 0.5]]) {
    A.hold(clip, at); finite(A.p);
    const g = A.pt.wg[0] > A.pt.wg[1] ? 0 : 1, leg = A.legs[g];
    assert.ok(A.pt.wg[g] > 0.8, `${clip} parts ${A.pt.wg[g]}`);
    const near = surface(A.p).filter(s => segDist(s, lerp(leg.hip, leg.knee, 0.6), leg.knee) < 0.07 || segDist(s, leg.knee, leg.ankle) < 0.06).length;
    assert.ok(near < 12, `${clip}: ${near} cloth samples inside the leg`);
    if (/front|charge|land/.test(clip)) assert.ok(covered(A.p, leg) < 0.3, `${clip} leg covered ${covered(A.p, leg)}`);
  }
  A.done(); cast.dispose();
});

test('standing, sitting and lying keep their drape; coatPart overrides', async () => {
  const cast = await load(2), A = await actor(cast, 'morpheus:coat');
  for (const clip of ['idle', 'sit']) { A.loop(clip); assert.equal(A.pt.on, 0, clip); assert.equal(A.pt.rec, 0, clip); }
  assert.ok(A.p.drape.chair > 0.8, 'seated drape');
  A.loop('idle');
  const gap = () => { const a = (A.p.R - 1) * A.p.C * 3, b = a + (A.p.C - 1) * 3, x = A.p.g; return Math.hypot(x[a] - x[b], x[a + 2] - x[b + 2]); };
  const shut = gap();
  A.fig.setEffect('coatPart', 1); A.step(0.5);
  assert.ok(gap() > shut + 0.15, `forced open ${shut} -> ${gap()}`);
  A.fig.setEffect('coatPart', -1); A.hold('kick_front', 0.22);
  assert.equal(A.pt.on, 0, 'held shut');
  A.fig.setEffect('coatPart', 0); A.step(0.3);
  assert.ok(A.pt.on > 0.8, 'automatic again');
  A.hold('knockdown', 1.1); finite(A.p);
  assert.ok(A.pt.rec < 0.05);
  A.done(); cast.dispose();
});

test('only coats worn over other clothes part', async () => {
  const cast = await load(1);
  const parts = id => { const f = cast.create(id), r = f.cloth.pieces.some(p => p.drape?.parter); f.dispose(); return r; };
  for (const id of ['neo:coat', 'morpheus:coat', 'trinity:coat', 'cypher:coat']) assert.ok(parts(id), id);
  for (const id of ['apoc:coat', 'oracle', 'priestess']) assert.ok(!parts(id), id);
  cast.dispose();
});
