import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { host, ASSETS, bytes } from './host.mjs';
import { ROSTER, recipe, variants } from '../../../../games/gravitys-rainbow/js/cast/roster.js';
import { CLIPS } from '../../../../games/gravitys-rainbow/js/cast/actor.js';
import { CROWD_KINDS } from '../../../../games/gravitys-rainbow/js/cast/crowd.js';
import { MATERIALS } from '../../../../games/gravitys-rainbow/js/cast/fabrics.js';
import { unpack } from '../../../../games/gravitys-rainbow/js/cast/pack.js';
import MOODS from '../../../../games/gravitys-rainbow/js/cast/moods.js';

const here = path.dirname(fileURLToPath(import.meta.url)), assets = fileURLToPath(ASSETS);
const read = p => fs.readFileSync(path.join(here, p), 'utf8');
const IDS = 'slothrop pirate osbie bloat tantivy roger jessica pointsman eventyr dodson waxwing squali glimpf schnorp tchitch saure gustav zhlubb warden major watcher guard agent rocketman'.split(' ');
const CLIP_NAMES = 'idle talk walk run sit sittalk listen point shrug laugh cower look sing argue smoke read'.split(' ');
const lines = read('../../voice/lines.jsonl').trim().split('\n').map(l => JSON.parse(l)).filter(l => IDS.includes(l.speaker));

let H, cast, engine, THREE;
const warnings = [], warn = console.warn;
before(async () => { console.warn = (...a) => warnings.push(a.join(' ')); H = await host('high'); ({ cast, engine, THREE } = H); await cast.load(IDS); });
after(() => { cast.dispose(); console.warn = warn; assert.deepEqual(warnings, []); });

const run = (a, sec, dt = 1 / 30) => { for (let i = 0; i < Math.round(sec / dt); i++) a.update(dt); };
const at = (a, b) => a.bones[b].getWorldPosition(new THREE.Vector3());
const tris = a => a.meshes.filter(m => m.visible).reduce((s, m) => s + Math.min(m.geometry.drawRange.count, m.geometry.index.count) / 3, 0);
const spawn = (id, o) => { const a = cast.create(id, o); assert.ok(!a.standIn, `${id} was built`); a.place(0, 0, 0, 0); return a; };
const sane = a => { for (const b of a.S.skel.bones) for (const v of b.matrixWorld.elements) assert.ok(Number.isFinite(v), `${a.id} ${b.name}`); };

function files(d = assets, pre = '') {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(d, e.name), pre + e.name + '/') : [pre + e.name]));
}

test('assets fit the budget, use allowed formats and carry credits', () => {
  const all = files();
  const size = all.reduce((s, f) => s + fs.statSync(path.join(assets, f)).size, 0);
  assert.ok(size <= 16 * 1048576, `${(size / 1048576).toFixed(1)} MB`);
  for (const f of all) assert.match(f, /\.(bin|webp)$|^CREDITS\.md$|^LICENSE.*\.txt$/, f);
  const credits = fs.readFileSync(path.join(assets, 'CREDITS.md'), 'utf8');
  for (const [name, , lic] of JSON.parse(read('lib/credits.json'))) { assert.ok(['CC0', 'CC-BY'].includes(lic), name); assert.ok(credits.includes(name), `${name} is credited`); }
});

test('every contract character has a recipe, a face, clothes and a description', () => {
  assert.deepEqual([...cast.ids].sort(), [...IDS].sort());
  const list = JSON.parse(read('roster.json'));
  for (const id of IDS) {
    const d = list[id]; assert.ok(d, id);
    assert.ok(d.age >= 18 && d.age === ROSTER[id].age, `${id} age`);
    for (const k of ['build', 'appearance', 'hair', 'costume']) assert.ok(d[k]?.length > 3, `${id} ${k}`);
    for (let v = 0; v < variants(id); v++) {
      const r = recipe(id, v);
      for (const x of ['.bin', '.webp', '_n.webp', '_m.webp']) assert.ok(fs.existsSync(path.join(assets, `face/${r.face}${x}`)), r.face + x);
      for (const h of [r.hair, r.beard].filter(Boolean)) assert.ok(cast.ctx.W.has('h_' + h), h);
      for (const w of r.wear) {
        assert.ok(cast.ctx.W.has(w.g), w.g);
        for (const m of w.m) assert.ok(MATERIALS[typeof m === 'string' ? m.split(':')[0] : m.t], JSON.stringify(m));
      }
    }
  }
});

