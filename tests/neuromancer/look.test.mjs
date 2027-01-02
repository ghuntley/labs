// Cinematography, light and image processing.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/neuromancer/js/gfx/three.js';
import { Sight } from '../../games/neuromancer/js/gfx/world/sight.js';
import { Director, findPlace, sizeFor, facing, swivel, SIZES } from '../../games/neuromancer/js/gfx/director.js';
import { shapeFigure, makeLight } from '../../games/neuromancer/js/gfx/world/light.js';
import { TONE, correct, remap } from '../../games/neuromancer/js/gfx/tone.js';
import { T } from '../../games/neuromancer/core/tuning.js';

const box = (x, y, z, w, h, d, kind = 'opaque') => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); g.computeBoundingBox(); const m = new THREE.Mesh(g); m.userData.kind = kind; return m; };
const clear = { sight: () => 1 };

test('lines of sight stop at solid geometry', () => {
  const wall = box(0, 1.5, 2, 6, 3, 0.2), s = new Sight([wall, box(0, 1.5, 1, 6, 3, 0.1, 'glass'), box(30, 1, 30, 1, 2, 1)]);
  const t = s.cast(0, 1.5, 0, 0, 1.5, 4);
  assert.ok(Math.abs(t * 4 - 1.9) < 0.01, String(t));
  assert.equal(s.cast(0, 1.5, 0, 0, 1.5, 1.5), 1);
  assert.equal(s.cast(0, 1.5, 0, 8, 1.5, -5), 1);
  assert.ok(s.cast(-5, 1, -3, 5, 2, 7) < 1);
  wall.visible = false; assert.equal(s.cast(0, 1.5, 0, 0, 1.5, 4), 1);
});

test('the camera finds a clear three-quarter view of a speaker', () => {
  const B = { x: 0, y: 1.6, z: 0, face: 0 }, A = { x: 0, y: 1.6, z: 2 };
  const P = findPlace(B, A, clear);
  assert.ok(P.off > 0.2 && P.off < 0.8 && !P.hit);
  // a pillar on the preferred side sends it to the other
  const s = new Sight([box(0.9, 1.5, 1.8, 1.2, 3, 1.2)]);
  const Q = findPlace(B, A, { sight: (...a) => s.cast(...a) });
  assert.equal(Q.side, -1);
  assert.equal(s.cast(Q.x, Q.y, Q.z, 0, 1.6, 0.3), 1);
});

test('strong feeling is framed closer', () => {
  const line = { text: 'I never asked for this.' };
  assert.ok(['close', 'tight'].includes(sizeFor(line, { mood: 'sad', k: 1.1 }, 3)));
  assert.equal(sizeFor(line, { mood: 'sad', k: 1.1 }, 3, true), 'medium');
  assert.ok(SIZES.tight < SIZES.close && SIZES.close < SIZES.medium && SIZES.medium < SIZES.wide);
});

test('a shot holds, pushes in slowly and keeps both speakers on one side of the line', () => {
  const D = new Director(), a = { x: 0, y: 1.6, z: 0, face: 0, pose: '' }, b = { x: 0, y: 1.6, z: 2.5, face: Math.PI, pose: '' };
  const c = { key: 'a', pair: 'p', B: a, A: b, line: { text: 'one' }, env: clear, aspect: 1.78, ceil: 9, motion: 1, keepAxis: true };
  const f0 = D.frame(c, 0); assert.ok(f0.cut);
  let f = f0; for (let i = 0; i < 600; i++) { f = D.frame(c, 1 / 60); assert.ok(!f.cut); }
  assert.ok(Math.abs(f.d / f0.d - (1 - T.talkPush)) < 0.01);
  const r = D.frame({ ...c, key: 'b', B: b, A: a, onMe: true, line: { text: 'two' } }, 0);
  assert.ok(r.cut && Math.sign(r.pos[0]) === Math.sign(f0.pos[0]));
  // with camera motion off the frame stands still
  const still = { ...c, motion: 0, key: 'c' }, s0 = D.frame(still, 0); let s1; for (let i = 0; i < 120; i++) s1 = D.frame(still, 1 / 60);
  assert.deepEqual(s0.pos, s1.pos);
});

test('seated speakers turn partway toward someone beside them', () => {
  assert.equal(swivel(0, 0, 0, { x: 0, z: 2 }), 0);
  assert.equal(swivel(0, 0, 0, { x: 2, z: -1 }), T.seatSwivelRad);
  const f = facing(0, 0, 0, { x: 2, z: 0 }, true); assert.ok(f > 1.2 && f <= Math.PI / 2);
});

