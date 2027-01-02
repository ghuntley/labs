import test from 'node:test';
import assert from 'node:assert/strict';
import { rig, init } from './harness.mjs';
import { LIB, B, newPose, copy, qaxis, setBone } from '../../../games/spaceballs/js/anim/rig.js';
import { LOOP_TAKES, ACT_TAKES, TIC_TAKES, SEAT_TICS } from '../../../games/spaceballs/js/anim/takes.js';
import { Inertia, Phrasing, about } from '../../../games/spaceballs/js/anim/blend.js';
import { LOOPS } from '../../../games/spaceballs/js/anim/loops.js';
import { ACTS } from '../../../games/spaceballs/js/anim/acts.js';
import { META } from '../../../games/spaceballs/js/anim/meta.js';

const has = n => !!(LIB.clips[n] || LIB.clips[n + 'F']);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const names = c => (typeof c === 'function' ? [c({ seed: 0.1, was: 'lie', style: {} }), c({ seed: 0.9, was: 'faint', style: {} })] : [].concat(c || []));

test('every take named exists and fits its action', async () => {
  await init();
  for (const [n, E] of Object.entries(LOOP_TAKES)) { assert.ok(LOOPS[n], n); for (const c of names(E.c)) assert.ok(has(c), `${n}: ${c}`); }
  for (const [n, E] of Object.entries(ACT_TAKES)) {
    assert.ok(ACTS[n], n);
    for (const c of [...names(E.c), ...names(E.s)]) { assert.ok(has(c), `${n}: ${c}`); assert.ok(E.settle || Math.abs((LIB.clips[c] || LIB.clips[c + 'F']).d - META[n].d) < 0.04, `${c} lasts as long as ${n}`); }
  }
  for (const c of [...Object.values(TIC_TAKES), ...SEAT_TICS]) assert.ok(has(c), c);
});

test('transitions carry momentum and settle', () => {
  const I = new Inertia(), P = newPose(), out = newPose(), dt = 1 / 60;
  for (let i = 0; i < 10; i++) { setBone(P, 7, qaxis(0, 0, 1, i * 0.05)); I.apply(out, P, dt); }
  const last = out.q[7 * 4 + 2], from = copy(newPose(), out);
  setBone(P, 7, qaxis(0, 0, 1, 0.45)); I.start(from, 0.3); I.apply(out, P, dt);
  assert.ok(out.q[7 * 4 + 2] > last, 'the joint keeps moving the way it was');
  for (let i = 0; i < 60; i++) I.apply(out, P, dt);
  assert.ok(!I.on && Math.abs(out.q[7 * 4 + 2] - P.q[7 * 4 + 2]) < 1e-4);
});

test('a change of pose never jumps', async () => {
  const R = await rig('starr'); R.step(0.5);
  let prev = R.at(B.handR), worst = 0;
  R.a.loop = 'handsUp';
  for (let i = 0; i < 40; i++) { R.step(1 / 60, 1 / 60); const h = R.at(B.handR); worst = Math.max(worst, dist(h, prev)); prev = h; }
  assert.ok(worst < 0.25, `hand moved ${worst.toFixed(2)} m in a frame`);
});

test('gestures are timed to the stresses of a line', async () => {
  await init();
  const c = LIB.clips.say5, S = about(c).strokes; assert.ok(S.length > 2, 'strokes found');
  const ph = new Phrasing(); ph.begin(c, 1, [{ t: 0.8, k: 1 }], 0);
  const at = (((ph.t + 0.8) % c.d) + c.d) % c.d;
  assert.ok(S.some(s => Math.abs(s - at) < 0.01));
});

