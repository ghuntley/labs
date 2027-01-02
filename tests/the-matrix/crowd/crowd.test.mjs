// Crowd logic without a browser: assets, motion, behaviour, casting and the public calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { unpack } from '../../../games/the-matrix/crowd/pack.js';
import { decodeMotion, newPose, Skeleton, B, NB } from '../../../games/the-matrix/crowd/rig.js';
import { Animator, CLIPS, GAITS, resolve as clipOf } from '../../../games/the-matrix/crowd/anim.js';
import { Sim, inZone, outOfZone } from '../../../games/the-matrix/crowd/sim.js';
import { KINDS, LEGACY, FACES, faces, fits, likeness, kindOf, roster, rng, outfit, lumOf } from '../../../games/the-matrix/crowd/kinds.js';
import { PEOPLE, HEADS } from '../../../games/the-matrix/crowd/manifest.js';
import { ROW_W } from '../../../games/the-matrix/crowd/shaders.js';
import { resting, express } from '../../../games/the-matrix/crowd/face.js';
import { TUNE, TIERS, tierOf } from '../../../games/the-matrix/crowd/tuning.js';
import { createCrowds } from '../../../games/the-matrix/crowd/index.js';
import { SET_KINDS } from '../../../games/the-matrix/crowd/compat.js';
import { PROPS } from '../../../games/the-matrix/crowd/props.js';
import { crowds as dressCrowds, eachPerson } from '../../../games/the-matrix/dress/collect.js';

const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');
const buffer = async p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const rigs = decodeMotion(await unpack(await buffer('assets/crowd/motion.bin')));

async function system(o = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  camera.position.set(0, 1.7, 5); camera.lookAt(0, 1.2, -10); camera.updateMatrixWorld();
  const R = { scene, camera, q: { detail: 3, crowd: 1, ...o.q }, assets: { buffer } };
  const V = o.set ? { key: o.set + '/', g: { actors: new Map(), cam: { cuts: 0 }, gen: 1 } } : undefined;
  const S = await createCrowds(R, {}, V);
  const add = async C => { scene.add(C.object); await C.ready; return C; };
  const run = (sec, fn, dt = 1 / 30) => { for (let t = 0; t < sec - 1e-9; t += dt) { fn?.(dt); if (V) S.update(dt, dt, V.g); else for (const C of S.list) C.update(dt); S.frame(camera, dt); } };
  return { S, R, V, scene, camera, add, run };
}

test('every body has its files and the library fits its budget', async () => {
  const dir = join(GAME, 'assets/crowd');
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const files = walk(dir), size = files.reduce((s, f) => s + statSync(f).size, 0);
  assert.ok(size <= 16 * 2 ** 20, `${(size / 2 ** 20).toFixed(1)} MB`);
  assert.ok(existsSync(join(dir, 'CREDITS.md')));
  const credits = readFileSync(join(dir, 'CREDITS.md'), 'utf8');
  assert.ok(Object.keys(PEOPLE).length >= 30);
  for (const id in PEOPLE) {
    for (const ext of ['.bin', '.webp', '_n.webp']) assert.ok(existsSync(join(dir, 'p', id + ext)), id + ext);
    assert.ok(credits.includes('`' + id + '`'), `credit for ${id}`);
  }
  for (const f of readdirSync(join(dir, 'p'))) assert.ok(PEOPLE[f.replace(/(_n)?\.\w+$/, '')], `orphan ${f}`);
  for (const id in PEOPLE) assert.ok(HEADS[id], `head for ${id}`);
  for (const id in HEADS) {
    for (const ext of ['.bin', '.webp', '_n.webp', ...(HEADS[id].has.includes('c') ? ['_c.webp'] : [])]) assert.ok(existsSync(join(dir, 'h', id + ext)), id + ext);
    assert.ok(credits.includes('`' + id + '`'), `credit for ${id}`);
  }
  for (const f of readdirSync(join(dir, 'h'))) assert.ok(HEADS[f.replace(/(_[nc])?\.\w+$/, '')], `orphan ${f}`);
});

