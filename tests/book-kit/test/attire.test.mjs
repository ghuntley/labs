import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { readPack, writePack } from '../runtime/core/pack.js';
import { BONE } from '../runtime/core/rig.js';
import { mannequin } from '../runtime/core/figure.js';
import { install, CATALOG, FABRICS, PATTERNS, EMBLEMS, normalize, isMinor } from '../runtime/attire/index.js';
import { MINOR_SWAP, MINOR_OUTFIT_SWAP, extendCatalog } from '../runtime/attire/catalog.js';
import { colorOf, modestColor, modestFabric, MODEST_LIMITS, MODEST_BASE } from '../runtime/attire/recipe.js';
import { WEAVES, CLASSES } from '../runtime/attire/fabrics.js';
import { decode, octDecode } from '../runtime/attire/pack.js';
import { makePalette, writeSlot, PAL_W } from '../runtime/attire/material.js';
import { normDecal } from '../runtime/attire/decal.js';
import { coverGeometry, safeCover, coverSafe } from '../runtime/attire/cover.js';
import { wearer } from '../runtime/attire/wearer.js';
import { measure, packCage, unpackCage, mapper, cells, coverBits, covered } from '../runtime/attire/fit.js';
import { shorten } from '../runtime/attire/wearer.js';
import { TIERS, TUNING } from '../runtime/attire/tuning.js';
import { fxUniforms, fxSet } from '../runtime/attire/gl/fx.js';
import { POSES } from '../harness/attire-poses.js';

registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ map: p.map || null }));
registerMaterial('gpu', 'standard', () => new THREE.MeshStandardMaterial());
const dir = new URL('../assets/', import.meta.url);
const file = p => fs.readFileSync(new URL(p, dir));
const hasCast = fs.existsSync(new URL('cast/cast.bin', dir));
const quiet = console.warn; console.warn = () => {};
test.after(() => { console.warn = quiet; });

async function setup(o = {}, extra = {}) {
  const e = new Engine({ tier: 'high', ...o });
  e.assets = { pack: async p => readPack(extra[p] || file(p)), texture: async p => { const t = new THREE.Texture(); t.name = p; return t; }, image: async () => { throw new Error('no images in node'); }, trim() {} };
  const attire = await install(e, { quiet: true });
  return { e, attire };
}
async function withCast(extra) {
  const s = await setup({}, extra);
  s.cast = await (await import('../runtime/cast/index.js')).install(s.e, { strict: true });
  await s.cast.load(['adult', 'kid']);
  s.make = async (id, attire) => { const f = s.cast.create(id, { lod: 0, attire }); s.e.scene.add(f.root); await f.ready; return f; };
  return s;
}
const ids = R => R.items.map(i => i.id);
const pose = (f, n, t = 0) => POSES[n](f, t, THREE, BONE);
const run = (f, n, secs, dt = 1 / 60, t0 = 0) => { let t = t0; for (let i = 0; i < Math.round(secs / dt); i++) { t += dt; pose(f, n, t); f.update(dt); } return t; };
const entry = (look, item, name = 'main') => look.parts.flatMap(p => p.mat.userData.kit.entries || []).find(e => e.item === item && e.name === name);
const near = (a, b, eps = 0.02) => a.every((v, i) => Math.abs(v - b[i]) < eps);

test('catalogue is consistent', () => {
  for (const e of Object.values(CATALOG)) {
    if (e.kind === 'outfit') for (const i of e.items) assert.equal(CATALOG[i]?.kind, 'wear', `${e.id}: ${i}`);
    if (e.kind === 'beard') assert.equal(e.minor, false);
  }
  for (const [a, b] of [...Object.entries(MINOR_SWAP), ...Object.entries(MINOR_OUTFIT_SWAP)]) { assert.ok(CATALOG[a], a); assert.ok(CATALOG[b]?.minor, b); }
  for (const [k, f] of Object.entries(FABRICS)) { assert.ok(WEAVES[f.weave], k); assert.ok(CLASSES.includes(f.cls), k); }
  for (const id of ['casual_jacket', 'monk']) assert.ok(CATALOG[id].ready, id);
  const py = JSON.parse(fs.readFileSync(new URL('../py/attire/catalog.json', import.meta.url), 'utf8'));
  assert.deepEqual(py.items, JSON.parse(JSON.stringify(CATALOG)), 'run node tools/attire/catalog.mjs --sync');
  assert.deepEqual(py.fabrics, JSON.parse(JSON.stringify(FABRICS)), 'run node tools/attire/catalog.mjs --sync');
  for (const t of ['min', 'low', 'medium', 'high', 'ultra']) assert.ok(TIERS[t]);
});

