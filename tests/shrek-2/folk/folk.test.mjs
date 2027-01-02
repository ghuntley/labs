// node --test tests/shrek-2/folk/folk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { CHARACTERS, FACES, BODY_FX, who } from '../../../games/shrek-2/core/ids.js';
import { RIGS, SOCKETS, required } from '../../../games/shrek-2/core/rig.js';
import { createFolk, variantsOf, defOf } from '../../../games/shrek-2/folk/index.js';
import { RECIPES } from '../../../games/shrek-2/folk/recipes.js';
import { PARTS } from '../../../games/shrek-2/folk/looks.js';
import { MOODS, CROWD_KINDS, moodIndex } from '../../../games/shrek-2/folk/crowd.js';
import { readPack } from '../../../games/shrek-2/folk/runtime/pack.js';
import { VISEME_KEYS, VISEMES } from '../../../games/shrek-2/folk/runtime/face.js';

const GAME = resolve(import.meta.dirname, '../../../games/shrek-2'), DIR = join(GAME, 'assets/folk');
const buf = p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const R = { q: { level: 3 }, settings: {}, assets: { buffer: async p => buf(p), texture: async p => { assert.ok(existsSync(join(GAME, p)), p); return new THREE.Texture(); }, url: p => 'file://' + join(GAME, p) } };
const warnings = []; console.warn = (...a) => { if (a[0] !== 'folk detail') warnings.push(a.map(String).join(' ')); };
const folk = await createFolk(R);
const refs = folk.looks();
await folk.preload(refs);
const packs = {};
for (const f of readdirSync(DIR)) if (f.endsWith('.glb')) packs[f.slice(0, -4)] = await readPack(buf('assets/folk/' + f));
const finite = v => Number.isFinite(v.x + v.y + v.z);
const all = Object.entries(CHARACTERS).filter(([, c]) => c.owner === 'folk').flatMap(([id, c]) => c.looks.map(l => `${id}:${l}`));

test('every folk look is covered', () => {
  assert.deepEqual(all.filter(r => !refs.includes(r)), []);
});

test('assets fit the budget and nothing failed to load', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? walk(join(d, e.name)) : statSync(join(d, e.name)).size), 0), size = walk(DIR);
  assert.ok(size < 20 * 2 ** 20, `${(size / 2 ** 20).toFixed(1)} MB`);
  assert.deepEqual(warnings, []);
  assert.deepEqual(Object.keys(RECIPES).sort(), [...refs].sort());
  const used = new Set(refs.flatMap(r => variantsOf(r).flat().map(p => p.split('/')[0])));
  for (const p in packs) assert.ok(used.has(p), `unused pack ${p}`);
});

test('every pack holds sound geometry', () => {
  for (const pk in packs) for (const P of Object.values(packs[pk].parts)) {
    for (let i = 0; i < P.n; i++) {
      const s = P.weights[i * 4] + P.weights[i * 4 + 1] + P.weights[i * 4 + 2] + P.weights[i * 4 + 3]; if (Math.abs(s - 255) > 2) assert.fail(`${pk}/${P.name} weights sum ${s}`);
      if (P.dye && (P.dye[i * 4] > packs[pk].dyes.length || P.dye[i * 4 + 1] > packs[pk].dyes.length)) assert.fail('dye index');
    }
    for (const I of [P.index, ...P.lods]) { assert.ok(I.length <= P.index.length); if (I.some(i => i >= P.n)) assert.fail('index'); }
    for (const k in P.morphs || {}) assert.ok(P.morphs[k].idx.every(i => i < P.n));
  }
});

