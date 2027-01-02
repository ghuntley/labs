// node --test tests/shrek-2/fx/fx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const G = '../../../games/shrek-2/';
const THREE = await import(G + 'vendor/three.module.min.js');
const ids = await import(G + 'core/ids.js');
const extra = await import(G + 'fx/extra.js');
const { Engine } = await import(G + 'fx/engine.js');
const { EFFECTS, EMITTERS } = await import(G + 'fx/index.js');
const { CELL, GRID } = await import(G + 'fx/cells.js');
const { FX_TUNE, FX_TIERS } = await import(G + 'fx/tuning.js');
const { body, stepBody } = await import(G + 'fx/physics.js');
const { gather, fracture } = await import(G + 'fx/debris.js');
const { TIERS } = await import(G + 'gfx/tiers.js');
const { Collide } = await import(G + 'core/collide.js');
const { Actor } = await import(G + 'core/actor.js');
const { STAGES } = await import(G + 'core/registry.js');

function engine(tier = 'high', settings = {}) {
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500); camera.position.set(0, 2, 7); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  const flashes = [];
  const R = { scene: new THREE.Scene(), camera, q: { ...TIERS[tier] }, settings, capture: true, material: () => new THREE.MeshStandardMaterial(), flash: (...a) => flashes.push(a) };
  const E = new Engine(R, EFFECTS, EMITTERS); E.setWorld(new Collide({}), { id: 'test' }); E.flashes = flashes;
  return E;
}
const actor = (ref = 'shrek', pos = [0, 0, 0]) => { const a = new Actor({ warn() {} }, 'a', ref); a.pos = [...pos]; return a; };
function step(E, sec, dt = 1 / 30, each) { for (let t = 0; t < sec - 1e-9; t += dt) { E.update(dt, dt, E.R.camera); each?.(); } }
function sane(E, what) {
  const S = E.sprites, n = (S.drawn || 0) * 24;
  for (let i = 0; i < n; i++) if (!Number.isFinite(S.data[i])) assert.fail(`${what}: sprite value ${i % 24} is ${S.data[i]}`);
  for (let i = 0; i < n; i += 24) { assert.ok(S.data[i + 9] >= 0 && S.data[i + 9] < GRID * GRID, `${what}: cell`); assert.ok(S.data[i + 3] < 2000, `${what}: size ${S.data[i + 3]}`); }
  const B = E.ribbons; for (let i = 0; i < B.n * 14; i++) if (!Number.isFinite(B.data[i])) assert.fail(`${what}: ribbon value ${i % 14}`);
  assert.equal(E.errors || 0, 0, `${what} threw`);
}
const shown = E => (E.sprites.drawn || 0) + E.ribbons.n + E.chunks.total + E.fields.size;

test('every effect and emitter exists', () => {
  for (const id of [...ids.EFFECTS, ...extra.EFFECTS]) assert.ok(EFFECTS[id], id);
  for (const id of [...ids.EMITTERS, ...extra.EMITTERS]) assert.ok(EMITTERS[id], id);
  for (const id in EFFECTS) assert.ok(ids.EFFECTS.includes(id) || extra.EFFECTS.includes(id), `unlisted ${id}`);
  for (const id in EMITTERS) assert.ok(ids.EMITTERS.includes(id) || extra.EMITTERS.includes(id), `unlisted ${id}`);
});