test('grooms may extend the catalogue but garments may not', () => {
  extendCatalog({ test_groom: { kind: 'hair', tags: ['m'] }, test_beard: { kind: 'beard', minor: true }, test_wear: { kind: 'wear' }, tank: { kind: 'hair', minor: true } });
  assert.equal(CATALOG.test_groom.minor, true); assert.equal(CATALOG.test_beard.minor, false);
  assert.equal(CATALOG.test_wear, undefined); assert.equal(CATALOG.tank.kind, 'wear');
  delete CATALOG.test_groom; delete CATALOG.test_beard;
});

test('recipes normalise', () => {
  assert.deepEqual(ids(normalize('casual_jacket')), CATALOG.casual_jacket.items);
  assert.deepEqual(ids(normalize(['tshirt', 'jeans'])), ['tshirt', 'jeans']);
  const R = normalize({ outfit: 'casual_jacket', remove: ['belt_leather'], wear: 0.5, colors: { main: '#ff0000' }, items: [{ id: 'jeans', hex: '#00ff00', fabric: 'canvas', dirt: 2, pattern: 'plaid', decals: ['star'] }, 'cloak'] });
  assert.ok(!ids(R).includes('belt_leather') && ids(R).includes('cloak'));
  const j = R.items.find(i => i.id === 'jeans');
  assert.deepEqual(j.colors.main, [0, 1, 0]); assert.equal(j.fabrics.main, 'canvas'); assert.equal(j.state.wear, 0.5); assert.equal(j.state.dirt, 1);
  assert.equal(j.pattern, 'plaid'); assert.deepEqual(j.decals, ['star']); assert.deepEqual(R.palette.main, [1, 0, 0]);
  assert.ok(ids(normalize({ outfit: 'monk', items: [{ id: 'robe_monk', opts: { hood: 'down' } }] })).includes('hood_down'));
  assert.ok(!ids(normalize({ outfit: 'monk', items: [{ id: 'robe_monk', opts: { hood: false } }] })).some(i => i.startsWith('hood')));
  assert.deepEqual(normalize({ outfit: 'monk', items: [{ id: 'robe_monk', hex: '#ffffff' }] }).items.find(i => i.id === 'hood_up').colors.main, [1, 1, 1]);
  assert.deepEqual(colorOf('#fff'), [1, 1, 1]); assert.deepEqual(colorOf(0xff0000), [1, 0, 0]);
  assert.deepEqual(ids(normalize(null)), []);
});

test('rules for figures under 18', () => {
  assert.ok(isMinor({ meta: { minor: true } }) && isMinor({ meta: { age: 17 } }) && !isMinor({ meta: { age: 18 } }));
  const who = { minor: true, skin: '#c89a80' };
  const R = normalize({ remove: [MODEST_BASE], damage: 1, wear: 1, beard: 'beard_short', items: ['tank', 'no_such_item', { id: 'tshirt', hex: '#c89a80', fabric: 'chiffon', opts: { length: 0.2, open: true, outgrown: 5, pattern: 'dots' } }] }, who);
  assert.equal(R.items[0].id, MODEST_BASE); assert.ok(R.items[0].locked);
  assert.ok(R.refused.includes('tank') && R.refused.includes('no_such_item') && R.refused.includes('beard_short'));
  assert.equal(R.beard, null);
  for (const e of Object.values(CATALOG)) if (e.kind === 'wear' || e.kind === 'outfit') for (const i of normalize(e.id, who).items) assert.ok(CATALOG[i.id].minor, `${e.id} -> ${i.id}`);
  const T = normalize([{ id: 'tshirt', hex: '#c89a80', fabric: 'chiffon', damage: 1, opts: { length: 0.2, open: true, outgrown: 5, pattern: { id: 'dots', hex: '#c89a80' } } }], who).items[1];
  assert.equal(T.fabrics.main, 'cotton'); assert.notDeepEqual(T.colors.main, colorOf('#c89a80'));
  assert.equal(T.state.damage, MODEST_LIMITS.damage);
  assert.deepEqual(Object.keys(T.opts).sort(), ['outgrown', 'pattern']); assert.equal(T.opts.outgrown, 1);
  assert.notDeepEqual(T.pattern.hex, colorOf('#c89a80'));
  assert.equal(modestFabric('lace'), 'cotton'); assert.equal(modestFabric('wool'), 'wool');
  assert.deepEqual(modestColor(colorOf('#2a4a8a')), colorOf('#2a4a8a'));
  for (const h of ['#c89a80', '#8d5524', '#5d5b45', '#a08060']) assert.ok(safeCover(coverSafe(colorOf(h))), h);
  assert.equal(normalize('hardsuit', who).outfit, 'flash_suit');
});

