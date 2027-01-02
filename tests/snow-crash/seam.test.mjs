// The seams between game code and rendering (js/seam/), the inventories the
// overhaul is built from, and a save written before the overhaul.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { HERE, REPO, GAME, OUT, game, src } from './v2/common.mjs';
import { world } from './v2/world.mjs';

const W = await world('low');
const { THREE, R, V } = W;
const C = await game('core/campaign.js');
const actors = await game('js/seam/actors.js');
const mats = await game('js/seam/materials.js');
const effects = await game('js/seam/effects.js');
const { LEVELS } = await game('js/seam/renderer.js');
const { spokenLine } = await game('js/view/common.js');
const { Narration, beatClips, chapterClips } = await game('core/voice.js');
const { emptyInput } = await game('core/sim.js');
const read = f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const beats = C.CHAPTERS.flatMap(c => c.beats.map((b, i) => ({ ch: c.n, b: i, id: `${c.n}.${i}`, ...b })));

test('game code reaches rendering only through the seams', () => {
  const files = ['', 'view/', 'world/'].flatMap(d => fs.readdirSync(path.join(GAME, 'js', d)).filter(f => f.endsWith('.js')).map(f => `js/${d}${f}`));
  for (const f of files) {
    const s = src(f);
    assert.doesNotMatch(s, /from '[./]*gfx\/(renderer|actors|mats|fx|post|sky|glsl|relief|custom|trail)\.js'/, f);
    assert.doesNotMatch(s, /new THREE\.\w*Material\(/, `${f} makes its own material`);
    assert.doesNotMatch(s, /\.uniforms\b|\.u\.(uFx|uFlash|uGlow|uTint)|userData\.u\b/, `${f} touches shader uniforms`);
  }
  for (const f of ['js/main.js', 'js/hud.js', 'js/input.js']) assert.doesNotMatch(src(f), /\b(view|V)\.R\b/, f);
  // the actor seam knows nothing of this game, so another game can take it
  assert.deepEqual([...src('js/seam/actors.js').matchAll(/from '([^']+)'/g)].map(m => m[1]), ['../gfx/actors.js']);
});

test('an actor offers everything the seam promises', async () => {
  await actors.loadMotion(); await actors.loadActor('hiro');
  assert.ok(actors.hasActor('hiro') && !actors.hasActor('nobody'));
  const a = actors.createActor('hiro', { seed: 1 });
  assert.equal(a.name, 'hiro'); assert.equal(a.o.seed, 1);
  assert.ok(a.root.isObject3D && a.def.leg > 0.5 && a.def.eye[1] > 1 && a.def.top > 1.5 && a.def.female === false);
  for (const b of ['head', 'upper', 'handL']) assert.ok(a.bone(b).isObject3D, b);
  assert.equal(a.acc, 0); assert.equal(a.rate, 1); assert.equal(a.fade, 1);
  a.set('crossed', 0.2); assert.equal(a.fade, 0); a.update(0.3); assert.equal(a.fade, 1);

  const c = a.clip('cutA'); assert.equal(c.name, 'cutA'); assert.ok(c.hit > 0 && c.d > c.hit);
  const act = a.play('cutA', { speed: 0.2, hold: true });
  assert.equal(a.act, act); assert.equal(act.c.name, 'cutA'); assert.ok(act.hold && act.rate === 0.2);
  assert.equal(a.release(0.06, 1.4), act);
  assert.ok(Math.abs(act.t - (c.hit - 0.06)) < 1e-9 && act.rate === 1.4 && !act.hold);
  a.update(1); assert.equal(a.act, null); assert.equal(a.release(), null);
  a.play('death', { hold: true }); a.update(5); assert.ok(a.act); a.stop(); assert.equal(a.act, null);

  a.glitch = 0.5; a.ghost = 0.25; assert.equal(a.glitch, 0.5); assert.equal(a.ghost, 0.25);
  assert.ok(a.shown); a.shown = false; assert.ok(!a.shown); a.shown = true;
  a.warn(0.5, 0.1, 0); a.warn(); a.flash = 1; a.update(0.5); assert.equal(a.flash, 0);

  const prop = new THREE.Group(); assert.equal(a.hold(prop, 'R').children[0], prop); a.drop('R'); assert.equal(prop.parent.parent, null);
  const worn = a.attach(new THREE.Group(), 'upper', [0, 0.1, 0]); assert.equal(worn.parent, a.bone('upper'));
  const grip = a.ikTo('R', -0.3, 1.2, 0.3); grip.w = 0.5;
  a.setPose('ride', 0); a.pa.lean = 0.3; a.update(0.1); a.setPose(null, 0);
  a.speed = 3; a.lookT = 0.5; a.talkT = 1; a.mouth = 0.5; a.line = { id: '1.0.0', t: 0.2 }; a.update(0.1);
  a.dispose(); assert.equal(a.root.parent, null);
});

test('another actor backend can take over', async () => {
  const made = [];
  const prev = actors.useActors({ loadClips: async () => {}, loadBody: async () => {}, trimBodies: () => {}, has: () => true, create: (n, o) => { made.push(n); return { n, o }; } });
  try {
    const { person } = await game('js/world/cast.js');
    const a = person('ytbw', 'street');
    assert.deepEqual(made, ['yt']); assert.equal(a.who, 'yt'); assert.ok(a.o.bw);
  } finally { actors.useActors(prev); }
  assert.ok(actors.hasActor('hiro'));
});

test('materials and effects answer through their seams', () => {
  for (const n of ['concrete', 'satin', 'fac2', 3]) assert.ok(mats.surface(n).mat.isMaterial, String(n));
  assert.ok(mats.surface('fac1').fuv && mats.tileOf('asphalt') > 0 && mats.isPlain('chrome') && !mats.isPlain('brick'));
  const m = mats.plain(0x112233, 0.5);
  mats.setColor(m, 0xff0000); assert.equal(m.color.getHex(), 0xff0000);
  mats.setColorRGB(m, 0, 1, 0); mats.setEmissive(m, 1, 0, 0); mats.setOpacity(m, 0.5); mats.twoSided(m);
  assert.equal(m.opacity, 0.5);
  assert.ok(mats.lit({ color: 0xffffff }, { gain: 2 }).isMaterial && mats.points(1).isMaterial);
  assert.ok(mats.dressing().density > 0);

  const fx = effects.createEffects(R); fx.begin(); fx.setAmbient(true);
  fx.sparks(0, 1, 0); fx.puff(0, 1, 0); fx.pixels(0, 1, 0); fx.ring(0, 1, 0, 2); fx.explode(0, 1, 0); fx.splash(0, 0, 0); fx.fire(0, 0, 0, 1, 0.1);
  fx.light(0, 1, 0, 0xffffff, 5, 10, 0.5); fx.emit({ x: 0, y: 0, z: 0 }); fx.sprite(0, 1, 0, 1, 0xffffff);
  fx.decal(0, 0, 0, 1, 0xffffff, { fill: 0.5 }); fx.beam(0, 0, 0, 0, 2, 0, 0.1, 0xffffff);
  const t = fx.trail(0xffffff); t.track(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), 0.016, true); t.reset();
  fx.update(0.1); assert.ok(fx.lights.length > 0 && fx.k > 0);
  fx.clear(); assert.equal(fx.lights.length, 0); effects.dropEffects(fx);
  const k = effects.createContacts(4); k.begin(); k.add(0, 0, 0, 1, 1); k.end(); assert.ok(k.mesh.isObject3D); k.dispose();
});

test('every kind of scene runs on a stand-in renderer', async () => {
  assert.deepEqual(LEVELS, ['min', 'low', 'medium', 'high', 'ultra']);
  const modes = new Set();
  for (const b of beats) {
    if (modes.has(b.mode)) continue; modes.add(b.mode);
    const n = R.frames;
    await W.enter(C.startBeat(b.ch, b.b, { god: true }));
    assert.ok(R.stage.group && Array.isArray(R.stage.lights), b.id);
    W.run(1.5);
    assert.ok(R.frames > n + 10 && V.camPos.toArray().every(Number.isFinite), b.id);
  }
  assert.equal(modes.size, 11);
  assert.equal(V.level, 'low'); assert.deepEqual(V.size, [1280, 720]);
  V.resize(800, 600, 1, 0.8); assert.equal(V.scale, 0.8); assert.deepEqual(V.size, [800, 600]);
  V.setQuality('min'); assert.equal(V.level, 'min');
  await W.enter(C.startBeat(1, 0, { god: true }));
  const g = C.startBeat(1, 0, { god: true }); V.rebind(g); assert.equal(V.g, g); assert.equal(V.v.g, g); V.render(0.016);
});

test('a speaking actor knows its line and how far in it is', async () => {
  const b = beats.find(b => b.mode === 'talk' && b.lines.length > 4 && b.lines[0][1] === 'Hiro');
  const g = C.startBeat(b.ch, b.b), v = await W.enter(g);
  assert.equal(spokenLine(g), null);
  const N = new Narration(g, beatClips(b.ch, b.b)); N.start(g.cur); N.update(0.5, emptyInput());
  V.render(0.016);
  const a = v.people.find(p => p.id === 'hiro').a;
  assert.equal(a.line.id, `${b.id}.0`); assert.ok(Math.abs(a.line.t - 0.5) < 1e-9);
  g.voiceT = 0.25; assert.equal(spokenLine(g).t, 0.25);
  assert.ok(v.people.every(p => p.a === a || !p.a.line));
  N.stop(); V.render(0.016); assert.equal(a.line, null);
});

test('the voice inventory covers every recorded line', () => {
  const L = fs.readFileSync(path.join(OUT, 'voice.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  const total = C.CHAPTERS.reduce((n, c) => n + chapterClips(c.n).beats.flat().filter(Boolean).length, 0);
  assert.equal(L.length, total);
  const sizes = {};
  for (const l of L) {
    for (const k of ['id', 'file', 'offset', 'duration', 'text', 'speaker', 'direction']) assert.ok(k in l, `${l.id} ${k}`);
    const [ch, b, i] = l.id.split('.').map(Number), c = beatClips(ch, b)[i];
    assert.equal(l.at, c.at); assert.equal(l.len, c.len); assert.equal(l.duration, c.dur);
    assert.ok(Math.abs(l.offset - c.at / 5000) < 0.001);
    sizes[l.file] ??= fs.statSync(path.join(REPO, l.file)).size;
    assert.ok(l.at + l.len <= sizes[l.file]);
  }
});

test('the cast inventory gives everyone an age and marks minors', () => {
  const { cast, offscreen } = read('cast.json'), { cast: recipes } = read('cast-recipes.json');
  for (const c of cast) {
    const r = recipes[c.id]; assert.ok(r, c.id);
    const ages = [].concat(r.age); assert.ok(ages.every(a => a > 0), c.id);
    assert.equal(!!c.minor, Math.min(...ages) < 18, c.id);
    if (c.minor) assert.ok(r.tags.includes('minor') && c.care, c.id);
  }
  for (const c of offscreen) assert.equal(!!c.minor, c.age < 18, c.speaker);
  assert.equal(cast.find(c => c.id === 'yt').age, 15);
});

test('the set inventory covers every scene', () => {
  const index = read('sets/index.json');
  assert.deepEqual(index.flatMap(r => r.scenes).sort(), beats.map(b => b.id).sort());
  for (const r of index) {
    const D = read('sets/' + r.file);
    assert.ok(r.seconds > 0 && D.seconds === r.seconds, r.id);
    if (D.kind === 'route') { for (const x of D.rides) assert.ok(x.centerline.length > 2 && x.marks.start && x.marks.finish, x.id); continue; }
    for (const k of ['lights', 'colliders', 'openings', 'portals', 'scenes']) assert.ok(Array.isArray(D[k]), `${r.id} ${k}`);
    assert.ok(D.walkable && D.layout.footprint.length === 4 && Object.keys(D.marks).length, r.id);
  }
});

test('the names inventory and the shot list are complete', () => {
  const N = read('names.json');
  for (const k of ['materials', 'clips', 'poses', 'props', 'pieces', 'effects']) assert.ok(Object.keys(N[k]).length >= 4, k);
  const { shots } = JSON.parse(fs.readFileSync(path.join(HERE, 'shots.json'), 'utf8'));
  assert.ok(shots.length >= 16);
  assert.equal(new Set(shots.map(s => s.id)).size, shots.length);
  for (const s of shots) assert.ok(/^[A-Za-z0-9._-]+$/.test(s.id) && beats.some(b => b.id === s.scene), s.id);
});

test('progress saved before the overhaul still reads', async () => {
  const { storage, expect } = JSON.parse(fs.readFileSync(path.join(HERE, 'baseline-save.json'), 'utf8'));
  const { validSave } = await game('core/net.js');
  const { readBookmark, resumeAt } = await game('core/bookmark.js');
  const { DEFAULT_KEYS } = await game('js/input.js');
  const data = JSON.parse(storage['labs.snow-crash.auto-v1']).data;
  assert.ok(validSave(data)); assert.deepEqual(data, expect.data);
  const m = readBookmark(JSON.parse(storage['snow-crash.mark-v1']), data.ch, data.b);
  assert.equal(m.score, expect.line.score);
  const g = C.startBeat(data.ch, data.b); resumeAt(g, m.spot);
  assert.equal(g.i, expect.line.i); assert.equal(g.cur.text, expect.line.text);
  const prefs = JSON.parse(storage['snow-crash.prefs-v1']);
  assert.ok(LEVELS.includes(prefs.quality));
  for (const k in prefs.keys) assert.ok(DEFAULT_KEYS[k], k);
});
