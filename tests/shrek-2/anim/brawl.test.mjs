// node --test tests/shrek-2/anim/brawl.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { MOVES } from '../../../games/shrek-2/core/ids.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { LIB } from '../../../games/shrek-2/anim/moves.js';
import { BANK } from '../../../games/shrek-2/anim/motion.js';
import { BLOWS } from '../../../games/shrek-2/anim/brawl.js';
import { C } from '../../../games/shrek-2/anim/body.js';
import { nodeStage } from './node.mjs';
import { strikeGap } from './measure.mjs';

const { S } = await nodeStage(['shrek', 'shrek:human', 'guard', 'elf', 'fiona', 'charming', 'puss', 'donkey'], { props: true });
const run = (sec, dt = 1 / 60) => S.step(dt, Math.round(sec / dt));
function duel(r1, r2, gap, o = {}) {
  S.clear();
  const a = S.add(r1, [0, 0, 0, 0], { pose: 'fight_idle' }), b = S.add(r2, [0, 0, gap, Math.PI + (o.side || 0)], { pose: 'fight_idle' });
  if (o.live !== false) { a.f = { kind: {}, tgt: b }; b.f = { kind: {}, tgt: a }; }
  if (o.held) a.hold(o.held);
  run(0.3, 1 / 30); return [a, b];
}
const without = fn => { ANIM.on.brawl = false; try { return fn(); } finally { ANIM.on.brawl = true; } };
const facing = a => { const D = S.driver(a); return (D.B ? D.B.hq : D.F.rq).clone().premultiply(D.fig.root.quaternion); };
// Largest turn of the body in one 60 Hz frame.
function worstTurn(a, sec) { let q = facing(a), m = 0; for (let i = 0; i < sec * 60; i++) { S.step(1 / 60); const n = facing(a); m = Math.max(m, n.angleTo(q)); q = n; } return m; }

test('captured strikes exist and mark their contact', () => {
  const c = { st: { weight: 1 } }, big = { st: { weight: 2 } };
  for (const [n, E] of Object.entries(BLOWS)) {
    assert.ok(LIB[n] && MOVES[n], n);
    for (const k of typeof E.clips === 'function' ? [...E.clips(c), ...E.clips(big)] : E.clips || []) {
      const clip = BANK.clips[k]; assert.ok(clip, k);
      if (E.by) assert.ok(clip.hit > 0 && clip.hit < 1, `${k} contact`);
    }
  }
  assert.ok(BANK.clips.guard_m1?.loop);
});

test('repeated strikes vary', () => {
  const [a] = duel('charming', 'guard', 5), seen = new Set();
  for (let i = 0; i < 3; i++) { a.play('punch'); run(0.15); seen.add(S.driver(a).c.shown); run(0.4); }
  assert.equal(seen.size, 3); for (const n of seen) assert.match(n, /^blow_cross/);
});

const STRIKES = [
  ['shrek', 'guard', 'punch', 1.7, 'hand'], ['shrek', 'guard', 'punch2', 1.7, 'hand'], ['shrek', 'guard', 'hook', 1.6, 'hand'], ['shrek', 'guard', 'uppercut', 1.6, 'hand'],
  ['shrek', 'guard', 'hammer', 1.7, 'hand'], ['shrek', 'guard', 'slap', 1.6, 'hand'], ['shrek', 'guard', 'shove', 1.6, 'hand'], ['shrek', 'elf', 'punch', 1.4, 'hand'],
  ['fiona', 'guard', 'kick', 1.6, 'foot'], ['fiona', 'guard', 'kick_high', 1.6, 'foot'], ['fiona', 'guard', 'kick_spin', 1.6, 'foot'], ['fiona', 'guard', 'sweep', 1.4, 'foot'],
  ['shrek:human', 'guard', 'headbutt', 1.3, 'head'],
  ['charming', 'guard', 'slash', 2.1, 'blade', 'sword'], ['charming', 'guard', 'slash2', 2.1, 'blade', 'sword'], ['charming', 'guard', 'thrust', 2.3, 'blade', 'sword'],
  ['puss', 'guard', 'slash', 1.3, 'blade', 'rapier'], ['puss', 'guard', 'thrust', 1.4, 'blade', 'rapier'],
  ['donkey', 'guard', 'headbutt', 2, 'head'], ['donkey', 'guard', 'bite', 2, 'head'], ['donkey', 'guard', 'buck', 2, 'hoof'], ['donkey', 'guard', 'punch', 1.8, 'hoof'],
];
test('strikes reach their target on contact', () => {
  for (const [r1, r2, m, gap, by, held] of STRIKES) {
    const [a, b] = duel(r1, r2, gap, { held });
    a.play(m, { dur: 0.6, hitAt: 0.4, fade: 0.05 }); S.step(0.02, 12);
    const d = strikeGap(S, a, b, by);
    assert.ok(d < 0.12 && d > -0.25, `${r1} ${m} on ${r2}: ${d.toFixed(3)}`);
    // And come home again.
    run(1);
    const h = S.at(a, 'hips'), D = S.driver(a), rest = D.B ? D.B.hip : D.F.hip;
    assert.ok(Math.hypot(h.x - rest.x, h.z - rest.z) < a.height * 0.2, `${r1} ${m} returns`);
  }
});

test('strikes land closer than unaimed ones', () => {
  const at = () => { const [a, b] = duel('fiona', 'guard', 1.6); a.play('kick', { dur: 0.5, hitAt: 0.4 }); S.step(0.02, 10); return strikeGap(S, a, b, 'foot'); };
  assert.ok(at() < without(at) - 0.2);
});