test('meshes are well formed and get cheaper with distance', async () => {
  for (const id of [...Object.keys(PEOPLE).map(i => 'p/' + i), ...Object.keys(HEADS).map(i => 'h/' + i)]) {
    const { meta, data } = await unpack(await buffer(`assets/crowd/${id}.bin`));
    if (id[0] === 'h') assert.equal(data.f.byteLength, data.v.byteLength / 3);
    const n = data.v.byteLength / 24, dv = new DataView(data.v.buffer, data.v.byteOffset, data.v.byteLength), I = new Uint16Array(data.i.buffer, data.i.byteOffset, data.i.byteLength / 2);
    assert.ok(Number.isInteger(n) && n < 8192, id);
    let prev = Infinity;
    for (const [s, a, c] of meta.lods) { assert.ok(s + a + c <= I.length && (a + c) % 3 === 0); assert.ok(a < prev, id); prev = a; }
    for (const i of I) assert.ok(i < n);
    for (let v = 0; v < n; v++) {
      let w = 0; for (let k = 0; k < 4; k++) { w += dv.getUint8(v * 24 + 20 + k); assert.ok(dv.getUint8(v * 24 + 16 + k) < NB); }
      assert.equal(w, 255, id);
    }
  }
});

test('every clip exists for both rigs and stands on the ground', () => {
  const p = newPose();
  for (const sex of 'mf') {
    const R = rigs[sex], S = new Skeleton(R);
    for (const c of CLIPS) assert.ok(R.groups[clipOf(c).g]?.length, `${sex} ${c}`);
    for (const c of R.clips) {
      let low = 9;
      for (let u = 0; u < 1; u += 0.1) {
        R.sample(c, u, p); S.solve(p);
        assert.ok(S.p.every(Number.isFinite), c.g);
        low = Math.min(low, S.p[B.toeL * 3 + 1], S.p[B.toeR * 3 + 1]);
        if (!/sit|dine|cower|crouch/.test(c.g)) assert.ok(S.p[B.head * 3 + 1] > 1.0, `${sex} ${c.g} head ${S.p[B.head * 3 + 1]}`);
      }
      assert.ok(low > -0.08 && low < 0.15, `${sex} ${c.g} feet at ${low.toFixed(2)}`);
    }
  }
});

test('planted feet stay put while walking', () => {
  const p = newPose();
  for (const sex of 'mf') {
    const R = rigs[sex], S = new Skeleton(R);
    for (const c of R.clips.filter(c => c.stride && c.g !== 'run' && c.g !== 'flee')) {
      const N = 48, tr = [];
      for (let i = 0; i < N; i++) { R.sample(c, i / N, p); S.solve(p); tr.push([S.p[B.toeL * 3 + 1], S.p[B.toeL * 3 + 2] + (i / N) * c.stride]); }
      const lo = Math.min(...tr.map(t => t[0])); let sum = 0, n = 0;
      for (let i = 0; i + 1 < N; i++) if (tr[i][0] < lo + 0.015 && tr[i + 1][0] < lo + 0.015) { sum += Math.abs(tr[i + 1][1] - tr[i][1]) * N / c.dur; n++; }
      assert.ok(n > 3 && sum / n < 0.25 * c.speed + 0.05, `${sex} ${c.g} slides ${(sum / n).toFixed(2)} m/s`);
    }
  }
});

test('gait follows distance and clips crossfade', () => {
  const a = new Animator(rigs.m, rng(1));
  a.update(0, 0); assert.ok(!a.gait);
  for (let i = 0; i < 60; i++) a.update(1 / 30, 1.4 / 30);
  assert.ok(a.gait && a.mix === 1);
  const u0 = a.u; a.update(1 / 30, 1.4 / 30);
  assert.ok(Math.abs(((a.u - u0 + 1) % 1) - 1.4 / 30 / a.cur.stride) < 1e-6);
  for (let i = 0; i < 30; i++) a.update(1 / 30, 0);
  assert.ok(!a.gait);
  a.play('talk'); a.update(1 / 30, 0);
  assert.equal(a.clip, 'talk'); assert.ok(a.prev && a.mix < 0.2);
  for (let t = 0; t < TUNE.blendSec + 0.05; t += 1 / 30) a.update(1 / 30, 0);
  assert.equal(a.mix, 1);
  assert.ok(a.startTurn(1.6)); let turned = 0;
  for (let i = 0; i < 200 && (a.turn || a.turned); i++) { a.update(1 / 30, 0); turned += a.turnStep(); }
  assert.ok(Math.abs(turned - 1.6) < 1e-6);
  assert.equal(a.play('nonsense'), false);
});