for (const ref of refs) test(ref, () => {
  const w = who(ref); assert.ok(w.known && w.def.owner === 'folk');
  variantsOf(ref).forEach((v, vi) => {
    for (const p of v) assert.ok(PARTS[p], `missing ${p}`);
    const [id, L] = defOf(ref, vi), names = new Set();
    assert.equal(L.height, w.height);
    for (const [n, p, ...xyz] of L.bones) {
      assert.ok(!p || names.has(p), `${n} after its parent`); assert.ok(!names.has(n), `twice ${n}`); names.add(n); assert.ok(xyz.every(Number.isFinite), n);
      if (n in RIGS.biped.parent) assert.equal(p, RIGS.biped.parent[n], `parent of ${n}`); else assert.ok(L.helpers[n], `${n} is a helper`);
    }
    for (const n of required('biped')) assert.ok(names.has(n), `bone ${n}`);
    for (const s in SOCKETS.biped) assert.ok(L.sockets[s] && names.has(L.sockets[s].bone), `socket ${s}`);
    for (const k of ['armDown', 'girth', 'armLen', 'legLen', 'hipY', 'faceSize']) assert.ok(L.body[k] !== undefined, `body.${k}`);
    let lo = 1e9, hi = -1e9; const morphs = new Set();
    for (const part of L.parts) {
      const [pk, pt] = part.split('/'), P = packs[pk]?.parts[pt]; assert.ok(P, part);
      for (const j of P.bones) assert.ok(names.has(j), `${part} joint ${j}`);
      for (let i = 1; i < P.pos.length; i += 3) { lo = Math.min(lo, P.pos[i] * L.k); hi = Math.max(hi, P.pos[i] * L.k); }
      for (const k in P.morphs || {}) morphs.add(k);
    }
    assert.ok(Math.abs(lo) < w.height * 0.04, `feet at ${lo}`);
    assert.ok(hi > w.height * (RECIPES[ref].top || 0.92), `top at ${hi}`);
    if (L.eyes) for (const k of ['jawOpen', 'blinkL', 'smileL', 'frownL', 'browUpL', 'wide', 'pucker']) assert.ok(morphs.has(k), `shape ${k}`);
    const st = folk.lib.stats()[id]; assert.ok(st, 'loaded');
    assert.ok(st.tris[0] > 1500 && st.tris[0] < (L.own ? 30000 : 16000), `${st.tris[0]} triangles`);
    // the extra detail of named roles is spent up close only
    if (L.own) assert.ok(st.tris[1] < 11000 && st.tris[2] < 4000, `lods ${st.tris}`);
    assert.ok(st.tris[1] < st.tris[0] * 0.75 && st.tris[2] < st.tris[0] * 0.4, `lods ${st.tris}`);
    assert.ok(st.draws <= 5, `${st.draws} draws`);
  });
});

test('figures run faces, effects and motion', () => {
  const cam = new THREE.PerspectiveCamera(40, 1.7, 0.1, 100); cam.position.set(0, 1.5, 4);
  for (const ref of refs) {
    const f = folk.create(ref, { seed: 2 });
    assert.ok(f.loaded, ref);
    for (const k of ['socket', 'attach', 'face', 'mouth', 'effect', 'update', 'reset', 'detail', 'dispose']) assert.equal(typeof f[k], 'function');
    f.root.updateMatrixWorld(true);
    for (const s in SOCKETS[f.rig]) { const p = f.socket(s).getWorldPosition(new THREE.Vector3()); assert.ok(finite(p) && p.y > 0 && p.y < f.height * 1.4, `${ref} ${s}`); }
    const ctx = { camera: cam, dist: f.height * 1.5, wind: 0.5 };
    FACES.forEach((e, i) => { f.face({ [e]: 1 }); f.mouth(0.7, 'AEIOUMF'[i % 7]); f.update(1 / 30, ctx); });
    for (const e of BODY_FX) { f.effect(e, 0.8); f.update(1 / 30, ctx); f.effect(e, 0); }
    for (let i = 0; i < 30; i++) { f.root.position.z += 0.2; f.root.rotation.y = i * 0.1; f.update(1 / 30, ctx); }
    f.root.position.x += 50; f.update(1 / 30, ctx); f.update(0, ctx); f.update(1.5, ctx); f.update(1 / 20, { camera: cam, dist: 80 });
    for (const b of Object.values(f.all)) assert.ok(finite(b.position) && Math.abs(b.quaternion.length() - 1) < 1e-3, `${ref} ${b.name}`);
    for (const m of f.meshes) if (m.userData.own) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    f.detail(0); assert.equal(f.lod, 2); f.detail(null); f.reset(); f.dispose();
  }
});

