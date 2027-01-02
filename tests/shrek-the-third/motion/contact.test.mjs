// Contact: gaps and penetration where bodies meet each other and the world, measured on real figures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';
import * as H from '../beasts/harness.mjs';
import { CAST } from '../../../games/shrek-the-third/core/vocab.js';
import { Collide } from '../../../games/shrek-the-third/core/collide.js';
import { pairOf, clearPairs } from '../../../games/shrek-the-third/motion/contact.js';
import { bodyOf } from '../../../games/shrek-the-third/motion/body.js';
import { V, frameOf, toW, mouthAt, palmAt, viewOf, isTorso } from '../../../games/shrek-the-third/motion/ik.js';
import { MT } from '../../../games/shrek-the-third/motion/tuning.js';

const { spawn, play, finite, sockAt } = H;
const hero = process.env.S3_HERO && H.makeHeroCast, K = await (hero ? H.makeHeroCast(1) : H.makeCast(0));
if (hero) await K.preload(['shrek', 'fiona', 'puss', 'donkey', 'artie', 'charming']);
const dt = 1 / 30, PI = Math.PI, f2 = v => v.toFixed(3);
const TRUNK = p => /^(hips|spine|chest|thigh|upperArm|foreArm)/.test(p.name);
const CORE = p => /^(spine|chest)$/.test(p.name);

function scene(world) {
  clearPairs();
  const g = { actors: new Map(), world }, Vw = { figs: new Map() }, all = [];
  const add = (id, o = {}) => {
    const s = spawn(K, id, { id: id + all.length, seed: all.length + 1, ...o, ctx: { g, V: Vw, world, held: o.objs || {} } });
    g.actors.set(s.a.id, s.a); Vw.figs.set(s.a, { fig: s.f }); all.push(s); return s;
  };
  const ride = (host, id, m, base = 'carried') => add(id, { base, mode: 'fixed', mount: { on: host.a, socket: m.socket || null, off: m.off || [0, 0, 0], yaw: m.yaw || 0 } });
  const step = (sec, each) => {
    for (let i = 0; i < Math.round(sec / dt); i++) {
      for (const s of all) {
        const m = s.a.mount;
        if (m) { const h = Vw.figs.get(m.on).fig; h.root.updateMatrixWorld(true); s.a.pos = m.socket ? sockAt(h, m.socket).toArray() : [m.on.pos[0] - m.off[0], m.on.pos[1] + m.off[1], m.on.pos[2] + m.off[2]]; s.a.yaw = m.on.yaw + m.yaw; }
        s.step(dt, dt);
      }
      each?.();
    }
  };
  const end = () => { for (const s of all) { assert.ok(!s.f.moOff && (s.f.disposed || finite(s.f)), `${s.a.id} stayed sound`); s.f.dispose(); } };
  return { add, ride, step, end, all };
}
const facing = (a, b, d, o = {}) => { const S = scene(); S.A = S.add(a, { pos: [0, 0, -d / 2], ...o }); S.B = S.add(b, { pos: [0, 0, d / 2], yaw: PI, ...o }); S.step(0.4); return S; };
const both = (S, clip, o) => { play(S.A.a, clip, o); play(S.B.a, clip, o); };
const world = (s, p) => toW(frameOf(s.f), p, V());
const palm = (s, side) => world(s, palmAt(s.f, side, V()));
const lips = s => world(s, mouthAt(s.f, V()));
const tall = s => s.f.height * s.f.root.scale.x;
// Distance from s's palm to o's body, in world metres.
const off = (s, side, o, filt = isTorso) => viewOf(s.f, o.f).dist(palmAt(s.f, side, V()), filt) * s.f.root.scale.x;
// How far the surface of one body sinks into another (positive) or how far apart they are (negative).
function sink(s, o, filt = CORE, other = filt) {
  const v = viewOf(s.f, o.f), B = bodyOf(s.f).update(); let worst = -9; const c = V(), d = V(), n = V();
  for (const p of B.parts) if (filt(p)) for (const u of [0, 0.5, 1]) {
    c.lerpVectors(p.a, p.b, u); const gap = v.dist(c, other, n);
    // radius of this part toward the other body
    d.copy(n).negate(); const r = 1 / Math.hypot(d.dot(p.u) / p.rx, d.dot(p.w) / p.rz, Math.sqrt(Math.max(0, 1 - d.dot(p.u) ** 2 - d.dot(p.w) ** 2)) / p.cap);
    worst = Math.max(worst, r - gap);
  }
  return worst * s.f.root.scale.x;
}
const without = fn => { MT.on.contact = false; try { return fn(); } finally { MT.on.contact = true; } };