test('close-ups get one key from the side the face turns to, in any room', () => {
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const at = (L, n) => lum([0, 1, 2].map(i => Math.max(0, L.sh[i] + L.sh[3 + i] * n[0] + L.sh[6 + i] * n[1] + L.sh[9 + i] * n[2]))) + L.keys.reduce((s, k) => s + lum(k.col) * Math.max(0, k.dir[0] * n[0] + k.dir[1] * n[1] + k.dir[2] * n[2]), 0);
  for (const lv of [0, 0.05, 0.5, 6]) {
    const L = makeLight(); L.sh[0] = lv; L.sh[1] = lv * 0.2; L.sh[2] = lv; L.level = lum(L.sh);
    if (lv > 0.1) L.keys.push({ dir: [0, 1, 0], col: [lv, lv, lv] });
    shapeFigure(L, [0, 0, 1], [Math.sin(0.5), Math.cos(0.5)]);
    assert.equal(L.side, 1); assert.ok(L.keys[0].dir[0] > 0.5);
    const lit = at(L, [0.8, 0, 0.6]), dark = at(L, [-0.8, 0, 0.6]);
    assert.ok(lit > dark * 2.5 && lit < 12 && dark > 0.05, `${lv}: ${lit} ${dark}`);
    const c = L.keys[0].col; assert.ok(Math.min(...c) / Math.max(...c) > 0.4);
    assert.ok([...L.sh].every(Number.isFinite));
  }
});

test('metering leaves a well exposed view alone and rescues poor ones within limits', () => {
  const good = correct(-3, -5.5, -1);
  assert.deepEqual([good.ev, good.low, good.high], [0, 1, 1]); assert.ok(Math.abs(remap(-4, good) + 4) < 1e-9);
  const dark = correct(-6, -8, -4); assert.equal(dark.ev, TONE.up); assert.ok(dark.low < 1);
  const bright = correct(0, -2, 1); assert.equal(bright.ev, -TONE.down);
  const flat = correct(-3, -3.8, -2.2);
  assert.ok(remap(-3.8, flat) < -4 && remap(-2.2, flat) > -2.1);
  for (let s = -12; s < 4; s += 0.1) assert.ok(remap(s + 0.1, flat) > remap(s, flat));
  const off = correct(-6, -6.5, -5.5, 0); assert.deepEqual([off.ev, off.low, off.high], [0, 1, 1]);
});

test('only surfaces without a pattern have their repeats broken up', async () => {
  const { loose } = await import('../../games/neuromancer/js/gfx/world/textures.js');
  const { readFileSync } = await import('node:fs');
  const lib = readFileSync(new URL('./art/world/tex.py', import.meta.url), 'utf8');
  for (const n of ['asphalt', 'sand', 'grass', 'concrete', 'plaster']) { assert.ok(loose(n)); assert.ok(lib.includes(`T('${n}'`)); }
  for (const n of ['brick', 'tiles', 'cobble', 'raked', 'parquet', 'corr']) assert.ok(!loose(n));
});

test('the follow camera stops short of walls and eases back out', async () => {
  const { Follow, boom } = await import('../../games/neuromancer/js/gfx/follow.js');
  const s = new Sight([box(0, 1.5, -2, 20, 3, 0.2)]), env = { sight: (...a) => s.cast(...a) };
  assert.ok(Math.abs(boom(env, 0, 1.5, 0, 0, 0, -1, 3.6) - (1.9 - T.camPadM)) < 0.01);
  assert.equal(boom(env, 0, 1.5, 0, 0, 0, 1, 3.6), 3.6);
  for (const fps of [30, 60, 144]) {
    const F = new Follow(), c = { x: 0, y: 1.55, z: 0, floor: 0, yaw: 0, pitch: 0.16, dist: 3.6, shoulder: 0.45, ceil: 9, env, fov: 58 };
    const f0 = F.frame(c, 0); assert.ok(f0.pos[2] > -1.9 && f0.pos[2] < -1);
    let f = F.frame({ ...c, yaw: Math.PI }, 1 / fps); assert.ok(f.d < 2.2, 'eases out');
    for (let i = 0; i < fps * 3; i++) f = F.frame({ ...c, yaw: Math.PI }, 1 / fps);
    assert.ok(f.d > 3.5);
    f = F.frame(c, 1 / fps); assert.ok(f.pos[2] > -1.9, 'pulls in at once');
  }
});

