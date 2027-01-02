// node --test tests/shrek-2/anim/contact.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { MOVES } from '../../../games/shrek-2/core/ids.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { bipedCaps, quadCaps } from '../../../games/shrek-2/anim/proxy.js';
import { shapeOf } from '../../../games/shrek-2/anim/hold.js';
import { nodeStage } from './node.mjs';
import { handGap, bodyGap, lipGap, palmGap, selfGap, palm, propPoint, lipsAt, gripAt, astrideGap } from './measure.mjs';

const PAIRS = [['shrek', 'fiona'], ['charming', 'fiona:human'], ['shrek:human', 'fiona:ball'], ['harold', 'lillian']];
const { S } = await nodeStage([...new Set([...PAIRS.flat(), 'fiona:white', 'puss', 'donkey', 'donkey:stallion', 'guard', 'servant', 'herald:trumpeter'])], { props: true });
const run = sec => S.step(1 / 30, Math.round(sec * 30));
const within = (x, lo, hi, what) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(3)} not in [${lo}, ${hi}]`);
function pair([r1, r2], move, gap = 1.1, u = 0.65) {
  S.clear(); const a = S.add(r1, [0, 0, 0, 0]), b = S.add(r2, [0, 0, gap, Math.PI]); S.step(1 / 30, 3);
  if (MOVES[move].loop) { a.idle(move); b.idle(move); run(1.3); } else { a.play(move, { hold: true }); b.play(move, { hold: true }); run(MOVES[move].dur * u); }
  return [a, b];
}
const one = (ref, p) => { S.clear(); const a = S.add(ref, [0, 0, 0, 0], p); S.step(1 / 30, 3); return a; };
const both = (a, b, lo, hi, what) => { for (const k of [0, 1]) { within(handGap(S, a, b, k), lo, hi, `${what} ${a.char} hand ${k}`); within(handGap(S, b, a, k), lo, hi, `${what} ${b.char} hand ${k}`); } };

test('hugs press bodies together and lay every hand on the other', () => {
  for (const P of PAIRS) {
    const [a, b] = pair(P, 'hug');
    within(bodyGap(S, a, b), -0.06, 0.02, `${P} bodies`);
    within(bodyGap(S, a, b, ['head'], ['head']), -0.04, 1, `${P} heads`);
    both(a, b, -0.04, 0.03, `${P} hug`);
  }
});

test('lips meet in kisses and dips without bodies passing through each other', () => {
  for (const P of PAIRS) {
    let [a, b] = pair(P, 'kiss');
    within(lipGap(S, a, b), 0, 0.07, `${P} kiss`); within(bodyGap(S, a, b), -0.05, 1, `${P} kiss bodies`);
    both(a, b, -0.05, 0.05, `${P} kiss`);
    [a, b] = pair(P, 'dip_kiss');
    within(lipGap(S, a, b), 0, 0.13, `${P} dip`); within(bodyGap(S, a, b), -0.1, 1, `${P} dip bodies`);
    for (const k of [0, 1]) within(handGap(S, a, b, k), -0.05, 0.05, `${P} dip support ${k}`);
    within(handGap(S, b, a, 0), -0.05, 0.05, `${P} dip follower`);
  }
});

test('palms meet in handshakes and held hands', () => {
  for (const P of PAIRS) {
    let [a, b] = pair(P, 'handshake'); within(palmGap(S, a, 1, b, 1), 0, 0.03, `${P} handshake`);
    [a, b] = pair(P, 'hold_hands'); within(palmGap(S, a, 0, b, 1), 0, 0.03, `${P} hands`); within(palmGap(S, a, 1, b, 0), 0, 0.03, `${P} hands`);
  }
  S.clear(); const a = S.add('shrek:human', [0, 0, 0, 0], { pose: 'hold_hands' }), b = S.add('fiona:human', [0.75, 0, 0, 0], { pose: 'hold_hands' }); run(1);
  within(palmGap(S, a, 0, b, 1), 0, 0.04, 'side by side');
});

test('dancing couples keep hold through the steps', () => {
  for (const P of PAIRS) {
    let [a, b] = pair(P, 'dance_slow');
    for (let i = 0; i < 4; i++) { run(0.4); both(a, b, -0.05, 0.05, `${P} slow dance`); within(bodyGap(S, a, b), -0.02, 0.15, `${P} slow dance bodies`); }
    [a, b] = pair(P, 'dance_ball');
    const [l, f] = S.driver(a).c.pair.lead ? [a, b] : [b, a];
    for (let i = 0; i < 4; i++) {
      run(0.4); within(palmGap(S, l, 0, f, 1), 0, 0.04, `${P} ballroom hold`);
      within(handGap(S, l, f, 1), -0.05, 0.08, `${P} leader's hand`); within(handGap(S, f, l, 0), -0.05, 0.06, `${P} follower's hand`);
    }
  }
});

test('carried bodies rest in the arms', () => {
  S.clear(); const s = S.add('shrek'), f = S.add('fiona:white'); f.ride(s, 'carry', { pose: 'carried' }); run(1);
  within(handGap(S, s, f, 0), -0.05, 0.05, 'hand behind the back');
  within(handGap(S, s, f, 1, ['torso', 'leg']), -0.12, 0.06, 'hand under the legs');
  within(handGap(S, f, s, 1), -0.05, 0.06, 'arm round the carrier');
  within(bodyGap(S, f, s), -0.06, 0.12, 'carried body');
  // Cameras look for the carried face here.
  const e = S.anim.eyes(f), h = f.height;
  within((e[0] - f.pos[0]) / h, 0.14, 0.3, 'eyes across'); within((e[1] - f.pos[1]) / h, 0.44, 0.6, 'eyes up');
  S.clear(); const m = S.add('shrek'), p = S.add('puss'); p.ride(m, 'carry', { pose: 'carried' }); run(1);
  for (const k of [0, 1]) within(handGap(S, m, p, k), -0.05, 0.05, 'cradled');
});

test('riders sit astride the mount', () => {
  for (const [r, m] of [['shrek:human', 'donkey:stallion'], ['shrek', 'donkey']]) {
    S.clear(); const b = S.add(m), a = S.add(r); a.ride(b, 'saddle', { pose: 'ride' }); run(1);
    const g = S.driver(b).F.girth, kl = S.at(a, 'shin_l'), kr = S.at(a, 'shin_r');
    within(kl.x - kr.x, g * 1.8, g * 2 + a.height * 0.5, `${r} knees outside the barrel`);
    within(astrideGap(S, a, b), -0.08, 0.1, `${r} legs`);
    assert.ok(S.at(a, 'foot_l').y < kl.y - 0.1, `${r} shins hang`);
  }
});

test('seated hands rest on the thighs or the table', () => {
  for (const ref of ['shrek', 'charming', 'fiona', 'puss']) {
    const a = one(ref, { pose: 'sit' }); run(0.6);
    for (const k of [0, 1]) within(selfGap(S, a, k), -0.02, 0.04, `${ref} lap ${k}`);
  }
  const a = one('harold', { pose: 'sit_table', mode: 'fixed', data: { seat: 0.52 } });
  const t = S.g.world.add({ box: [0, 0.45, 0.88, 2, 0.9, 1] });
  try {
    run(1.5); const B = S.driver(a).B;
    for (const k of [0, 1]) { const p = palm(B, k); within(p.y, 0.88, 0.93, 'palm on the table'); assert.ok(p.z > 0.38); }
  } finally { S.g.world.remove(t); }
});

test('carriers hold the thing in front of them', () => {
  const a = one('harold', { pose: 'carry' });
  const th = S.g.addProp('tray', { pos: [0, 1.05, 0.45], size: [0.6, 0.05, 0.4] });
  try { run(0.8); for (const k of [0, 1]) { const p = palm(S.driver(a).B, k); within(p.y, 1.0, 1.08, 'under the tray'); within(Math.abs(p.x), 0.05, 0.3, 'inside its edges'); } } finally { th.remove(); }
});

const hold = (ref, id, move, u = 0.6, sock = 'hand_r') => {
  const a = one(ref); a.hold(id, sock); S.step(1 / 30, 3);
  if (MOVES[move].loop) { a.idle(move); run(0.8); } else { a.play(move); const t = MOVES[move].dur * u; S.step(t / 20, 20); }
  return [a, shapeOf(S.figs.get(a).held[sock])];
};
test('drinks and food reach the lips', () => {
  for (const [ref, id] of [['shrek', 'mug'], ['shrek', 'potion'], ['fiona:human', 'teacup'], ['harold', 'goblet'], ['puss', 'mug']]) {
    const [a, sh] = hold(ref, id, 'drink', 0.6);
    within(propPoint(S, a, sh.rim).distanceTo(lipsAt(S, a)) - sh.rimR, -0.05, a.height * 0.03, `${ref} drinks from a ${id}`);
  }
  for (const [ref, id] of [['lillian', 'fork'], ['shrek', 'drumstick']]) {
    const [a, sh] = hold(ref, id, 'eat', 0.27);
    within(propPoint(S, a, sh.tip).distanceTo(lipsAt(S, a)), 0, sh.size.z * 0.2 + 0.06, `${ref} eats with a ${id}`);
  }
  const [a, sh] = hold('herald:trumpeter', 'trumpet', 'play_trumpet');
  within(propPoint(S, a, sh.back).distanceTo(lipsAt(S, a)), 0, 0.02, 'mouthpiece at the lips');
});

test('two-handed props have both hands on them', () => {
  const local = (a, k) => { const o = S.figs.get(a).held.hand_r.obj; return o.worldToLocal(gripAt(S, a, k)); };
  for (const [ref, id, move] of [['shrek', 'diary', 'read'], ['lillian', 'book', 'read'], ['fiona', 'book', 'idle'], ['guard', 'crossbow', 'crossbow_aim'], ['guard', 'crossbow', 'idle'], ['servant', 'broom', 'sweep_floor'], ['guard', 'spear', 'fence_idle'], ['charming', 'blanket', 'idle']]) {
    const [a, sh] = hold(ref, id, move), box = new THREE.Box3(sh.min, sh.max);
    for (const k of [0, 1]) within(box.distanceToPoint(local(a, k)), 0, 0.03, `${ref} ${move} ${id} hand ${k}`);
    if (id === 'broom') within(propPoint(S, a, sh.back).y, 0, 0.25, 'bristles on the floor');
    if (move === 'crossbow_aim') assert.ok(propPoint(S, a, sh.tip).z - propPoint(S, a, sh.back).z > sh.size.z * 0.9, 'aims ahead');
  }
  const [a, sh] = hold('guard', 'halberd', 'idle');
  within(propPoint(S, a, sh.back).y, -0.02, 0.03, 'a halberd stands on the floor');
  a.play('cheer'); run(0.5);
  within(S.figs.get(a).held.hand_r.obj.position.length(), 0, 0.01, 'and returns to the fist');
});

test('hands find their own body', () => {
  for (const ref of ['shrek', 'charming']) {
    let a = one(ref, { pose: 'hands_hips' }); run(0.5);
    for (const k of [0, 1]) within(selfGap(S, a, k, ['torso']), -0.02, 0.03, `${ref} hip ${k}`);
    a = one(ref, { pose: 'beg' }); run(0.5); within(palmGap(S, a, 0, a, 1), 0, 0.03, `${ref} begs`);
    a = one(ref, { pose: 'lie' }); run(0.5); within(selfGap(S, a, 0, ['torso']), -0.02, 0.04, `${ref} lies`);
  }
});

test('a supplied fig.proxy is what bodies touch', () => {
  const [a, b] = pair(['charming', 'fiona:human'], 'hug');
  const z0 = S.at(a, 'hips').z;
  const B = S.driver(b).B; S.fig(b).proxy = bipedCaps(B).map(c => (c.part === 'torso' ? { ...c, r: c.r * 1.6, r2: c.r2 * 1.6 } : c));
  run(1);
  assert.ok(S.driver(b).proxy.given);
  assert.ok(S.at(a, 'hips').z < z0 - 0.01, 'backs off a broader body');
  both(a, b, -0.04, 0.04, 'given proxy');
});

test('limbs follow supplied capsules, however they are laid out', () => {
  const move = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
  // Thicker thighs set off the bone, and a skirt over them.
  let a = one('charming', { pose: 'sit' }), B = S.driver(a).B;
  const caps = bipedCaps(B).filter(c => c.part !== 'skirt').map(c => (c.bone.startsWith('thigh') ? { ...c, a: move(c.a, 0.01, 0, 0.02), b: move(c.b, 0.01, 0, 0.02), r: c.r * 1.3, r2: c.r2 * 1.2 } : c));
  S.fig(a).proxy = caps; run(0.6);
  for (const k of [0, 1]) within(selfGap(S, a, k), -0.01, 0.01, `thick thigh ${k}`);
  S.fig(a).proxy = [...caps, ...['_l', '_r'].map(s => ({ name: 'skirt' + s, part: 'skirt', bone: 'thigh' + s, a: [0, -0.2, 0], b: [0, -0.7, 0], r: 0.2, r2: 0.3 }))]; run(0.3);
  for (const k of [0, 1]) within(selfGap(S, a, k), 0.005, 0.035, `over a skirt ${k}`);
  // A knee swollen by a tunic hem is tapered to its shin.
  S.fig(a).proxy = caps.map(c => (c.bone.startsWith('thigh') ? { ...c, r2: c.r2 * 2 } : c)); run(0.3);
  const X = S.driver(a).proxy; assert.ok(X.on.thigh_l[0].r2 < X.on.shin_l[0].r * 1.3);
  within(selfGap(S, a, 0), -0.01, 0.01, 'tapered thigh');
  // Missing and broken parts fall back to the built-in shape.
  S.fig(a).proxy = [{ name: 'bad', part: 'torso', bone: 'hips', a: [0, NaN, 0], b: [0, 0, 0], r: 0.1 }, ...caps.filter(c => c.part === 'leg')]; run(0.2);
  assert.ok(X.torso.length && X.heads.length && X.on.upperarm_l);

  // A barrel made of upright capsules side by side.
  S.clear(); const m = S.add('donkey:stallion'), r = S.add('shrek:human'), F = S.driver(m).F, g = F.girth;
  S.fig(m).proxy = quadCaps(F, S.fig(m)).flatMap(c => (c.part !== 'torso' ? [c] : [-1, 1].map(s => {
    const mid = c.a.map((v, i) => (v + c.b[i]) / 2);
    return { ...c, name: c.name + s, a: move(mid, s * g * 0.25, -g * 0.3, 0), b: move(mid, s * g * 0.25, g * 0.3, 0), r: g * 0.8, r2: g * 0.8 };
  })));
  r.ride(m, 'saddle', { pose: 'ride' }); run(1);
  within(astrideGap(S, r, m), -0.08, 0.1, 'legs round a split barrel');
  within(Math.abs(S.at(r, 'shin_l').x + S.at(r, 'shin_r').x), 0, 0.06, 'evenly astride');
});

test('contact eases in and out', () => {
  S.clear(); const a = S.add('charming', [0, 0, 0, 0]), b = S.add('fiona:human', [0, 0, 1, Math.PI]); run(0.3);
  for (const m of ['hug', 'kiss', 'handshake']) {
    a.play(m); b.play(m); let prev = S.at(a, 'hips'), worst = 0;
    for (let i = 0; i < (MOVES[m].dur + 0.6) * 60; i++) { S.step(1 / 60); const p = S.at(a, 'hips'); worst = Math.max(worst, p.distanceTo(prev)); prev = p; }
    within(worst, 0, 0.05, `${m} largest step of the hips`);
    within(Math.abs(S.at(a, 'hips').z), 0, 0.1, `${m} returns`);
  }
  ANIM.on.contact = false;
  try { const [x] = pair(PAIRS[0], 'hug'); assert.ok(!S.driver(x).touch.fn); } finally { ANIM.on.contact = true; }
});