test('palette, prints and decals', () => {
  const pal = makePalette([{ fabric: 'denim', color: [0.1, 0.2, 0.3], pattern: 'tartan' }, { fabric: 'gold', locked: true }]), d = pal.image.data;
  assert.ok(Math.abs(d[2] - 0.3) < 1e-6); assert.ok(d[28] > 0, 'print id');
  assert.equal(d[PAL_W * 4 + 7], 1); assert.equal(d[PAL_W * 4 + 23], 1);
  writeSlot(d, 0, { fabric: 'nonsense' }); assert.equal(d[28], 0); assert.ok(d.every(Number.isFinite));
  for (const p of ['paisley', 'floral', 'gingham', 'bandanna', 'pinstripe']) assert.ok(PATTERNS[p]);
  assert.deepEqual(normDecal('star'), { shape: 'star' }); assert.deepEqual(normDecal('img/crest.png'), { image: 'img/crest.png' }); assert.deepEqual(normDecal('ENFORCER'), { text: 'ENFORCER' });
  assert.ok(EMBLEMS.includes('barcode'));
});

test('whole-figure effects', () => {
  const U = fxUniforms();
  for (const n of ['fade', 'dissolve', 'flash', 'glow', 'aura', 'hologram', 'shimmer', 'tint', 'mono', 'glitch']) assert.ok(fxSet(U, n, 0.5, colorOf), n);
  assert.equal(U.uFxA.value.x, 0.5); assert.equal(U.uFxC.value.z, 0.5);
  fxSet(U, 'glow', '#ff0000', colorOf); assert.equal(U.uFxA.value.w, 1); assert.equal(U.uGlow.value.g, 0);
  assert.ok(fxSet(U, 'hologramColor', [0, 1, 0], colorOf)); assert.equal(fxSet(U, 'pupil', 1, colorOf), false);
});

test('assets decode to sane geometry', async () => {
  const man = (await readPack(file('attire/index.bin'))).meta;
  for (const [id, e] of Object.entries(man.items)) {
    const pk = await readPack(file('attire/' + e.file)), M = pk.meta;
    assert.equal(M.type, 'wear'); assert.ok(CATALOG[id], id);
    const P = decode(pk, 'pos'), N = octDecode(decode(pk, 'nrm')), U = decode(pk, 'uv'), I = decode(pk, 'idx'), { j, w, aux } = pk.arrays;
    assert.equal(P.length, M.nv * 3); assert.ok(P.every(Number.isFinite));
    const nb = M.nb + (M.sims || []).reduce((n, s) => n + s.rows * s.cols, 0);
    for (let i = 0; i < M.nv; i++) {
      assert.equal(w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3], 255);
      assert.ok(j[i * 4] < nb && aux[i * 4] < M.palette.length);
      assert.ok(U[i * 2] >= 0 && U[i * 2] <= 1 && Math.abs(Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) - 1) < 0.01);
    }
    assert.ok(I.every(i => i < M.nv));
    assert.ok(M.tris[0] > M.tris[1] && M.tris[1] > M.tris[2]);
    for (const p of M.palette) assert.ok(FABRICS[p.fabric], p.fabric);
    for (const f of Object.values(M.maps)) assert.ok(fs.existsSync(new URL('attire/items/' + f, dir)));
    for (const it of M.items) assert.ok(CATALOG[it.id], it.id);
  }
});