test('every garment and hairstyle in the wardrobe has its maps', async () => {
  const { meta } = await unpack(await bytes('wear.bin'));
  for (const [n, it] of Object.entries(meta.items)) for (const f of [it.map, it.tex].filter(Boolean)) assert.ok(fs.existsSync(path.join(assets, f)), `${n}: ${f}`);
});

test('every character builds within budget and stands on the floor', () => {
  for (const id of IDS) for (let v = 0; v < variants(id); v++) {
    const a = spawn(id, { seed: v });
    const h = a.headPos(); assert.ok(Math.abs(h.y - a.height * 0.92) < 0.2, `${id} head at ${h.y}`);
    run(a, 0.2); sane(a);
    assert.ok(tris(a) < 80000, `${id}: ${tris(a)} triangles`);
    assert.ok(a.meshes.length <= 10, `${id}: ${a.meshes.length} draw calls`);
    for (const m of a.meshes) {
      const g = m.geometry, n = g.attributes.position.count;
      for (const k in g.attributes) assert.equal(g.attributes[k].count, n, `${id} ${m.name}.${k}`);
      let top = 0; for (const i of g.index.array) if (i > top) top = i;
      assert.ok(top < n, `${id} ${m.name} indices`);
      let bone = 0; for (const j of g.attributes.skinIndex.array) if (j > bone) bone = j;
      assert.ok(bone < a.S.skel.bones.length, `${id} ${m.name} bones`);
    }
    assert.ok(at(a, 'footL').y < 0.2 && at(a, 'footL').y > 0, `${id} feet`);
    a.dispose();
    assert.equal(a.root.parent, null);
  }
});

test('every contract clip is motion capture and plays cleanly', () => {
  assert.deepEqual(Object.keys(CLIPS).sort(), [...CLIP_NAMES].sort());
  for (const c of cast.ctx.anim.lib.clips.values()) assert.match(c.m.src, /rocketbox|cmu/, c.name);
  for (const id of ['tchitch', 'jessica']) {
    const a = spawn(id);
    for (const c of CLIP_NAMES) {
      if (CLIPS[c]) assert.ok(a.anim.has(CLIPS[c]), `${c} -> ${CLIPS[c]}`);
      a.play(c, { loop: true, fade: 0.3 }); assert.equal(a.clip, c);
      run(a, 0.6); sane(a);
      const h = a.headPos(); assert.ok(h.y > 0.4 && h.y < 2.1 && Math.hypot(h.x, h.z) < 1, `${id} ${c}: ${h.toArray()}`);
    }
    a.play('no-such-clip'); assert.equal(a.clip, 'read');
    a.dispose();
  }
});

test('sit rests on a 0.45 m seat from the first frame', () => {
  for (const id of ['tantivy', 'jessica', 'glimpf']) {
    const a = cast.create(id); a.play('sit', { loop: true }); a.place(3, 1, -2, 1);
    const h = a.headPos(); assert.ok(h.y - 1 > 0.95 && h.y - 1 < 1.4, `${id} seated head ${h.y - 1}`);
    const hip = at(a, 'hips').y - 1; assert.ok(hip > 0.45 && hip < 0.7, `${id} hips ${hip}`);
    a.dispose();
  }
});

test('move walks and move(0) returns to the clip', () => {
  const a = spawn('tantivy'); a.play('sit'); run(a, 0.3);
  a.move(1.4); run(a, 1.5); assert.ok(a.headPos().y > 1.5);
  a.move(0); run(a, 3); assert.ok(a.headPos().y < 1.45, `back to sitting: ${a.headPos().y}`);
  a.dispose();
});

