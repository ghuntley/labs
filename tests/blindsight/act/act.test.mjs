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

test('gestures vary, mostly use one hand and leave rests between', async () => {
  const { plan } = await import('../../../games/blindsight/js/gfx/act/gestures.js');
  const { persona } = await import('../../../games/blindsight/js/gfx/act/persona.js');
  const { rng } = await import('../../../games/blindsight/js/util.js');
  const r = rng(5), mem = { recent: [], hand: null }, kinds = new Set(), packs = {};
  let n = 0, both = 0, busy = 0, total = 0, still = 0, count = 0, prev = null;
  for (const l of lines.filter(l => l.body === 'susan' || l.body === 'ike')) {
    const pk = packs[l.chapter] ||= read(`lips${l.chapter}.bin`), L = new Line(l.id, pk.lines[l.id], pk);
    const G = plan(L, persona(l.body, l.speaker), r, mem, 0);
    total += L.dur; count++; if (!G.length) still++;
    G.forEach((g, i) => {
      n++; both += g.both; busy += g.t1 - g.t0; kinds.add(g.n);
      if (i) assert.ok(g.t0 - G[i - 1].t1 >= A.gestureOutS + A.gestureRestMinS * 0.7 - 1e-6);
      if (g.n !== 'self') assert.notEqual(g.n, prev);
      prev = g.n;
    });
  }
  assert.ok(kinds.size >= 12, `${kinds.size} kinds`);
  assert.ok(both / n < 0.15, `${both}/${n} two-handed`);
  assert.ok(busy / total > 0.08 && busy / total < 0.4, `busy ${busy / total}`);
  assert.ok(still / count > 0.15, 'some lines pass without a gesture');
});

test('every gesture poses finitely', async () => {
  const { MOVES } = await import('../../../games/blindsight/js/gfx/act/gestures.js');
  for (const pose of ['idle', 'sit']) {
    const b = make('ike'); run(b, 0.1, { pose });
    for (const [n, move] of Object.entries(MOVES)) { b.actor.move1 = { n, move, t0: 0, at: 0.4, t1: 1, hand: 1, both: !!move.both, amp: 1, jx: 0, jy: 0, clock: 0.2 }; run(b, 0.3, { pose }); assert.ok(finite(b), n); }
  }
});

test('blinks stay apart and the resting face keeps its eyes open', async () => {
  const mine = lines.filter(l => l.speaker === 'susan' && l.body === 'susan').slice(0, 12);
  const b = make('susan'); let shut = 0, n = 0, blinks = 0, last = -9, was = false;
  for (const l of mine) {
    await speech.use(l.chapter); const s = { pose: 'idle', line: rec(l), talk: true, lookAt: new THREE.Vector3(0.3, 1.6, 2) };
    for (let i = 0; i < l.duration * 30; i++) {
      run(b, 1 / 30, s); n++; const on = b.face.eyeBlinkL > 0.5; if (on) shut++;
      if (on && !was) { if (n / 30 - last > 0.6) { assert.ok(n / 30 - last > A.blinkGapS * 0.9 || b.actor.P.id !== 'susan', `blink after ${n / 30 - last}`); last = n / 30; blinks++; } }
      was = on;
    }
  }
  assert.ok(shut / n < 0.06, `eyes shut ${shut / n}`); assert.ok(blinks > 2);
  run(b, 8, { pose: 'idle' }); b.actor.face.noBlink = true; run(b, 1, { pose: 'idle' });
  assert.ok(b.face.eyeBlinkL < 0.01 && b.face.browInnerUp < 0.05 && b.face.eyeSquintL < 0.1);
});

test('Sarasti drops his steepled fingers when things are pressing', async () => {
  const l = lines.find(l => l.text.startsWith('Time to go')); await speech.use(l.chapter);
  const b = make('sarasti', 2); run(b, 1, { pose: 'idle' }); assert.equal(b.actor.hold, 'steeple');
  run(b, 1, { pose: 'idle', line: rec(l), talk: true }); assert.ok(b.actor.holdW < 0.1);
  const c = make('sarasti', 2); c.actor.ctx.alarm = () => 1; run(c, 0.5, { pose: 'idle' }); assert.equal(c.actor.hold, null);
});
