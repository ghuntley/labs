// Faces stay where cameras look for them: measures (facePoint - actor.eye) and how far the face turns from the lens.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';
import * as H from '../beasts/harness.mjs';
import { Actor } from '../../../games/shrek-the-third/core/actor.js';
import { EMOTIONS, CLIPS } from '../../../games/shrek-the-third/core/vocab.js';
import { guessLips } from '../../../games/shrek-the-third/audio/lips.js';
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { headOf, newHead, expected, soft } from '../../../games/shrek-the-third/motion/frame.js';
import { C } from '../../../games/shrek-the-third/beasts/rt/pose.js';

const hero = process.env.S3_HERO && H.makeHeroCast, K = await (hero ? H.makeHeroCast(1) : H.makeCast(0));
if (hero) await K.preload(['shrek', 'fiona', 'puss', 'artie', 'charming']);
const eyeOf = Object.getOwnPropertyDescriptor(Actor.prototype, 'eye').get;
const dt = 1 / 20, f2 = v => v.toFixed(3);
const LINE = 'I never asked for any of this. You promised me it would be different this time!';
const LEADS = ['shrek', 'fiona', 'artie', 'charming', 'snow', 'merlin', 'puss', 'doris'];
const pct = (v, p) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const mean = v => v.reduce((a, b) => a + b, 0) / v.length;

// A character in a fixed close-up aimed at actor.eye, framed as g.cam.frame does.
function stage(id, o = {}) {
  const g = { actors: new Map(), line: null, cine: true }, V = { figs: new Map() };
  const s = H.spawn(K, id, { data: { still: true }, ...o, ctx: { g, V } }), real = new Actor({}, 'x', id, { scale: o.scale });
  s.a.frame = real.frame; Object.defineProperty(s.a, 'eye', { get() { return eyeOf.call(this); } });
  g.actors.set(s.a.id, s.a); V.figs.set(s.a, { fig: s.f });
  const k = s.a.frame, e = s.a.eye, look = [e[0], e[1] - 0.05 * k, e[2]], ang = o.angle ?? 0.35;
  g.cam = { mode: 'shot', kind: 'close', subject: s.a, cuts: 1, fov: 32, look, pos: [look[0] + Math.sin(ang) * 1.25 * k, look[1] + (o.lift ?? 0.05) * k, look[2] + Math.cos(ang) * 1.25 * k] };
  if (o.unframed) { g.cam = undefined; g.cine = false; }
  s.g = g; s.k = k; s.step(0.4, dt);
  return s;
}
const v = new THREE.Vector3(), fw = new THREE.Vector3(), rt = new THREE.Vector3(), to = new THREE.Vector3();
// Offsets in frame metres (metres for a 1.8 m person) and angles in radians; bow > 0 looks below the lens.
function read(s) {
  const f = s.f, e = s.a.eye, q = f.S.wq[f.rig.head];
  f.root.updateMatrixWorld(true); f.root.localToWorld(v.fromArray(f.facePoint()));
  fw.set(0, 0, 1).applyQuaternion(q); rt.set(1, 0, 0).applyQuaternion(q);
  const c = s.g.cam?.pos || [e[0], e[1], e[2] + 2]; to.set(c[0] - v.x, c[1] - v.y, c[2] - v.z);
  const pitch = -Math.asin(fw.y);
  return { dy: (v.y - e[1]) / s.k, dx: Math.hypot(v.x - e[0], v.z - e[2]) / s.k, pitch, bow: Math.atan2(to.y, Math.hypot(to.x, to.z)) + pitch, yaw: Math.atan2(fw.x, fw.z), roll: Math.asin(rt.y) };
}
function say(s, emo, o = {}) {
  const line = s.a.speaking = s.g.line = { id: (o.id || 'l.') + emo, t: 0, dur: o.dur || 3, emo, int: o.int ?? 0.9, text: o.text || LINE, actorRef: s.a };
  const out = [];
  for (let t = 0; t < (o.sec || 2); t += dt) { line.t += dt; guessLips(line); s.a.talk = line.lips.open; s.step(dt, dt); if (t > 0.3) out.push(read(s)); }
  s.a.speaking = s.g.line = null; s.a.talk = 0;
  return out;
}
const keyed = fn => { K.motion.enable(false); try { return fn(); } finally { K.motion.enable(true); } };
const end = s => { assert.ok(H.finite(s.f) && !s.f.moOff, `${s.a.cast} stayed sound`); s.f.dispose(); };
// Where the keyed stance puts this face.
const rest = (id, o) => keyed(() => { const s = stage(id, o); const r = []; for (let i = 0; i < 10; i++) { s.step(0.1, 0.1); r.push(read(s)); } s.f.dispose(); return { dy: mean(r.map(x => x.dy)), dx: mean(r.map(x => x.dx)), pitch: mean(r.map(x => x.pitch)) }; });

