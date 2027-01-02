// Motion: the clip library, the animator, contact and coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const G = '../../../games/the-dark-forest/';
const asset = f => new URL(G + 'assets/' + f, import.meta.url);
const read = f => { const b = gunzipSync(readFileSync(asset(f))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const { decode } = await import(G + 'js/pack.js');
const { AnimLib, Pose, TRACKS, TI, NT } = await import(G + 'js/anim.js');
const { Animator, shared } = await import(G + 'js/areas/motion/animator.js');
const { Body } = await import(G + 'js/areas/motion/kin.js');
const A = await import(G + 'js/areas/motion/acting.js');
const { POSE } = await import(G + 'js/areas/motion/poses.js');
const C = await import(G + 'js/areas/motion/camera.js');
const { Space } = await import(G + 'js/areas/motion/space.js');
const THREE = await import(G + 'js/gfx/three.js');

const lib = new AnimLib(read('anims.bin')).add(read('motion/more.bin'));
// A reference skeleton.
const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'thumbL', 'thumb2L', 'indexL', 'index2L', 'fingersL', 'fingers2L', 'shoulderR', 'upperArmR', 'foreArmR', 'handR', 'thumbR', 'thumb2R', 'indexR', 'index2R', 'fingersR', 'fingers2R', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'];
const def = { J: [-0.0, 0.933, 0.0, 0.0, 1.024, -0.033, 0.0, 1.167, -0.025, 0.0, 1.3, -0.04, 0.0, 1.5, 0.008, 0.0, 1.596, 0.051, 0.023, 1.423, 0.018, 0.188, 1.392, 0.012, 0.441, 1.392, 0.012, 0.698, 1.392, 0.012, 0.739, 1.387, 0.039, 0.764, 1.379, 0.059, 0.81, 1.387, 0.041, 0.838, 1.387, 0.041, 0.802, 1.39, -0.008, 0.832, 1.39, -0.008, -0.023, 1.423, 0.018, -0.188, 1.392, 0.012, -0.441, 1.392, 0.012, -0.698, 1.392, 0.012, -0.739, 1.387, 0.039, -0.764, 1.379, 0.059, -0.81, 1.387, 0.041, -0.838, 1.387, 0.041, -0.802, 1.39, -0.008, -0.832, 1.39, -0.008, 0.112, 0.923, -0.011, 0.112, 0.502, -0.011, 0.112, 0.071, -0.011, 0.116, 0.009, 0.113, -0.112, 0.923, -0.011, -0.112, 0.502, -0.011, -0.112, 0.071, -0.011, -0.116, 0.009, 0.113], bones: BONES, bi: Object.fromEntries(BONES.map((b, i) => [b, i])), eye: [0.0, 1.6427, 0.1308], height: 1.76, name: 'civ1' };
const make = (id = 'civ1', o = {}) => new Animator(lib, { ...def, name: id }, { seed: 3, id, ...o });
const run = (a, s, sec, each) => { for (let i = 0; i < sec * 30; i++) { s.at = (s.at || 0) + 1 / 30; a.update(1 / 30, s); each?.(a); } return a; };
const finite = p => p.q.every(Number.isFinite) && p.root.every(Number.isFinite) && p.h.every(Number.isFinite);

test('the library holds every clip the game asks for and fits its budget', () => {
  const old = 'idle talk walk march jog run sit sittalk interact pickup kneel crouch sneak push reach cast hit punch fall getup knock fold no yes phone eat carry throw dance jump ride stagger lunge call lean swim shamble slump work hold'.split(' ');
  for (const n of old) assert.ok(lib.has(n), n);
  for (const f of Object.values(A.FAMILY)) for (const n of [...f.talk, ...f.listen]) assert.ok(lib.has(n), n);
  for (const l of Object.values(A.GESTURE)) for (const n of l) assert.ok(lib.has(n), n);
  for (const [k, p] of Object.entries(POSE)) assert.ok(lib.has(p.clip) || shared().poses[p.clip], k);
  let bytes = statSync(asset('anims.bin')).size;
  for (const f of readdirSync(asset('motion'), { recursive: true })) { const s = statSync(asset('motion/' + f)); if (s.isFile()) bytes += s.size; }
  assert.ok(bytes < 5.23e6, `${bytes} bytes`);
});

test('clips are sound and loops close', () => {
  const p = new Pose(), q = new Pose();
  for (const c of Object.values(lib.clips)) {
    assert.ok(c.frames > 1 && c.dur > 0, c.name);
    for (let i = 0; i <= 8; i++) assert.ok(finite(lib.sample(c, c.dur * i / 8, p)), c.name);
    if (c.kind === 'loco') assert.ok(c.v > 0.3 && c.v < 9, c.name);
    if (c.loop && c.kind !== 'old' && c.kind !== 'loco') {
      lib.sample(c, 0, p); lib.sample(c, c.dur - 1 / c.fps, q);
      for (let i = 0; i < NT * 4; i += 4) assert.ok(Math.abs(p.q[i] * q.q[i] + p.q[i + 1] * q.q[i + 1] + p.q[i + 2] * q.q[i + 2] + p.q[i + 3] * q.q[i + 3]) > 0.95, `${c.name} seam at ${TRACKS[i / 4]}`);
    }
  }
});

test('every mood has a family and moods choose different takes', () => {
  const src = readFileSync(new URL('../voice/moods.py', import.meta.url), 'utf8').split('HOT')[0];
  const moods = [...src.matchAll(/^\s+'(\w+)':/gm)].map(m => m[1]); assert.ok(moods.length >= 30);
  for (const m of moods) if (m !== 'tell' && m !== 'title') assert.notEqual(A.familyOf(m), 'tell', m);
  const who = A.persona('civ1'); let k = 0; const r = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
  assert.ok(A.pickTalk(lib, who, 'angry', r).startsWith('talk_angry'));
  assert.equal(A.pickTalk(lib, who, 'sad', r), 'talk_sad');
  assert.ok(A.pickTalk(lib, A.persona('yan'), 'calm', r).endsWith('_f'));
});

test('speech has beats', () => {
  const s = A.shapeOf(null, 'The universe is a dark forest. Every civilization is an armed hunter, stalking through the trees.');
  assert.ok(s.beats.length >= 3 && s.dur > 2);
  const d = Uint8Array.from({ length: 100 }, (_, i) => (1 << 4) | (i % 25 < 12 ? 12 : 0));
  assert.ok(A.shapeOf({ d, hz: 25 }).beats.length >= 3);
});

test('every pose plays without breaking', () => {
  const names = ['idle', 'float', 'sit', ...Object.keys(POSE), ...Object.keys(shared().poses), ...Object.keys(lib.clips).filter(n => !n.endsWith('_f'))];
  for (const pose of names) { const a = run(make(), { pose, talk: true, line: { t: 'Hello there, friend.', m: 'warm' }, mood: 'warm', look: 0.4, world: { x: 0, y: 0, z: 0, yaw: 0 } }, 0.3); assert.ok(finite(a.cur), pose); }
  for (const g of ['laugh', 'shrug', 'whisper', 'shout', 'nod', 'shake', 'sigh']) for (const pose of ['idle', 'sit', 'float']) assert.ok(finite(run(make('shi'), { pose, talk: true, gesture: g, line: { t: 'Well.' }, mood: 'joke' }, 0.5).cur));
});

test('changes of state do not pop', () => {
  const a = run(make(), { pose: 'idle' }, 1), prev = new Pose().copy(a.cur); let worst = 0;
  const watch = a => { for (let i = 0; i < NT * 4; i += 4) worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(prev.q[i] * a.cur.q[i] + prev.q[i + 1] * a.cur.q[i + 1] + prev.q[i + 2] * a.cur.q[i + 2] + prev.q[i + 3] * a.cur.q[i + 3])))); prev.copy(a.cur); };
  run(a, { pose: 'idle', talk: true, line: { t: 'This cannot be allowed to continue.' }, mood: 'angry' }, 1, watch);
  assert.ok(worst < 0.6, `${worst} rad in a frame`);
});