test('gaze turns the head toward its target', () => {
  const R = rigs.f, S = new Skeleton(R), p = newPose(), o = [0, 0, 0];
  R.sample(R.group('idle')[0], 0, p);
  const fwd = look => { S.solve(p, look); const h = [S.p[15], S.p[16], S.p[17]]; S.point(5, R.J[15], R.J[16], R.J[17] + 1, o); return [o[0] - h[0], o[1] - h[1], o[2] - h[2]]; };
  const f = fwd({ yaw: 0.8, pitch: 0.4, w: 1 });
  assert.ok(Math.abs(Math.atan2(f[0], f[2]) - 0.8) < 0.05); assert.ok(Math.abs(Math.asin(f[1]) - 0.4) < 0.05);
});

test('kinds cast known bodies and mix men and women at every size', () => {
  for (const k in KINDS) {
    const K = KINDS[k];
    for (const [id] of K.cast) assert.ok(PEOPLE[id], `${k}: ${id}`);
    for (const n of [4, 6, 8]) assert.equal(new Set(roster(k, n).map(([id]) => PEOPLE[id].sex)).size, 2, k);
    for (const c of [...Object.keys(K.idle), ...Object.keys(K.gait), K.anim]) assert.ok(clipOf(c), c);
    for (const p in K.props) assert.ok(PROPS[p], p);
    const r = rng(5);
    for (const [id] of K.cast) for (let i = 0; i < 5; i++) { const F = outfit(r, k, id); for (const c of [F.top, F.legs, F.acc, F.hair]) if (c) assert.ok(c.every(Number.isFinite) && c[3] > 0); }
  }
  for (const v in LEGACY) for (const id of LEGACY[v]) assert.ok(PEOPLE[id], `${v}: ${id}`);
  for (const s in SET_KINDS) for (const k of SET_KINDS[s]) assert.ok(KINDS[k]);
  assert.equal(kindOf({ kind: 'street' }), 'city'); assert.equal(kindOf({}), 'city');
  // business stays dark and keeps red out
  const r = rng(9);
  for (let i = 0; i < 200; i++) { const F = outfit(r, 'business', 'suit3'); if (F.top) { assert.ok(lumOf(F.top) < 0.15); assert.ok(F.top[0] < F.top[2] * 1.6 + 0.005); } }
});

test('tiers scale down for phones and tests', () => {
  assert.equal(tierOf({ detail: 2, handheld: true }).name, 'handheld');
  assert.equal(tierOf({ detail: 0, handheld: true }).name, 'min');
  const cost = t => t.max[0] * 6500 + t.max[1] * 2000 + t.max[2] * 560;
  assert.ok(cost(TIERS.min) < cost(TIERS.low) && cost(TIERS.low) < cost(TIERS.handheld) && cost(TIERS.handheld) < cost(TIERS.medium) && cost(TIERS.medium) < cost(TIERS.high) && cost(TIERS.high) < cost(TIERS.ultra));
  assert.equal(TIERS.handheld.density, 1);
});

test('lane walkers flow, part around actors and keep out of clearings', () => {
  const mk = () => new Sim(40, { seed: 3, lanes: [{ a: [0, 0, -20], b: [0, 0, 20], w: 4 }] });
  const s = mk(), s2 = mk();
  for (const x of [s, s2]) { x.actors = [[0, 0, 0, 1]]; for (let i = 0; i < 300; i++) x.step(1 / 30); }
  assert.deepEqual(s.agents.map(a => [a.x, a.z]), s2.agents.map(a => [a.x, a.z]));
  let closest = 9, moved = 0;
  for (let i = 0; i < 600; i++) { s.step(1 / 30); for (const a of s.agents) { closest = Math.min(closest, Math.hypot(a.x, a.z)); moved += a.moved; } }
  assert.ok(closest > 0.6, `closest ${closest}`); assert.ok(moved / 40 / 20 > 0.8);
  s.clear([[0, 10, 2]], true);
  for (let i = 0; i < 90; i++) s.step(1 / 30);
  for (const a of s.agents) assert.ok(!inZone([0, 10, 1.5], a.x, a.z));
  const o = [0, 0]; assert.ok(outOfZone([0, 0, 10, 0, 1], 5, 0.2, 0, o)); assert.ok(Math.abs(o[1] - 1) < 1e-9);
});