test('a hug closes the gap and lays hands on the other back', () => {
  for (const [a, b, d] of [['shrek', 'fiona', 1.7], ['fiona', 'lillian', 1.2], ['doris', 'fiona', 1.4], ['shrek', 'artie', 1.5], ['pirate', 'witch', 1.2]]) {
    const S = facing(a, b, d); both(S, 'hug'); S.step(1.1);
    assert.ok(pairOf(S.A.a), `${a} finds ${b}`);
    const k = sink(S.A, S.B), h = sink(S.A, S.B, p => p.name === 'head');
    const gaps = [[S.A, S.B], [S.B, S.A]].flatMap(([x, y]) => ['L', 'R'].map(s => off(x, s, y)));
    assert.ok(k > -0.15 && k < 0.15, `${a} and ${b}: torsos overlap ${f2(k)} m`);
    assert.ok(h < 0.1, `${a} and ${b}: heads overlap ${f2(h)} m`);
    for (const g of gaps) assert.ok(g < 0.1 && g > -0.06, `${a} and ${b}: palm ${f2(g)} m from the other body`);
    S.end();
  }
});

test('one-sided hugs: from the front and from the side', () => {
  let S = facing('fiona', 'shrek', 1.17); play(S.A.a, 'hug', { hold: true }); S.step(1.2);
  assert.equal(pairOf(S.A.a)?.mode, 'face');
  assert.ok(off(S.A, 'L', S.B) < 0.1 && off(S.B, 'R', S.A) < 0.1, 'the hug is returned');
  S.end();
  S = scene(); const A = S.add('shrek', { pos: [-0.6, 0, 0] }), B = S.add('fiona', { pos: [0.6, 0, 0.1], yaw: 0.1, base: 'idle_sad' }); S.step(0.4);
  play(A.a, 'hug', { hold: true }); S.step(1.4);
  assert.equal(pairOf(A.a)?.mode, 'side');
  assert.ok(off(A, 'L', B) < 0.1, `arm round the other: ${f2(off(A, 'L', B))}`);
  assert.ok(off(B, 'R', A) < 0.1, `and back: ${f2(off(B, 'R', A))}`);
  S.end();
});

test('lips meet in a kiss before bellies do', () => {
  for (const [a, b, d, scale] of [['shrek', 'fiona', 1.9], ['shrek', 'fiona', 1.0], ['charming', 'rapunzel', 0.7], ['gingy', 'gingerbread:bride', 1.4, 4], ['pirate', 'witch', 1.4]]) {
    const S = facing(a, b, d, scale ? { scale } : {}); both(S, 'kiss'); S.step(1.1);
    assert.ok(pairOf(S.A.a), `${a} finds ${b}`);
    const gap = lips(S.A).distanceTo(lips(S.B)), k = sink(S.A, S.B, p => /hips|spine|chest/.test(p.name)), h = tall(S.A);
    assert.ok(gap < h * 0.1, `${a} and ${b}: lips ${f2(gap)} m apart`);
    if (a !== 'gingy') assert.ok(gap < 0.03, `${a} and ${b}: lips ${f2(gap)} m apart`);
    assert.ok(k < h * 0.08, `${a} and ${b}: bodies overlap ${f2(k)} m`);
    S.end();
  }
  const S = facing('shrek', 'fiona', 1.0); both(S, 'kiss', { hold: true }); S.step(5);
  assert.ok(lips(S.A).distanceTo(lips(S.B)) < 0.03, 'a held kiss holds');
  S.end();
});