test('feet stay planted while standing and meet sloping ground', () => {
  const a = make('civ1'), s = { pose: 'idle', world: { x: 0, y: 0, z: 0, yaw: 0 } }; run(a, s, 1);
  const b = new Body(def), at = () => b.fk(a.cur).at('footL').slice(), p0 = at();
  run(a, s, 1); const p1 = at(); assert.ok(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) < 0.01);
  const c = run(make(), { pose: 'idle', world: { x: 0, y: 0, z: 0, yaw: 0 }, ground: x => x * 0.3 }, 1); b.fk(c.cur);
  assert.ok(b.at('footL')[1] - b.at('footR')[1] > 0.03);
});

test('turning on the spot takes steps', () => {
  const a = make(), s = { pose: 'idle', world: { x: 0, y: 0, z: 0, yaw: 0 } }; run(a, s, 0.5); let stepped = false;
  run(a, s, 2, a => { s.world.yaw = Math.min(1.5, s.world.yaw + 0.08); if (a.feet.some(f => f.step >= 0)) stepped = true; });
  assert.ok(stepped);
});

test('seated hips follow the seat and the head finds its target', () => {
  const b = new Body(def), y = seat => { const a = run(make(), { pose: 'sit', seat }, 0.5); b.lift = a.lift; return b.fk(a.cur).at('hips')[1]; };
  assert.ok(Math.abs(y(0.6) - y(0.4) - 0.2) < 0.02); b.lift = 0;
  const a = run(make(), { pose: 'idle', look: 0.9, steady: true }, 2); b.fk(a.cur);
  const q = b.W[TI.head], fx = 2 * (q[0] * q[2] + q[3] * q[1]), fz = 1 - 2 * (q[0] * q[0] + q[1] * q[1]);
  assert.ok(Math.abs(Math.atan2(fx, fz) - 0.9) < 0.25);
});

