// node --test tests/shrek-2/anim/quad.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS } from '../../../games/shrek-2/core/ids.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { QC, Q0, QN, QSIZE } from '../../../games/shrek-2/anim/quadmoves.js';
import { QGEST, QSETS, QCUES, QFIDGETS } from '../../../games/shrek-2/anim/quadact.js';
import { moodOf } from '../../../games/shrek-2/anim/life.js';
import { scoreOf } from '../../../games/shrek-2/anim/speech.js';
import { nodeStage } from './node.mjs';

const { S } = await nodeStage(['donkey', 'donkey:stallion', 'horse', 'puppy', 'shrek']);
const run = (sec, dt = 1 / 60) => S.step(dt, Math.round(sec / dt));
const one = (ref, p) => { S.clear(); const a = S.add(ref, [0, 0, 0, 0], p); S.driver(a).act.next = 1e9; run(0.2, 1 / 30); return a; };
const walk = (a, v) => { a.driver = (x, dt) => { x.speed = v; x.pos[0] += Math.sin(x.yaw) * v * dt; x.pos[2] += Math.cos(x.yaw) * v * dt; }; };
const say = (a, text, mood = 'cheerful', o = {}) => { S.g.say({ id: o.id || 't', who: a.char, actor: a.id, text, mood, power: 0.9, ...o }, { wait: false }); return a.line; };
const TEXT = 'Oh man, look at that castle over there! This is the greatest day of my whole life, can you believe it?';
const hooves = a => S.driver(a).F.legs.map(g => S.at(a, g.j4.n));

test('quadrupeds walk, trot and gallop by speed', () => {
  for (const [ref, speeds] of [['donkey', [1.7, 3, 6]], ['donkey:stallion', [1.7, 3.8, 10]], ['horse', [1.7, 3.8, 10]], ['puppy', [0.6, 1.1, 2.2]]]) {
    speeds.forEach((v, g) => { const a = one(ref); walk(a, v); run(1); assert.equal(S.driver(a).hooves.g, g, `${ref} at ${v}`); });
  }
  for (const [pose, g] of [['walk', 0], ['jog', 1], ['run', 2], ['strut', 0]]) { const a = one('donkey', { pose }); run(0.5); assert.equal(S.driver(a).hooves.g, g, pose); }
});

test('a walk falls in four even beats and a gallop leaves the ground', () => {
  let a = one('horse'); walk(a, 1.6); run(1);
  const H = S.driver(a).hooves, order = [0, 1, 2, 3].sort((i, j) => H.land[i] - H.land[j]);
  assert.deepEqual(order, [2, 0, 3, 1], 'hind left, fore left, hind right, fore right');
  a = one('horse'); walk(a, 10); run(1);
  let air = 0; const D = S.driver(a);
  for (let i = 0; i < 60; i++) { S.step(1 / 60); if (D.hooves.u.every(u => u >= D.duty)) air++; }
  assert.ok(air > 5, `${air} frames aloft`);
});

test('planted hooves hold the ground', () => {
  for (const [ref, v] of [['donkey', 1.5], ['donkey', 3], ['donkey', 6], ['donkey:stallion', 1.7], ['donkey:stallion', 10], ['puppy', 0.6]]) {
    const a = one(ref); walk(a, v); run(1.2);
    const H = S.driver(a).hooves; let slip = 0, n = 0, prev = hooves(a);
    const down = i => H.u[i] > H.duty * 0.15 && H.u[i] < H.duty * 0.7;
    for (let i = 0; i < 90; i++) {
      const was = [0, 1, 2, 3].map(down); S.step(1 / 60); const now = hooves(a);
      for (let k = 0; k < 4; k++) if (was[k] && down(k)) { slip += (now[k].distanceTo(prev[k]) * 60) / v; n++; }
      prev = now;
    }
    assert.ok(n > 10 && slip / n < 0.12, `${ref} at ${v}: slip ${(slip / n).toFixed(3)}`);
  }
});

test('weight rides on the stride', () => {
  const range = (v, f) => { const a = one('donkey'); walk(a, v); run(1); let lo = 9, hi = -9; for (let i = 0; i < 80; i++) { S.step(1 / 60); const x = f(a); lo = Math.min(lo, x); hi = Math.max(hi, x); } return hi - lo; };
  const L = 0.68;
  assert.ok(range(1.5, a => S.anim.eyes(a)[1]) > L * 0.06, 'the head nods at a walk');
  assert.ok(range(3, a => S.at(a, 'spine').y) > L * 0.08, 'a trot bounces');
  assert.ok(range(6, a => S.driver(a).P.v[QC.pitch]) > 0.12, 'a gallop rocks');
});

test('stopping rocks the body and the hooves step home', () => {
  const a = one('donkey'), D = S.driver(a); walk(a, 6); run(1);
  a.driver = null; a.speed = 0;
  let dip = 0; for (let i = 0; i < 20; i++) { S.step(1 / 60); dip = Math.max(dip, D.hooves.sp.dip.x); }
  assert.ok(dip > 0.04, `dip ${dip}`);
  run(2);
  D.F.legs.forEach(g => assert.ok(Math.hypot(g.j4.p.x - g.rest.x, g.j4.p.z - g.rest.z) < D.F.leg * 0.2, g.j4.n));
});

