// node --test tests/shrek-2/anim/perform.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BANK, M, MA0, MAN, MG0, MGN, at, frameBuf, family, mirrorF } from '../../../games/shrek-2/anim/motion.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { LIB } from '../../../games/shrek-2/anim/moves.js';
import { PERFORMED, REPERTOIRE, tempoOf, beats } from '../../../games/shrek-2/anim/perform.js';
import { MOVES } from '../../../games/shrek-2/core/ids.js';
import { TEMPO } from '../../../games/shrek-2/core/extra.js';
import { nodeStage } from './node.mjs';

const REFS = ['shrek', 'fiona', 'puss', 'charming', 'guard', 'gingy'];
const { S } = await nodeStage(REFS);
const one = (ref, p) => { S.clear(); const a = S.add(ref, [0, 0, 0, 0], p); S.step(1 / 30, 5); S.driver(a).nextFidget = 1e9; return a; };
const run = (sec, dt = 1 / 30) => S.step(dt, Math.round(sec / dt));
const start = (a, n, o) => (MOVES[n].loop ? a.idle(n) : a.play(n, o));
const named = re => Object.values(BANK.clips).filter(c => re.test(c.name));
const JOINTS = ['hips', 'head', 'hand_l', 'hand_r', 'forearm_l', 'forearm_r', 'shin_l', 'shin_r', 'foot_l', 'foot_r'];
const joints = a => JOINTS.map(b => S.at(a, b));
// Follow the joints for `sec` seconds, in body heights.
function watch(a, sec, dt = 1 / 60) {
  let prev = joints(a), jump = 0, low = 9, far = 0, path = 0, top = -9;
  for (let i = 0; i < Math.round(sec / dt); i++) {
    S.step(dt); const now = joints(a);
    now.forEach((p, j) => { const d = p.distanceTo(prev[j]); jump = Math.max(jump, d); low = Math.min(low, p.y); if (j === 2 || j === 3) { path += d; top = Math.max(top, p.y); } });
    far = Math.max(far, Math.hypot(now[0].x, now[0].z)); prev = now;
  }
  const H = a.height;
  return { jump: jump / H, low: low / H, far: far / H, path: path / H / sec, top: top / H };
}
const without = fn => { ANIM.on.perform = false; try { return fn(); } finally { ANIM.on.perform = true; } };

test('every performed move exists and finds its clips', () => {
  assert.ok(PERFORMED.length > 60);
  assert.ok(readFileSync(new URL('../../../games/shrek-2/assets/anim/CREDITS.md', import.meta.url), 'utf8').includes('Quaternius'));
  for (const ref of ['guard', 'fiona']) {
    const a = one(ref), c = S.driver(a).c;
    for (const n of PERFORMED) {
      assert.ok(LIB[n]?.perform, n);
      a.stopMove(); a.idle('idle'); S.step(); start(a, n); S.step(1 / 30, 4);
      assert.ok(c.shown, `${ref} ${n} plays a clip`);
    }
  }
});

test('every dance named for a character is in the bank', () => {
  for (const [who, lists] of Object.entries(REPERTOIRE)) for (const l of lists) {
    let n = 0;
    for (const s of l.split(' ')) { const f = family('dance_' + s); assert.ok(f, `${who}: ${s}`); n += f.length; }
    assert.ok(n >= 3, `${who} knows ${n} dances`);
  }
});

test('mirroring twice gives the frame back', () => {
  const k = BANK.clips.dance_cool_m1, a = at(k, 1, frameBuf()), b = mirrorF(a.slice());
  assert.equal(b[MA0 + 1], a[MA0 + MAN + 1]); assert.equal(b[MA0], -a[MA0 + MAN]);
  mirrorF(b); for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-6);
});