test('the quick head estimate matches the solved skeleton', () => {
  for (const id of ['shrek', 'artie', 'puss']) for (const base of ['idle', 'sit', 'sit_floor']) {
    const s = stage(id, { base, lookAt: [1, 1.2, 2] }); say(s, 'angry', { sec: 0.6 });
    const f = s.f, h = headOf(f, f.P, newHead(), f.rig.lookYaw, f.rig.lookPitch), p = new THREE.Vector3(...f.facePoint());
    assert.ok(h.p.distanceTo(p) < 0.01 * f.height, `${id} ${base}: off by ${f2(h.p.distanceTo(p))}`);
    assert.ok(expected(f, s.a, new THREE.Vector3()).distanceTo(new THREE.Vector3(...s.a.eye)) < 1e-6);
    end(s);
  }
  assert.equal(soft(0.1, 1), 0.1); assert.ok(soft(50, 1) <= 1 && soft(-50, 1) >= -1 && soft(0.8, 1) < 0.8);
});

test('heads hold their place through every emotion', () => {
  const all = [];
  for (const id of LEADS) {
    const r0 = rest(id), s = stage(id);
    for (const emo of EMOTIONS) {
      const r = say(s, emo, { sec: 1.4 }), low = Math.min(...r.map(x => x.dy)) - r0.dy, high = Math.max(...r.map(x => x.dy)) - r0.dy, far = Math.max(...r.map(x => x.dx)) - r0.dx;
      for (const x of r) all.push({ ...x, d: x.dy - r0.dy });
      assert.ok(low > -0.07, `${id} ${emo}: face sank ${f2(-low)} m`);
      assert.ok(high < 0.09, `${id} ${emo}: face rose ${f2(high)} m`);
      assert.ok(far < 0.13, `${id} ${emo}: face wandered ${f2(far)} m`);
    }
    end(s);
  }
  assert.ok(pct(all.map(x => x.d), 0.1) > -0.04, `10th percentile ${f2(pct(all.map(x => x.d), 0.1))}`);
  assert.ok(pct(all.map(x => x.dy), 0.1) > -0.12, `10th percentile below actor.eye ${f2(pct(all.map(x => x.dy), 0.1))}`);
});

test('faces neither bow nor tip away from the lens', () => {
  for (const id of ['shrek', 'artie', 'fiona', 'charming', 'hook']) for (const [emo, n] of [['sad', 3], ['heartbroken', 2], ['embarrassed', 2], ['crying', 1], ['pained', 1], ['surprised', 3], ['proud', 2], ['theatrical', 2], ['furious', 2]]) {
    const s = stage(id);
    for (let i = 0; i < n; i++) {
      const r = say(s, emo, { id: 'b' + i, int: 1, sec: 1.6 }), bow = Math.max(...r.map(x => x.bow)), tip = Math.min(...r.map(x => x.bow)), roll = Math.max(...r.map(x => Math.abs(x.roll)));
      assert.ok(bow < 0.36, `${id} ${emo}: bowed ${f2(bow)} rad below the lens`);
      assert.ok(tip > -0.32, `${id} ${emo}: tipped ${f2(-tip)} rad above the lens`);
      assert.ok(roll < 0.24, `${id} ${emo}: tilted ${f2(roll)} rad`);
    }
    end(s);
  }
  // sorrow still shows
  const at = emo => { const s = stage('fiona'); const p = mean([0, 1, 2].flatMap(i => say(s, emo, { id: 'm' + i, sec: 1.5 })).map(x => x.pitch)); end(s); return p; };
  assert.ok(at('heartbroken') > at('neutral') + 0.05, 'a heartbroken head still hangs a little');
});