test('turning on the spot takes steps', () => {
  const a = one('donkey'), D = S.driver(a); run(0.3);
  let lifted = 0; a.driver = (x, dt) => { x.yaw += 1.5 * dt; };
  for (let i = 0; i < 60; i++) { S.step(1 / 60); for (let k = 0; k < 4; k++) lifted = Math.max(lifted, D.P.v[Q0 + k * QN + 1]); }
  assert.ok(lifted > 0.05);
});

test('every mood and cue has known gestures', () => {
  for (const m of Object.keys(MOODS)) assert.ok(QSETS[moodOf(m).f], m);
  for (const n of [...Object.values(QSETS).flat(), ...Object.values(QCUES).flat(2)]) assert.ok(QGEST[n], n);
  const o = new Float32Array(QSIZE);
  for (const n in QGEST) for (const u of [-0.3, -0.1, 0, 0.1, 0.5, 1.5]) { o.fill(0); QGEST[n](o, 1, u, -1); assert.ok(o.every(Number.isFinite), n); }
});

test('gestures land on stressed words and suit the mood', () => {
  const a = one('donkey'), A = S.driver(a).act;
  const plan = (mood, text = TEXT, o = {}) => { const L = { id: mood + text, text, mood, power: 0.9, dur: 5, ...o }; return A.make(L, scoreOf(L)); };
  const p = plan('excited');
  assert.ok(p.items.length >= 3);
  for (const it of p.items) assert.ok(p.S.beats.some(b => Math.abs(Math.max(0.15, b[0] - ANIM.gestureLeadSec) - it.t) < 1e-6));
  assert.ok(new Set(p.items.map(i => i.name)).size >= 3);
  const names = mood => new Set([1, 2, 3, 4].flatMap(i => plan(mood, TEXT, { id: mood + i }).items.map(x => x.name)));
  const sad = names('sad'), angry = names('angry');
  assert.ok([...sad].some(n => QSETS.sad.includes(n)) && ![...sad].some(n => ['hop', 'prance', 'stomp'].includes(n)));
  assert.ok([...angry].some(n => QSETS.angry.includes(n)));
  assert.equal(plan('neutral', TEXT, { dir: 'whispering' }).items[0].name, 'lean');
  assert.ok(plan('sad').bear[0] > plan('excited').bear[0]);
});

test('Donkey talks with his whole body and keeps his face near where cameras look', () => {
  const a = one('donkey'), D = S.driver(a), e0 = [...S.anim.eyes(a)];
  say(a, TEXT, 'excited');
  let path = 0, far = 0, lift = 0, prev = S.at(a, 'head');
  for (let i = 0; i < 150; i++) {
    S.step(1 / 30); const h = S.at(a, 'head'); path += h.distanceTo(prev); prev = h;
    const e = S.anim.eyes(a); far = Math.max(far, Math.hypot(e[0] - e0[0], e[1] - e0[1], e[2] - e0[2]));
    for (let k = 0; k < 4; k++) lift = Math.max(lift, D.P.v[Q0 + k * QN + 1]);
  }
  assert.ok(path > 0.6, `head path ${path}`); assert.ok(lift > 0.1, 'hooves join in');
  assert.ok(far < a.height * 0.25, `eyes stray ${far}`);
  S.g.hush(); run(2.5, 1 / 30);
  assert.ok(D.act.w === 0 && Math.abs(D.act.bear[8]) < 0.01);
});

test('seated and walking speakers keep their hooves to themselves', () => {
  for (const how of ['sit', 'walk']) {
    const a = one('donkey', how === 'sit' ? { pose: 'sit' } : {}); if (how === 'walk') { walk(a, 1.5); run(0.5); }
    say(a, TEXT, 'excited'); run(1.5, 1 / 30);
    const D = S.driver(a);
    if (how === 'walk') for (const it of D.act.plan.items) assert.ok(!['point', 'prance', 'hop', 'wave', 'offer'].includes(it.name), it.name);
    else assert.ok(D.P.v.every(Number.isFinite) && D.act.plan.items.length);
  }
});

test('listeners react', () => {
  S.clear(); const a = S.add('donkey'), b = S.add('shrek', [0, 0, 2, Math.PI]); a.lookAt(b); b.lookAt(a); run(0.2);
  say(b, 'Donkey! I told you a hundred times, you cannot come into my swamp ever again!', 'angry');
  const seen = new Set(); for (let i = 0; i < 90; i++) { S.step(1 / 30); const r = S.driver(a).act.re; if (r) seen.add(r); }
  assert.ok(seen.size && [...seen].every(r => ['flinch', 'recoil', 'gulp', 'nod'].includes(r)), [...seen].join());
});

test('held feelings and idle business show in the body', () => {
  const neck = face => { const a = one('donkey', { face }); run(1, 1 / 30); return S.driver(a).P.v[QC.npitch]; };
  assert.ok(neck('sad') > neck('grin') + 0.15);
  for (const f of QFIDGETS) {
    const a = one('donkey'), A = S.driver(a).act; A.force = f; A.next = 0; run(0.6, 1 / 30);
    assert.equal(A.fid, f); assert.ok(S.driver(a).P.v.every(Number.isFinite));
  }
});
