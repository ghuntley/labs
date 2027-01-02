// node --test tests/big-lebowski/cast/cast.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cast, mod, GAME } from './harness.mjs';

const { A, make } = await cast(1);
const K = A.castKit();
const { ROSTER } = await mod('cast/fig/roster.js');
const { BUILT } = await mod('cast/manifest.js');
const { MODELS, ANIMALS } = await mod('core/roster.js');
const { MOVES, ONCE, GAITS, BOWL, SEAT, ANIMAL_MOVES } = await mod('core/moves.js');
const C = await mod('cast/index.js');
const beast = await mod('cast/anim/beast.js');
const { MOODS, faceOf } = await mod('core/moods.js');
const { known, moveFor, MOVES: LIB } = await mod('cast/anim/animator.js');
const { findClip } = await mod('cast/anim/clips.js');
const { EXPRESS, express, sitTalk } = await mod('cast/anim/moods.js');
const { MATERIALS, PATTERNS } = await mod('cast/fig/materials.js');
const { mat } = await mod('cast/fig/wardrobe.js');
const { MANNER } = await mod('cast/anim/manner.js');
const { GRIPS } = await mod('cast/anim/grips.js');

const finite = f => [...f.an.pose.q, ...f.an.pose.p, ...f.an.pose.c].every(Number.isFinite);

test('every model has a body of its own', () => {
  for (const id of [...Object.keys(MODELS), ...ANIMALS]) { assert.ok(BUILT.includes(id), `${id} is built`); assert.equal(C.fileOf(id), id); }
  assert.ok(ROSTER[C.fileOf('somebody-new')], 'an unknown model still gets a body');
  for (const n in MOVES) assert.equal(C.resolve(n), n);
});

test('every built model has its body, head, skin, hair and clothes', () => {
  for (const id of BUILT) {
    if (ANIMALS.includes(id)) continue;
    const r = ROSTER[id]; assert.ok(r, `${id} is in the roster`); assert.ok(MODELS[id], `${id} is a known model`);
    assert.ok(K.K.bodies[r.body], `${id}: body ${r.body}`); assert.ok(K.K.heads[r.head], `${id}: head ${r.head}`);
    assert.ok(fs.existsSync(path.join(GAME, `assets/cast/skin/${r.skin.tex}.webp`)), `${id}: skin`);
    for (const h of [r.hair, r.beard].flat().filter(Boolean)) assert.ok(K.W.has(h), `${id}: ${h}`);
    assert.ok(r.wear.length, `${id} is dressed`);
    for (const g of r.wear) {
      assert.ok(K.W.has(g.g), `${id}: ${g.g}`);
      for (const m of g.m || []) {
        const t = typeof m === 'string' ? m.split(/[:/]/)[0] : m.t || 'cotton';
        assert.ok(MATERIALS[t], `${id}: material ${t}`);
        const q = mat(m); if (q.pat) assert.ok(PATTERNS[q.pat], `${id}: pattern ${q.pat}`);
      }
    }
  }
});

test('every move, gait and grip resolves', () => {
  for (const n in MOVES) {
    assert.ok(known(n), `move ${n}`);
    const m = moveFor(n);
    if (m.clip) for (const s of 'mf') assert.ok(findClip(s, m.clip), `${n}: clip ${m.clip}`);
    if (ONCE.has(n)) assert.equal(m.loop, false, `${n} plays once`);
  }
  for (const g of GAITS) for (const s of 'mf') assert.ok(findClip(s, g)?.speed, `gait ${g}`);
  for (const [who, M] of Object.entries(MANNER)) for (const c of [M.walk, ...Object.values(M.clips || {})].filter(Boolean)) assert.ok(findClip('m', c), `${who}: ${c}`);
  for (const [n, G] of Object.entries(GRIPS)) if (G.over) assert.ok(LIB[G.over], `${n}: ${G.over}`);
});

test('every mood has an expression', () => {
  for (const n in MOODS) {
    assert.ok(EXPRESS[n], n);
    for (const e in EXPRESS[n]) assert.ok(K.K.morphs[e], `${n}: ${e}`);
    assert.ok(known(sitTalk(n)));
    const got = express(faceOf(n), 1, MOODS[n][4] ?? 1);
    assert.deepEqual(Object.keys(got).sort(), Object.keys(EXPRESS[n]).sort(), `${n} is recognised from its weights`);
  }
});

test('every move plays standing and seated', async () => {
  const f = await make('dude');
  for (const n in MOVES) {
    f.play(n, 0, { restart: true });
    for (let i = 0; i < 6; i++) { f.update(0.25); assert.ok(finite(f), `${n} at ${f.t}`); }
    if (ONCE.has(n)) { f.update(3); assert.ok(f.done, `${n} ends`); }
    if (ONCE.has(n)) { f.play('sit', 0); f.update(0.05); f.setOverlay(n); f.update(0.4); assert.ok(finite(f), `${n} seated`); f.setOverlay(null); f.update(0.1); }
  }
  for (const g of GAITS) { f.gait = g; f.speed = 1.5; f.move(0); f.update(0.2); assert.ok(finite(f), g); }
  f.dispose();
});