test('lookAt turns the head toward the target', () => {
  const a = spawn('pirate'); run(a, 0.5);
  const fwd = () => new THREE.Vector3(0, 0, 1).applyQuaternion(a.bones.head.getWorldQuaternion(new THREE.Quaternion())).x;
  const f0 = fwd();
  a.lookAt(new THREE.Vector3(1.5, 1.6, 1.2)); run(a, 2); const l = fwd();
  a.lookAt(new THREE.Vector3(-1.5, 1.6, 1.2)); run(a, 2); const r = fwd();
  assert.ok(l > f0 + 0.2 && r < f0 - 0.2, `${f0} ${l} ${r}`);
  a.lookAt(null); run(a, 0.2); a.dispose();
});

test('every story mood maps to an expression', () => {
  const moods = JSON.parse(read('../../voice/moods.json')), known = new Set(cast.ctx.face.expressions());
  for (const m of Object.keys(moods)) { assert.ok(MOODS[m], m); assert.ok(known.has(MOODS[m][0]), `${m} -> ${MOODS[m][0]}`); assert.ok(cast.ctx.face.resolveMood(m).known, m); }
});

test('voiced lines have aligned lip sync', () => {
  const have = lines.filter(l => cast.ctx.face.has(l.id));
  assert.ok(have.length >= Math.min(100, lines.length * 0.5), `${have.length} of ${lines.length}`);
  for (const l of have.slice(0, 40)) assert.ok(cast.ctx.face.info(l.id).dur > 0.2, l.id);
});

function speak(a, line, sec = 2) {
  a.mood(line.mood, 1); a.say({ t0: 0, ...line }); a.play('talk', { loop: true, fade: 0.3 }); a.lookAt(engine.camera.position.clone());
  let most = 0;
  for (let t = 0; t < sec; t += 1 / 30) { a.seek(t); a.update(1 / 30); most = Math.max(most, a.fig.faceState.jaw); }
  return most;
}

test('speech moves the mouth from tracks, text and envelopes', () => {
  const a = spawn('tantivy'); run(a, 0.3);
  const l = lines.find(x => cast.ctx.face.has(x.id) && x.duration > 3);
  assert.ok(speak(a, { id: l.id, text: l.text, mood: l.direction, duration: l.duration }) > 0.1, 'track');
  a.stop(); run(a, 1); assert.ok(a.fig.faceState.jaw < 0.1, 'mouth closes');
  assert.ok(speak(a, { id: 'unknown', text: 'Oh, I say, what about another round of tea?', mood: 'joy', duration: 3 }) > 0.1, 'text');
  a.stop();
  const env = 'aaaaa' + 'mzrmzrmzr'.repeat(8) + 'aaaaa';
  assert.ok(speak(a, { id: 'unknown2', text: 'Oh, I say, what about another round of tea?', mood: 'warm', duration: env.length / 25, env }) > 0.1, 'envelope');
  a.seek(99); a.update(1 / 30); a.seek(100); a.update(1 / 30);
  a.stop(); a.say({}); run(a, 0.2); a.say(null); a.mood('nonsense'); a.mood(null); sane(a);
  a.dispose();
});

test('gestures under lines and listeners stay sane', () => {
  const a = spawn('bloat'), b = cast.create('osbie'); b.place(1.2, 0, 0.5, -1);
  for (const c of ['point', 'shrug', 'laugh', 'cower', 'look', 'sing', 'argue']) {
    a.mood(c === 'sing' ? 'hymn' : 'angry', 1); a.say({ text: 'Now look here, this simply will not do at all.', mood: 'angry', duration: 4 });
    a.play(c, { loop: true, fade: 0.3 }); b.lookAt(a.headPos()); b.play('listen');
    run(a, 0.8); run(b, 0.8); sane(a); sane(b);
    assert.equal(b.look.other, a);
    a.stop(); a.play('idle'); run(a, 0.2);
  }
  a.dispose(); run(b, 0.2); b.dispose();
});