test('hands meet in handshakes and high fives', () => {
  for (const [a, b, d] of [['lillian', 'evilqueen', 1.2], ['wolf', 'pirate', 1.2], ['knight', 'gingy', 1.2], ['shrek', 'artie', 1.6]]) {
    const S = facing(a, b, d); both(S, 'handshake'); S.step(0.5);
    let worst = 0; S.step(0.5, () => { worst = Math.max(worst, palm(S.A, 'R').distanceTo(palm(S.B, 'R'))); });
    assert.ok(worst < 0.1, `${a} and ${b}: handshake ${f2(worst)} m apart`);
    S.end();
  }
  for (const [a, b] of [['snow', 'witch'], ['pinocchio', 'dwarf'], ['shrek', 'fiona']]) {
    const S = facing(a, b, 1.2); both(S, 'high_five');
    let best = 9; S.step(0.8, () => { best = Math.min(best, palm(S.A, 'R').distanceTo(palm(S.B, 'R'))); });
    assert.ok(best < 0.1, `${a} and ${b}: high five misses by ${f2(best)} m`);
    S.end();
  }
  const S = scene(), o = { base: 'sit', data: { still: true, seat: 0.5 } };
  S.A = S.add('lancelot', { ...o, pos: [-0.6, 0, 0] }); S.B = S.add('bohort', { ...o, pos: [0.6, 0, 0] }); S.step(0.4); both(S, 'high_five');
  let best = 9; S.step(0.8, () => { best = Math.min(best, palm(S.A, 'L').distanceTo(palm(S.B, 'R'))); });
  assert.ok(best < 0.1, `seated high five misses by ${f2(best)} m`);
  assert.ok(Math.abs(S.A.at('hips').x + 0.6) < 0.2, 'nobody leaves their seat');
  S.end();
});

test('a cat hugs a donkey', () => {
  const S = facing('puss', 'donkey', 1.75); play(S.A.a, 'hug'); play(S.B.a, 'lick'); S.step(0.9);
  assert.equal(pairOf(S.A.a)?.mode, 'beast');
  for (const s of 'LR') assert.ok(off(S.A, s, S.B) < 0.08, `paw ${s} ${f2(off(S.A, s, S.B))} m off`);
  S.end();
});

test('pairs come together and part without a jump', () => {
  for (const clip of ['hug', 'kiss', 'handshake', 'high_five']) {
    const S = facing('shrek', 'fiona', 1.7), home = S.A.at('hips'); let last = home, jump = 0; both(S, clip);
    S.step(4, () => { const p = S.A.at('hips'); jump = Math.max(jump, p.distanceTo(last)); last = p; });
    assert.ok(jump < 0.12, `${clip}: hips jump ${f2(jump)} m in a frame`);
    assert.equal(pairOf(S.A.a), null);
    assert.ok(Math.hypot(last.x - home.x, last.z - home.z) < 0.15, `${clip}: back on the mark`);
    assert.deepEqual(S.A.a.pos, [0, 0, -0.85], 'the simulated actor never moves');
    S.end();
  }
  const S = facing('shrek', 'fiona', 1.7); both(S, 'hug', { hold: true }); S.step(1.2);
  let last = S.B.at('hips'), jump = 0; S.A.a.act = null; play(S.A.a, 'cheer');
  S.step(1.2, () => { const p = S.B.at('hips'); jump = Math.max(jump, p.distanceTo(last)); last = p; });
  assert.ok(jump < 0.12, `an interrupted hug jumps ${f2(jump)} m`);
  assert.equal(pairOf(S.B.a), null);
  S.end();
});

