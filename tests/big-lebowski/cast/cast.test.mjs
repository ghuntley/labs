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
const { GRIPS, gripFor } = await mod('cast/anim/grips.js');
const { VOCAB } = await mod('core/vocab.js');
const { propNow } = await mod('cast/anim/holding.js');
const lib = await mod('cast/anim/lib.js');
const THREE = await mod('gfx/three.js');
// Moves other parts of the production declare; they define them when their scenes load.
const EXTRA = { ...VOCAB.moves, ...VOCAB.once };

const finite = f => [...f.an.pose.q, ...f.an.pose.p, ...f.an.pose.c].every(Number.isFinite);

test('every model has a body of its own', () => {
  for (const id of [...Object.keys(MODELS), ...ANIMALS]) {
    if (VOCAB.models[id] && !BUILT.includes(id)) { assert.ok(BUILT.includes(C.fileOf(id)), `${id} borrows a body`); continue; }
    assert.ok(BUILT.includes(id), `${id} is built`); assert.equal(C.fileOf(id), id);
  }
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
    if (EXTRA[n]) {
      // follow the fallbacks down to a move built in here
      let b = EXTRA[n]; for (let i = 0; i < 5 && EXTRA[b] && !known(b); i++) b = EXTRA[b];
      assert.ok(known(b), `${n}: fallback ${EXTRA[n]} resolves to a built-in move`);
    } else assert.ok(known(n), `move ${n}`);
    const m = moveFor(n); assert.ok(m, `${n} resolves`);
    if (m.clip) for (const s of 'mf') assert.ok(findClip(s, m.clip), `${n}: clip ${m.clip}`);
    if (ONCE.has(n)) assert.equal(m.loop, false, `${n} plays once`);
  }
  for (const g of GAITS) for (const s of 'mf') assert.ok(findClip(s, g)?.speed, `gait ${g}`);
  for (const [who, M] of Object.entries(MANNER)) for (const c of [M.walk, ...Object.values(M.clips || {})].filter(Boolean)) assert.ok(findClip('m', c), `${who}: ${c}`);
  for (const n in GRIPS) { const G = gripFor(n); if (G.over) assert.ok(LIB[G.over], `${n}: ${G.over}`); }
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
  const tex = K.ctx.tex, has = () => [...tex.cache.values()].some(e => e.path.includes(`skin/${ROSTER.dude.skin.tex}.webp`));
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

// A stand-in prop of the given size, standing on its origin.
const prop = (w, h, d, y = 0) => { const g = new THREE.Group(), b = new THREE.BoxGeometry(w, h, d); b.translate(0, h / 2 + y, 0); g.add(new THREE.Mesh(b)); return g; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const settle = (f, n = 20) => { for (let i = 0; i < n; i++) f.update(1 / 30); };

test('poses added through kit.POSES play with their fn and params', async () => {
  const f = await make('dude'), P = f.an.P, calls = [];
  MOVES.t_custom = 'windUp';
  f.play(C.resolve('t_custom'), 0); settle(f, 3);
  assert.equal(f.cur.mv, LIB.windUp, 'the fallback plays until the pose is defined');
  A.POSES.t_custom = { base: 'idle', fn: (a, t, v) => { calls.push([a, t, v]); a.applyOver({ spine: [0.3 * v.k, 0, 0] }, 1); a.reach({ R: [[-0.2, -0.3 + v.k * 0.6, 0.35], [-1, -0.5, 0], [0, 0.5, 1], [1, 0, 0], 1.2] }, 1); } };
  f.params = { k: 0 }; settle(f);
  assert.equal(f.cur.mv.name, 't_custom', 'a pose defined later takes over');
  assert.equal(f.def, A.POSES.t_custom);
  const [who, t, v] = calls.at(-1); assert.equal(who, f); assert.ok(t > 0); assert.equal(v, f.params);
  const low = P.at('handR')[1]; f.params.k = 1; settle(f, 2);
  assert.ok(P.at('handR')[1] > low + 0.4, 'params move the hand');

  // laid over a seated body
  f.play('sit', 0); settle(f, 3); const hip = f.an.pose.p[1], rest = P.at('handR')[1];
  f.setOverlay('t_custom'); settle(f, 30);
  assert.ok(P.at('handR')[1] > rest + 0.3, 'fn runs in an overlay'); assert.ok(Math.abs(f.an.pose.p[1] - hip) < 0.02);

  // a full pose, with rp in hip heights and the body laid down after fn
  f.setOverlay(null);
  A.POSES.t_full = { base: 'idle', full: A.mirror({ ...A.ARMS_DOWN }), y: 0.5, lie: -Math.PI / 2, fn: a => { a.rp[1] -= 0.2; } };
  f.play('t_full', 0); settle(f, 3);
  assert.ok(Math.abs(f.an.pose.p[1] - (0.5 * (P.hip0 - P.drop) + P.drop - 0.2 * P.hip0)) < 1e-3);
  assert.ok(P.at('head')[2] < f.an.pose.p[2] - 0.4, 'lie lays the body back');

  // built on a move that has no recorded clip
  A.POSES.t_stool = { base: 'sitStool', over: { head: [0.3, 0, 0] } };
  f.play('t_stool', 0); settle(f, 3);
  assert.ok(P.at('thighL')[1] > SEAT.sitStool && P.at('thighL')[1] < SEAT.sitStool + 0.15);

  // a declared gesture ends; a broken one does not stop the frame
  ONCE.add('t_once'); A.POSES.t_once = { base: 'idle', reach: A.both([[0.2, 0, 0.3], [1, -1, 0], [0, 0, 1], [-1, 0, 0], 0.5]) };
  f.play('t_once', 0); f.update(2); assert.ok(f.done);
  const warn = console.warn; console.warn = () => {};
  A.POSES.t_bad = { base: 'idle', fn: () => { throw new Error('nope'); } };
  f.play('t_bad', 0); settle(f, 3); assert.ok(finite(f));
  MOVES.t_bad2 = 'idle'; LIB.t_bad2 = { name: 't_bad2', loop: true, dur: 4, clip: 'idle', fn: () => { throw new Error('nope'); } };
  f.play('t_bad2', 0); settle(f, 3); assert.equal(f.cur.mv, LIB.idle);
  console.warn = warn;
  // a declared gesture falls back to a moment of a held pose, and ends even when written as a pose
  ONCE.add('t_once2'); MOVES.t_once2 = 'windUp';
  f.play('t_once2', 0); f.update(2); assert.ok(f.done);
  lib.pose('t_once2', { fn: P => P.spine(0.2) }); f.update(0.01); f.update(2);
  assert.equal(f.cur.mv.name, 't_once2'); assert.ok(f.done);
  for (const n of ['t_custom', 't_full', 't_stool', 't_once', 't_once2', 't_bad', 't_bad2']) { delete A.POSES[n]; delete MOVES[n]; delete LIB[n]; ONCE.delete(n); }
  f.dispose();
});

test('moves written by scenes play on this animator', async () => {
  const acts = path.join(GAME, 'js/acts'), kit = { Cast: C, POSES: A.POSES, mirror: A.mirror, both: A.both, ARMS_DOWN: A.ARMS_DOWN }, names = Object.keys(EXTRA);
  for (const o of fs.readdirSync(acts)) for (const file of ['moves.js', 'poses.js']) {
    const rel = `acts/${o}/gfx/${file}`;
    if (!fs.existsSync(path.join(GAME, 'js', rel))) continue;
    const m = await mod(rel);
    await (m.loadPoses || m.installPoses)?.({ kit });
    // stand-ins in the older format play too
    if (typeof m.poses === 'function') {
      const old = {}; m.poses({ kit: { ...kit, POSES: old } });
      for (const n in old) { A.POSES['old_' + n] = old[n]; names.push('old_' + n); }
    }
  }
  const f = await make('walter');
  for (const n of names) {
    for (const k of [0, 0.5, 1]) {
      f.params = k ? { k, u: k, m: Math.round(k * 4), hit: k === 0.5 ? 0.5 : 0, phone: 1, pat: 1, rise: k, dip: k, a: k * 3, s: k - 0.5, b: k, turn: k - 0.7, pen: k, rub: 1, stir: 1 } : {};
      f.play(C.resolve(n), 0, { restart: true }); settle(f, 4); assert.ok(finite(f), `${n} at k=${k}`);
      assert.ok(!f.cur.mv.broken, `${n} runs`);
      if (known(n)) assert.equal(f.cur.mv.name, n);
      f.setOverlay(n); settle(f, 2); assert.ok(finite(f)); f.setOverlay(null);
    }
    f.play('sit', 0); f.setOverlay(C.resolve(n)); settle(f, 6); assert.ok(finite(f), `${n} over sit`); f.setOverlay(null);
    if (n.startsWith('old_')) delete A.POSES[n];
  }
  f.dispose();
});

test('held props sit where the hands put them', async () => {
  const f = await make('dude'), P = f.an.P, take = (n, o) => { f.carry(n, o); f.setOverlay(f.gripOver); return f.held.info; };
  let h = take('drink', prop(0.086, 0.1, 0.086));
  f.play('idle', 0); settle(f);
  assert.ok(propNow(P, h).up[1] > 0.95, 'a drink is carried upright');
  f.setOverlay(null); f.play('drink', 0, { restart: true }); f.t = 0.8; f.update(0.001);
  let now = propNow(P, h), rim = now.at.map((v, i) => v + now.up[i] * h.top);
  assert.ok(dist(rim, P.F('mouth')) < 0.07, `the rim meets the lips (${dist(rim, P.F('mouth'))})`);
  assert.ok(now.up[2] < -0.5, 'the glass tips toward the face');
  // pointing moves to the free hand
  f.play('point', 0, { restart: true }); f.t = 0.6; f.update(0.001);
  assert.ok(propNow(P, h).up[1] > 0.9 && P.grip(0)[2] > 0.4, 'the left hand points');

  h = take('bottle_v', prop(0.08, 0.3, 0.08)); f.play('pour', 0); settle(f);
  assert.ok(propNow(P, h).up[1] < -0.2, 'pouring tips the bottle past level');

  h = take('handset', prop(0.06, 0.25, 0.06, -0.025)); f.play('phone', 0); f.look = new THREE.Vector3(2, 1.6, 2); settle(f, 30);
  now = propNow(P, h); const ear = P.on('head', -Math.abs(P.m.face.ear[0]), P.m.face.ear[1], P.m.face.ear[2]);
  assert.ok(dist(now.at.map((v, i) => v + now.up[i] * h.ear), ear) < 0.12, 'the receiver stays at the ear');
  f.look = null;

  h = take('sheet', prop(0.21, 0.28, 0.01)); f.play('idle', 0); settle(f);
  now = propNow(P, h); const toEye = P.F('nasion').map((v, i) => v - now.at[i]), l = Math.hypot(...toEye);
  assert.ok(now.fwd.reduce((s, v, i) => s + v * toEye[i] / l, 0) > 0.6, 'a page faces its reader');
  assert.ok(Math.abs(dist(P.grip(0), now.at) - dist(P.grip(1), now.at)) < 0.03, 'both hands hold the page');

  take('case', prop(0.46, 0.38, 0.12)); f.play('idle', 0); settle(f);
  assert.ok(f.held.obj.position.y > 0.1 && f.held.obj.position.x < -0.2, 'a case hangs beside the leg');

  // a move that places the ball itself outranks the carrying pose
  LIB.t_raise = { name: 't_raise', loop: true, dur: 4, clip: 'idle', mask: 'upper', fn: P => { P.ball = [0, 2, 0.1]; } };
  take('ball', prop(0.22, 0.22, 0.22)); f.play('t_raise', 0); settle(f);
  assert.deepEqual(f.an.ball, [0, 2, 0.1]); delete LIB.t_raise;

  // a two-handed swing written with the hands the other way up still points the club outward
  LIB.t_bar = { name: 't_bar', loop: true, dur: 4, clip: 'idle', mask: 'upper', fn: P => { P.hand(1, [0, 1.3, 0.45], { f: [0, 1, 0], p: [1, 0, 0] }); P.hand(0, [0, 1.3, 0.34], { f: [0, 1, 0], p: [-1, 0, 0] }); } };
  h = take('crowbar', prop(0.03, 0.87, 0.1, -0.14)); f.play('t_bar', 0); settle(f);
  assert.ok(propNow(P, h).up[2] > 0.9); delete LIB.t_bar;

  // a scene's move keeps the carrying pose unless it closes a hand round the prop
  lib.pose('t_rest', { seat: true, clip: null, fn: (P, t, p, A) => LIB.sitTable.fn(P, t, p, A) });
  lib.pose('t_glass', { seat: true, clip: null, fn: (P, t, p) => { P.sit(0.45, { lean: 0.3 }); P.reachTo(p.left ? 0 : 1, [p.left ? 0.1 : -0.1, 0.85, 0.4], { f: [-0.5, 0, 1], p: [-1, -0.3, 0], g: 'glass' }); P.reachTo(p.left ? 1 : 0, P.lap(p.left ? 1 : 0)); } });
  lib.pose('t_call', { fn: P => P.touch(1, 'ear', [0.035, -0.04, 0.03], { f: [0, 0.8, -0.6], p: [-1, 0, 0], g: 'phone' }) });
  h = take('menu', prop(0.24, 0.34, 0.01)); f.params = {}; f.play('t_rest', 0); settle(f);
  assert.ok(propNow(P, h).fwd[2] < -0.5, 'a menu is still held up to read');
  h = take('drink', prop(0.086, 0.1, 0.086)); f.play('t_glass', 0); settle(f);
  now = propNow(P, h); assert.ok(now.up[1] > 0.98 && Math.abs(now.at[1] - 0.85) < 0.03, 'a glass stays level where the move put it');
  f.params = { left: 1 }; settle(f, 3); assert.ok(Math.abs(propNow(P, h).at[1] - 0.85) < 0.03, 'the right hand takes over from the left');
  f.params = {}; h = take('handset', prop(0.06, 0.25, 0.06, -0.025)); f.play('t_call', 0); settle(f);
  now = propNow(P, h); assert.ok(dist(now.at.map((v, i) => v + now.up[i] * h.ear), P.on('head', -Math.abs(P.m.face.ear[0]), P.m.face.ear[1], P.m.face.ear[2])) < 0.12);
  for (const n of ['t_rest', 't_glass', 't_call']) delete LIB[n];

  // the reflex hammer meets the knee
  h = take('late_reflex', prop(0.07, 0.26, 0.02, -0.05)); f.params = { at: [0, 0.8, 0.7], k: 0 }; f.play('late_tap', 0); settle(f);
  now = propNow(P, h); assert.ok(dist(now.at.map((v, i) => v + now.up[i] * 0.18), [0, 0.8, 0.7]) < 0.1, 'the hammer reaches the knee');
  f.params = {};

  f.carry('no_such_prop', new THREE.Group()); assert.equal(f.gripOver, null, 'a missing prop leaves the hands free');
  for (const n in GRIPS) { take(n, prop(0.1, 0.25, 0.06)); f.play('idle', 0); settle(f, 2); assert.ok(finite(f) && f.held.obj.position.toArray().every(Number.isFinite), n); }
  f.dispose();
});
