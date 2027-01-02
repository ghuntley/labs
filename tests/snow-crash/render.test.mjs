import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as THREE from '../../games/snow-crash/js/gfx/three.js';
import { SURF, PLAIN, RELIEF, LOOK, U, TEX, surf, patch } from '../../games/snow-crash/js/gfx/mats.js';
import { MOODS, SKIES } from '../../games/snow-crash/js/gfx/sky.js';
import { QUALITY, LEVELS } from '../../games/snow-crash/js/gfx/renderer.js';
import { Kit } from '../../games/snow-crash/js/gfx/kit.js';
import { Decals, DECALS, Contacts } from '../../games/snow-crash/js/gfx/decals.js';
import { Governor } from '../../games/snow-crash/js/gfx/governor.js';
import { lensFor, pullFocus } from '../../games/snow-crash/js/gfx/lens.js';
import { texOpts } from '../../games/snow-crash/js/gfx/assets.js';
import { Trail } from '../../games/snow-crash/js/gfx/trail.js';
import { loadModels, model } from '../../games/snow-crash/js/gfx/models.js';
import { Stage } from '../../games/snow-crash/js/world/stage.js';
import { dress, STYLES, STYLE_OF } from '../../games/snow-crash/js/world/dress.js';
import { SETS } from '../../games/snow-crash/js/world/sets.js';
import { ROUTES } from '../../games/snow-crash/core/track.js';
import { T, FEEL } from '../../games/snow-crash/core/tuning.js';
import * as C from '../../games/snow-crash/core/campaign.js';

const asset = p => new URL(`../../games/snow-crash/assets/${p}`, import.meta.url);
function level(l) {
  const q = QUALITY[l], [pom, range, shadow, bevels, tier, dress] = q.look;
  Object.assign(LOOK, { pom, range, shadow, bevels, tier, dress, level: l }); texOpts.maps = q.maps;
  return q;
}
const compile = m => { const s = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s); return s; };

test('every surface, figure and mood has its maps', () => {
  for (const n in SURF) { for (const s of ['', '_n', '_h']) assert.ok(existsSync(asset(`mat/${n}${s}.webp`)), n + s); assert.equal(RELIEF[n]?.length, 4, n); }
  for (const n in PLAIN) assert.equal(RELIEF[n]?.length, 4, n);
  for (const f of ['grime', 'finish_n', 'decals']) assert.ok(existsSync(asset(`mat/${f}.webp`)), f);
  for (const f of readdirSync(asset('cast/')).filter(f => f.endsWith('.bin'))) assert.ok(existsSync(asset(`cast/${f.replace('.bin', '_n.webp')}`)), f);
  for (const m in MOODS) assert.ok(SKIES[m] && existsSync(asset(`hdri/${SKIES[m][0]}.webp`)), m);
});

test('cost only rises with quality, and phones get less', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    const a = QUALITY[LEVELS[i - 1]], b = QUALITY[LEVELS[i]];
    for (const k of ['ao', 'contact', 'gi', 'vol', 'lamps', 'dof', 'maps']) assert.ok((b[k] || 0) >= (a[k] || 0), `${LEVELS[i]} ${k}`);
    b.look.forEach((v, j) => assert.ok(v >= a.look[j], `${LEVELS[i]} look ${j}`));
  }
  const hi = QUALITY.high;
  for (const k of ['ao', 'contact', 'gi', 'vol', 'lamps', 'dof']) assert.ok(hi[k] > 0, k);
  assert.ok(QUALITY.low.look[0] > 0 && QUALITY.low.look[0] < hi.look[0]);
  for (const m in MOODS) assert.ok(MOODS[m].bloom <= 0.12, m);
});

test('materials compile in relief, wear and scattering by tier', () => {
  const t = new THREE.Texture(); TEX.brick = { a: t, d: t, h: t }; TEX.fabric = TEX.brick; TEX.finish = t;
  level('high');
  let s = compile(surf('brick', false, true));
  assert.match(s.fragmentShader, /if \(!hit && open\) discard/); assert.match(s.fragmentShader, /pShade; reflectedLight/); assert.match(s.vertexShader, /aEdge/);
  assert.match(compile(surf('fabric')).fragmentShader, /RE_Direct_SC/);
  assert.match(compile(surf('satin', false, true)).fragmentShader, /panel seams/);
  level('low');
  s = compile(surf('brick', false, true));
  assert.match(s.fragmentShader, /discard/); assert.doesNotMatch(s.fragmentShader, /pShade;/);
  level('min');
  s = compile(surf('brick', false, true));
  assert.doesNotMatch(s.fragmentShader, /textureGrad|vEdge/);
  assert.match(s.fragmentShader, /uBounce/);
  const keys = new Set(); for (const l of LEVELS) { level(l); keys.add(patch(new THREE.MeshStandardMaterial({ map: t, normalMap: t }), 'surf', { r: RELIEF.brick, shaped: true, u: { tH: { value: t } } }).customProgramCacheKey()); }
  assert.equal(keys.size, LEVELS.length);
  delete TEX.brick; delete TEX.fabric; delete TEX.finish;
});