test('dressing a bare figure', async () => {
  const { e, attire } = await setup();
  assert.equal(e.services.attire, attire); assert.equal(await install(e), attire);
  assert.ok(attire.has('monk') && !attire.has('nothing')); assert.ok(attire.list('outfit').includes('monk')); assert.equal(attire.info('jeans').slot, 'bottom');
  await attire.load(['monk']);
  const f = mannequin(1.78); e.scene.add(f.root);
  const look = await attire.dress(f, { outfit: 'monk', items: [{ id: 'robe_monk', hex: '#204080' }], wet: 0.4 });
  assert.equal(f.attire, look); assert.equal(look.meshes.length, 1); assert.equal(look.meshes[0].parent, f.root);
  assert.ok(look.hidesHair && look.covers);
  assert.ok(near(entry(look, 'robe_monk').color, colorOf('#204080')));
  assert.deepEqual(entry(look, 'robe_monk', 'lining').color, entry(look, 'robe_monk').color, 'lining follows the main cloth');
  const kit = look.meshes[0].material.userData.kit;
  assert.equal(kit.get('wet'), 0.4);
  look.set('dirt', 0.7); assert.equal(kit.get('dirt'), 0.7); assert.equal(look.get('dirt'), 0.7);
  look.set('glow', 1); assert.equal(kit.get('glow'), 1);
  look.setColor('robe_monk', '#ff0000'); assert.deepEqual(entry(look, 'robe_monk').color, [1, 0, 0]); assert.deepEqual(entry(look, 'robe_monk', 'lining').color, [1, 0, 0]);
  look.dye({ main: '#00ff00' }); assert.deepEqual(entry(look, 'hood_up').color, [0, 1, 0]);
  look.setPattern('robe_monk', 'plaid'); assert.equal(entry(look, 'robe_monk').pattern, 'plaid');
  const t0 = attire.stats().tris; look.show('hood_up', false); assert.ok(attire.stats().tris < t0); look.show('hood_up', true); assert.equal(attire.stats().tris, t0);
  look.setLod(2); assert.ok(attire.stats().tris < t0 / 2); look.setLod(0);
  const next = await attire.dress(f, { outfit: 'monk', remove: ['hood_up'], items: ['not_built'] });
  assert.ok(look.dead); assert.equal(f.root.children.filter(c => c.name.startsWith('attire:')).length, 1);
  assert.ok(!next.hidesHair); assert.deepEqual(next.missing, ['not_built']);
  // the later of two overlapping calls wins
  const [, b] = await Promise.all([attire.dress(f, 'monk'), attire.dress(f, ['tshirt'])]);
  assert.equal(f.attire, b); assert.deepEqual(b.parts[0].items, ['tshirt']);
  b.dispose(); assert.equal(f.attire, null); assert.equal(attire.stats().looks, 0);
  await attire.trim(); assert.equal(attire.stats().assets, 0);
  const m = e.material('cloth', { fabric: 'velvet', color: '#601020', wet: 0.5 }); assert.equal(m.userData.kit.get('wet'), 0.5);
  attire.dispose(); assert.equal(e.services.attire, undefined);
});

test('a minor without cast keeps a generated cover', async () => {
  const { e, attire } = await setup();
  const f = mannequin(1.4); f.meta = { age: 10 }; e.scene.add(f.root);
  const look = await attire.dress(f, { items: ['tshirt', 'tank'], remove: [MODEST_BASE] });
  const base = look.parts.find(p => p.base); assert.ok(base && base.mesh.parent === f.root);
  assert.ok(look.refused.includes('tank'));
  look.show(MODEST_BASE, false); look.show('tshirt', false); assert.ok(base.mesh.visible && !look.parts[1].hidden.has('tshirt'));
  look.set('damage', 1); assert.equal(look.get('damage'), MODEST_LIMITS.damage);
  look.setColor('tshirt', '#c89a80'); assert.notDeepEqual(entry(look, 'tshirt').color, colorOf('#c89a80'));
  base.mesh.visible = false; base.mesh.removeFromParent(); f.update(0.016); assert.ok(base.mesh.visible && base.mesh.parent === f.root);
  look.dispose(); assert.equal(base.mesh.parent, f.root);
  const g = coverGeometry(f, null); g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y < f.joints[BONE.shL * 3 + 1] && g.boundingBox.max.y > f.joints[BONE.uaL * 3 + 1]);
  // an adult-only garment handed over directly stays hidden
  const pk = await attire.loadAsset('items/tshirt.bin'); pk.meta.items[0].id = 'tank';
  const l2 = await attire.dress(f, {}, { files: ['items/tshirt.bin'] });
  assert.ok(l2.parts.find(p => !p.base).hidden.has('tank'));
});

