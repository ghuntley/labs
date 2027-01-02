// Every prop in the contract ships, loads, animates without NaNs and stays inside its budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const G = new URL('../../../../games/gravitys-rainbow/', import.meta.url);
const IDS = 'octopus crab banana pie splat balloon plane cart buffer beam crates debris bulb socket inspector car rocket fragment ukulele harmonica phone parcel node pin projector paper'.split(' ');

// Serve files from disk and stand in for image decoding.
globalThis.fetch = async u => { const f = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); };
globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });

const THREE = await import(new URL('js/gfx/three.js', G));
const { MANIFEST } = await import(new URL('js/props/manifest.js', G));
const { install } = await import(new URL('js/props/index.js', G));
const { tier } = await import(new URL('js/gfx/quality.js', G));
const { PT } = await import(new URL('js/props/tuning.js', G));

function engine(q = 'high') {
  const attached = [];
  const E = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(60, 1.6, 0.05, 1000), q: tier(q), comfort: { shake: 1, flash: 1, motion: 1 }, services: {}, attached };
  E.camera.position.set(0, 1.6, 4);
  E.set = { id: 'test', meta: {}, attach(o) { attached.push(o); const f = () => { f.n = (f.n || 0) + 1; }; return f; } };
  return E;
}
const warnings = []; const warn0 = console.warn; console.warn = (...a) => { warnings.push(a.map(String).join(' ')); };
test.after(() => { console.warn = warn0; });

test('every contract id ships with its files', () => {
  for (const id of IDS) {
    const m = MANIFEST[id]; assert.ok(m, id);
    const files = [m.geo, ...Object.values(m.tex || {}), ...Object.values(m.cls).flatMap(c => ['c', 'n', 'o', 'e'].map(k => c[k]).filter(Boolean))];
    for (const f of files) assert.ok(fs.existsSync(new URL('assets/props/' + f, G)), f);
    assert.equal(m.tris.length, 3); assert.ok(m.tris[0] > 0 && m.tris[1] <= m.tris[0] && m.tris[2] <= m.tris[1], `${id} lods ${m.tris}`);
  }
});

test('assets fit the 9 MB budget and use allowed types', () => {
  const dir = new URL('assets/props/', G); let n = 0;
  for (const f of fs.readdirSync(dir)) { assert.match(f, /\.(bin|webp)$|^CREDITS\.md$/); n += fs.statSync(new URL(f, dir)).size; }
  assert.ok(n <= 9e6, `${(n / 1e6).toFixed(2)} MB`);
});

test('sizes follow the contract', () => {
  const size = id => { const b = MANIFEST[id].box; return [b[3] - b[0], b[4] - b[1], b[5] - b[2]]; };
  const near = (v, want, tol, what) => assert.ok(Math.abs(v - want) <= tol, `${what}: ${v.toFixed(2)} vs ${want}`);
  near(size('plane')[0], 11, 1, 'plane span'); near(size('bulb')[1], 0.5, 0.06, 'bulb'); near(size('inspector')[1], 0.8, 0.25, 'inspector');
  near(size('cart')[0], 1.6, 0.25, 'cart width'); near(size('buffer')[0], 2.2, 0.3, 'buffer'); near(size('crates')[0], 2.2, 0.35, 'crates');
  near(size('beam')[0], 10, 1, 'beam'); near(MANIFEST.beam.box[1], 1.3, 0.05, 'beam underside'); near(Math.max(...size('debris')), 1, 0.35, 'debris');
  near(Math.max(...size('parcel')), 0.4, 0.08, 'parcel'); near(size('node')[1], 1, 0.2, 'node'); near(Math.max(...size('paper')), 0.3, 0.08, 'paper');
  near(size('octopus')[0], 3.4, 0.8, 'octopus span');
  assert.ok(MANIFEST.balloon.marks.burner);
});

for (const q of ['high', 'min']) test(`props build, animate and dispose on ${q}`, async () => {
  const E = engine(q), P = await install(E); warnings.length = 0;
  await P.load([...IDS, 'nonsense']);
  for (const id of IDS) {
    const p = P.create(id, { seed: 2 }); assert.ok(p.body && p.meshes.length, id); assert.equal(p.root.parent, E.scene);
    for (const c of ['idle', 'swim', 'reach', 'grab', 'bogus']) { p.play(c, { loop: true }); for (let i = 0; i < 20; i++) { p.root.position.z += 0.03; p.update(1 / 30); } }
    for (const [k, v] of [['warn', 1], ['reach', new THREE.Vector3(0, 1.2, 3)], ['splat', 0.6], ['bank', -1], ['burn', 1], ['glow', 1], ['talk', 0.7], ['on', 1], ['ring', 1], ['what', NaN]]) p.set(k, v);
    for (let i = 0; i < 45; i++) p.update(i % 10 ? 1 / 30 : 0);
    p.set('reach', null); p.set('splat', 0); p.root.position.x += 50; p.update(0.5);
    p.root.updateMatrixWorld(true);
    p.root.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${id}.${o.name} is finite`));
    assert.ok(p.light.n > 10, `${id} updates its light`);
    if (id === 'balloon') assert.ok(p.parts.burner?.isObject3D);
    p.dispose(); p.dispose(); p.update(0.1); assert.equal(p.root.parent, null);
  }
  const u = P.create('unknown'); u.play('x'); u.set('a', 1); u.update(0.1); u.dispose();
  assert.deepEqual(warnings, []);
  P.dispose(); assert.equal(E.scene.children.length, 0);
});

test('a prop created before loading appears once loaded and keeps its state', async () => {
  const E = engine(), P = await install(E), p = P.create('octopus', { scale: 0.3 });
  p.play('swim'); p.set('warn', 0.5); await P.load(['octopus']); await null;
  assert.ok(p.body); assert.equal(p.k.S.clip, 'swim'); assert.equal(p.k.S.warnT, 0.5); assert.ok(p.tank);
  p.dispose();
});

test('the octopus rears within the lunge warning and settles back', async () => {
  const E = engine(), P = await install(E); await P.load(['octopus']);
  const p = P.create('octopus'); for (let i = 0; i < 60; i++) p.update(1 / 60);
  const y0 = p.parts.body.position.y; p.play('reach');
  for (let i = 0; i < 48; i++) { p.set('warn', i / 48); p.update(1 / 60); }
  assert.ok(p.parts.body.position.y - y0 > PT.octoRearM * 0.5, 'rears up');
  p.set('warn', 0); p.play('grab', { loop: false });
  for (let i = 0; i < 240; i++) p.update(1 / 60);
  assert.equal(p.k.S.clip, 'idle'); assert.ok(Math.abs(p.parts.body.position.y - y0) < 0.15);
  for (const a of p.k.arms) for (const v of a.pos) assert.ok(v.y > -0.01, 'arms stay above ground');
});

test('the same seed gives the same motion', async () => {
  const run = async () => { const E = engine(), P = await install(E); await P.load(['bulb', 'crab']); const a = P.create('bulb', { seed: 5 }), b = P.create('crab', { seed: 5 });
    for (let i = 0; i < 200; i++) { a.set('talk', (i % 20) / 20); a.update(1 / 60); b.update(1 / 60); } return [a.U.k.value, b.parts.shell.rotation.y]; };
  assert.deepEqual(await run(), await run());
});