test('named roles have their own bodies, groomed hair and full speech shapes', () => {
  const own = refs.filter(r => defOf(r)[1].own);
  for (const r of ['doris:barmaid', 'jerome:clerk', 'muffinman:baker', 'herald:herald', 'reporter:gala']) assert.ok(own.includes(r), r);
  const shapes = new Set(VISEME_KEYS.flatMap(v => Object.keys(VISEMES[v])));
  for (const ref of own) {
    const L = defOf(ref)[1], ps = L.parts.map(p => { const [pk, pt] = p.split('/'); return packs[pk].parts[pt]; });
    const morphs = new Set(ps.flatMap(p => Object.keys(p.morphs || {})));
    for (const s of shapes) if (!/^(squint|cheek)/.test(s) || !L.eyes.one) assert.ok(morphs.has(s), `${ref} lacks ${s}`);
    assert.ok(ps.some(p => p.kind === 'groom' && p.aux), `${ref} has strand hair`);
    assert.ok(L.eyes.open, `${ref} has fitted lids`);
    assert.ok(new Set(L.parts.map(p => p.split('/')[0])).size === 1, `${ref} lives in one pack`);
    const f = folk.create(ref, { seed: 1 }); assert.ok(f.meshes.some(m => m.userData.groom));
    for (const v of VISEME_KEYS) { f.mouth(0.8, v, { [v]: 0.7, A: 0.3 }, 0.5); f.update(1 / 30, { dist: 1 }); }
    for (const m of f.meshes) if (m.userData.own) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), ref);
    if (L.gown) assert.ok(f.motion.gown, `${ref} drapes its skirt`);
    f.dispose();
  }
});

test('seeds vary a look and repeat exactly', () => {
  const mk = seed => { const f = folk.create('townsman:gala', { seed }); const r = JSON.stringify([f.variant, f.dye]); f.dispose(); return r; };
  assert.equal(mk(5), mk(5)); assert.equal(mk('peer-1'), mk('peer-1'));
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map(mk)).size >= 5);
});

test('a look that was not preloaded still builds', async () => {
  const c2 = await createFolk(R); const f = c2.create(refs[0]); assert.ok(f.bones.hips); await c2.ready(); await null; assert.ok(f.loaded);
  f.dispose(); c2.trim(); c2.trim(); c2.trim(); assert.deepEqual(c2.lib.stats(), {});
});

test('crowds fill their area, move and change mood', () => {
  for (const k of ['town', 'gala', 'elves', 'mob', 'guards', 'tavern']) assert.ok(CROWD_KINDS.includes(k));
  MOODS.forEach((m, i) => assert.equal(moodIndex(m), i));
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  const spots = c => c.object.children.flatMap(o => Array.from({ length: o.count }, (_, i) => { o.getMatrixAt(i, m); return p.setFromMatrixPosition(m).toArray(); }));
  for (const kind of CROWD_KINDS) {
    const c = folk.crowd(40, { kind, area: [10, -4, 20, 0], y: 2, face: [0, 0, 0] });
    assert.equal(c.count, 40); assert.ok(c.object.isObject3D);
    const s0 = spots(c); assert.equal(s0.length, 40);
    for (const [x, y, z] of s0) assert.ok(x >= 10 && x <= 20 && z >= -4 && z <= 0 && y === 2);
    for (const mood of MOODS) { c.mood(mood); assert.equal(c.moodName, mood); for (let i = 0; i < 20; i++) c.update(1 / 30); }
    const s1 = spots(c); assert.ok(s1.every(v => v.every(Number.isFinite))); assert.notDeepEqual(s0, s1);
    c.set(0, [1, 2, 3], 1); assert.deepEqual(spots(c)[0], [1, 2, 3]); c.set(999, [0, 0, 0]);
    c.dispose(); c.update(0.1);
  }
  for (const [n, o] of [[0, {}], [1, undefined], [160, { kind: 'nope', mood: 'nope', face: 1.2 }]]) { const c = folk.crowd(n, o); c.mood(undefined); c.update(0.1); c.dispose(); }
});

// ---------------------------------------------------------------- skinned crowds
import { readCrowd } from '../../../games/shrek-2/folk/crowd/pack.js';
import { KINDS, TOOLS, ACTS } from '../../../games/shrek-2/folk/crowd/kinds.js';
import { crewFor, JOBS } from '../../../games/shrek-2/folk/crowd/crews.js';
import { decodeMotion, NB, STRIDE } from '../../../games/shrek-2/folk/crowd/rig.js';
import { Collide } from '../../../games/shrek-2/core/collide.js';

