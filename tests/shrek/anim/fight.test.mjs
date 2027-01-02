import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { CLIPS } from '../../../games/shrek/engine/vocab.js';
import { CLIP_INFO } from '../../../games/shrek/anim/info.js';
import { B } from '../../../games/shrek/anim/pose.js';
import { BRAWL_FEEL } from '../../../games/shrek/anim/brawl.js';
import { stage } from './real.mjs';

const S = await stage(), ALL = { ...CLIPS, ...CLIP_INFO };
const world = (x, b) => { x.fig.root.updateMatrixWorld(true); return x.fig.bones[b].getWorldPosition(new THREE.Vector3()); };

async function duel(who, foe, gap, held) {
  const A = await S.make(who), O = await S.make(foe);
  O.a.pos = [0, 0, gap]; O.a.yaw = Math.PI; O.a.stance = 'brawl_idle'; A.a.stance = 'brawl_idle';
  if (held) A.a.hold(held);
  const run = (sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-6; t += dt) { O.tick(dt); A.tick(dt); } };
  run(0.4, 1 / 30);
  return { A, O, run, drop() { A.drop(); O.drop(); } };
}
// How far the striking limb is from the opponent's surface at contact.
function reach({ A, run }, clip, on) {
  A.a.f = { st: 'strike', move: { clip, on } }; A.a.play(clip); run(ALL[clip].hit);
  const k = A.an.c.src.k, p = k === 'both' ? A.an.S.P[B.handL].clone().lerp(A.an.S.P[B.handR], 0.5) : A.an.S.P[B[k]].clone(), W = A.an.warp;
  run(1.2, 1 / 30); return { p, W };
}

test('blows bend to meet the opponent', async () => {
  for (const [who, foe, gap, clips, held] of [['shrek', 'knight', 1.6, ['punch', 'punch2', 'haymaker', 'shove', 'kick']], ['fiona', 'merryman', 1.4, ['chop', 'kick', 'kick_high']], ['knight', 'shrek', 2.1, ['thrust', 'swing_prop'], 'sword']]) {
    const D = await duel(who, foe, gap, held);
    for (const c of clips) {
      BRAWL_FEEL.warp = false; const a = reach(D, c, D.O.a); BRAWL_FEEL.warp = true; D.A.a.acts--;
      const b = reach(D, c, D.O.a), gapTo = p => p.setZ(p.z + b.W.ext).distanceTo(b.W.at), off = gapTo(a.p), on = gapTo(b.p);
      assert.ok(on < off + 0.05 && on < 0.3, `${who} ${c}: ${off.toFixed(2)} -> ${on.toFixed(2)}`);
    }
    D.drop();
  }
});

test('every take of a strike reaches forward', async () => {
  for (const who of ['shrek', 'merryman', 'fiona']) {
    const X = await S.make(who); X.run(0.3);
    for (const c of ['punch', 'punch2', 'haymaker', 'shove', 'thrust', 'chop', 'kick', 'kick_high', 'uppercut']) for (let i = 0; i < 4; i++) {
      X.a.play(c); X.run(ALL[c].hit, 1 / 60); const k = X.an.c.src.k, P = X.an.S.P;
      const z = k === 'both' ? (P[B.handL].z + P[B.handR].z) / 2 : P[B[k]].z;
      assert.ok(z > 0.3 * X.a.h / 1.8, `${who} ${X.an.c.src.name}: ${z.toFixed(2)}`); X.run(ALL[c].dur, 1 / 15);
    }
    X.drop();
  }
});

test('a telegraph shows the coming move', async () => {
  const X = await S.make('knight'); X.a.hold('axe'); X.a.f = { st: 'windup', clip: 'smash_prop' }; X.run(0.2);
  X.a.play('windup'); X.run(0.6); assert.equal(X.an.c.src.name, 'windup_over'); assert.ok(world(X, 'handR').y > world(X, 'armR').y);
  X.drop();
});

test('reactions follow the direction and kind of the blow', async () => {
  const X = await S.make('merryman'); X.a.stance = 'brawl_idle'; X.run(0.5);
  const struck = (blow, clip = 'hit') => {
    X.a.halt(); X.run(0.5); const h0 = world(X, 'head');
    X.a.f = { st: 'reel', blow }; X.a.play(clip); X.run(ALL[clip].dur * 0.25, 1 / 60);
    return { src: X.an.c.src.name, d: world(X, 'head').sub(h0) };
  };
  let r = struck([0, -1, 'punch']); assert.match(r.src, /head/); assert.ok(r.d.z < -0.05, String(r.d.z));
  r = struck([0, -1, 'kick']); assert.match(r.src, /gut|chest/);
  r = struck([0, 1, 'punch']); assert.match(r.src, /back/); assert.ok(r.d.z > 0.05, String(r.d.z));
  r = struck([1, 0, 'punch']); assert.equal(r.src, 'hit_left'); assert.ok(r.d.x > 0.05, String(r.d.x));
  r = struck([-1, 0, 'punch']); assert.equal(r.src, 'hit_right'); assert.ok(r.d.x < -0.05, String(r.d.x));
  r = struck([0, -1, 'punch'], 'hit_big'); assert.ok(r.d.z < -0.1, String(r.d.z));
  X.drop();
});

test('every fall ends on the floor and every get-up on its feet', async () => {
  for (const who of ['knight', 'shrek']) {
    const X = await S.make(who); X.run(0.3); const stand = X.an.S.P[0].y;
    for (const [blow, way] of [[[0, -1, ''], 'back'], [[0, 1, ''], 'front']]) for (let i = 0; i < (way === 'back' ? 6 : 2); i++) {
      X.a.f = { st: 'down', blow }; X.a.play('knockdown', { hold: true }); X.run(0.7, 1 / 30);
      const src = X.an.c.src; assert.equal(src.lie, way); assert.ok(X.an.S.P[0].y < stand * 0.6, `${who} ${src.name} down by 0.7 s`);
      X.run(0.5); assert.ok((X.an.S.P[B.head].z - X.an.S.P[0].z) * (way === 'back' ? -1 : 1) > 0.2, `${who} ${src.name} lies along the body`);
      X.a.play('get_up'); X.run(0.1); assert.equal(X.an.c.src.lie, way);
      X.run(1.2); assert.ok(X.an.S.P[0].y > stand * 0.75, `${who} ${X.an.c.src.name} stands`); X.run(0.5);
    }
    for (const c of ['launched', 'slip', 'slammed', 'collapse', 'faint']) for (let i = 0; i < 3; i++) {
      X.a.f = null; X.a.play(c, { hold: true }); X.run(ALL[c].dur + 0.1); assert.ok(X.an.S.P[0].y < stand * 0.6, `${who} ${X.an.c.src.name}`); X.a.halt(); X.run(0.4);
    }
    X.drop();
  }
});