test('assets and cell names', () => {
  for (const f of ['atlas.webp', 'noise.webp', 'CREDITS.md']) assert.ok(existsSync(new URL(G + 'assets/fx/' + f, import.meta.url)), f);
  const dir = new URL(G + 'fx/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => /^(kit|index|magic|combat|liquid|world|emitters)\.js$/.test(f))) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/\b(?:C|CELL)\.(\w+)/g)) assert.ok(m[1] in CELL, `${f}: no cell ${m[1]}`);
});

test('effects draw, stay finite and end', () => {
  const E = engine();
  for (const id in EFFECTS) {
    const a = actor();
    const cases = [{ pos: [0, 1, 0] }, { pos: [0, 0, 0], dir: [1, 0, 0], color: '#a070ff', scale: 0.2 }, { pos: [0, 0, 0], actor: a, onActor: true, to: [4, 1, 0], dur: 1 }, { pos: [0, 0, 0], scale: 12, radius: 40 }];
    for (const o of cases) {
      E.clear(); E.spawn(id, o); let seen = 0;
      step(E, 1.2, 1 / 20, () => { seen = Math.max(seen, shown(E)); sane(E, id); });
      assert.ok(seen > 0, `${id} drew nothing for ${JSON.stringify({ ...o, actor: !!o.actor })}`);
    }
    step(E, 14, 0.25); sane(E, id);
    assert.equal(E.runs.length + E.sprites.count + E.chunks.total, 0, `${id} lingers`);
  }
});

test('emitters draw, follow and stop', () => {
  const E = engine();
  for (const id in EMITTERS) {
    const a = actor('puss');
    for (const o of [{ pos: [0, 1, 0] }, {}, { pos: [0, 2, 0], size: [30, 5, 200], fixed: true, color: '#ff60c0' }, { pos: [0, 0, 0], actor: a, onActor: true, size: 3, to: [3, 0, 2] }]) {
      E.clear(); const e = E.emit(id, o); let seen = 0;
      step(E, 2.5, 1 / 15, () => { a.pos[0] += 0.2; if (!o.actor && o.pos && id === 'magic_trail') e.set({ pos: [a.pos[0], 1, 0] }); seen = Math.max(seen, shown(E)); sane(E, id); });
      assert.ok(seen > 0, `${id} drew nothing for ${JSON.stringify({ ...o, actor: !!o.actor })}`);
      e.stop(); step(E, 12, 0.25); sane(E, id);
      assert.equal(E.emitters.size + E.fields.size + E.sprites.count, 0, `${id} lingers`);
    }
  }
});

test('stage emitters start', () => {
  const E = engine('low');
  for (const s of Object.values(STAGES)) for (const v of [{}, ...Object.values(s.variants || {})]) {
    const d = { ...s, ...v }; if (!d.emitters?.length) continue;
    E.clear(); E.setWorld(new Collide(d), d);
    for (const m of d.emitters) { if (m.pos) { E.R.camera.position.set(m.pos[0], m.pos[1] + 2, m.pos[2] + 8); E.R.camera.updateMatrixWorld(); } E.emit(m.fx, { ...m, fixed: true }); step(E, 0.3, 0.1); sane(E, `${s.id} ${m.fx}`); }
  }
});

test('budgets follow quality', () => {
  const count = tier => { const E = engine(tier); E.spawn('magic_burst', { pos: [0, 1, 0] }); E.spawn('confetti', { pos: [0, 2, 0] }); step(E, 0.1); return E.sprites.count; };
  const lo = count('min'), hi = count('high');
  assert.ok(lo > 0 && lo < hi * 0.6, `${lo} vs ${hi}`);
  const E = engine('min');
  for (let i = 0; i < 300; i++) E.fire('explosion', { pos: [i % 10, 0, 0] });
  assert.ok(E.sprites.count <= FX_TIERS[0].sprites);
  E.emit('rain', {}); step(E, 0.2); E.R.q = { ...TIERS.high }; step(E, 0.2);
  assert.equal(E.fields.size > 0, true, 'fields return after a tier change'); sane(E, 'rebuild');
});

test('frequent effects are cheap', () => {
  const E = engine();
  for (const id of ['hit', 'hit_heavy', 'slash', 'pickup', 'land_dust']) { E.clear(); E.fire(id, { pos: [0, 0.5, 0], dir: [1, 0, 0] }); assert.ok(E.sprites.count <= 32, `${id}: ${E.sprites.count}`); step(E, 1.5); assert.equal(E.sprites.count + E.runs.length, 0, id); }
});

test('body effects scale with height', () => {
  const E = engine(), at = ref => E.context('stars', { actor: actor(ref), onActor: true });
  const small = at('mouse'), mid = at('shrek'), big = at('mongo');
  assert.ok(small.s < mid.s && mid.s < big.s / 4);
  assert.ok(big.at('eye')[1] > 10);
  assert.ok(E.context('roar', { actor: actor('mongo'), onActor: true, scale: 10 }).s < 16, 'not scaled twice');
});

test('transform covers the swap', () => {
  const E = engine(), a = actor('fiona');
  E.spawn('transform', { actor: a, pos: a.pos, onActor: true, dur: 2 });
  const cover = () => { let c = 0; const D = E.sprites.data; for (let i = 0; i < E.sprites.drawn * 24; i += 24) if (D[i + 10] >= 56 && D[i + 10] < 64 && D[i + 17] < 0.5 && D[i + 3] > 0.5) c += D[i + 7] * (1 - D[i + 11]); return c; };
  step(E, 0.3); const early = cover(); step(E, 0.7); const mid = cover(); step(E, 0.8); const late = cover();
  assert.ok(mid > 1.2 && early < mid / 4 && late < mid / 4, `${early} ${mid} ${late}`);
  step(E, 0.3); assert.equal(E.runs.length, 0);
});

test('flashes are limited', () => {
  const E = engine();
  for (let i = 0; i < 20; i++) { E.spawn('explosion', { pos: [0, 0, 0] }); step(E, 0.05, 0.05); }
  assert.ok(E.flashes.length <= Math.ceil(1 / FX_TUNE.flashGapSec) + 1, `${E.flashes.length} flashes`);
  const Q = engine('high', { flash: 0 }); Q.spawn('explosion', { pos: [0, 0, 0] }); step(Q, 0.1);
  assert.equal(Q.flashes.length, 0); assert.ok(Q.flashK(3) <= FX_TUNE.flashCalm);
});

test('captures repeat', () => {
  const run = () => { const E = engine(); E.clear(); E.spawn('confetti', { pos: [0, 2, 0] }); E.spawn('firework', { pos: [0, 20, 0] }); step(E, 0.5); return Array.from(E.sprites.data.slice(0, 240)); };
  assert.deepEqual(run(), run());
});

test('bodies fall and rest', () => {
  const b = body([0, 3, 0], [0.5, 0.1, 0.3], [2, 3, 0], [5, 3, 1]);
  for (let i = 0; i < 300; i++) stepBody(b, 1 / 60, () => 0);
  assert.ok(b.rest && b.y > 0 && b.y < 0.6, JSON.stringify(b));
});

test('props break into pieces', () => {
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 4), new THREE.MeshStandardMaterial({ color: 0xff0000 })); m.position.y = 1; g.add(m); g.position.set(5, 0, 5);
  const f = fracture(gather(g), 12);
  assert.equal(f.pieces.length, 12); assert.ok(f.pos.every(Number.isFinite));
  const E = engine(); E.R.scene.add(g);
  const W = E.wrecks.add(g, { force: 14, dir: [0, 0.5, 1] }, E.rand);
  assert.ok(W && W.bodies.length > 4);
  step(E, 3); assert.ok(W.bodies.every(b => Number.isFinite(b.x + b.y + b.z) && b.y > -0.5));
  assert.ok(W.bodies.some(b => Math.hypot(b.x - 5, b.z - 5) > 3), 'pieces fly');
  E.wrecks.remove(g); assert.equal(E.wrecks.live, 0);
});