test('no pairing where none is meant', () => {
  const none = (a, b, d, clip, prep, why) => { const S = facing(a, b, d); prep?.(S); both(S, clip); S.step(0.6); assert.equal(pairOf(S.A.a), null, why); S.end(); };
  none('lancelot', 'gwen', 1, 'kiss', null, 'pupils stay out of romance');
  none('shrek', 'fiona', 1.2, 'kiss', S => { S.B.a.mode = 'fixed'; }, 'staged poses are left alone');
  none('shrek', 'fiona', 1.2, 'kiss', S => { S.A.a.mode = 'fixed'; }, 'staged poses are left alone');
  none('shrek', 'fiona', 1.2, 'hug', S => { S.B.a.data = { still: true, contact: false }; }, 'opted out');
  none('fiona', 'lillian', 3.5, 'hug', null, 'too far');
  const S = facing('shrek', 'fiona', 1.5); both(S, 'hug'); S.step(0.8); S.B.f.dispose(); S.all.pop(); S.step(0.5);
  assert.equal(pairOf(S.A.a), null); S.end();
});

test('contact is repeatable and holds still between frames', () => {
  const run = () => {
    const S = facing('shrek', 'fiona', 1.7); both(S, 'kiss'); S.step(1); const p = S.A.at('head');
    for (const s of S.all) s.f.update(0, s.a, s.ctx);
    assert.ok(p.distanceTo(S.A.at('head')) < 0.02); S.end(); return p;
  };
  assert.ok(run().distanceTo(run()) < 1e-6);
});

test('carried characters rest on the carrier and are held', () => {
  const carry = (h, l, m, base, style) => { const S = scene(); S.A = S.add(h, { base }); S.B = S.ride(S.A, l, m); S.step(1); assert.equal(S.A.f.mo.tc.held?.style, style, `${h} carries ${l}`); return S; };
  const held = (S, sides, lim = 0.1) => { for (const s of sides) { const g = off(S.A, s, S.B, TRUNK); assert.ok(g < lim, `${S.A.a.cast}'s hand ${s} is ${f2(g)} m off ${S.B.a.cast}`); } };
  let S = carry('doris', 'beauty', { off: [0, 0.95, 0.55], yaw: 1.57 }, 'carry', 'across');
  held(S, 'LR'); assert.ok(sink(S.B, S.A) < 0.12, 'across the arms, clear of the chest');
  assert.ok(S.B.at('hips').distanceTo(sockAt(S.A.f, 'carry')) < 0.4); S.end();
  S = carry('shrek', 'lancelot', { off: [0.45, 1.75, 0], yaw: 3.14 }, 'idle', 'shoulder');
  held(S, 'R');
  assert.ok(Math.abs(S.B.at('hips').y - S.A.at('upperArmR').y) < 0.4, 'hips on the shoulder');
  assert.ok(S.B.at('head').z < 0 && S.B.at('footL').z > 0, 'head behind, feet in front'); S.end();
  S = carry('shrek', 'artie', { off: [0, 2.1, 0.3] }, 'carry', 'over'); held(S, 'LR'); S.end();
  S = carry('cyclops', 'cyclopskid', { off: [0, 1.3, 0.7], yaw: 3.14 }, 'carry', 'hug'); held(S, 'LR', 0.15); assert.ok(sink(S.B, S.A) < 0.2); S.end();
  S = carry('fiona', 'baby', { socket: 'carry', off: [0, 1.1, 0.5], yaw: 0.3 }, 'hold_baby', 'cradle'); held(S, 'LR'); assert.ok(sink(S.B, S.A) < 0.08); S.end();
  S = carry('shrek', 'puss', { socket: 'carry', off: [0, 1.18, 0.55] }, 'idle', 'lap'); held(S, 'LR'); assert.ok(sink(S.B, S.A) < 0.1); S.end();
});

test('riders sit astride their horse', () => {
  for (const [id, base] of [['charming', 'ride'], ['shrek', 'ride_gallop'], ['artie', 'ride']]) {
    const S = scene(), h = S.add('horse'), r = S.ride(h, id, { socket: 'seat', off: [0, 1.58, 0] }, base); S.step(0.8);
    const g = h.f.info.girth, seat = r.at('hips');
    for (const s of 'LR') {
      const knee = r.at('shin' + s), foot = r.at('foot' + s), out = Math.abs(knee.x) - g;
      assert.ok(out > 0 && out < 0.3, `${id}: knee ${s} ${f2(out)} m outside the barrel`);
      assert.ok(Math.abs(foot.x) > g * 0.9 && Math.abs(foot.x) < g + 0.35, `${id}: foot ${s} at ${f2(foot.x)}`);
      assert.ok(foot.y < seat.y - r.f.rig.L * 0.5, `${id}: leg ${s} hangs down`);
    }
    S.end();
  }
});