test('panic scatters a crowd and attention stops it', () => {
  const s = new Sim(30, { seed: 4, area: [-15, -15, 15, 15], wander: true });
  const mean = () => s.agents.reduce((t, a) => t + Math.hypot(a.x, a.z), 0) / 30;
  const d0 = mean(); s.panic([0, 0, 0], { r: 40, cower: 0 });
  for (let i = 0; i < 90; i++) s.step(1 / 30);
  assert.ok(mean() > d0 + 2); assert.ok(s.agents.every(a => a.clip === 'flee'));
  s.calm(); s.step(1 / 30); assert.ok(s.agents.every(a => !a.clip));
  s.attend([0, 10, 0], { clip: 'lookup' });
  for (let i = 0; i < 120; i++) s.step(1 / 30);
  assert.ok(s.agents.every(a => a.v < 0.2 && a.clip === 'lookup'));
  const st = new Sim(10, { area: [-5, -5, 5, 5] }); st.panic([0, 0, 0], { cower: 0 });
  for (let i = 0; i < 60; i++) st.step(1 / 30);
  assert.ok(st.agents.some(a => a.mode === 'walk')); st.calm(); assert.ok(st.agents.every(a => a.mode === 'still'));
});

test('the first-release calls still work', async () => {
  const { S, add, run, scene } = await system();
  const C = await add(S.make(12, { kind: 'business', seed: 2 }));
  assert.equal(C.count, 12); assert.ok(C.object.isObject3D);
  for (let i = 0; i < 12; i++) C.set(i, [i - 6, 0, -5], 0.5);
  assert.deepEqual(C.get(3), [-3, 0, -5, 0.5]);
  C.set(0, { x: 1, y: 0, z: -8 });
  let z = -8; run(1, dt => { z += dt * 1.4; C.set(0, [1, 0, z], 0); });
  assert.ok(GAITS.has(C.info(0).clip)); assert.ok(!GAITS.has(C.info(1).clip));
  C.anim(2, 'dance'); C.anim(3, 'talk'); run(0.2);
  assert.equal(C.info(2).clip, 'dance'); assert.equal(C.info(3).clip, 'talk');
  C.show(4, false); run(0.1); assert.equal(C.info(4).visible, false);
  assert.ok(S.stats().drawn >= 10);
  const u = C.people[2].anim.u; C.frozen = true; run(0.3); assert.equal(C.people[2].anim.u, u); C.frozen = false;
  let seen = 0; eachPerson(dressCrowds(scene), () => seen++); assert.equal(seen, 11);
  C.dispose(); assert.equal(S.list.length, 0); assert.equal(C.object.parent, null);
  const E = S.make(0); E.set(0, [0, 0, 0]); E.update(0.1); E.dispose(); assert.equal(E.count, 0);
  const L = await add(S.make(9, { kind: 'city', lanes: [{ a: [0, 0, 0], b: [0, 0, -30], w: 2 }] }));
  const z0 = L.get(0)[2]; run(1); assert.notEqual(L.get(0)[2], z0);
  const A = await add(S.make(8, { kind: 'club', area: [-3, -10, 3, -4], y: 0.5 })); run(0.1);
  assert.equal(A.get(0)[1], 0.5); assert.match(A.info(0).clip, /dance/);
  S.dispose();
});

