// The cast: packed bodies, the shared rig, animation and faces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../games/neuromancer/js/story/index.js';
import { CAST } from '../../games/neuromancer/core/cast.js';
import { LAYOUTS } from '../../games/neuromancer/core/layouts.js';
import { voiceKey, spokenSteps, parseVoicePack } from '../../games/neuromancer/core/voice.js';
import { parsePack } from '../../games/neuromancer/js/gfx/assets.js';
import { decodeBody, subdivide, configCast, CASTCFG, trimBodies, BODIES } from '../../games/neuromancer/js/gfx/cast/body.js';
import { LIPS, MOODS, lineInfo, loadLips } from '../../games/neuromancer/js/gfx/cast/face.js';
import { Figure, LIB, loadBody, setClips } from '../../games/neuromancer/js/gfx/actors.js';
import { crowdFor, person, receiver, holdLine, dropPerson } from '../../games/neuromancer/js/gfx/people.js';
import { T } from '../../games/neuromancer/core/tuning.js';
import { QUALITY, TIERS } from '../../games/neuromancer/js/gfx/quality.js';
import * as THREE from '../../games/neuromancer/js/gfx/three.js';

const root = new URL('../../games/neuromancer/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const has = f => existsSync(new URL('assets/' + f, root));
const bytes = f => { const b = readFileSync(new URL('assets/' + f, root)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const pack = f => { const b = inflateSync(readFileSync(new URL('assets/' + f, root))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

// Serve assets from disk so that the game's own loaders run here.
globalThis.fetch = async url => new Response(readFileSync(fileURLToPath(String(url).split('?')[0])));
globalThis.createImageBitmap = async () => ({ width: 64, height: 64, close() {} });

const anim = pack('anim.bin'); setClips(anim);
const clips = anim.meta.clips, rig = anim.meta.rig;
const bodies = readdirSync(new URL('assets/cast/', root)).filter(f => f.endsWith('.bin') && f !== 'lips.bin').map(f => f.slice(0, -4));
const actors = src('js/gfx/actors.js');
const table = (a, b) => actors.slice(actors.indexOf(a), actors.indexOf(b));

test('every body in the cast is shipped, and every shipped body is used', () => {
  const used = new Set(Object.values(CAST).map(c => c.body).filter(Boolean));
  for (const id of Object.keys(LAYOUTS)) for (const b of crowdFor(id)) used.add(b);
  for (const b of used) assert.ok(bodies.includes(b), `no body ${b}`);
  for (const b of bodies) { assert.ok(used.has(b), `unused body ${b}`); for (const s of ['', '_n', '_m']) assert.ok(has(`cast/${b}${s}.webp`), `${b}${s}.webp`); }
  assert.ok(bodies.length >= 70);
});

test('bodies are well formed and carry what their looks ask for', () => {
  const metas = {};
  for (const b of bodies) {
    const d = decodeBody(pack(`cast/${b}.bin`)), m = metas[b] = d.m, nb = m.J.length / 3;
    assert.equal(nb, rig.length, b);
    let lo = 9, hi = -9;
    for (let i = 0; i < d.n; i++) {
      lo = Math.min(lo, d.P[i * 3 + 1]); hi = Math.max(hi, d.P[i * 3 + 1]);
      let w = 0; for (let k = 0; k < 4; k++) { w += d.W[i * 4 + k]; if (d.J[i * 4 + k] >= nb) assert.fail(`${b}: bad joint`); }
      if (Math.abs(w - 1) > 0.03) assert.fail(`${b}: weights sum to ${w}`);
    }
    assert.ok(lo > -0.1 && lo < 0.1 && hi > 1 && hi < 2.3, `${b} spans ${lo}..${hi}`);
    for (const i of d.I) if (i >= d.n) assert.fail(`${b}: bad index`);
    for (const g of d.groups) {
      assert.ok(g.l.length >= 2 && g.c >= 0 && g.c <= 2, b);
      for (const [o, n] of g.l) assert.ok(n % 3 === 0 && o + n <= d.I.length, b);
      assert.ok(g.l.at(-1)[1] <= g.l[0][1], `${b}: lighter levels of detail`);
    }
    if (d.D) { assert.ok(d.D.every(Number.isFinite)); for (const n of ['aa', 'mm', 'blink', 'smile', 'browDown']) assert.ok(m.sh.includes(n), `${b}: ${n}`); }
  }
  for (const [id, c] of Object.entries(CAST)) {
    if (!c.body) continue;
    for (const w of c.wear || []) assert.ok(metas[c.body].G.some(g => g.g === w), `${id}: ${w}`);
    for (const k of [c.walk, c.say, c.idle].filter(Boolean)) assert.ok(clips[k], `${id}: ${k}`);
    if (c.mood) assert.ok(MOODS[c.mood], `${id}: ${c.mood}`);
  }
  for (const id of ['case', 'case2', 'molly', 'linda', 'ratz', 'deane', 'armitage', 'finn', 'riviera', 'maelcum', 'jane']) assert.ok(metas[id].sh, `${id} has a face`);
});

test('every clip the animator names exists', () => {
  const named = new Set();
  for (const [, n] of table('const POSES', 'const Z =').matchAll(/'(\w+)'/g)) if (!['glass', 'slate', 'crossed'].includes(n)) named.add(n);
  for (const [, n] of actors.matchAll(/(?:play|blow|clipFor)\('(\w+)'/g)) named.add(n);
  for (const [, n] of actors.matchAll(/\bC\.(\w+)/g)) named.add(n);
  assert.ok(named.size > 50);
  for (const n of named) assert.ok(clips[n], n);
  const frames = LIB.h.length / 3;
  for (const [n, c] of Object.entries(clips)) { assert.ok(c.n >= 2 && c.d > 0 && c.o + c.n <= frames, n); }
  for (const n of ['brisk', 'stroll', 'jog', 'run', 'sprint']) assert.ok(clips[n].v > 0, n);
  for (let i = 0; i < LIB.q.length; i += 4 * 97) assert.ok(Math.abs(Math.hypot(LIB.q[i], LIB.q[i + 1], LIB.q[i + 2], LIB.q[i + 3]) - 1) < 0.02);
});

test('lip tracks match the recorded lines', async () => {
  await loadLips();
  assert.ok(LIPS.meta);
  for (const m of LIPS.meta.moods) assert.ok(MOODS[m], m);
  for (const b of LIPS.d) if (b >> 4 >= LIPS.meta.vis.length) assert.fail('bad viseme');
  let want = 0, got = 0; const moods = new Set();
  for (const c of CHAPTERS) {
    const p = parseVoicePack(bytes(`voice/${String(c.n).padStart(2, '0')}.bin`));
    for (const s of spokenSteps(c)) {
      if (s.kind !== 'say' || !s.who || s.run) continue;
      want++; const i = lineInfo(s); if (!i) continue;
      got++; moods.add(i.mood);
      const sec = p.clips.get(voiceKey(s)).sec;
      assert.ok(Math.abs(i.track.length / LIPS.meta.hz - sec) < 0.3, `${s.sc}: track of ${i.track.length / LIPS.meta.hz}s for ${sec}s`);
    }
  }
  assert.ok(got > want * 0.95, `${got} of ${want} lines have lip tracks`);
  assert.ok(moods.size >= 8);
});

test('faces speak, emote and blink', async () => {
  configCast('medium', QUALITY.medium);
  const f = new Figure(await loadBody('case'), CAST.case);
  assert.ok(f.face);
  const lines = CHAPTERS.flatMap(spokenSteps).filter(s => s.who === 'case' && lineInfo(s));
  const line = lines.find(s => lineInfo(s).mood === 'angry' && lineInfo(s).track.length > 50);
  const base = { x: 0, y: 0, z: 0, yaw: 0, dist: 2 };
  let open = 0;
  for (let i = 0; i < 90; i++) { f.update(1 / 60, { ...base, talk: true, line, mouth: { open: 0.5, wide: 0.3, t: i / 60 } }); open = Math.max(open, f.face.open); }
  assert.ok(open > 0.2); assert.equal(f.face.mood, 'angry'); assert.ok(f.face.w.browDown > 0.3); assert.ok(f.u.uNM.value > 0);
  for (let i = 0; i < 60; i++) f.update(1 / 60, { ...base });
  assert.ok(f.face.w.aa < 0.05, 'the mouth closes');
  let blinked = false;
  for (let i = 0; i < 600 && !blinked; i++) { f.update(1 / 60, { ...base }); blinked = f.face.blink > 0; }
  assert.ok(blinked);
  // without a recording the mouth still moves
  for (let i = 0; i < 30; i++) f.update(1 / 60, { ...base, talk: true, mouth: { open: 0.8, wide: 0.3 } });
  assert.ok(f.face.w.aa + f.face.w.oh > 0.2);
  f.dispose();
});

test('figures hold every pose and state without breaking', async () => {
  configCast('medium', QUALITY.medium);
  const poses = [...table('const POSES', 'const SAY').matchAll(/(\w+): \{/g)].map(m => m[1]);
  const at = (f, b) => { f.root.updateMatrixWorld(true); return f.bone(b).getWorldPosition(new THREE.Vector3()); };
  for (const id of ['case', 'molly', 'boy']) {
    const f = new Figure(await loadBody(CAST[id].body), { ...CAST[id] }), base = { x: 1, y: 0, z: 2, yaw: 0.5 };
    const run = (s, n = 20) => { for (let i = 0; i < n; i++) f.update(1 / 30, { ...base, stT: i / 30, ...s }); for (const b of f.bones) assert.ok(Number.isFinite(b.quaternion.x + b.quaternion.w + b.position.y), JSON.stringify(s)); };
    run({}); const stand = at(f, 'head').y;
    assert.ok(stand > 0.9 && stand < 2, `${id} head at ${stand}`);
    assert.ok(at(f, 'ftL').y < 0.25 && at(f, 'ftL').y > -0.1);
    run({ pose: 'sit' }); assert.ok(at(f, 'head').y < stand - 0.2, 'sitting lowers the head');
    run({ phone: true }, 30); assert.ok(at(f, 'handR').distanceTo(at(f, 'head')) < 0.3, 'the hand reaches the ear');
    for (const pose of poses) run({ pose }, 6);
    for (const st of ['strike', 'shoot', 'dash', 'hurt', 'wind', 'act', 'stun', 'use', 'throw', 'dead']) run({ st, act: 1, hits: 1 }, 6);
    for (const speed of [0.5, 1.5, 3, 6, 12]) run({ speed, combat: speed > 5 }, 6);
    run({ zeroG: true, speed: 1 }); run({ pose: 'sit', floor: true, talk: true });
    f.dispose();
  }
});

test('detail follows distance and the quality tier', async () => {
  let last = null;
  for (const t of TIERS) { configCast(t, QUALITY[t]); if (last) assert.ok(CASTCFG.tex >= last.tex && CASTCFG.lod <= last.lod && CASTCFG.detail >= last.detail, t); last = { ...CASTCFG }; }
  const d = decodeBody(pack('cast/case.bin')), s = subdivide(d);
  assert.ok(s.n > d.n && s.P.every(Number.isFinite));
  for (let i = d.n; i < s.n; i += 50) assert.ok(Math.abs(s.W[i * 4] + s.W[i * 4 + 1] + s.W[i * 4 + 2] + s.W[i * 4 + 3] - 1) < 0.03);
  trimBodies(); assert.equal(BODIES.defs.size, 0);
  configCast('high', QUALITY.high);
  const f = new Figure(await loadBody('case'), CAST.case), tris = () => f.mesh.geometry.index.count;
  f.update(0.016, { x: 0, z: 0, dist: 1 }); const near = tris();
  f.update(0.016, { x: 0, z: 0, dist: 40 }); assert.ok(tris() < near / 3);
  trimBodies(); assert.equal(BODIES.defs.size, 1, 'bodies in use stay');
  f.dispose(); trimBodies(); assert.equal(BODIES.defs.size, 0);
});

test('blinks and expressions keep their timing at any frame rate', async () => {
  configCast('medium', QUALITY.medium);
  const def = await loadBody('case');
  const at = hz => {
    const f = new Figure(def, CAST.case), face = f.face, s = { x: 0, y: 0, z: 0, yaw: 0, dist: 2 };
    face.setMood('angry', 1); face.nextBlink = 99;
    for (let i = 0; i < hz / 2; i++) face.update(1 / hz, s);
    const w = face.w.browDown; face.blink = 0.001; let t = 0;
    while (face.blink > 0 && t < 1) { face.update(1 / hz, s); t += 1 / hz; }
    f.dispose(); return { w, t };
  };
  const a = at(30), b = at(144);
  assert.ok(Math.abs(a.w - b.w) < 0.02, `${a.w} vs ${b.w}`);
  for (const r of [a, b]) assert.ok(Math.abs(r.t - T.blinkSec) < 0.04, `blink lasted ${r.t}`);
});

test('a lifted receiver stays on its lead and goes back on the hook', async () => {
  configCast('medium', QUALITY.medium);
  const world = new THREE.Group(), f = await person('case'); world.add(f.root);
  for (const [bx, bz] of [[-1, 0.2], [0.4, 1.2], [0.6, -1], [0, -1.2]]) {
    const base = f.cord?.base || { handset: new THREE.Group(), cord: new THREE.Vector3(), steel: true, rest: null };
    base.cord.set(bx, 1.2, bz); receiver(f, base);
    const s = { x: 0, y: 0, z: 0, yaw: 0, dist: 2, phone: false };
    f.update(0.016, s); holdLine(f); assert.ok(base.handset.visible && !f.cord.mesh.visible);
    s.phone = true; for (let t = 0; t < T.phoneLiftSec + 0.05; t += 0.016) f.update(0.016, s);
    holdLine(f); assert.ok(!base.handset.visible && f.cord.mesh.visible && f.cord.mesh.parent === world);
    const pts = f.cord.pts;
    assert.ok(pts[0].x < 0 && pts[0].y > 1.3, 'the lead leaves the receiver at the right ear');
    assert.ok(pts.at(-1).distanceTo(base.cord) < 1e-6);
    for (const p of pts.slice(8, -1)) assert.ok(Math.hypot(p.x, p.z) > 0.23 && p.y > 0.2, 'the lead hangs clear of the body');
    assert.ok(f.cord.P.array.every(Number.isFinite) && f.cord.N.array.every(Number.isFinite));
    s.phone = false; for (let t = 0; t < T.phoneLiftSec + 0.05; t += 0.016) f.update(0.016, s);
    holdLine(f); assert.ok(base.handset.visible && !f.cord.mesh.visible);
  }
  f.cord.base.handset.visible = false; dropPerson(f);
  assert.ok(f.cord.base.handset.visible); assert.equal(world.children.length, 0);
});

test('lead faces carry eyes, extra shapes and drive the shader', async () => {
  const { features } = await import('../../games/neuromancer/js/gfx/cast/body.js');
  for (const b of ['case', 'finn', 'armitage', 'maelcum', 'ratz', 'jane', 'linda', 'deane', 'riviera', 'cath', 'ashpool']) {
    const d = decodeBody(pack(`cast/${b}.bin`)), F = features(d);
    assert.ok(d.m.eyes && d.m.iris, `${b} has drawn eyes`);
    assert.ok(F.r > 0.008 && F.r < 0.03 && F.mouth > 0, `${b}: eye radius ${F.r}`);
    const [, top, bot, hw] = d.m.eyes; assert.ok(top > bot && hw > 0.006 && hw < 0.025, `${b}: eye opening`);
    for (const n of ['cheek', 'brow1', 'sneer', 'lookDown']) assert.ok(d.m.sh.includes(n), `${b}: ${n}`);
  }
  configCast('medium', QUALITY.medium);
  const f = new Figure(await loadBody('case'), CAST.case), s = { x: 0, y: 0, z: 0, yaw: 0, dist: 2 };
  assert.ok(f.u.uEye.value.w > 0);
  f.face.setMood('amused', 1);
  let cheek = 0, jaw = 0;
  for (let i = 0; i < 90; i++) { f.update(1 / 60, { ...s, talk: true, mouth: { open: 1, wide: 0.3 } }); cheek = Math.max(cheek, f.face.w.cheek); jaw = Math.max(jaw, f.face.w.aa); }
  assert.ok(cheek > 0.2, 'cheeks move with speech'); assert.ok(jaw > 0.3 && jaw < 0.8, `jaw ${jaw}`);
  assert.ok(f.u.uGaze.value.w > 0.2 && f.u.uExpr.value.y > 0.2);
  f.dispose();
});

test('tailored garments are mapped, bounded and fit the atlas', () => {
  for (const b of ['case', 'case2', 'maelcum', 'ratz', 'jane', 'ashpool', 'cath']) {
    const d = decodeBody(pack(`cast/${b}.bin`)); let worn = 0;
    for (let i = 0; i < d.n; i++) { if (d.A[i * 4 + 3] === 200) worn++; assert.ok(d.A[i * 4] <= 19, `${b}: class`); }
    assert.ok(worn > 1000, `${b} wears a modelled garment`);
    assert.ok(d.n < 40000, `${b}: ${d.n} vertices`);
  }
});