test('seated bodies keep their feet down and their hands out of their legs', async () => {
  for (const k of ['starr', 'vespa', 'barf', 'sandurz', 'guest']) {
    const R = await rig(k); R.a.loop = 'sit'; R.a.seed = 0.4; R.step(1);
    assert.ok(R.an.live, k);
    const low = Math.min(R.at(B.ftL)[1], R.at(B.ftR)[1]);
    assert.ok(low > 0.03 && low < 0.2, `${k} foot at ${low.toFixed(2)}`);
    R.a.talk = { t: 0, dur: 8, text: 'This is a long enough line to gesture through.' }; R.a.mood = { mood: 'anger', k: 2 };
    let moved = 0, first = null;
    for (let i = 0; i < 30; i++) {
      R.step(0.2); const h = R.at(B.handR); first ||= h; moved = Math.max(moved, dist(h, first));
      for (const [hand, hip, knee] of [[B.handL, B.thL, B.shL], [B.handR, B.thR, B.shR]]) {
        const a = R.at(hip), b = R.at(knee), p = R.at(hand), u = Math.min(1, Math.max(0, (p[2] - a[2]) / (b[2] - a[2] || 1)));
        const on = a.map((v, j) => v + (b[j] - v) * u);
        if (Math.abs(p[0] - on[0]) < 0.06 && p[2] > a[2] + 0.1 && p[2] < b[2]) assert.ok(p[1] > on[1] + 0.03, `${k}: hand inside the thigh`);
      }
    }
    assert.ok(moved > 0.08, `${k} gestures while seated`);
  }
});

test('falls end in the lying pose, on the floor', async () => {
  for (const [act, loop] of [['fall', 'faint'], ['knock', 'faint'], ['trip', 'lie']]) for (const k of ['starr', 'vespa', 'barf']) {
    const R = await rig(k); R.step(0.3); const A = R.do(act);
    for (let i = 0; i < 19; i++) { R.step(A.d / 20, A.d / 20); for (const j of [0, 3, 5]) assert.ok(R.at(j)[1] > 0.03, `${k} ${act}: joint ${j} under the floor`); }
    const before = R.at(B.head); R.step(0.6); assert.equal(R.a.loop, loop);
    assert.ok(dist(before, R.at(B.head)) < 0.25, `${k} ${act} ends ${dist(before, R.at(B.head)).toFixed(2)} m off`);
    assert.ok(R.at(0)[1] < 0.25, `${k} lies on the floor`);
    R.a.loop = 'idle'; R.do('getup'); R.step(2); assert.ok(R.at(B.head)[1] > 1.3, `${k} gets up`);
  }
  const R = await rig('barf'); R.a.loop = 'sleep'; R.step(0.5); assert.ok(R.at(0)[1] < 0.25);
});

test('seated heads and working hands stay where cameras and furniture expect them', async () => {
  const { ON } = await import('../../../games/spaceballs/js/anim/tune.js');
  const pose = async (k, l, on) => { ON.takes = on; const R = await rig(k); R.a.loop = l; R.step(1); ON.takes = true; return R; };
  for (const k of ['starr', 'vespa', 'helmet', 'crew']) for (const l of ['sit', 'drive', 'type']) {
    const a = await pose(k, l, false), b = await pose(k, l, true);
    assert.ok(b.an.live && !a.an.live);
    assert.ok(dist(a.at(B.head), b.at(B.head)) < 0.1, `${k} ${l}: head ${dist(a.at(B.head), b.at(B.head)).toFixed(2)} m off`);
    if (l !== 'sit') assert.ok(dist(a.at(B.handR), b.at(B.handR)) < 0.1, `${k} ${l}: hand ${dist(a.at(B.handR), b.at(B.handR)).toFixed(2)} m off`);
  }
});

test('bodies are measured from their meshes', async () => {
  const { bodyDef } = await import('./harness.mjs'), { girth } = await import('../../../games/spaceballs/js/anim/shape.js');
  const s = (await bodyDef('starr')).shape, b = (await bodyDef('barf')).shape, v = (await bodyDef('vespa')).shape, h = (await bodyDef('helmet')).shape;
  assert.ok(v.skirt && !s.skirt, 'gowns are told from trousers');
  assert.ok(girth(b, 1.1, 0) > girth(s, 1.1, 0) * 1.4, 'Barf is deeper in the belly');
  assert.ok(h.head.x > s.head.x * 1.5, 'the great helmet is broad');
});