test('a gaze far below the lens is shared with the eyes', () => {
  const s = stage('artie', { lookAt: [0.3, 0.4, 1.2] }); const r = say(s, 'sad');
  assert.ok(Math.max(...r.map(x => x.bow)) < 0.5); assert.ok(mean(r.map(x => x.pitch)) > 0.1, 'still looks down');
  end(s);
});

test('a steep upward gaze and stances with a hung head stay readable', () => {
  const s = stage('rumple', { base: 'idle_angry', lookAt: [0.3, 2.6, 1.6] }); const r = say(s, 'annoyed');
  assert.ok(Math.min(...r.map(x => x.bow)) > -0.36, `tipped ${f2(Math.min(...r.map(x => x.bow)))} rad`); end(s);
  for (const [id, base] of [['artie', 'idle_sad'], ['fiona', 'hold_baby']]) {
    const q = stage(id, { base }), m = []; for (let i = 0; i < 20; i++) { q.step(0.1, 0.1); m.push(read(q).pitch); }
    const p = mean(m); assert.ok(p > 0.12 && p < 0.45, `${id} ${base}: head at ${f2(p)} rad`); end(q);
  }
});

test('seated heads stay at the expected height', () => {
  for (const id of ['shrek', 'artie', 'fiona', 'snow', 'doris', 'lancelot', 'puss', 'merlin']) for (const base of ['sit', 'sit_floor', 'sit_talk', 'kneel']) {
    const o = { base, data: { still: true, ...(base === 'sit' ? { seat: 0.45 } : {}) } }, r0 = rest(id, o);
    for (const unframed of [false, true]) {
      const s = stage(id, { ...o, unframed, seed: 3 }), r = [];
      for (let i = 0; i < 30; i++) { s.step(0.1, 0.1); r.push(read(s)); }
      for (const emo of ['heartbroken', 'embarrassed', 'angry']) r.push(...say(s, emo, { sec: 1.2 }));
      const low = Math.min(...r.map(x => x.dy)) - r0.dy, far = Math.max(...r.map(x => x.dx)) - r0.dx, bow = Math.max(...r.map(x => x.pitch));
      assert.ok(low > -0.07, `${id} ${base}: face sank ${f2(-low)} m`);
      assert.ok(far < 0.13, `${id} ${base}: face wandered ${f2(far)} m`);
      assert.ok(bow < 0.42, `${id} ${base}: bowed ${f2(bow)} rad`);
      end(s);
    }
  }
});

test('idles and lingering moods keep the head up', () => {
  for (const id of ['snow', 'shrek', 'artie', 'fiona', 'witch', 'cyclops']) for (let seed = 1; seed <= 4; seed++) {
    const r0 = rest(id, { seed }), s = stage(id, { seed, data: {} }); let low = 9;
    for (let i = 0; i < 80; i++) { s.step(0.1, 0.1); low = Math.min(low, read(s).dy - r0.dy); assert.ok(!s.f.st.fidget, 'no fidgeting in a close-up'); }
    say(s, 'heartbroken', { sec: 1 });
    for (let i = 0; i < 40; i++) { s.step(0.1, 0.1); low = Math.min(low, read(s).dy - r0.dy); }
    assert.ok(low > -0.07, `${id} #${seed}: face sank ${f2(-low)} m`);
    end(s);
  }
});

test('gestures played over a line keep the face in shot', () => {
  for (const id of ['shrek', 'artie', 'gwen']) for (const clip of ['nod', 'sigh', 'laugh', 'shrug', 'gasp', 'plead', 'disgusted', 'facepalm', 'point', 'present', 'fist_pump', 'cheer_once', 'recoil', 'tantrum', 'celebrate', 'scratch']) {
    const r0 = rest(id), s = stage(id); H.play(s.a, clip);
    const r = say(s, 'sad', { sec: CLIPS[clip].dur }), low = Math.min(...r.map(x => x.dy)) - r0.dy, bow = Math.max(...r.map(x => Math.abs(x.bow)));
    assert.ok(low > -0.14, `${id} ${clip}: face sank ${f2(-low)} m`); assert.ok(bow < 0.6, `${id} ${clip}: face turned ${f2(bow)} rad from the lens`);
    end(s);
  }
});