test('richer control over single people and the whole crowd', async () => {
  const { S, add, run } = await system();
  const C = await add(S.create(0, { kind: 'office', list: [{ pos: [0, 0, -4, 0], body: 'suit1', height: 1.9, clip: 'phone' }, { pos: [2, 0, -6], sex: 'f', prop: 'handbag', top: '#334455' }] }));
  run(0.1);
  assert.equal(C.count, 2); assert.equal(C.info(0).body, 'suit1'); assert.ok(Math.abs(C.info(0).height - 1.9) < 1e-6); assert.equal(C.info(0).clip, 'phone');
  assert.equal(C.info(1).sex, 'f'); assert.equal(C.info(1).prop, 'handbag');
  C.edit(1, { clip: 'sit', frozen: true, height: 1.6 }); run(0.1); assert.equal(C.info(1).clip, 'sit');
  C.look(0, [5, 1.6, -2]); run(1); assert.ok(C.people[0].anim.look.w > 0.8 && C.people[0].anim.look.yaw > 0.5);
  assert.deepEqual(C.near([0, 0, -4], 1), [0]);
  C.sightline([0, 1.6, 2], [0, 1.6, -10], 0.8); run(0.1); assert.equal(C.info(0).visible, false); assert.equal(C.info(1).visible, true);
  C.sightline(null); run(0.1); assert.equal(C.info(0).visible, true);
  C.clear([0, -4, 1.5], true); run(0.1); const q = C.info(0).pos; assert.ok(Math.hypot(q[0], q[2] + 4) >= 1.5);
  C.light(0.5); assert.equal(C.people[0].look[21], 0.5);

  const D = await add(S.create(40, { kind: 'city', density: 1.5, lanes: [{ a: [0, 0, -40], b: [0, 0, 0], w: 6 }] }));
  assert.equal(D.count, 60);
  D.density(0.5); run(0.1); let n = 0; D.each(() => n++); assert.ok(n > 15 && n < 45);
  D.density(1); D.gaze([0, 20, -20], { clip: 'lookup' }); run(2.5);
  assert.ok(D.people.every(p => p.anim.clip === 'lookup'));
  D.gaze(null); D.panic([0, 0, -20], { r: 50 }); run(2.5);
  assert.ok(D.people.filter(p => p.anim.clip === 'flee').length > 40);
  D.calm(); run(1); assert.ok(D.people.every(p => p.anim.clip !== 'flee'));
  S.dispose();
});

test('detail falls with distance and stays within budget', async () => {
  const { S, add, run } = await system();
  const C = await add(S.create(600, { kind: 'business', area: [-20, -150, 20, 30], anim: 'idle' }));
  run(0.1);
  const st = S.stats(), T = S.tier;
  for (let l = 0; l < 3; l++) assert.ok(st.lod[l] <= T.max[l] * (l === 2 ? 1.5 : 1));
  assert.ok(st.drawn < st.people, 'people behind the camera are culled');
  assert.ok(st.casters <= T.casters && st.calls <= 6);
  const far = C.people.filter(p => p.lod === 2), near = C.people.filter(p => p.lod === 0);
  assert.ok(near.length && far.length && Math.max(...near.map(p => p.d)) < Math.min(...far.map(p => p.d)) + 1e-6);
  assert.ok(S.debug.cr.data.every(Number.isFinite));
  S.trim(); assert.equal(S.stats().bodies, 0); assert.equal(S.list.length, 0);
});

test('the same seed gives the same crowd', async () => {
  const snap = async () => { const { S, add, run } = await system(); const C = await add(S.create(20, { seed: 8, kind: 'market', lanes: [{ a: [0, 0, -20], b: [0, 0, 0], w: 3 }] })); run(1); const r = C.people.map(p => [p.id, p.x, p.z, p.anim.clip, p.anim.u, ...p.look]); S.dispose(); return r; };
  assert.deepEqual(await snap(), await snap());
});