test('walking keeps pace with the ground', () => {
  const a = make(); run(a, { speed: 1.4 }, 1); const p0 = a.phase; run(a, { speed: 1.4 }, 0.2);
  const rate = ((a.phase - p0 + 1) % 1) / 0.2; assert.ok(rate > 0.6 && rate < 1.4, `${rate} strides a second`);
});

test('limbs reach their targets', () => {
  const b = new Body(def), p = lib.sample('idle', 0, new Pose()); b.fk(p);
  const t = [0.25, 1.2, 0.35]; b.reach(p, 2, t, [0.5, -1, 0]); b.fk(p);
  assert.ok(Math.hypot(...b.at('handL').map((v, i) => v - t[i])) < 0.01);
});

test('coverage keeps to one side of the line and frames both ways up', () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const a = { id: 'a', x: 0, z: 0 }, b = { id: 'b', x: 2, z: 0 }, S = { a, eye: V(0, 1.6, 0), h: 1.75 }, O = { a: b, eye: V(2, 1.6, 0), h: 1.75 };
  for (const aspect of [16 / 9, 9 / 19.5]) {
    const env = { aspect, people: [S, O], free: (p, q) => p.distanceTo(q), settle() {} }, D = new C.Director(5);
    const s1 = D.sideFor(a, b, () => 1), s2 = D.sideFor(b, a, () => 1); assert.equal(s1, -s2);
    for (const size of Object.keys(C.SIZES)) {
      const o1 = { size, side: s1, face: Math.PI / 2 }, o2 = { size, side: s2, face: -Math.PI / 2 };
      for (const [x, y] of [[C.single(env, S, o1), C.single(env, O, o2)], [C.over(env, S, O, o1), C.over(env, O, S, o2)], [C.two(env, S, O, o1), C.two(env, O, S, o2)]]) {
        assert.ok(x && y && Math.sign(x.pos.z) === Math.sign(y.pos.z));
        const cam = new THREE.PerspectiveCamera(x.fov, aspect, 0.1, 100); cam.position.copy(x.pos); cam.lookAt(x.look); cam.updateMatrixWorld();
        const e = S.eye.clone().project(cam); assert.ok(Math.abs(e.x) < 0.9 && e.y > -0.2 && e.y < 0.9, `${x.kind} ${size} ${e.x} ${e.y}`);
      }
    }
  }
});

test('cameras stop at walls', () => {
  const S = new Space(0, 0, 0, 6); S.tri(-5, -1, 2, 5, -1, 2, 5, 4, 2); S.tri(-5, -1, 2, 5, 4, 2, -5, 4, 2);
  const d = S.clear({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 5 }); assert.ok(d > 1.7 && d < 2.2, String(d));
  assert.equal(S.clear({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -4 }), 4);
});