const stage = (level = 3, extra = {}) => {
  const hooks = new Set(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  camera.position.set(0, 2, 12); camera.lookAt(0, 1, 0);
  return { ...R, q: { level, shadows: level > 1 ? 2048 : 0 }, scene, camera, capture: true, onBeforeRender: f => { hooks.add(f); return () => hooks.delete(f); }, draw: () => hooks.forEach(f => f({})), ...extra };
};
const R2 = stage(), folk2 = await createFolk(R2);
const motion = await readCrowd(buf('assets/folk/crowd/motion.bin'));
const sets = Object.fromEntries(Object.entries(motion.sets).map(([k, m]) => [k, decodeMotion(m, motion.data.tracks)]));

test('crowd motion is sound', () => {
  for (const [k, M] of Object.entries(sets)) {
    assert.ok(M.f.every(Number.isFinite), k);
    for (const c of ['idle', 'walk', 'cheer', 'gasp', 'dance', 'panic', 'clap', 'bow']) assert.ok(M.clips[c], `${k} ${c}`);
    for (const c of Object.values(M.clips)) { assert.ok(c.dur > 0 && c.n > 1); if (c.base) assert.equal(M.clips[c.base].n, c.n); }
    for (let i = 4; i < M.f.length; i += STRIDE) assert.ok(Math.abs(Math.hypot(M.f[i], M.f[i + 1], M.f[i + 2], M.f[i + 3]) - 1) < 0.01);
  }
});

test('crowd packs hold sound geometry for every kind', async () => {
  const seen = {};
  for (const kind of CROWD_KINDS) {
    const name = KINDS[kind]?.pack; assert.ok(name, kind);
    const P = seen[name] ||= await readCrowd(buf(`assets/folk/crowd/${name}.bin`)), D = P.data, nv = D.pos.length / 4; assert.ok(nv < 65536);
    for (const s of ['c', 'm']) assert.ok(existsSync(join(DIR, 'crowd', `${name}_${s}.webp`)));
    for (const p of P.parts) {
      assert.ok(p.v[0] + p.v[1] <= nv);
      p.lod.forEach(([o, n], l) => { for (let i = o; i < o + n; i++) if (D.idx[i] >= p.vc[l]) assert.fail(`${p.name} lod ${l}`); });
      assert.ok(p.lod[2][1] <= p.lod[0][1], p.name);
    }
    for (let i = 0; i < nv; i++) { if (D.j[i * 4] >= NB || D.j[i * 4 + 1] >= NB || D.j[i * 4 + 2] >= NB) assert.fail('joint'); if (D.w[i * 4] < 80) assert.fail('weight'); }
    const looks = P.looks.filter(l => !l.k || l.k.includes(kind)); assert.ok(looks.length, kind);
    for (const l of looks) {
      assert.ok(sets[l.set], l.set);
      const ids = [...l.body, ...l.heads.slice(0, 1), ...l.wear[0]], t = [0, 1, 2].map(v => ids.reduce((s, i) => s + P.parts[i].lod[v][1] / 3, 0));
      assert.ok(t[0] > 800 && t[0] < 4000 && t[1] < t[0] * 0.7 && t[2] < 900, `${P.parts[l.body[0]].name}: ${t}`);
      for (const p of l.props) if (p >= 0) { const h = P.parts[p].hold, C = sets[l.set].clips; assert.ok(TOOLS[h] ? C[h] : Object.keys(C).some(c => c.endsWith('@' + h)), `${l.set} cannot hold ${P.parts[p].name}`); }
    }
  }
});

test('skinned crowds load, pose, cull and clean up', async () => {
  for (const kind of CROWD_KINDS) {
    const c = folk2.crowd(30, { kind, area: [-6, -3, 6, 3], face: 0, mood: 'cheer' });
    assert.equal(c.count, 30); R2.scene.add(c.object); c.update(1 / 30);
    await folk2.ready(); assert.ok(c.loaded && c._st.batch, kind);
    for (const mood of MOODS) { c.mood(mood); for (let i = 0; i < 12; i++) c.update(1 / 20); R2.draw(); }
    const s = folk2.crowds.stats(); assert.ok(s.drawn > 10 && s.tris > 3000, JSON.stringify(s));
    const b = c._st.batch; assert.ok(b.data.every(Number.isFinite));
    const M = c._st.members[0], o = b.at(M) + 5 * 12; // head
    assert.ok(Number.isFinite(b.data[o + 7]));
    R2.camera.lookAt(0, 2, 40); R2.draw(); assert.ok(folk2.crowds.stats().drawn === 0, 'culled'); R2.camera.lookAt(0, 1, 0);
    c.object.visible = false; R2.draw(); assert.equal(folk2.crowds.stats().drawn, 0); c.object.visible = true;
    c.set(0, [1, 0, 1], 1); assert.deepEqual(c.at(0), [1, 0, 1, 1]); c.set(999, [0, 0, 0]); c.look([0, 1, 5]); c.update(0.1); c.look(null);
    c.dispose(); c.update(0.1); R2.draw(); assert.equal(folk2.crowds.stats().drawn, 0);
  }
  for (const [n, o] of [[0, {}], [1, undefined], [50, { kind: 'nope', mood: 'nope', face: [3, 0, 9] }]]) { const c = folk2.crowd(n, o); R2.scene.add(c.object); await folk2.ready(); c.mood(undefined); c.update(0.1); R2.draw(); c.dispose(); }
  // a pack kept across a stage change draws again
  for (let i = 0; i < 2; i++) { const c = folk2.crowd(20, { kind: 'town' }); R2.scene.add(c.object); await folk2.ready(); c.update(0.1); R2.draw(); assert.ok(folk2.crowds.stats().drawn > 5 && R2.scene.children.some(o => o.name === 'crowd_batch:town')); c.dispose(); folk2.trim(); }
  folk2.trim(); folk2.trim(); folk2.trim();
  assert.equal(R2.scene.children.filter(o => o.name.startsWith('crowd_batch')).length, 0);
  assert.deepEqual(warnings, []);
});

test('crowds avoid scenery and actors, repeat exactly and fall back', async () => {
  const world = new Collide({ solids: [{ box: [0, 1, 0, 3, 2, 3] }] });
  const actor = { id: 'a', char: 'shrek', pos: [4, 0, 0], visible: true, radius: 0.4, height: 2, eye: [4, 1.8, 0], chest: [4, 1.4, 0] };
  const g = { world, actors: new Map([['a', actor]]), props: new Map(), player: actor, chapter: { id: 'arrival' }, cam: { subject: null, mode: 'follow' } };
  const run = async early => {
    const c = folk2.crowd(60, { kind: 'town', area: [-8, -6, 8, 6], mood: 'idle', face: [0, 0, 20], g, world, stage: 'x' }); R2.scene.add(c.object);
    if (early) await folk2.ready();
    for (let i = 0; i < 40; i++) { c.update(1 / 30); if (i === 10) c.mood('cheer'); if (i === 20 && !early) await folk2.ready(); }
    R2.draw(); const r = c._st.members.filter(M => !M.off).map(M => [M.x, M.z, M.yaw, M.ly, ...c._st.batch.data.slice(c._st.batch.at(M), c._st.batch.at(M) + 12)]); c.dispose(); return r;
  };
  const a = await run(true); folk2.trim(); folk2.trim(); folk2.trim(); const b = await run(false);
  assert.ok(a.length > 60, 'denser where the film is packed'); assert.deepEqual(a, b);
  for (const [x, z] of a) { assert.ok(Math.abs(x) > 1.5 || Math.abs(z) > 1.5, 'inside a wall'); assert.ok(Math.hypot(x - 4, z) > 0.6, 'inside an actor'); }
  const R3 = stage(3, { assets: { ...R.assets, buffer: async () => { throw new Error('offline'); } } }), f3 = await createFolk(R3);
  const c = f3.crowd(10, { kind: 'town' }); c.set(0, [1, 0, 1]); await f3.ready(); c.mood('walk'); c.update(0.1); assert.ok(c.loaded && c.object.children.length === 1); c.dispose();
  warnings.length = 0;
  const f0 = await createFolk(stage(0)); const d = f0.crowd(10, {}); assert.ok(!d._st && d.object.children.length); d.dispose();
});

test('crowds put children in front, grow wary and staff the factory', async () => {
  const actor = { id: 'a', char: 'shrek', pos: [0, 0, 14], visible: true, radius: 0.4, height: 2, eye: [0, 1.8, 14], chest: [0, 1.4, 14] };
  const world = new Collide({ solids: [] });
  const g = { world, actors: new Map([['a', actor]]), props: new Map(), player: actor, chapter: { id: 'arrival' }, cam: { subject: null, mode: 'follow' }, musicId: 'kingdom' };
  const c = folk2.crowd(60, { kind: 'town', area: [-14, -3, 14, 3], mood: 'idle', face: 0, g, world, stage: 'x' }); R2.scene.add(c.object);
  c.update(1 / 30); await folk2.ready();
  const on = c._st.members.filter(M => !M.off), kids = on.filter(M => M.look.front);
  assert.ok(kids.length > 2 && kids.filter(M => M.rank === 0).length >= kids.length * 0.6, 'children in front ' + kids.map(M => M.rank));
  for (const M of on) assert.equal(c._st.batch.members[M.row], M);
  assert.ok(new Set(on.map(M => M.look.set)).size >= 4, 'several builds');
  assert.equal(c._st.tense, false); g.musicId = 'awkward'; c.update(0.1); R2.draw(); assert.equal(c._st.tense, true);
  c.update(0.25); R2.draw(); g.musicId = 'none'; c.mood('gasp'); c.update(0.25); c.mood('idle'); c.update(0.25); assert.equal(c._st.tense, true, 'wary after a gasp');
  c.dispose();
  for (const [k, T] of Object.entries(ACTS)) assert.ok(T.some(([n]) => Object.values(sets).some(S => S.clips[n])), k);

  const hall = (await import('../../../games/shrek-2/acts/potion/stages/factory.js')).default, W = new Collide(hall);
  const area = [-9, -30, -7.2, 28], plan = crewFor('pot-factory', W, area, 0, 'factory');
  assert.ok(plan.posts.length > 40);
  const g2 = { ...g, world: W, actors: new Map(), player: null, chapter: { id: 'factory' } };
  const e = folk2.crowd(40, { kind: 'elves', area, mood: 'idle', face: Math.PI / 2, g: g2, world: W, stage: 'pot-factory' }); R2.scene.add(e.object);
  e.update(1 / 30); await folk2.ready();
  const crew = e._st.members.filter(M => M.post && !M.off); assert.ok(crew.length > plan.posts.length * 0.7, `${crew.length} of ${plan.posts.length}`);
  for (const M of crew) { const J = JOBS[M.post.job]; if (J.prop) assert.equal(e._st.batch.parts[M.parts.at(-1)].name, J.prop); if (J.carry) assert.equal(M.hold, 'load'); }
  const porter = crew.find(M => M.post.lane), d0 = porter.dist;
  for (let i = 0; i < 20; i++) e.update(0.1);
  assert.ok(porter.dist - d0 > 0.8);
  R2.camera.position.set(-4, 11, 18); R2.camera.lookAt(-10, 1, -8); R2.draw(); assert.ok(folk2.crowds.stats().drawn > 30);
  assert.ok(e._st.batch.data.every(Number.isFinite));
  const e2 = folk2.crowd(10, { kind: 'elves', area, mood: 'idle', g: g2, world: W, stage: 'pot-factory' }); assert.ok(!e2._st.crew, 'one crew per stage');
  e2.dispose(); e.dispose(); R2.camera.position.set(0, 2, 12); R2.camera.lookAt(0, 1, 0);
});

test('a strip of onlookers rolled along a route keeps its arrangement', async () => {
  const world = new Collide({ solids: [{ box: [9, 1, -40, 1, 2, 1] }], bounds: [-50, -5, -200, 50, 50, 200] });
  const g = { world, actors: new Map(), props: new Map(), player: null, chapter: { id: 'arrival' }, cam: {} };
  const c = folk2.crowd(60, { kind: 'town', area: [7, 0, 10, 60], mood: 'cheer', face: -Math.PI / 2, g, world, stage: 'x' }); R2.scene.add(c.object);
  const spots = Array.from({ length: 60 }, (_, i) => [7 + (i * 0.37) % 3, (i * 7.3) % 60]);
  for (let i = 0; i < 60; i++) c.set(i, [spots[i][0], 0, spots[i][1]], -Math.PI / 2);
  const roll = t => spots.forEach(([x, z], i) => { const rel = (((t + 16 - z) % 60) + 60) % 60; c.set(i, [x, 0, t + 16 - rel], -Math.PI / 2); });
  roll(30); c.update(1 / 30); await folk2.ready();
  assert.ok(c._st.roll && c.total > 60);
  for (let t = 30; t > -60; t -= 2) { roll(t); c.update(0.1); }
  for (const M of c._st.members) if (!M.off) { assert.ok(M.z > -60 - 50 && M.z < -60 + 22, `${M.z}`); assert.ok(M.gone || Math.abs(M.x - 9) > 0.5 || Math.abs(M.z + 40) > 0.5); }
  c.dispose();
});