test('dances loop cleanly and keep their feet under them', () => {
  const a = frameBuf(), b = frameBuf(), list = named(/^dance_/);
  assert.ok(list.length >= 40);
  for (const k of list) {
    assert.ok(k.loop && k.beats === 8, k.name);
    at(k, 0, a); at(k, k.dur * 0.9999, b);
    for (const i of [M.hx, M.hy, M.hz, M.yaw, MA0, MA0 + 1, MA0 + 2, MG0, MG0 + 2]) assert.ok(Math.abs(a[i] - b[i]) < 0.03, `${k.name} seam at ${i}`);
    for (let f = 0; f < k.n; f++) {
      at(k, f / k.fps, a);
      for (let s = 0; s < 2; s++) { const g = MG0 + s * MGN; assert.ok(Math.hypot(a[g] - a[M.hx], a[g + 2] - a[M.hz]) < 1.1 && a[g + 1] > -0.01, `${k.name} foot`); }
    }
  }
});

test('dancers keep the beat of the music and of a rhythm game', () => {
  assert.equal(tempoOf({}), ANIM.danceBpm / 60);
  for (const id in TEMPO) { const b = tempoOf({ musicId: id }); assert.ok(b >= 1.35 && b <= 2.7, id); }
  assert.ok(Math.abs(tempoOf({ musicId: 'fight' }) - TEMPO.fight / 60) < 1e-9);
  const g = { time: 3.3, ui: { game: { kind: 'rhythm', beat: 0.6, t: 0.1 } } }, D = { life: { t: 0 } };
  beats(D, g, 0, true); g.ui.game.t += 0.7;
  for (let i = 0; i < 180; i++) { g.time += 1 / 60; g.ui.game.t += 1 / 60; beats(D, g, 1 / 60, false); }
  const e = (((D.beat - g.ui.game.t / 0.6) % 4) + 4) % 4;
  assert.ok(Math.min(e, 4 - e) < 0.05, `off the beat by ${e}`);
});

test('dancers change figure smoothly and neighbours differ', () => {
  S.clear();
  const all = [0, 1, 2, 3].map(i => S.add('guard', [i * 3, 0, 0, 0], { pose: 'dance_party' }));
  run(1);
  assert.ok(new Set(all.map(a => S.driver(a).c.shown)).size > 1, 'neighbours dance differently');
  for (const ref of ['shrek', 'fiona', 'guard']) {
    const a = one(ref, { pose: 'dance_party' }), c = S.driver(a).c; run(0.5);
    const seen = new Set(); let w = { jump: 0, far: 0, path: 0 };
    for (let i = 0; i < 6; i++) { const m = watch(a, 1.5); seen.add(c.shown); w = { jump: Math.max(w.jump, m.jump), far: Math.max(w.far, m.far), path: w.path + m.path / 6 }; }
    assert.ok(seen.size >= 2, `${ref} changes figure`);
    assert.ok(w.jump < 0.2 && w.far < 0.3 && w.path > 0.5, `${ref} ${JSON.stringify(w)}`);
  }
});

test('a repeated move varies, and cheers carry through the legs', () => {
  const a = one('guard'), c = S.driver(a).c, seen = new Set();
  const f0 = S.at(a, 'foot_l'), h0 = S.at(a, 'hips'); let moved = 0;
  for (let i = 0; i < 4; i++) {
    a.play('cheer');
    for (let j = 0; j < 50; j++) { S.step(); if (c.shown) seen.add(c.shown); moved = Math.max(moved, S.at(a, 'foot_l').distanceTo(f0), S.at(a, 'hips').distanceTo(h0)); }
    run(0.5);
  }
  assert.ok(seen.size >= 3, `${seen.size} cheers`);
  assert.ok(moved > 0.03, `lower body moved ${moved}`);
  assert.ok(S.at(a, 'foot_l').distanceTo(f0) < 0.1, 'and settles back');
});

test('cheers raise the hands on every body', () => {
  for (const ref of REFS) {
    const a = one(ref), B = S.driver(a).B, w = (a.play('cheer'), watch(a, 1.2));
    assert.ok(w.top * a.height > B.sh.y, `${ref} hands reach ${w.top.toFixed(2)}`);
  }
});