test('bevelled boxes are closed and face outward', () => {
  level('high');
  const k = new Kit(); k.box('satin', 0xffffff, 1, 2, 3, 2, 1, 1.5, { skip: '', ry: 0.4 });
  const b = [...k.b.values()][0], P = i => new THREE.Vector3(b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]), c = new THREE.Vector3(1, 2.5, 3);
  assert.equal(b.i.length / 3, 44);
  let vol = 0;
  for (let i = 0; i < b.i.length; i += 3) {
    const [A, B, D] = [0, 1, 2].map(j => P(b.i[i + j]).sub(c)), n = B.clone().sub(A).cross(D.clone().sub(A));
    assert.ok(n.dot(A) > 0, 'winding'); vol += A.dot(B.clone().cross(D)) / 6;
  }
  assert.ok(vol > 2.95 && vol < 3, `volume ${vol}`);
  assert.equal(b.e.length, b.k * 4); assert.equal(b.w.length, b.k * 4);
});

test('edge data measures the distance to each side along the texture axes', () => {
  level('high');
  const k = new Kit(); k.box('brick', 0xffffff, 0, 0, 0, 4, 2, 1);
  const b = [...k.b.values()][0];
  for (let i = 0; i < b.k; i++) {
    const e = b.e.slice(i * 4, i * 4 + 4), bits = b.w[i * 4 + 3], ny = b.n[i * 3 + 1];
    if (ny === 0) {
      assert.ok(Math.abs(e[2] + e[3] - 2) < 1e-6);
      assert.ok(Math.abs(e[2] - (2 - b.p[i * 3 + 1])) < 1e-6, 'v runs down the wall');
      assert.ok(bits & 4 && !(bits & 8), 'the top edge is free and the foot is not');
    }
  }
});

test('decals face out of their surface', () => {
  const D = new Decals(); D.floor('oil', 0, 0, 0, 2, 2, 1); D.wall('tag', 0, 1, 0, 0.6, 0.8, 2);
  assert.ok(D.n[1] > 0.99); assert.ok(Math.abs(D.n[12] - 0.6) < 1e-6 && Math.abs(D.n[14] - 0.8) < 1e-6);
  assert.ok(D.u.every(v => v > 0 && v < 1));
  for (const s of Object.values(STYLES)) for (const n of [...s.floor, ...s.wall, ...(s.kerb ? [s.kerb] : [])]) assert.ok(DECALS[n], n);
});

test('every place has a dressing style, and dressing repeats exactly', () => {
  for (const n of [...Object.keys(SETS), ...Object.keys(ROUTES)]) assert.ok(STYLES[STYLE_OF[n]], n);
  const make = l => {
    const q = level(l), S = new Stage({ q }, 5), g = { set: 'clink', seed: 5 };
    S.L = { stage: true }; S.indoors = [12, 12, 4]; S.k.floor('floor', 0x999999, 0, 0, 0, 24, 24);
    S.k.box('concrete', 0x999999, 0, 0, -12.2, 24, 4, 0.4); S.k.box('brick', 0xffffff, 12.2, 0, 0, 0.4, 4, 24);
    dress(S, g);
    let v = 0; for (const b of S.k.b.values()) { v += b.k; assert.ok(b.p.every(Number.isFinite)); }
    return { v, ...S.dressed };
  };
  const a = make('high'), b = make('high'), lo = make('low');
  assert.deepEqual(a, b); assert.ok(a.decals > 0 && a.contacts >= 2); assert.ok(lo.decals < a.decals);
  assert.equal(U.uAge.value.x, STYLES.grimy.age[0]);
});

test('depth of field keeps threats sharp and can be turned off', () => {
  const sharp = (L, z) => Math.abs(z - L.dist) <= L.depth + 1e-9;
  const w = lensFor('walk', 4); assert.ok(sharp(w, 4) && sharp(w, 4 + T.foeSightM) && sharp(w, 4 + T.tailFarM));
  const r = lensFor('ride', 7); assert.ok(sharp(r, 7 + T.flashRangeM) && sharp(r, 7 + T.poonRangeM));
  let rad = 0; for (const c of C.CHAPTERS) c.beats.forEach((b, i) => { if (b.mode === 'duel') rad = Math.max(rad, C.startBeat(c.n, i).rad); });
  assert.ok(sharp(lensFor('duel', 6), 6 + rad * 2));
  assert.equal(lensFor('other', 10).aperture, 0);
  const talk = lensFor('scene', 2, { aperture: T.lensTalkGain, depth: T.lensTalkDepthM });
  assert.ok(!sharp(talk, 4));
  assert.equal(pullFocus({}, talk, 0.016, { k: 0 }).aperture, 0);
  const at = hz => { const L = { dist: 2, aperture: 1 }; for (let i = 0; i < hz / 6; i++) pullFocus(L, { ...talk, dist: 5 }, 1 / hz); return L.dist; };
  assert.ok(Math.abs(at(30) - at(144)) < 0.02);
  FEEL.depthOfField = false; assert.equal(pullFocus({}, talk, 0.016).aperture, 0); FEEL.depthOfField = true;
});

