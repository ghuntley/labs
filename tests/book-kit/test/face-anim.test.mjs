// face together with anim and cast.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { readPack } from '../runtime/core/pack.js';
import { install as installCast } from '../runtime/cast/index.js';
import { install as installAnim } from '../runtime/anim/index.js';
import { install } from '../runtime/face/index.js';

registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ map: p.map || null }));
const file = p => fs.readFileSync(new URL('../assets/' + p, import.meta.url));
const clips = await readPack(file('anim/clips.bin'));

async function setup() {
  const e = new Engine({ tier: 'high', fixedStep: true }); e.camera.position.set(0, 1.6, 3); e.camera.updateMatrixWorld();
  e.assets = { pack: async p => readPack(file(p)), texture: async () => new THREE.Texture(), trim() {} };
  const cast = await installCast(e, { strict: true }); await cast.load(['adult', 'kid']);
  const anim = await installAnim(e, { packs: [clips] }), face = await install(e, { packs: ['face/sample.bin'] });
  const [A, B] = ['adult', 'kid'].map((id, i) => {
    const f = cast.create(id, { lod: 0 }); e.scene.add(f.root); f.root.position.x = i ? 0.7 : -0.7; f.root.rotation.y = i ? -1.1 : 1.1;
    anim.animator(f, { seed: 's' + i, fidget: false }); const p = face.performer(f, { seed: 's' + i }); p.avert = () => {}; return p;
  });
  const run = (s, each) => { for (let i = 0; i < Math.round(s * 30); i++) { each?.(i / 30); e.update(1 / 30); } };
  return { e, cast, anim, face, A, B, run };
}
const fwd = b => new THREE.Vector3(0, 0, 1).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()));
function err(p, target) {
  const f = p.figure, to = target.clone().sub(p.eyePos()).normalize();
  return { eye: fwd(f.bone('eyeL')).add(fwd(f.bone('eyeR'))).normalize().angleTo(to), head: fwd(f.bone('head')).angleTo(to) };
}
const pitch = f => Math.asin(fwd(f.bone('head')).y);

test('a conversation drives both bodies and faces', async () => {
  const { A, B, run } = await setup();
  const c = A.svc.conversation({ members: { a: A, b: B }, stance: 'friendly' });
  const o = { text: 'I have been waiting here all morning. Where on earth were you? We need to leave right now.', mood: 'angry' };
  let jaw = 0; run(2.5, t => { c.sync('a', 'one', t, o); jaw = Math.max(jaw, A.figure.faceState.jaw); });
  assert.equal(A.figure.anim.perf.kind, 'talk'); assert.equal(B.figure.anim.perf.kind, 'listen');
  assert.equal(A.figure.anim.perf.moodName, 'angry'); assert.equal(A.figure.anim.perf.headDriven, true);
  assert.ok(jaw > 0.15); assert.ok(err(A, B.eyePos()).eye < 0.12); assert.ok(err(B, A.eyePos()).eye < 0.12); assert.ok(err(A, B.eyePos()).head < 0.3);
  assert.ok(A.figure.intent.energy > 0.5 && B.figure.intent.energy > 0.2);
  run(1.5, t => c.sync('b', 'two', t, { text: 'I am so sorry. The bus never came and I had to walk.', mood: 'sad' }));
  assert.equal(B.figure.anim.perf.kind, 'talk'); assert.equal(A.figure.anim.perf.kind, 'listen');
  run(1.5, t => { c.sync(null); A.sync('thought', t); });
  assert.equal(A.figure.intent.silent, true); assert.notEqual(A.figure.anim.perf.kind, 'talk');
});

test('a cut lands body and face together at dt 0', async () => {
  const { A, B, run } = await setup(); run(0.3);
  A.lookAt(B); A.sync('x', 1, { text: 'This is a long line that keeps going for quite a while yet.', mood: 'sad' });
  A.figure.anim.reset(); A.reset(); A.figure.update(0);
  assert.ok(err(A, B.eyePos()).head < 0.3); assert.ok(err(A, B.eyePos()).eye < 0.12); assert.equal(A.figure.anim.perf.kind, 'talk');
  A.figure.root.position.set(2, 0, 1); A.figure.root.rotation.y = -2; A.figure.teleport(); A.figure.update(0);
  assert.ok(err(A, B.eyePos()).eye < 0.12);
});

test('eyes follow a target given only to the animator', async () => {
  const { A, B, run } = await setup(); A.figure.anim.lookAt(B.figure); run(1.5);
  assert.ok(A.figure.gaze.dist > 1); assert.ok(err(A, B.eyePos()).eye < 0.12); assert.equal(A.figure.look, null);
});

test('head motion is not doubled', async () => {
  const { A, B, run } = await setup(); A.lookAt(B); run(1);
  const p0 = pitch(A.figure); A.setMood('grief', 1); run(2.5);
  assert.ok(p0 - pitch(A.figure) < 0.25, String(p0 - pitch(A.figure)));
  assert.ok(Math.abs(A.out.head.pitch) < 0.1);
  A.react('laugh'); run(0.5); assert.ok(Math.abs(A.hd.pitch) < 1e-6, 'the animator owns the laugh');
  A.react('nod'); run(0.15); assert.ok(Math.abs(A.hd.pitch) > 0.02); assert.notEqual(A.figure.intent.gesture?.name, 'nod');
});

test('disposed figures and replaced intent objects are handled', async () => {
  const { A, B, face, run } = await setup(); run(0.1);
  A.figure.intent = {}; run(0.1); assert.equal(A.figure.intent.mood, 'neutral');
  B.figure.dispose(); run(0.1); assert.equal(face.performers.size, 1);
});

test('the service survives a backend fallback', async () => {
  const { e, face, A, B } = await setup();
  const next = new Engine({ tier: 'medium', fixedStep: true }); next.assets = e.assets;
  let seen = false; e.add({ rebuild() { seen = true; } });
  for (const s of e.systems) await s.rebuild?.(next, e);
  assert.ok(seen); assert.equal(next.services.face, face); assert.equal(await install(next), face);
  e.dispose(); A.figure.dispose(); B.figure.dispose(); next.update(1 / 30);
  assert.ok(face.has('stare')); assert.equal(face.performers.size, 0);
  const p = face.performer({}); p.say('x', { text: 'Hello there, my friend.' }); for (let i = 0; i < 10; i++) next.update(1 / 30);
  assert.ok(p.state.t > 0.2); next.dispose(); assert.equal(next.services.face, undefined);
});