test('held props follow the hand and come back', () => {
  const a = spawn('tantivy'), p = new THREE.Group(); engine.scene.add(p);
  a.hold(p, 'right'); run(a, 0.5);
  assert.ok(p.getWorldPosition(new THREE.Vector3()).distanceTo(at(a, 'handR')) < 0.4);
  a.dispose(); assert.equal(p.parent, engine.scene); p.removeFromParent();
});

test('unknown ids and early creation never throw', async () => {
  for (const id of ['nobody', '', 'toString', undefined]) {
    const a = cast.create(id);
    a.place(1, 0, 1, 0); a.play('walk'); a.move(1); a.lookAt(null); a.say({ text: 'hi' }); a.seek(0.1); a.stop(); a.mood('joy', 1); a.hold(null, 'left'); a.update(0.1);
    assert.ok(a.headPos().y > 1); a.dispose();
  }
  await cast.load(['nobody']);
  for (const id of IDS.slice(0, 8)) await cast.load([id]);
  const late = cast.create('major'); late.place(2, 0, 2, 0); late.play('sit');
  await late.loaded; assert.ok(late.headPos().y < 1.45); late.update(0.1); late.dispose();
});

test('the same seed gives the same performance', () => {
  const pose = () => { const a = spawn('roger', { seed: 4 }); run(a, 1); const p = at(a, 'handL').toArray(); a.dispose(); return p; };
  assert.deepEqual(pose(), pose());
});

test('crowds of every kind gather, walk and leave', async () => {
  for (const kind of CROWD_KINDS) {
    const c = cast.crowd({ kind, count: 20, area: [0, 0, 20, 20], seed: 2 }); await c.ready;
    assert.equal(c.count, 20, kind); assert.ok(c.root.children.length <= 16, `${kind} draw calls`);
    for (let i = 0; i < 100; i++) c.update(0.1);
    for (const p of c.people) assert.ok(p.x > -1.5 && p.x < 21.5 && p.z > -1.5 && p.z < 21.5, `${kind} ${p.x} ${p.z}`);
    c.dispose(); assert.equal(c.root.parent, null);
  }
  const path = () => cast.crowd({ kind: 'london', count: 6, paths: [[[0, 0], [0, 30]]], seed: 7 });
  const c = path(), d = path(); await c.ready;
  assert.deepEqual(c.people.map(p => p.z), d.people.map(p => p.z));
  const z = c.people[0].z; run(c, 2); assert.ok(Math.abs(c.people[0].z - z) > 1);
  c.dispose(); d.dispose();
  const seats = Array.from({ length: 10 }, (_, i) => [i, 0, 5, Math.PI]);
  const s = cast.crowd({ kind: 'theatre', seats, count: 10 }); await s.ready; run(s, 0.5);
  assert.equal(s.count, 10); assert.ok(s.people.every(p => p.mode === 'sit' && p.z === 5)); s.dispose();
  for (const bad of [undefined, {}, { kind: 'nope', count: 3, area: [0, 0, 9, 9] }, { kind: 'london', count: -4 }, { paths: [[], [[0, 0]]] }]) { const k = cast.crowd(bad); await k.ready; k.update(0.1); k.dispose(); }
});

test('lower tiers cost less', async () => {
  await cast.load(['pointsman']);
  const hi = spawn('pointsman'), full = tris(hi); hi.dispose();
  for (const [tier, share] of [['low', 0.8], ['min', 0.3]]) {
    const h = await host(tier); await h.cast.load(['pointsman', 'agent']);
    const a = h.cast.create('pointsman'); a.place(0, 0, 0, 0); run(a, 0.3); sane(a);
    assert.ok(tris(a) < full * share, `${tier}: ${tris(a)} of ${full}`);
    const p = h.cast.create('agent', { lod: 1, color: 0xff0000, seed: 3 }); run(p, 0.2);
    const c = h.cast.crowd({ kind: 'berlin', count: 100, area: [0, 0, 30, 30] }); await c.ready; run(c, 0.5);
    assert.ok(c.count <= 40);
    h.cast.dispose(); assert.equal(h.engine.scene.children.length, 0);
  }
});