test('a hero strikes whoever the fight picked, allowing for the dash in', () => {
  const [a, b] = duel('shrek:human', 'guard', 3, { live: false });
  const g = S.g, keep = { play: g.play, player: g.player, body: g.body };
  const s = { def: {}, f: b, t: 0, hitAt: 0.2, done: false, vel: q => (q.t < 0.2 ? [0, 7] : [0, 0]) };
  try {
    const step = n => { for (let i = 0; i < n; i++) { g.step(1 / 60); a.pos[2] += s.vel(s)[1] / 60; s.t += 1 / 60; if (s.t >= 0.2) s.done = true;
      Object.assign(g, { play: { strike: s, fight: {}, m: {} }, player: a, body: () => a });
      for (const f of S.figs.values()) { f.fig.root.position.fromArray(f.a.pos); f.an.update(1 / 60, f.a, S.ctx); }
      Object.assign(g, keep); } };
    a.play('punch', { dur: 0.5, hitAt: 0.4 });
    step(3);
    assert.ok(S.driver(a).brawl.shift.length() < 1, 'does not lunge over ground the dash covers');
    step(10);
    assert.ok(strikeGap(S, a, b) < 0.12, `gap ${strikeGap(S, a, b)}`);
  } finally { Object.assign(g, keep); }
});

test('in a scene, strikes seek only someone close in front', () => {
  let [a] = duel('charming', 'guard', 1.2, { live: false }); a.play('punch'); run(0.1);
  assert.ok(S.driver(a).brawl.E);
  [a] = duel('charming', 'guard', 4, { live: false }); a.play('punch'); run(0.1);
  assert.ok(!S.driver(a).brawl.E);
});

// How far the head travels in the world after a blow along `dir`.
function reel(ref, dir, o = {}) {
  S.clear(); const a = S.add(ref, [0, 0, 0, 0], { pose: 'fight_idle' }); run(0.5, 1 / 30);
  const h0 = S.at(a, 'head');
  S.g.emitEvent('hit', { target: a, dir, ...o }); if (o.move !== null) a.play(o.move || 'hit', { dur: 0.45 });
  run(0.1); return S.at(a, 'head').sub(h0);
}
test('bodies reel away from where they were struck', () => {
  for (const ref of ['charming', 'donkey']) {
    const k = ref === 'donkey' ? 0.05 : 0.08;
    assert.ok(reel(ref, [0, 0, -1]).z < -k, `${ref} back`);
    assert.ok(reel(ref, [0, 0, 1]).z > k, `${ref} forward`);
    assert.ok(reel(ref, [1, 0, 0]).x > k, `${ref} left`);
    assert.ok(reel(ref, [-1, 0, 0]).x < -k, `${ref} right`);
    assert.ok(reel(ref, [0, 0, -1], { move: 'hit_heavy', heavy: true }).length() > reel(ref, [0, 0, -1]).length(), `${ref} heavier`);
    assert.ok(reel(ref, [0, 0, -1], { move: null }).z < -0.02, `${ref} flinches without a move`);
  }
});

test('a blow to the belly folds the body over', () => {
  const [a, b] = duel('fiona', 'guard', 1.4);
  a.play('kick', { dur: 0.5, hitAt: 0.4 }); S.step(0.02, 10);
  S.g.emitEvent('hit', { target: b, src: a, dir: [0, 0, 1] }); b.play('hit', { dur: 0.4 }); run(0.08);
  assert.ok(S.driver(b).P.v[C.bend] > 0.2);
});

test('blows are still heard in the next scene, once', () => {
  const n = S.g.listeners.get('hit').size;
  S.g.gen++; S.clear(); S.add('guard'); run(0.1);
  assert.equal(S.g.listeners.get('hit').size, n);
  S.g.gen++; S.g.listeners.clear();
  assert.ok(reel('charming', [0, 0, 1]).z > 0.08);
});

test('sudden turns in a fight take several frames', () => {
  for (const ref of ['shrek', 'donkey']) {
    const [a] = duel(ref, 'guard', 6);
    a.yaw = 2.6; a.play('punch', { dur: 0.4, hitAt: 0.3 });
    const w = worstTurn(a, 0.6);
    assert.ok(w < 0.6, `${ref} turned ${w.toFixed(2)} in a frame`);
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(facing(a));
    assert.ok(Math.abs(Math.atan2(f.x, f.z) - 2.6) < 0.5, `${ref} arrives`);
  }
});

test('spins stay followable', () => {
  for (const [ref, m, dur] of [['shrek', 'spin_attack', 1], ['charming', 'spin_slash', 0.6], ['fiona', 'kick_spin', 0.69], ['fiona', 'sweep', 0.46], ['donkey', 'buck', 0.69]]) {
    const [a] = duel(ref, 'guard', 1.8); a.play(m, { dur, hitAt: 0.35 });
    const w = worstTurn(a, dur + 0.3);
    assert.ok(w < (ANIM.turnMaxRadps / 60) * 1.5, `${ref} ${m}: ${w.toFixed(2)}`);
  }
});

test('a foe closing in at a hop is carried there smoothly', () => {
  const [a] = duel('guard', 'shrek', 3);
  const h0 = S.at(a, 'hips'); a.pos[2] += 0.7; a.play('punch', { dur: 0.4, from: 0.1, hitAt: 0.37 }); S.step(1 / 60);
  assert.ok(S.at(a, 'hips').distanceTo(h0) < 0.35);
});

test('squash and stretch stay subtle', () => {
  for (const m of ['hit', 'uppercut', 'hammer', 'land_hard']) {
    const [a] = duel('shrek', 'guard', 6); a.play(m);
    for (let i = 0; i < 30; i++) { S.step(1 / 60); assert.ok(Math.abs(S.fig(a).bones.hips.scale.y - 1) < 0.1, m); }
  }
});
