// node --test tests/dark-city/perform/body.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, manifest, lineOf, THREE } from './harness.mjs';
import { loadSpeech, trackOf } from '../../../games/dark-city/js/perform/speech.js';
import { scoreOf } from '../../../games/dark-city/js/perform/score.js';
import { bodyPlan, carryOf, GESTURES, RESTS } from '../../../games/dark-city/js/perform/body.js';
import { handFrame } from '../../../games/dark-city/js/perform/limbs.js';

const H = await harness(), rows = manifest(), row = id => rows.find(r => r.id === id);
for (const ch of ['limbo', 'interrogation', 'goodwins', 'homecoming']) await loadSpeech(ch);
const finite = (f, what) => { for (const b of f.bones) assert.ok(b.quaternion.toArray().every(Number.isFinite), `${what}: ${b.name}`); };
const plan = (r, who = r.speaker, alien = 0) => bodyPlan(scoreOf(trackOf(r.key), r.mood, who, { alien }), carryOf({ id: who, def: { alien } }), who);

test('gestures land on stressed beats, sparingly, and Strangers rarely gesture', async () => {
  let n = 0, secs = 0, alien = 0; const kinds = new Set();
  for (const ch of ['limbo', 'interrogation', 'goodwins', 'homecoming', 'walenski', 'council']) {
    await loadSpeech(ch);
    for (const r of rows.filter(r => r.id.startsWith(ch + '/'))) {
      const t = trackOf(r.key), P = plan(r, 'john');
      for (const g of P.G) { kinds.add(g.name); if (t.beats.length) assert.ok(t.beats.some(b => Math.abs(b.t - g.t) < 0.15), 'on a beat'); assert.ok(g.end > g.t); }
      for (let i = 1; i < P.G.length; i++) assert.ok(P.G[i].t - P.G[i - 1].t > 0.8);
      n += P.G.length; secs += t.dur; alien += plan(r, 'stranger', 1).G.length;
    }
  }
  assert.ok(n / secs > 0.12 && n / secs < 0.6, `${n / secs} gestures a second`);
  assert.ok(kinds.size > 12, `${kinds.size} kinds`); assert.equal(alien, 0);
});

test('the arm solver reaches its mark and keeps the elbow sound', async () => {
  const f = await H.make('john');
  for (const sd of 'LR') {
    const sg = sd === 'L' ? 1 : -1, at = new THREE.Vector3(sg * 0.15, 1.15, 0.3);
    f.armTo(sd, at, 1, handFrame(sd, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Quaternion()), new THREE.Vector3(sg * 0.4, -1, -0.3));
    assert.ok(f.palmAt(sd, new THREE.Vector3()).distanceTo(at) < 0.01);
    const e = f.joint('foreArm' + sd, new THREE.Vector3()); assert.ok(e.y < 1.3 && e.x * sg > 0.1, `elbow ${e.toArray()}`);
    // the forearm carries part of the twist
    assert.ok(f.bones[f.B['hand' + sd]].quaternion.angleTo(new THREE.Quaternion()) < 1.6);
  }
  f.dispose();
});

test('speakers keep their stance and gesture close to the body', async () => {
  const W = await H.set(), r = row('interrogation/pages.5');
  const a = await W.put('bumstead', [0, 0, 0], 0, { pose: 'talkAngry' }), b = await W.put('john', [0, 0, 1.6], Math.PI, { pose: 'sitTalk' });
  a.a.pose = null; b.a.pose = 'sit';
  W.g.line = { a: a.a, l: {} }; W.g.cam.talk = { a: a.a, i: 0, lines: [W.g.line.l] }; W.g.speakerOf = () => a.a; W.g.partner = x => (x === a.a ? b.a : a.a);
  let top = 0, wide = 0, moved = 0; const p = new THREE.Vector3(), c = new THREE.Vector3();
  for (let x = 0; x < r.duration; x += 1 / 30) {
    a.base.line = lineOf(r, x, { a: a.a }); b.base.heard = lineOf(r, x, { a: a.a }); W.step(1 / 30);
    assert.equal(a.fig.curName, ''); assert.equal(b.fig.curName, 'sit');
    a.fig.joint('upperChest', c);
    for (const sd of 'LR') { a.fig.palmAt(sd, p).sub(c); top = Math.max(top, p.y); wide = Math.max(wide, Math.abs(p.x)); }
    moved = Math.max(moved, a.fig.bd.H[0].w, a.fig.bd.H[1].w);
  }
  assert.ok(moved > 0.8, 'a gesture was made');
  assert.ok(top < 0.05 && wide < 0.42, `hands reach ${top.toFixed(2)} up and ${wide.toFixed(2)} out`);
  finite(a.fig, 'speaker'); finite(b.fig, 'listener');
  W.done();
});

test('every gesture and rest is sound standing and seated', async () => {
  for (const [id, pose] of [['emma', null], ['karl', 'sit']]) {
    const f = await H.make(id, { pose });
    for (const g in GESTURES) { H.run(f, { pose, gest: g }, 0.4); finite(f, g); assert.ok(f.bd.H[1].w > 0.9, g); }
    if (!pose) for (const r in RESTS) { f.teleport(); H.run(f, { rest: r }, 0.2); finite(f, r); }
    f.dispose();
  }
  // a full hand is left alone
  const f = await H.make('john'); f.hold('suitcase'); H.run(f, { gest: 'offer' }, 0.5);
  assert.ok(f.bd.H[1].w === 0 && f.bd.H[0].w > 0.9); f.dispose();
});

test('each character carries himself his own way', async () => {
  const head = async id => { const f = await H.make(id, { pose: 'idle' }); H.run(f, { pose: 'idle' }, 1); const h = f.joint('head', new THREE.Vector3()).divideScalar(f.hip); f.dispose(); return h; };
  const j = await head('john'), s = await head('schreber_post'), b = await head('bumstead');
  assert.ok(s.z > j.z + 0.04 && s.y < j.y, 'Schreber stoops'); assert.ok(b.z > j.z, 'Bumstead sags');
});

test('expressive acts ride over the pose beneath and aimed acts find their target', async () => {
  const f = await H.make('john', { pose: 'aim' });
  const before = f.bone('handR'); f.act('laugh'); H.run(f, { pose: 'aim' }, 1);
  assert.ok(f.bone('handR').distanceTo(before) < 0.25, 'hands stay on the gun');
  f.stop(); H.run(f, {}, 1);
  f.act('reach', { at: [0.3, 1.1, 0.45] }); H.run(f, {}, 0.7);
  assert.ok(f.bone('handR').distanceTo(new THREE.Vector3(0.3, 1.1, 0.45)) < 0.08, `reached ${f.bone('handR').toArray()}`);
  H.run(f, {}, 1.5); f.act('smash'); assert.equal(f.acting.c.name, 'pound');
  f.dispose();
});
