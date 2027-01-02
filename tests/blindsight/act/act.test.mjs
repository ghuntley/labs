// node --test tests/blindsight/act/act.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from '../../../games/blindsight/js/gfx/three.js';
import { decode } from '../../../games/blindsight/js/pack.js';
import { Body, mannequinJoints } from '../../../games/blindsight/js/gfx/core/figure.js';
import { VISEMES, MOODS } from '../../../games/blindsight/js/gfx/core/rig.js';
import { Library } from '../../../games/blindsight/js/gfx/act/clips.js';
import { Speech, Line, CUES, FLAGS, STORY, NV } from '../../../games/blindsight/js/gfx/act/speech.js';
import { Actor } from '../../../games/blindsight/js/gfx/act/actor.js';
import { PEOPLE, SAY, LISTEN } from '../../../games/blindsight/js/gfx/act/persona.js';
import { Frame, K } from '../../../games/blindsight/js/gfx/act/skel.js';
import { A } from '../../../games/blindsight/js/gfx/act/tuning.js';

const dir = new URL('../../../games/blindsight/assets/act/', import.meta.url);
const read = f => { const b = gunzipSync(readFileSync(new URL(f, dir))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const lib = new Library(read('motion.bin'));
const speech = new Speech(async f => read(f.slice(4)));
const lines = readFileSync(new URL('../voice/lines.jsonl', import.meta.url), 'utf8').trim().split('\n').map(JSON.parse);
const cast = JSON.parse(readFileSync(new URL('../cast-list.json', import.meta.url))).cast;
const bodies = new Set(cast.flatMap(c => c.models));

function make(model = 'susan', h = 1.7) {
  const b = new Body({ joints: mannequinJoints(h), height: h, meta: { model }, o: { seed: 3 } });
  const a = new Actor(b, b.o, { lib, speech }); b.on('anim', (dt, _, s) => a.update(dt, s)); b.actor = a; return b;
}
const run = (b, sec, s) => { for (let i = 0; i < sec * 30; i++) { if (s.line) s.line.t += 1 / 30; if (s.heard) s.heard.t += 1 / 30; b.update(1 / 30, s); } };
const finite = b => b.pose.q.every(Number.isFinite) && b.pose.hips.every(Number.isFinite) && Object.values(b.face).every(Number.isFinite);
const rec = l => ({ id: l.id, who: l.speaker, mood: l.mood, text: l.text, t: 0, dur: l.duration, ch: l.chapter });

test('assets fit the budget', () => {
  let n = statSync(new URL('../anims.bin', dir)).size;
  for (const f of readdirSync(dir)) n += statSync(new URL(f, dir)).size;
  assert.ok(n < 3e6, `${n} bytes`);
});

test('every clip decodes to unit rotations', () => {
  const f = new Frame();
  for (const c of Object.values(lib.clips)) {
    lib.sample(c, c.dur * 0.37, f);
    for (let i = 0; i < f.q.length; i += 4) assert.ok(Math.abs(Math.hypot(f.q[i], f.q[i + 1], f.q[i + 2], f.q[i + 3]) - 1) < 0.01, c.name);
    assert.ok(f.mid[1] > -0.1 && f.mid[1] < 1.6, `${c.name} ${f.mid[1]}`);
    if (c.k === 'move') assert.ok(c.stride > 0.5, c.name);
  }
});

test('every clip a persona names exists', () => {
  const names = [...Object.values(SAY).flat(), ...Object.values(LISTEN)];
  for (const p of Object.values(PEOPLE)) for (const k of ['idle', 'sit', 'table', 'listen', 'fidget', 'sitFidget']) names.push(...(p[k] || [])), names.push(...Object.values(p.say || {}).flat());
  for (const n of names) assert.ok(lib.get(n), n);
});

test('every visible line has lip sync', () => {
  const packs = {};
  for (const l of lines) {
    const pk = packs[l.chapter] ||= read(`lips${l.chapter}.bin`);
    assert.deepEqual(pk.vis, VISEMES); assert.deepEqual(pk.moods, MOODS); assert.deepEqual(pk.cues, CUES); assert.deepEqual(pk.flags, FLAGS);
    assert.ok(STORY[l.mood], l.mood);
    const m = pk.lines[l.id]; assert.ok(m, l.text);
    if (!bodies.has(l.body)) continue;
    const L = new Line(l.id, m, pk); assert.ok(L.n > 1, l.text);
    assert.ok(L.T[L.n - 1] <= l.duration + 0.3, l.text);
  }
});

test('lips close on m, b and p and rest after the line', () => {
  const l = lines.find(l => l.text.startsWith('Maybe the bloodsucker')), pk = read(`lips${l.chapter}.bin`), L = new Line(l.id, pk.lines[l.id], pk);
  const v = new Float32Array(NV), i = L.V.indexOf(1);
  L.visemes((L.T[i] + L.E[i]) / 2 - A.lipLeadS, v); assert.ok(v[1] > 0.7, `PP ${v[1]}`);
  assert.equal(L.visemes(L.dur + 1, v), 0);
});

test('every pose and act stays finite', () => {
  for (const who of ['susan', 'ike', 'sarasti', 'bates', 'robert']) {
    const b = make(who);
    for (const pose of ['idle', 'sit', 'lie', 'dead', 'curl', 'seize', 'pull', 'gawk', 'point', 'crouch', 'brace', 'idle']) { run(b, 0.5, { pose, seat: pose === 'sit' ? 0.48 : undefined }); assert.ok(finite(b), `${who} ${pose}`); }
    for (const c of ['punch', 'stagger', 'getup']) { b.actor.act(c); run(b, 0.6, { pose: 'idle' }); assert.ok(finite(b), c); }
    for (const pose of ['float', 'curl', 'dead']) { run(b, 0.5, { pose, air: true, speed: pose === 'float' ? 3 : 0 }); assert.ok(finite(b), pose); }
    run(b, 1, { pose: 'idle', speed: 1.6 }); run(b, 0.5, { pose: 'idle', speed: 4.6 }); assert.ok(finite(b));
  }
});

test('seated hips rest on the seat and feet on the floor', () => {
  for (const seat of [0.42, 0.5]) {
    const b = make('ike', 1.85); run(b, 0.5, { pose: 'sit', seat });
    const S = b.actor.S, m = S.getMid(new THREE.Vector3());
    assert.ok(m.y > seat + 0.05 && m.y < seat + 0.16, `hips ${m.y}`);
    assert.ok(Math.abs(S.wp[K.ftL].y - S.ankle) < 0.12, `foot ${S.wp[K.ftL].y}`);
  }
});

test('planted feet hold still while the body turns', () => {
  const b = make('jim'); run(b, 0.5, { pose: 'idle' });
  const at = () => b.bone('ftL').getWorldPosition(new THREE.Vector3()), p0 = at();
  b.root.rotation.y = 0.2; run(b, 0.2, { pose: 'idle' });
  assert.ok(at().distanceTo(p0) < 0.02);
});

test('eyes lead the head toward a new target', () => {
  const b = make('susan'); const s = { pose: 'idle', lookAt: new THREE.Vector3(0, 1.6, 2) }; run(b, 1, s);
  b.actor.avT = 0; s.lookAt = new THREE.Vector3(2, 1.6, 1.5);
  run(b, 0.07, s);
  assert.ok(b.gaze.yaw > 0.3, `eyes ${b.gaze.yaw}`); assert.ok(b.actor.hy.x < 0.3, `head ${b.actor.hy.x}`);
  run(b, 1.5, s); assert.ok(b.actor.hy.x > 0.5);
});

test('speaking moves the mouth and changes the Gang\'s bearing', async () => {
  const l = lines.find(l => l.speaker === 'sascha' && l.body === 'susan'); await speech.use(l.chapter);
  const b = make('susan'); let open = 0; const s = { pose: 'idle', line: rec(l), talk: true };
  for (let i = 0; i < 45; i++) { run(b, 1 / 30, s); open = Math.max(open, b.actor.face.open); }
  assert.ok(open > 0.2); assert.equal(b.intent.who, 'sascha'); assert.ok(b.intent.speaking);
});

test('Cunningham keeps a blank face', async () => {
  const l = lines.find(l => l.speaker === 'robert'); await speech.use(l.chapter);
  const b = make('robert'); run(b, 1, { pose: 'idle', line: rec(l), talk: true });
  assert.ok(b.face.browInnerUp < 0.15 && b.face.mouthSmileL < 0.15 && b.face.browDownL < 0.15);
});

test('the same seed gives the same performance', () => {
  const a = make('ike'), b = make('ike'); run(a, 2, { pose: 'idle' }); run(b, 2, { pose: 'idle' });
  assert.deepEqual([...a.pose.q], [...b.pose.q]);
});
