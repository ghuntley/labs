// node --test tests/big-lebowski/cast/look.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cast, mod } from './harness.mjs';

const { A, make } = await cast(1);
const K = A.castKit();
const THREE = await mod('gfx/three.js');
const { B } = await mod('cast/anim/skeleton.js');

test('fig.shape follows the dressed surface', () => {
  const bare = K.create('dude_bath'), coat = K.create('dude_cardigan');
  const a = bare.shape, b = coat.shape;
  assert.equal(a.parts.length, 18);
  for (const p of b.parts) assert.ok(p.radii.every(r => r > 0.005 && r < 0.4) && p.length > 0.02, p.name);
  assert.ok(b.at('chest').point.z > a.at('chest').point.z + 0.004, 'a cardigan adds thickness');
  assert.ok(b.distance([0, 1.3, 0.02]) < -0.05 && b.distance([0, 1.3, 0.8]) > 0.3);
  const hit = b.raycast([0, 1.3, 1], [0, 0, -1]);
  assert.ok(hit && hit.point.z > 0.1 && hit.point.z < 0.3 && hit.normal.z > 0.6);
  const p = new THREE.Vector3(0, 1.3, 0.1); assert.ok(b.push(p, 0.03) > 0); assert.ok(Math.abs(b.distance(p) - 0.03) < 0.02);
  const was = b.at('palmL').point.clone();
  coat.bones.upperArmL.rotation.z = -1.3; coat.update(0.016, { dist: 1 });
  assert.ok(b.at('palmL').point.y < was.y - 0.4);
  for (const n of ['mouth', 'back', 'shoulderR', 'throat', 'soleL', 'crown', 'lapL', 'belly']) assert.ok(b.at(n), n);
  bare.dispose(); coat.dispose();
});

test('fig.shape agrees with the poser', async () => {
  const f = await make('walter'); f.play('sit', 0); for (let i = 0; i < 10; i++) f.update(1 / 30);
  const s = f.fig.shape, P = f.an.P, w = s.sync().at('back').point.clone();
  const m = s.follow(P).at('back').point.clone();
  assert.ok(w.distanceTo(m) < 0.03, `poser and bones differ by ${w.distanceTo(m)}`);
  const S = P.fk(); s.pose(B, S.wp, S.wq); assert.ok(s.at('back').point.distanceTo(m) < 1e-6);
  // seated, the lap faces up
  assert.ok(s.at('lapL').normal.y > 0.7);
  f.dispose();
});

test('every kind of body has a shape', () => {
  for (const id of ['walter', 'maude', 'larry', 'lebowski_coat', 'bowler2', 'stranger', 'dude_robe']) {
    const f = K.create(id), s = f.shape;
    assert.ok(s.parts.length >= 17, id);
    for (const [n, m] of Object.entries(s.points)) assert.ok([...m.p, ...m.n].every(Number.isFinite), `${id} ${n}`);
    const c = s.at('crown').point.y; assert.ok(Math.abs(c - f.height) < 0.12 * f.height, `${id} crown ${c}`);
    f.dispose();
  }
});

test('faces of their own load the maps that were preloaded, on every tier', async () => {
  const fs = await import('node:fs'), { GAME } = await import('./harness.mjs');
  const { createCast, ROSTER } = await mod('cast/fig/index.js');
  const { ownSkin, skinMaps } = await mod('cast/fig/textures.js');
  const own = Object.keys(ROSTER).filter(id => ownSkin(ROSTER[id], K.K));
  assert.ok(own.includes('dude') && own.includes('walter'));
  for (const id of own) for (const p of skinMaps(ROSTER[id], K.K, 3)) assert.ok(fs.existsSync(`${GAME}/assets/cast/${p}`), p);
  for (const detail of [0, 2, 3]) {
    const C = await createCast({ assets: K.ctx.assets, q: { detail } });
    for (const id of ['dude', 'doctor', 'walter_camo']) {
      await C.preload(id);
      const before = new Set(C.ctx.tex.cache.keys()), f = C.create(id);
      for (const k of C.ctx.tex.cache.keys()) if (k.startsWith('skin/')) assert.ok(before.has(k), `${id} asks for ${k} at detail ${detail}`);
      assert.equal(!!f.headMesh.material.defines.C_OWN, id !== 'doctor' && detail > 0);
      f.dispose();
    }
    C.dispose();
  }
});

test('strand grooms load on every tier, single fibres only on desktop', async () => {
  const fs = await import('node:fs'), { GAME } = await import('./harness.mjs');
  const { createCast, ROSTER } = await mod('cast/fig/index.js');
  const { TUNING } = await mod('cast/fig/tuning.js');
  for (const r of Object.values(ROSTER)) if (r.strands) for (const f of [`${r.strands}.bin`, `${r.strands}.hi.bin`]) assert.ok(fs.existsSync(`${GAME}/assets/cast/groom/${f}`), f);
  for (const detail of [0, 1, 2, 3]) {
    const C = await createCast({ assets: K.ctx.assets, q: { detail } });
    await C.preload('walter');
    const f = C.create('walter');
    assert.equal(f.asm.groom, 'walter');
    assert.ok(f.meshes.some(m => m.name === 'hair'), 'the poser finds the hair');
    f.update(0.016, { dist: 0.5 });
    const hi = [...C.ctx.tex.cache.keys()].filter(k => k.includes('.hi.'));
    if (detail < 3) {
      assert.deepEqual(hi, [], `detail ${detail} fetches no desktop files`);
      assert.ok(!f.fibres && !f.asm.hairs.some(h => h.grow));
      if (TUNING.cardMost[detail]) for (const h of f.asm.hairs) assert.ok(h.lods[0].count / 3 <= TUNING.cardMost[detail] * 1.3, `${h.strands} within budget`);
    } else {
      assert.ok(f.fibresOn && f.fibres.length >= 4, 'hair, beard, brows and lashes');
      for (const b of f.fibres) for (const p of b.parts) { assert.ok(p.mesh.visible); assert.ok(p.mesh.geometry.attributes.position.array.every(Number.isFinite)); }
      // fibres are shaded by the surface they grow from: on the crown the normals point up
      const G = f.fibres[0].F.geo.attributes, P = G.position.array, N = G.normal.array; let top = 0;
      for (let i = 1; i < P.length / 3; i++) if (P[i * 3 + 1] > P[top * 3 + 1]) top = i;
      assert.ok(N[top * 4 + 1] > 60, 'fibre normals are stored in step with their vertices');
      f.update(0.016, { dist: 6 });
      assert.ok(!f.fibresOn && f.hairMesh.visible, 'cards take over at a distance');
      assert.ok(f.bodyMesh.material.defines.C_HANDS);
    }
    f.dispose(); C.dispose();
  }
});