test('seated hands rest on the lap and feet on the floor', () => {
  for (const id of ['townsman', 'fiona', 'shrek', 'artie', 'lillian', 'puss']) for (const base of ['sit', 'sit_floor']) {
    const seat = base === 'sit' ? Math.min(0.45, 0.26 * CAST[id][1]) : 0;
    const S = scene(), s = S.add(id, { base, data: { still: true, seat } }); S.step(0.8);
    const B = bodyOf(s.f).update();
    for (const side of 'LR') {
      const g = B.dist('thigh' + side, palmAt(s.f, side, V()));
      assert.ok(g < 0.06 * Math.max(1, s.f.height / 1.6) && g > -0.05, `${id} ${base}: hand ${side} ${f2(g)} m from the lap`);
      if (base === 'sit') { const y = s.at('foot' + side).y - s.f.S.rest[s.f.S.i('footL')].y; assert.ok(Math.abs(y) < 0.04, `${id}: foot ${f2(y)} m off the floor`); }
    }
    S.end();
  }
});

test('lying bodies rest on the bed', () => {
  for (const id of ['shrek', 'fiona', 'townsman', 'charming', 'artie', 'puss']) {
    const S = scene(), s = S.add(id, { base: 'lie', data: { still: true, seat: 0.6 } }); S.step(1);
    const B = bodyOf(s.f).update(), low = n => { const p = B.part(n); return Math.min(p.a.y, p.b.y) - Math.hypot(p.u.y * p.rx, p.w.y * p.rz) - 0.6; };
    const lo = Math.min(low('spine'), low('chest'));
    assert.ok(lo > -0.08 * s.f.height && lo < 0.04 * s.f.height, `${id} lies ${f2(lo)} m from the mattress`);
    for (const side of 'LR') assert.ok(s.at('hand' + side).y > 0.6 && s.at('foot' + side).y > 0.6, `${id}: limbs above the mattress`);
    S.end();
  }
});

test('backs and palms find the wall', () => {
  const W = new Collide({ colliders: [{ box: [0, 1.5, -1.0, 6, 3, 0.4] }] }); // face at z = -0.8
  for (const id of ['fiona', 'lillian', 'doris']) {
    const S = scene(W), s = S.add(id, { base: 'sneak_wall' }); S.step(1);
    const B = bodyOf(s.f).update(); let back = 9;
    for (const n of ['spine', 'chest']) { const p = B.part(n); back = Math.min(back, Math.min(p.a.z, p.b.z) - Math.hypot(p.u.z * p.rx, p.w.z * p.rz) + 0.8); }
    assert.ok(back > -0.05 && back < 0.15, `${id}: back ${f2(back)} m from the wall`);
    for (const side of 'LR') assert.ok(Math.abs(palm(s, side).z + 0.8) < 0.08, `${id}: palm ${side} ${f2(palm(s, side).z + 0.8)} m from the wall`);
    S.end();
  }
  for (const id of ['shrek', 'fiona']) {
    const S = scene(W), s = S.add(id, { base: 'push', yaw: PI, pos: [0, 0, 0.2] }); S.step(1);
    for (const side of 'LR') { assert.ok(Math.abs(palm(s, side).z + 0.8) < 0.1, `${id} pushes ${f2(palm(s, side).z + 0.8)} m from the wall`); }
    S.end();
  }
  let S = scene(W), s = S.add('fiona', { base: 'sneak_wall', pos: [0, 0, 5] }); S.step(0.6);
  assert.ok(Math.abs(s.at('hips').z - 5) < 0.2, 'no wall, no step'); S.end();
  // what is drawn wins over the collider: a plinth 0.3 m proud of it
  const root = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 0.4), new THREE.MeshStandardMaterial()); m.position.set(0, 1.5, -0.7); root.add(m);
  S = scene(W); s = S.add('fiona', { base: 'sneak_wall' }); s.ctx.V.root = root; S.step(1);
  for (const side of 'LR') assert.ok(Math.abs(palm(s, side).z + 0.5) < 0.08, `palm ${side} ${f2(palm(s, side).z + 0.5)} m from the drawn wall`);
  S.end();
  // forearms on a rail
  S = scene(new Collide({ colliders: [{ box: [0, 0.5, 1.1, 6, 1, 0.2] }] })); s = S.add('artie', { base: 'lean' }); S.step(1);
  for (const side of 'LR') { const p = palm(s, side); assert.ok(Math.abs(p.y - 1) < 0.1 && p.z > 0.95 && p.z < 1.3, `palm ${side} off the rail at ${p.toArray().map(f2)}`); }
  S.end();
});