test('adapters serve the sets written for the first release', async () => {
  // training: single-figure crowds, driven with a phase, frozen through game state
  let W = await system({ set: 'tr-street' });
  const C = await W.add(W.S.make(60, { kind: 'business', anim: 'walk', variants: ['suit_m'], colors: ['#0c0d0f'], seed: 11, shadow: false }));
  assert.ok(C.object.children.length && C.show);
  assert.equal(new Set(C.people.map(p => p.sex)).size, 2);
  for (let i = 0; i < 60; i++) C.show(i, i < 2);
  let z = -10, ph = 0; C.set(1, [7.3, 0, -10], 1.5, 0);
  W.run(1, dt => { z += 1.5 * dt; ph += 6 * dt; C.set(0, [0, 0, z], 0, ph); C.set(1, [7.3, 0, -10], 1.5, ph); C.update(0); });
  assert.ok(GAITS.has(C.info(0).clip)); assert.ok(!GAITS.has(C.info(1).clip));
  W.V.g.tv = { gen: 1, v: { crowd: { frozen: true } } };
  const u = C.people[1].anim.u; W.run(0.5); assert.equal(C.people[1].anim.u, u); assert.ok(GAITS.has(C.info(0).clip));

  // finale: clips set per person, panic and gawking read from game state
  W = await system({ set: 'fin-street' });
  const M = await W.add(W.S.make(10, { kind: 'market', seed: 21, shadow: true }));
  for (let i = 0; i < 10; i++) { M.anim(i, i ? 'idle' : 'run'); M.set(i, [i, 0, -8], 0, 0); }
  M.set(9, [0, -500, 0], 0, 0);
  W.V.g.fin = { gen: 1, panic: 1 }; z = -8;
  W.run(1, dt => { z += 3.6 * dt; M.set(0, [0, 0, z], 0, z); M.update(dt); });
  assert.ok(['flee', 'run'].includes(M.info(0).clip)); assert.ok(['cower', 'nervous'].includes(M.info(1).clip)); assert.equal(M.info(9).visible, false);
  W = await system({ set: 'fin-city' });
  const F = await W.add(W.S.make(4, { kind: 'business' }));
  for (let i = 0; i < 4; i++) { F.anim(i, 'idle'); F.set(i, [i, 0, -8], 0, 0); }
  W.V.g.fin = { gen: 1, gawk: [0, 0, -4] }; W.V.g.player = { pos: [0, 20, -4] };
  W.run(1, dt => F.update(dt)); assert.equal(F.info(0).clip, 'lookup');

  // betrayal: the street slides past, the stride follows the phase
  W = await system({ set: 'btr-drive' });
  const D = await W.add(W.S.make(2, { kind: 'city' })); let t = 0;
  W.run(1, dt => { t += dt; D.set(0, [8, 0.15, 20 - t * 12], 0, t * 1.3 * 4); D.update(dt); });
  assert.ok(Math.abs(D.info(0).speed - 1.3 * D.people[0].anim.cur.stride * 4 / (Math.PI * 2)) < 0.2);
  W = await system({ set: 'awk-office' });
  assert.equal(W.S.make(3, { kind: 'business', lanes: [{ a: [0, 0, 0], b: [5, 0, 0], w: 1 }] }).kind, 'office');
});

test('sets can ask for people in env.crowd', async () => {
  const { S, R, scene } = await system();
  const root = new THREE.Group(); scene.add(root);
  const def = { id: 'x', env: { crowd: { kind: 'city', n: 10, area: [-5, -10, 5, -5] } } };
  await S.preload({}, [def]); assert.ok(S.stats().bodies > 0);
  const h = await S.apply({ root, def, R }); assert.equal(S.list.length, 1); assert.ok(S.list[0].bound);
  h.dispose(); assert.equal(S.list.length, 0);
  assert.equal(await S.apply({ root, def: { id: 'tr-street', env: {} } }), null);
});