test('the delivery releases the ball where BOWL says', async () => {
  for (const id of ['dude', 'walter', 'donny']) {
    const f = await make(id), P = f.an.P;
    f.play('bowlReady', 0); f.update(0.02);
    assert.deepEqual(f.an.ball, BOWL.hand);
    f.play('bowl', 0, { restart: true }); f.params = { bowlT: BOWL.releaseSec }; f.update(0.02);
    const b = f.an.ball, g = P.grip(1);
    assert.ok(Math.hypot(b[0] - BOWL.release[0], b[1] - BOWL.release[1], b[2] - BOWL.release[2]) < 1e-6);
    assert.ok(Math.hypot(b[0] - g[0], b[1] - g[1], b[2] - g[2]) < 0.16, `${id}'s hand is on the ball`);
    f.params = { bowlT: BOWL.sec }; f.update(0.02);
    assert.ok(Math.abs(f.an.pose.p[2] - BOWL.approachM) < 0.02);
    f.dispose();
  }
});

test('seated poses sit at the agreed heights', async () => {
  const f = await make('donny');
  for (const n of ['sit', 'sitStool', 'sitChair', 'sitBed']) {
    f.play(n, 0); f.update(0.02);
    const y = f.an.P.at('thighL')[1];
    assert.ok(y > SEAT[n] && y < SEAT[n] + 0.15, `${n}: ${y}`);
  }
  f.dispose();
});

test('the animals play every move, walk and run', async () => {
  for (const id of ANIMALS) {
    const f = C.make(await C.load(id), id);
    assert.ok(f.animal);
    const ok = what => { for (const b of f.list) assert.ok([...b.quaternion.toArray(), ...b.position.toArray()].every(Number.isFinite), `${id} ${what} ${b.name}`); };
    for (const m of ANIMAL_MOVES) {
      assert.ok(beast.MOVES[m], m);
      f.anim = m; for (let i = 0; i < 20; i++) { f.update(0.1); ok(m); }
      assert.equal(f.cur.name, m);
      const h = f.bonePos('head'); assert.ok(h.y > 0 && h.y < 0.7, `${id} ${m}: head at ${h.y}`);
    }
    f.anim = 'idle';
    for (const v of [0.5, 1.5, 4]) { f.speed = v; for (let i = 0; i < 20; i++) { f.update(0.03); ok(`speed ${v}`); } assert.ok(f.an.moveW > 0.9); }
    f.dispose();
  }
});

test('effects asked for at run time reach the shaders', async () => {
  const f = await make('walter');
  f.params = { dust: 0.4 }; f.update(0.02);
  assert.equal(f.fig.fx.dust, 0.4);
  assert.ok(f.fig.mats.filter(m => m.userData.kind).every(m => m.defines.C_FX));
  f.dispose();
});

test('a returning character gets back the textures let go between scenes', async () => {
  const tex = K.ctx.tex, has = () => [...tex.cache.values()].some(e => e.path.includes('skin/m_mid'));
  A.trimActors(['dude'], 99); await A.loadActor('dude'); assert.ok(has());
  for (let i = 0; i < 3; i++) A.trimActors([], 99);
  assert.ok(!has());
  await A.loadActor('dude'); assert.ok(has());
});

test('trimming over many scenes drops only idle bodies', async () => {
  const ids = Object.keys(ROSTER).filter(id => !id.includes('_')).slice(13, 40);
  A.trimActors([], 0); A.trimActors([], 0);
  // a scene that names bodies it never loads, as when loading is cut short
  assert.deepEqual(C.trimActors(ids.slice(0, 20), 14), []);
  assert.deepEqual(C.trimActors(['dog', 'ferret', 'nobody'], 14), []);
  const seen = new Map();
  for (let i = 0; i < 12; i++) {
    const now = ids.slice(i * 2, i * 2 + 3), next = ids.slice(i * 2 + 2, i * 2 + 5);
    const gone = C.trimActors(now, 4);
    for (const id of gone) { assert.ok(seen.get(id).gone); assert.ok(!now.includes(id)); seen.delete(id); }
    for (const id of now) if (seen.has(id)) assert.ok(!seen.get(id).gone, `${id} was preloaded and kept`);
    assert.ok(seen.size <= 4 + now.length);
    for (const id of now) seen.set(id, await C.load(id));
    for (const id of next) seen.set(id, await C.load(id));
  }
  // on screen, mid-load and just preloaded bodies survive even a trim to nothing
  const [x, y, z, w] = ids.slice(0, 4);
  C.trimActors([x, w], 99);
  const ax = await C.load(x), aw = await C.load(w), f = C.make(ax, x);
  await C.load(y);
  const pending = C.load(z);
  const gone = C.trimActors([], 0);
  assert.ok(gone.includes(w) && aw.gone);
  for (const id of [x, y, z]) assert.ok(!gone.includes(id), `${id} kept`);
  const az = await pending;
  assert.ok(!ax.gone && !az.gone);
  f.dispose(); f.dispose();
  const later = C.trimActors([], 0);
  for (const id of [x, y, z]) assert.ok(later.includes(id), `${id} released later`);
  const again = await C.load(x); assert.ok(!again.gone);
  C.make(again, x).dispose();
});