test('every expression and action names a morph of the kit', async () => {
  const E = await mod('cast/fig/express.js'), S = await mod('core/speech.js');
  const { ROSTER } = await mod('cast/fig/index.js');
  const sets = [...Object.values(E.EXPRESS), ...Object.values(E.LEADS).map(l => l[1]), ...Object.values(ROSTER).map(r => r.rest || {})];
  for (const m of Object.keys(E.EXPRESS)) sets.push(E.familyOf(m).brow, E.familyOf(m).react);
  for (const r of Object.values(ROSTER)) if (r.temper) assert.ok(E.TEMPERS[r.temper], r.temper);
  for (const t of Object.values(E.TEMPERS)) { sets.push(t.gain, ...Object.values(t.moods)); for (const m in t.moods) assert.ok(E.EXPRESS[m], m); }
  for (const n of ['squinting', 'smiling', 'frowning', 'wincing', 'disgusted', 'in disbelief', 'dismissive', 'through gritted teeth', 'determined', 'sincere', 'tired', 'nervous', 'relieved', 'stunned', 'thinking']) {
    const r = E.readNote(n); assert.ok(Object.keys(r.act).length, n); sets.push(r.act);
  }
  for (const s of sets) for (const k in s) assert.ok(K.K.morphs[k], k);
  for (const e of S.EVENTS) if (e) assert.ok(E.LEADS[e], e);
});

test('speech moves the mouth and closes it on M, and listeners react', async () => {
  const S = await mod('core/speech.js');
  const kit = K.K, P = kit.face.pos, jaw = kit.morphs.jaw, D = new Float32Array(kit.face.n);
  jaw.idx.forEach((i, j) => { D[i] = jaw.d[j * 3 + 1]; });
  let up = -1, lo = -1;
  for (let i = 0; i < kit.face.nskin; i++) {
    if (Math.abs(P[i * 3]) > 0.001 || Math.abs(P[i * 3 + 1] - 0.232) > 0.012 || P[i * 3 + 2] < 0.118) continue;
    if (D[i] > -0.004) { if (up < 0 || P[i * 3 + 1] < P[up * 3 + 1]) up = i; } else if (D[i] < -0.012 && (lo < 0 || P[i * 3 + 1] > P[lo * 3 + 1])) lo = i;
  }
  const f = await make('walter'), F = f.fig.face;
  const gap = () => ((F.P[up * 3 + 1] - F.P[lo * 3 + 1]) - (F.base[up * 3 + 1] - F.base[lo * 3 + 1])) * 1000;
  for (const mood of ['calm', 'angry', 'surprise', 'amused']) {
    const l = { text: 'My mother bought me a big bowl, and maybe more?', mood, note: '' }, m = S.manner(l), tr = S.perform(S.textTrack(l.text, 3, m));
    f.perf ||= S.blankPerf();
    Object.assign(f.perf, { state: 'speak', mood, k: 1, energy: tr.energy, n: f.perf.n + 1, line: { key: l.text, ...l, ...m, dur: 3, beats: tr.beats, phrases: tr.phrases, leadEnd: 0 } });
    f.setMood(mood, 1); f.settleFace(); f.talking = true; f.lips = {};
    let most = 0, shut = 0, held = 0, life = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      f.perf.t = t; S.mouthAt(tr, t, f.lips); f.perf.beat = f.lips.stress; f.update(1 / 60);
      const g = gap(); most = Math.max(most, g);
      held = f.lips.vis.mm > 0.95 ? held + 1 : 0; if (held > 3) shut = Math.max(shut, g);
      life = Math.max(life, ...Object.values(F.actS), 0);
    }
    assert.ok(most > 5 && most < 25, `${mood} opens ${most} mm`);
    assert.ok(shut < 3, `${mood} closes to ${shut} mm`);
    assert.ok(life > 0.15, `${mood} has life in the face`);
  }
  f.talking = false; f.lips = null; f.setMood('calm', 1);
  Object.assign(f.perf, { state: 'listen', mood: 'calm', line: null, n: f.perf.n + 1, heard: { mood: 'sad', energy: 0.5, t: 0, dur: 3, beat: 0, key: 'k', ask: false, toMe: true } });
  for (let t = 0; t < 1.5; t += 1 / 30) { f.perf.heard.t = t; f.update(1 / 30); }
  assert.ok(F.actS.browSad > 0.1, 'a listener reacts');
  f.dispose();
});