test('extra people join first-release crowds on desktop and respect their staging', async () => {
  const stage = async (set, o, def = {}, q) => {
    const W = await system({ set, q }); const root = new THREE.Group(); W.scene.add(root);
    const { at, ...rest } = o, C = W.S.make(at ? at.length : 20, rest); root.add(C.object); await C.ready;
    at?.forEach((p, i) => C.set(i, p, 0));
    const h = await W.S.apply({ root, def: { id: set, env: {}, ...def }, R: W.R });
    return { ...W, C, h, X: W.S.list.find(c => c.filler) };
  };
  const old = { kind: 'business', anim: 'walk', variants: ['suit_m'], seed: 11 };
  let W = await stage('tr-street', old);
  assert.ok(W.X && W.X.count > 100);
  const g = W.V.g; g.player = { pos: [0, 0, -20], visible: true, data: {} }; g.actors.set('neo', g.player); g.cam.mode = 'follow'; g.cam.look = [0, 1, 0];
  g.tv = { gen: 1, v: { crowd: { frozen: false, list: [], z0: -40, z1: 0 } } };
  W.run(1);
  let n = 0; W.X.each((x, y, z) => { n++; assert.ok(Math.hypot(x, z + 20) > 1.2 && Math.abs(x) < 7.5); }); assert.ok(n > 100);
  assert.ok(GAITS.has(W.X.info(0).clip));
  // a staged shot gathers people behind its subject and keeps the line to it open
  g.cine = true; Object.assign(g.cam, { mode: 'custom', cuts: 1, look: [0, 1.4, -18], fov: 30 }); W.camera.position.set(0.5, 1.6, -20.2);
  g.tv.v.clear = [0.5, -20.5, 0, -15, 1];
  W.run(0.2); let behind = 0;
  W.X.each((x, y, z) => { assert.ok(!inZone([0.5, -20.2, 0, -18, 0.5], x, z)); if (z > -17.5 && z < -10 && Math.abs(x) < 3) behind++; });
  assert.ok(behind > 8, `behind ${behind}`);
  g.cine = false; g.tv.v.clear = null; Object.assign(g.cam, { mode: 'follow', cuts: 2 }); W.run(0.2);
  g.tv.v = { crowd: { frozen: true, list: [], z0: -5, z1: 45 }, open: [[0, 18, 0.6, 24.5, 2.5]] };
  W.run(0.2); n = 0; W.X.each((x, y, z, i) => { n++; assert.ok(!inZone(g.tv.v.open[0], x, z)); assert.ok(GAITS.has(W.X.info(i).clip)); }); assert.ok(n > 100);
  W.h.dispose(); assert.equal(W.S.list.length, 1);
  assert.ok(!(await stage('tr-street', old, {}, { detail: 2, handheld: true })).X);

  const colliders = [-30, -35, -40].map(z => ({ box: [4.5, 0.67, z, 3.2, 1.1, 1.95], tag: 'cover', yaw: Math.PI / 2 }));
  W = await stage('fin-street', { kind: 'market' }, { colliders });
  W.V.g.fin = { gen: 1 }; W.run(0.5);
  n = 0; W.X.each(() => n++); assert.ok(n > 50);
  W.V.g.fin.clear = [9, -54.6, 4.5]; W.V.g.fin.panic = 1; W.run(1);
  W.X.each((x, y, z) => assert.ok(Math.hypot(x - 9, z + 54.6) > 3.5));
  assert.ok(W.X.people.some(p => ['flee', 'run'].includes(p.anim.clip)));

  const at = []; for (let x = -6; x < 9; x += 1.1) for (let z = -6; z < 6; z += 1.1) at.push([x, 0, z]);
  W = await stage('awk-club', { kind: 'club', anim: 'dance', at }, { layout: { pillars: [[5, 4]], cages: [], floor: [-8, -7, 11, 7.8], pier: [10.3, 6.9], meet: [8.96, 5.72], watch: [6.4, 0.4] } });
  W.run(0.2); n = 0; W.X.each((x, y, z) => { n++; assert.ok(Math.hypot(x - 8.96, z - 5.72) > 2); }); assert.ok(n > 30);
});

test('builds vary girth and keep the head its size', async () => {
  const { S, add, run } = await system();
  const C = await add(S.create(30, { kind: 'business', area: [-5, -12, 5, -4], anim: 'idle' }));
  C.edit(0, { build: { girth: 1.2, belly: 0.2 } }); C.edit(0, { lod: 0 }); run(0.1);
  assert.ok(new Set(C.people.map(p => p.girth.toFixed(3))).size > 20);
  const D = S.debug.cr.data, at = C.people[0].row * ROW_W * 4, len = b => Math.hypot(D[at + b * 12], D[at + b * 12 + 4], D[at + b * 12 + 8]) / C.people[0].s;
  assert.ok(len(B.chest) > 1.15 && Math.abs(len(B.head) - 1) < 1e-3);
});