test('control returns with a view toward the next objective, clear of walls and people', async () => {
  const { chooseView, Follow, inTheWay } = await import('../../games/neuromancer/js/gfx/follow.js');
  const p = { x: 0, y: 1.55, z: 0 }, off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  assert.ok(off(chooseView(clear, p, { yaw: 0, goal: 2.5 }).yaw, 2.5) < 0.3);
  assert.ok(off(chooseView(clear, p, { yaw: 1 }).yaw, 1) < 0.01);
  // someone standing behind the player
  const o = { x: 0, z: -1.5 }, v = chooseView({ ...clear, others: [o] }, p, { yaw: 0, goal: 0 });
  assert.ok(!inTheWay(-Math.sin(v.yaw) * 3, -Math.cos(v.yaw) * 3, 0, 0, o));
  // back to a wall: step aside and keep the player in view
  const s = new Sight([box(0, 1.5, -0.8, 30, 3, 0.2)]), env = { sight: (...a) => s.cast(...a) };
  const w = chooseView(env, p, { yaw: 0, goal: 0, dist: 2.8 });
  assert.ok(w.sh !== 0 && off(w.yaw, 0) < 1.3);
  const F = new Follow(); F.open(w, 0, 0);
  const c = { ...p, floor: 0, yaw: w.yaw, pitch: 0.16, dist: 2.8, shoulder: 0.45, ceil: 9, env, fov: 58, snap: true };
  const f = F.frame(c, 0); assert.ok(f.d > 1.4 && f.pos[2] > -0.7);
  assert.ok(off(Math.atan2(-f.pos[0], -f.pos[2]), w.yaw) < 0.6);
  for (let i = 0; i < 240; i++) F.frame({ ...c, z: i / 40, snap: false }, 1 / 60);
  assert.equal(F.aside, null); assert.ok(Math.abs(F.sh) <= 0.46);
});

test('gameplay cues stay finite, bounded and repeatable, and die away', async () => {
  const { Cues } = await import('../../games/neuromancer/js/gfx/cues.js');
  const play = (fps, k = 1) => {
    const C = new Cues(new THREE.Scene(), k);
    C.mark(1, 0, 2, 8, false); C.mark(0, 0, 0, 1, true); C.look(3, 0, 3, 6); C.warn(0, 0, 0, 1, 2.4, 0.5); C.cone(0, 0, 0, 0, T.sightM, 0.5, 0.4, true); C.aim(0, 1, 0, 0, 1, 5, 0.5); C.glint(0, 2, 0, 0.2, '#ff4020');
    C.update(1 / fps); assert.ok(C.g.instanceCount >= 8 && C.mesh.visible);
    for (const gr of ['wet', 'sand', 'grass', 'hard']) C.step(0, 0, 0, gr, 2.5);
    C.sparks(0, 1, 0, '#ffb040', { floor: 0 }); C.shards(0, 1.5, 0, '#c0e0ff'); C.bits(0, 1, 0, '#ff4080'); C.blow(0, 1, 0, '#ffffff'); C.flare(0, 1, 0, '#ffffff');
    C.tracer(0, 1, 0, 0, 1, 6, '#ffc070'); C.tracer(0, 1, 0, 0, 1, 0, '#ffc070'); C.beam(0, 1, 0, 4, 1, 0, '#ff0000'); C.lamp(0, 1, 0, '#ffc070', T.muzzleLight, T.muzzleSec);
    let fell = 0; C.after(T.fallSec, () => { fell++; });
    C.update(1 / fps); const first = Array.from(C.A[0].array.slice(0, 40)), n = C.g.instanceCount;
    for (let i = 0; i < fps * 4; i++) { C.update(1 / fps); for (const a of C.A) for (let j = 0; j < C.g.instanceCount * 4; j++) assert.ok(Number.isFinite(a.array[j])); }
    assert.equal(fell, 1); assert.equal(C.parts.length, 0); assert.equal(C.lights.length, 0); assert.equal(C.mesh.visible, false);
    for (let i = 0; i < 200; i++) C.sparks(0, 1, 0, '#ffffff');
    C.mark(0, 0, 0, 5, false); assert.ok(C.n > 0, 'bursts leave room for marks');
    C.flash = 0; C.lamp(0, 1, 0, '#ffffff', 10); assert.equal(C.lights.length, 0);
    C.clear(); assert.equal(C.parts.length, 0); C.dispose();
    return { first, n };
  };
  const a = play(60); assert.deepEqual(play(60).first, a.first);
  assert.ok(play(30, 0.3).n < a.n);
});