test("Snow White's war cry is upright with the face to the lens", () => {
  for (const sneak of [false, true]) {
    const r0 = rest('snow:battle', { sneak }), s = stage('snow:battle', { sneak });
    const act = H.play(s.a, 'roar'); s.a.speaking = s.g.line = { id: 'garden.4', t: 0, dur: 1.8, emo: 'furious', int: 1, text: 'Get them, my darlings!', actorRef: s.a };
    const r = []; let span = 0, lean = 0;
    while (act.t < 1.4) { s.a.speaking.t += dt; guessLips(s.a.speaking); s.step(dt, dt); if (act.t > 0.5) { r.push(read(s)); span = Math.max(span, s.at('handL').distanceTo(s.at('handR'))); const P = s.f.P; lean = Math.max(lean, P[C.hrx] + P[C.sx] + P[C.cx]); } }
    for (const x of r) {
      assert.ok(Math.abs(x.dy) < 0.1 && x.dy - r0.dy > -0.08, `face at ${f2(x.dy)} m`);
      assert.ok(Math.abs(x.bow) < 0.2 && Math.abs(x.yaw) < 0.3, `face turned ${f2(x.bow)}, ${f2(x.yaw)}`);
    }
    assert.ok(lean < 0.15, `torso leans ${f2(lean)} rad`); assert.ok(span > 1.1, `arms span ${f2(span)} m`);
    end(s);
  }
  // everyone else keeps the bellow
  for (const id of ['shrek', 'charming']) { const s = stage(id); H.play(s.a, 'roar'); s.step(0.9, dt); assert.ok(s.f.P[C.jaw] > 0.8 && s.at('handL').y < s.at('head').y, id); end(s); }
});

test('bows are left free and the hold returns smoothly', () => {
  const s = stage('artie'); const r0 = read(s); H.play(s.a, 'bow'); let low = 0;
  for (let i = 0; i < 16; i++) { s.step(0.05, 0.05); low = Math.min(low, read(s).dy - r0.dy); }
  assert.ok(low < -0.2, 'a bow still bows');
  s.step(0.7, 1 / 60); let prev = read(s).dy, jump = 0;
  for (let i = 0; i < 60; i++) { s.step(1 / 60, 1 / 60); const y = read(s).dy; jump = Math.max(jump, Math.abs(y - prev)); prev = y; }
  assert.ok(jump < 0.01 && Math.abs(prev - r0.dy) < 0.06, `settles back (${f2(jump)})`);
  end(s);
  const off = stage('shrek', { data: { still: true, frame: false } }); say(off, 'sad', { sec: 0.5 }); assert.equal(off.f.mo.fr.held, 0); end(off);
});

test('faces in a real conversation stay near actor.eye', async () => {
  const run = async () => {
    const figs = new Map(), V = { figs, props: new Map() }, out = []; let n = 0;
    await autoplay('fire-of-truth', { beat: 4, single: true, limit: 60, each(g) {
      if (g.realTime > 45 || n++ % 3) return;
      const ctx = { V, g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 2, held: {} };
      for (const a of g.actors.values()) {
        if (a.cast !== 'shrek' && a.cast !== 'artie') continue;
        let f = figs.get(a); if (!f) figs.set(a, f = { fig: K.create(`${a.cast}:${a.costume}`, { seed: a.seed, lod: 0, actor: a }) });
        f.fig.root.position.fromArray(a.pos); f.fig.root.rotation.set(0, a.yaw, 0);
        if (a.speaking) guessLips(a.speaking);
        f.fig.update(0.1, a, ctx);
        if (g.cam.subject === a && g.cam.mode === 'shot') { f.fig.root.updateMatrixWorld(true); out.push(f.fig.root.localToWorld(v.fromArray(f.fig.facePoint())).y - a.eye[1]); }
      }
    } });
    for (const f of figs.values()) f.fig.dispose();
    return out;
  };
  const on = await run(); K.motion.enable(false); const off = await run(); K.motion.enable(true);
  assert.ok(on.length > 50);
  assert.ok(pct(on, 0.1) > pct(off, 0.1) - 0.03, `10th percentile ${f2(pct(on, 0.1))} m against ${f2(pct(off, 0.1))} m keyed`);
});