test('heads are shared across bodies and faces stay alive', async () => {
  for (const k in KINDS) {
    assert.ok(FACES[k].length >= 20, k);
    const bodies = roster(k, TIERS.high.bodies).map(c => c[0]), F = faces(k, bodies, TIERS.high.heads);
    for (const b of bodies) assert.ok(F.some(h => fits(b, h)), `${k} ${b}`);
    assert.equal(new Set(F.map(h => HEADS[h].sex)).size, 2);
  }
  assert.ok(fits('suit1', 'jacket3') && !fits('suit1', 'fsuit1') && !fits('work1', 'suit1') && fits('work1', 'work1'));
  const { S, add, run } = await system();
  const C = await add(S.create(120, { kind: 'business', area: [-6, -14, 6, 0], anim: 'idle' }));
  run(0.1);
  assert.ok(new Set(C.people.map(p => p.head)).size > new Set(C.people.map(p => p.id)).size);
  for (const p of C.people) { assert.ok(fits(p.id, p.head)); assert.ok(p.look.every(Number.isFinite)); }
  assert.equal(C.info(0).head, C.people[0].head);
  // the nearest people in view wear different faces
  const near = C.people.filter(p => p.lod >= 0 && p.zd < TUNE.twinsM).sort((a, b) => a.d - b.d).slice(0, 8);
  assert.equal(new Set(near.map(p => p.head)).size, near.length);
  const D = await add(S.create(0, { list: [{ body: 'suit1', head: 'hm1', pos: [0, 0, -3] }, { body: 'suit2', pos: [1, 0, -3] }] }));
  assert.equal(D.info(0).head, 'hm1'); assert.equal(D.info(1).head, 'suit2');
  const L = likeness(rng(3), 'suit1', { vary: 0 }); assert.ok(L.shape.every(v => v === 0));
  const F = resting(rng(4)), o = new Float32Array(6); let shut = 0, open = 0; const yaws = new Set();
  for (let t = 0; t < 20; t += 0.02) { express(o, 0, F, t, 'idle', null, null); if (o[0] > 0.9) shut++; else open++; yaws.add(o[4].toFixed(2)); }
  assert.ok(shut > 5 && shut < open / 10 && yaws.size > 5);
  let jaw = 0; for (let t = 0; t < 10; t += 0.05) { express(o, 0, F, t, 'talk', null, null); jaw = Math.max(jaw, o[3]); }
  assert.ok(jaw > 0.2);
  S.dispose();
});

test('carried things are well formed and carried in varied ways', async () => {
  const { BUILD, shape } = await import('../../../games/the-matrix/crowd/shapes.js');
  const { outfitProp } = await import('../../../games/the-matrix/crowd/props.js');
  const { OVERLAYS } = await import('../../../games/the-matrix/crowd/anim.js');
  for (const id in BUILD) {
    const a = shape(id), b = shape(id, true);
    assert.ok(a.n > 0 && a.n < 65535 && a.pos.every(Number.isFinite) && a.nrm.every(Number.isFinite) && a.col.every(Number.isFinite) && a.uv.every(Number.isFinite), id);
    assert.ok(a.idx.every(i => i < a.n) && b.idx.length <= a.idx.length, id);
  }
  const r = rng(2);
  for (const id in PROPS) for (const k in KINDS) { const f = outfitProp(id, r, k); assert.ok(BUILD[f.look], f.look); if (f.hold) assert.ok(OVERLAYS.includes(f.hold)); }
  for (const k in KINDS) for (const h in KINDS[k].holds || {}) assert.ok(OVERLAYS.includes(h), h);
  const { S, add, run } = await system();
  const C = await add(S.create(200, { kind: 'market', lanes: [{ a: [0, 0, -60], b: [0, 0, 0], w: 8 }] }));
  run(2);
  assert.ok(new Set(C.people.map(p => p.carry)).size >= 5);
  assert.ok(C.people.some(p => p.anim.mate !== 0), 'companions walk together');
  assert.ok(new Set(C.people.filter(p => p.anim.gait).map(p => p.anim.cur.i + '/' + p.anim.alt?.i)).size > 6);
  assert.ok(S.debug.cr.data.every(Number.isFinite));
  // whoever flees with a bag keeps that hand down
  C.panic([0, 0, -30], { r: 80, cower: 0 }); run(3);
  for (const p of C.people) if (p.carry === 'carry' && p.anim.clip === 'flee') assert.ok(!p.anim.cur.up?.includes('R'));
  S.dispose();
});

test('bodies sharing the floor are drawn apart', async () => {
  const { S, add, run } = await system();
  const C = await add(S.create(2, { kind: 'city', space: true }));
  let z = -8; run(1.5, dt => { z += dt; C.set(0, [0, 0, z], 0); C.set(1, [0.1, 0, z], 0); });
  const [a, b] = C.people;
  assert.ok(Math.hypot(a.wx - b.wx, a.wz - b.wz) > 0.45);
  assert.equal(C.get(1)[0], 0.1);
  S.dispose();
});