test('contact shadows stop at capacity', () => {
  const c = new Contacts(2, true); for (let i = 0; i < 5; i++) c.add(0, 0, 0, 1, 1); c.end();
  assert.equal(c.mesh.geometry.instanceCount, 2);
});

test('slow frames cost resolution first, then a quality level', () => {
  const feed = (G, fps, s, d = 1) => { for (let i = 0; i < fps * s; i++) d = G.frame(1 / fps, d); return d; };
  const G = new Governor();
  assert.equal(feed(G, 60, 20), 1); assert.equal(G.frame(5, 1), 1);
  assert.equal(feed(G, 30, 60), T.adaptFloor); assert.equal(G.next('high'), 'high', 'a 30 fps cap keeps its level');
  feed(G, 20, 4, T.adaptFloor); assert.equal(G.next('high'), 'high', 'a brief dip is forgiven');
  feed(G, 20, 10, T.adaptFloor); assert.equal(G.next('high'), 'medium'); assert.equal(G.next('low'), 'low'); assert.equal(G.next('min'), 'min');
  G.reset(); assert.equal(G.next('medium'), 'medium'); assert.equal(feed(G, 60, 120, T.adaptFloor), 1);
});

test('sword trails follow fast cuts, stay on the blade and fade on time', () => {
  const c = new THREE.Vector3(0, 1.3, 0), at = (ang, r) => new THREE.Vector3(Math.sin(ang) * r, 1.3, Math.cos(ang) * r);
  // swings through `turn` radians over `s` seconds
  const swing = (tr, hz, turn, s, on = true, from = 0) => { const n = Math.max(1, Math.round(hz * s)); for (let i = 1; i <= n; i++) { const g = from + turn * i / n; tr.track(at(g, 0.8), at(g, 1.3), c, s / n, on); } return from + turn; };
  const start = () => { const tr = new Trail(0xffffff); tr.track(at(0, 0.8), at(0, 1.3), c, 1 / 60, false); return tr; };
  const length = tr => tr.pts.slice(1).reduce((l, p, i) => l + p.b.distanceTo(tr.pts[i].b), 0);
  for (const hz of [30, 60, 144]) {
    const tr = start(), g = swing(tr, hz, 2.5, 0.06);
    assert.ok(tr.mesh.visible, `${hz} Hz`);
    assert.ok(Math.abs(length(tr) - 2.5 * 1.3) < 0.2, `arc length ${length(tr)} at ${hz} Hz`);
    for (const p of tr.pts) assert.ok(Math.abs(p.b.distanceTo(c) - 1.3) < 1e-6, 'the streak bends with the swing');
    const e = swing(tr, hz, 0.2, 0.05, false, g);
    assert.ok(tr.pts[0].b.distanceTo(at(e, 1.3)) < 1e-6, 'its head stays on the blade');
    assert.ok(tr.pos.every(Number.isFinite));
    swing(tr, hz, 0, T.trailLifeMs / 1000 + 0.04, false, e);
    assert.ok(!tr.mesh.visible && !tr.pts.length, 'gone after its life');
  }
  const slow = start(); swing(slow, 60, 0.5, 0.5); assert.ok(!slow.mesh.visible, 'slow movement leaves none');
  const held = start(); swing(held, 60, 2, 0.05); const n = held.pts.length; held.track(at(2, 0.8), at(2, 1.3), c, 0, true); assert.equal(held.pts.length, n, 'paused');
  held.reset(); assert.ok(!held.mesh.visible);
  FEEL.swordTrails = false; const off = start(); swing(off, 60, 2, 0.05); assert.ok(!off.mesh.visible); FEEL.swordTrails = true;
});

test('steel blades keep a sheen of their own', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async u => new Response(readFileSync(new URL(u)));
  try { await loadModels(['props']); } finally { globalThis.fetch = real; }
  for (const l of ['high', 'min']) {
    level(l);
    const sheen = n => model(n).userData.mat.userData.u.uGlow.value.w;
    assert.ok(sheen('katana') > 0 && sheen('machete') > 0); assert.equal(sheen('bat'), 0); assert.equal(sheen('sheath'), 0);
    assert.match(compile(model('katana').userData.mat).fragmentShader, /uGlow\.w/);
  }
  const g = model('katana').userData.parts.body.geometry.attributes;
  let steel = 0; for (let i = 0; i < g.position.count; i++) if (g.aSurf.getY(i) > 0.5 && Math.abs(g.aCol.getX(i) - g.aCol.getZ(i)) < 0.12) steel++;
  assert.ok(steel > 50);
});

test('patched shaders read vertex colour as three channels', async () => {
  const { facade } = await import('../../games/snow-crash/js/gfx/mats.js');
  for (const l of ['high', 'min']) {
    level(l);
    for (let i = 0; i < 4; i++) assert.doesNotMatch(compile(facade(i)).fragmentShader, /\bvColor\b(?!\.)/, `facade ${i}`);
  }
  for (const f of readdirSync(new URL('../../games/snow-crash/js/gfx/', import.meta.url))) {
    const s = readFileSync(new URL(`../../games/snow-crash/js/gfx/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /\bvColor\b(?!\.)/, f);
  }
});