test('small effects fit a close-up', () => {
  const E = engine(), far = E.context('coins', { pos: [0, 1, 0] }).s;
  E.R.camera.position.set(0, 1, 0.8); E.R.camera.updateMatrixWorld(); E.update(0, 0, E.R.camera);
  const near = E.context('coins', { pos: [0, 1, 0] }).s;
  assert.ok(near < 0.6 && far >= 1, `${near} vs ${far}`);
  assert.equal(E.context('hit', { pos: [0, 1, 0] }).s, 1, 'impacts keep their size');
});

test('breath follows a breather on the move', () => {
  const E = engine(), a = actor('shrek');
  E.spawn('fire_breath', { actor: a, pos: a.pos, onActor: true, dur: 1 }); step(E, 0.3);
  for (let i = 0; i < 10; i++) { a.pos[0] += 0.3; step(E, 1 / 30); }
  const xs = E.sprites.live.map(p => p.x);
  assert.ok(xs.length && Math.min(...xs) > 1.5, `left behind at ${Math.min(...xs)}`);
});

test('breakable props are cut ahead of time', () => {
  const E = engine(), g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial())); E.R.scene.add(g);
  g.visible = false; E.view = { props: new Map([['p', { obj: g, pr: { breakable: true }, broken: false }]]) };
  step(E, 0.1); assert.equal(E.wrecks.cache.size, 0, 'hidden props wait');
  g.visible = true; step(E, 2.5, 0.25); assert.ok([...E.wrecks.cache.values()][0]?.pieces.length);
});

test('the veil follows the drawn body', async () => {
  const { Body } = await import(G + 'fx/body.js');
  // a torso with one arm held out to the side
  const geo = new THREE.BoxGeometry(0.4, 1.8, 0.3, 6, 20, 4).translate(0, 0.9, 0), arm = new THREE.BoxGeometry(1, 0.12, 0.12, 12, 2, 2).translate(0.7, 1.4, 0);
  const root = new THREE.Group(), bone = new THREE.Bone(); root.add(bone); new THREE.Scene().add(root);
  const meshes = [geo, arm].map(g => {
    const n = g.attributes.position.count, w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); root.add(m); m.bind(new THREE.Skeleton([bone])); return m;
  });
  const a = actor('fiona'), b = new Body(a, () => ({ root, meshes, height: 1.8, bones: {} }));
  const { lobes } = b.cover([0, 0.9, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0.9, 6]);
  const hidden = (x, y) => lobes.some(l => Math.hypot((x - l[0]) / l[2], (y - 0.9 - l[1]) / l[3]) <= 1.001);
  for (const [x, y] of [[0, 0.02], [0, 1.78], [1.19, 1.4], [0.6, 1.4]]) assert.ok(hidden(x, y), `${x},${y} shows`);
  assert.ok(!hidden(1, 0.3), 'empty space under the arm stays clear');
});