test('a captor holds the captive', () => {
  const S = scene(), A = S.add('pirate', { base: 'tug', pos: [0, 0, -0.45] }), B = S.add('fiona', { base: 'struggle', pos: [0, 0, 0.45], yaw: 0.4 }); S.step(1);
  let worst = 0; S.step(1, () => { for (const s of 'LR') worst = Math.max(worst, off(A, s, B, TRUNK)); });
  assert.ok(worst < 0.12, `hands ${f2(worst)} m off the captive`); S.end();
});

test('both hands take the sides of a carried load', () => {
  for (const [id, item, size] of [['shrek', 'crate', [0.6, 0.45, 0.45]], ['fiona', 'crate', [0.45, 0.35, 0.35]], ['townsman', 'chest', [0.5, 0.35, 0.35]], ['townsman', 'cake', [0.4, 0.4, 0.15]]]) {
    const o = new THREE.Group(), host = new THREE.Group(); host.add(new THREE.Mesh(new THREE.BoxGeometry(...size))); o.add(host);
    const S = scene(), s = S.add(id, { held: { handR: item }, objs: { handR: { id: item, obj: o } } }); s.f.attach('handR', o); S.step(1);
    const l = sockAt(s.f, 'handL'), r = sockAt(s.f, 'handR'), w = l.distanceTo(r), mid = l.clone().lerp(r, 0.5);
    const B = bodyOf(s.f).update(), back = B.nearest(V(0, mid.y, mid.z - size[1] / 2), p => !isTorso(p)).d;
    if (item !== 'cake') assert.ok(Math.abs(w - size[0]) < 0.1, `${id}: hands ${f2(w)} m apart on a ${size[0]} m ${item}`);
    else assert.ok(w < size[0] && w > size[0] * 0.5);
    assert.ok(Math.abs(l.y - r.y) < 0.05, 'held level');
    assert.ok(back > -0.06, `${id}: ${item} sinks ${f2(-back)} m into the body`);
    S.end();
  }
});

test('the second hand closes on a long handle', () => {
  const gap = (id, item, clip) => {
    const S = scene(), s = S.add(id, { base: 'fight_idle', held: { handR: item } }); S.step(0.6);
    const now = () => { const g = s.f.grips.R; return g.ow > 0.9 ? s.f.socket('handR').localToWorld(V(0, 0, g.off)).distanceTo(sockAt(s.f, 'handL')) : 0; };
    let m = now(); play(s.a, clip); S.step(1, () => { m = Math.max(m, now()); }); S.end(); return m;
  };
  for (const [id, item, clip] of [['knight', 'greatsword', 'slash'], ['shrek', 'greatsword', 'overhead'], ['fiona', 'crossbow', 'shoot'], ['knight', 'halberd', 'slash']]) {
    const a = without(() => gap(id, item, clip)), b = gap(id, item, clip);
    assert.ok(b < 0.06 && b <= a + 0.005, `${id} ${item}: second hand ${f2(b)} m off (was ${f2(a)})`);
  }
});