test('cloth motion is stable', async () => {
  const { e, attire } = await setup();
  const f = mannequin(1.78); e.scene.add(f.root);
  const look = await attire.dress(f, 'monk'), sim = look.parts[0].sim, sk = sim.pieces.find(p => p.drape), cord = sim.pieces.find(p => p.host);
  assert.ok(sk && cord, 'skirt and riding cord');
  const sane = what => {
    const r = f.root.position;
    for (const p of sim.pieces) for (let i = 0; i < p.n; i++) {
      const x = p.x[i * 3] - r.x, y = p.x[i * 3 + 1] - r.y, z = p.x[i * 3 + 2] - r.z;
      assert.ok(Number.isFinite(x + y + z) && Math.hypot(x, y, z) < 3, what);
    }
  };
  const hem = () => { let x = 0, y = 0, z = 0; for (let c = 0; c < sk.C; c++) { const k = ((sk.R - 1) * sk.C + c) * 3; x += sk.x[k]; y += sk.x[k + 1]; z += sk.x[k + 2]; } return [x / sk.C - f.root.position.x, y / sk.C, z / sk.C - f.root.position.z]; };
  pose(f, 'idle'); f.update(0); look.reset(); run(f, 'idle', 0.5); sane('idle');
  const rest = hem(); assert.ok(rest[1] < 0.3 && rest[1] > 0);
  for (const dt of [1 / 20, 1 / 144, 0.25]) { run(f, 'walk', 0.5, dt); sane('walk ' + dt); }
  for (const n of ['run', 'stride', 'sit', 'crouch', 'turn']) { run(f, n, 0.4); sane(n); }
  f.root.position.set(0, 0, 0); f.root.rotation.set(0, 0, 0); run(f, 'idle', 1);
  look.setWind([8, 0, 0]); run(f, 'idle', 1.5); sane('wind'); assert.ok(hem()[0] > rest[0] + 0.02, 'wind moves the hem'); look.setWind(null);
  look.setGravity(0); run(f, 'idle', 1); sane('weightless'); look.setGravity(null);
  // teleport
  f.root.position.set(10, 0, 0); run(f, 'idle', 1 / 60); sane('teleport');
  // riding fast
  look.setCarrier(true); for (let i = 0; i < 60; i++) { f.root.position.z += 0.3; f.update(1 / 60); } sane('carrier'); look.setCarrier(false);
  // a raised leg pushes the front of the skirt forward
  run(f, 'stride', 0.5);
  const knee = f.worldOf('shL'); let front = -1e9; for (let i = 0; i < sk.n; i++) front = Math.max(front, sk.x[i * 3 + 2]);
  assert.ok(front > knee.z, 'skirt clears the knee');
  // without simulation the guide still holds
  attire.setTier({ name: 'min' }); run(f, 'walk', 0.2); sane('min'); assert.equal(look.parts[0].lod, 2);
  assert.ok(TUNING.teleportM > 0);
});

test('cages, refitting and coverage', { skip: !hasCast }, async () => {
  const { make } = await withCast();
  const a = await make('adult'), k = await make('kid');
  const W = wearer(a), A = W.cage, { meta, bytes } = packCage(A), A2 = unpackCage(meta, bytes);
  assert.equal(mapper(A2, unpackCage(meta, bytes)), null);
  const M = mapper(A2, A2, { force: true }), o = M.one(0, 0.05, 1.2, 0.15, [0, 0, 0]);
  assert.ok(Math.abs(o[0] - 0.05) < 0.005 && Math.abs(o[1] - 1.2) < 0.005 && Math.abs(o[2] - 0.15) < 0.005);
  const C = cells(W.body, A, W.own), mask = Uint8Array.from({ length: C.length }, (_, i) => (a.body.pos[i * 3 + 1] < 0.8 ? 1 : 0)), bits = coverBits(C, mask);
  let agree = 0; for (let i = 0; i < C.length; i++) if (covered(bits, 0, C[i]) === mask[i]) agree++;
  assert.ok(agree / C.length > 0.95);
  const pos = Float32Array.from([0, k.joints[BONE.ftL * 3 + 1], 0]); shorten(pos, k.joints, [0], 1, false, true); assert.ok(pos[1] > k.joints[BONE.ftL * 3 + 1]);
});