test('gestures over a seat or a walk leave the legs alone', () => {
  const a = one('guard', { pose: 'sit', data: { seat: 0.5 } }); run(0.5);
  const h = S.at(a, 'hips'); a.play('cheer'); run(0.6);
  assert.ok(S.at(a, 'hips').distanceTo(h) < 0.03);
  const b = one('guard'); b.driver = (x, dt) => { x.speed = 3; x.pos[2] += 3 * dt; }; run(1);
  b.play('cheer'); run(0.5);
  assert.ok(S.driver(b).c.upper && S.driver(b).moving > 0.9);
});

test('fallen bodies lie where cameras look and stay above the floor', () => {
  for (const ref of ['shrek', 'fiona', 'puss', 'guard']) {
    const a = one(ref), d = S.driver(a), H = a.height;
    for (const k of named(/^fall_/)) {
      const front = k.name.includes('front');
      a.stopMove(); run(1); d.c.force = k.name; a.play(front ? 'ko_front' : 'ko');
      const w = watch(a, 1.6, 1 / 30), e = d.eyes;
      assert.ok(w.low > 0, `${ref} ${k.name} sinks to ${w.low.toFixed(3)}`);
      assert.ok(Math.abs(e[2] / H - (front ? 0.4 : -0.4)) < 0.08 && Math.abs(e[0] / H) < 0.1 && e[1] / H < 0.4, `${ref} ${k.name} eyes at ${e.map(x => (x / H).toFixed(2))}`);
    }
    d.c.force = null;
  }
});

for (const hz of [30, 60]) test(`a knockdown lands on time at ${hz} Hz`, () => {
  const a = one('guard'), y0 = S.at(a, 'hips').y, dur = 0.7;
  a.f = { kind: {} }; a.play('knockdown', { dur });
  run(dur * 0.15, 1 / hz); assert.ok(S.at(a, 'hips').y > y0 * 0.7, 'still up');
  run(dur * 0.5, 1 / hz); assert.ok(S.at(a, 'hips').y < y0 * 0.5, 'down by the impact');
});

test('bodies get up from where they fell', () => {
  for (const [down, way] of [['knockdown', 'rise_back'], ['ko_front', 'rise_front']]) {
    const a = one('guard'), c = S.driver(a).c, y0 = S.at(a, 'head').y;
    a.play(down); run(2);
    const h = S.at(a, 'head'); a.play('get_up'); S.step(1 / 60);
    assert.ok(c.shown.startsWith(way), c.shown);
    assert.ok(S.at(a, 'head').distanceTo(h) < 0.05, 'no jump at the start');
    const w = watch(a, MOVES.get_up.dur + 0.4);
    assert.ok(w.low > 0 && w.jump < 0.25, JSON.stringify(w));
    assert.ok(Math.abs(S.at(a, 'head').y - y0) < 0.1, 'standing again');
  }
  const a = one('guard'), c = S.driver(a).c;
  a.play('ko'); run(2); const k = c.shown, h = S.at(a, 'head');
  a.stopMove(); a.idle('knocked_out'); run(1.5);
  assert.equal(c.shown, k); assert.ok(S.at(a, 'head').distanceTo(h) < 0.05);
});

test('held loops are livelier than before', () => {
  for (const n of ['sing', 'work', 'sit_drive', 'pull', 'cry']) {
    const go = () => { const a = one('guard', { pose: n }); run(0.5); return watch(a, 4, 1 / 30).path; };
    const was = without(go), now = go();
    assert.ok(now > was * 1.3, `${n}: ${was.toFixed(3)} -> ${now.toFixed(3)}`);
  }
});

test('performances bake into loops and fall back to authored moves', () => {
  const a = one('guard'), fig = S.fig(a);
  for (const n of ['dance_party', 'cheer_loop', 'work', 'knockdown']) {
    const b = S.anim.bake(fig, n, { frames: 12 });
    assert.ok(b.dur > 0.5 && b.frames.every(f => f.q.every(Number.isFinite)), n);
  }
  assert.ok(S.anim.bake(fig, 'dance_party', { frames: 4 }).dur >= 2);
  without(() => { a.play('cheer'); run(0.5); assert.equal(S.driver(a).c.shown, null); assert.ok(S.at(a, 'hand_r').y > 1.2); });
});