test('dressing cast figures', { skip: !hasCast }, async () => {
  const { e, attire, make } = await withCast();
  const f = await make('adult', 'monk');
  const look = f.attire; assert.ok(look?.meshes.length);
  assert.ok(f.parts.base.off, 'stand-in clothing hidden'); assert.ok(f.cover, 'skin hidden under the robe');
  if (f.parts.hair) assert.ok(f.parts.hair.off);
  f.set('glow', 0.6).set('frost', 0.3); assert.equal(look.get('glow'), 0.6); assert.equal(look.meshes[0].material.userData.kit.get('snow'), 0.3);
  f.setLod(1); e.update(0.016); assert.equal(look.parts[0].lod, 1);
  const only = await attire.dress(f, ['hood_up']);
  assert.ok(!f.parts.base.off, 'stand-in clothing returns when nothing covers the body');
  only.dispose(); assert.ok(!f.cover);
  const again = await attire.dress(f, 'monk'); again.dispose(); assert.ok(!f.parts.base.off);
});

test('dressing a cast minor', { skip: !hasCast }, async () => {
  const { e, attire, make } = await withCast();
  const f = await make('kid', { outfit: 'monk', items: [{ id: 'robe_monk', hex: '#305080' }] });
  const look = f.attire; assert.ok(look.recipe.minor);
  assert.ok(!look.parts.some(p => p.base), 'no second base layer on cast figures');
  assert.ok(safeCover(look.cover.top) && safeCover(look.cover.bottom));
  const P = look.meshes[0].geometry.attributes.position.array; let top = 0; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  assert.ok(top < f.height + 0.15 && top > f.height * 0.8, 'refitted to the child');
  look.set('fade', 1); assert.equal(look.get('fade'), 0, 'clothing alone cannot fade');
  f.set('fade', 0.5); assert.equal(look.get('fade'), 0.5, 'the whole figure can');
  look.show('robe_monk', false); assert.ok(!look.parts[0].hidden.has('robe_monk'));
  run(f, 'walk', 0.3); e.update(0.016);
  look.dispose(); assert.ok(f.parts.cover.mesh.visible);
});

test('looks prepared offline', { skip: !hasCast }, async () => {
  const extra = {}, { attire, make } = await withCast(extra);
  const f = await make('adult'), { meta, bytes } = packCage(wearer(f).cage);
  extra['cast/x_attire.bin'] = await writePack({ type: 'look', id: 'x', files: [], shared: true, cage: meta }, { cage: bytes });
  const look = await attire.dress(f, 'monk', { fitted: 'cast/x_attire.bin' });
  assert.ok(look.wearer.given); assert.equal(look.parts.length, 1);
  const lost = await attire.dress(f, 'monk', { fitted: 'cast/gone.bin' });
  assert.equal(lost.parts.length, 1, 'falls back to shared garments');
});

test('fallback on a backend without the cloth shader', async () => {
  const { e, attire } = await setup({ backend: 'gpu' });
  const f = mannequin(); e.scene.add(f.root);
  const look = await attire.dress(f, 'monk'); look.set('wet', 1); look.dye('main', '#ff0000'); run(f, 'walk', 0.1); look.dispose();
});

test('the fetcher publishes and copies a selection', async () => {
  const { execFileSync } = await import('node:child_process'), os = await import('node:os'), path = await import('node:path'), { fileURLToPath } = await import('node:url');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'attire-')), tool = fileURLToPath(new URL('../tools/attire/fetch.mjs', import.meta.url));
  const env = { ...process.env, ATTIRE_LIBRARY: path.join(tmp, 'lib'), ATTIRE_OUT: path.join(tmp, 'local') };
  const go = (...a) => execFileSync('node', [tool, ...a], { env, encoding: 'utf8' });
  try {
    go('--publish', '--from', fileURLToPath(new URL('attire', dir)));
    assert.match(go('--list'), /monk/);
    go('monk', '--out', path.join(tmp, 'out'));
    const man = (await readPack(fs.readFileSync(path.join(tmp, 'out/index.bin')))).meta;
    assert.deepEqual(Object.keys(man.items), ['monk']);
    assert.ok(fs.existsSync(path.join(tmp, 'out', man.items.monk.file)) && fs.existsSync(path.join(tmp, 'out/shared/weave/wool.webp')));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
