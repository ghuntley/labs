import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url)), game = path.resolve(here, '../../../../games/gravitys-rainbow');
const G = p => import(path.join(game, 'js/gfx', p));
const THREE = await G('three.js');
const { TIERS, QUALITY, tier } = await G('quality.js');
const C = await G('common.js');
const L = await G('light.js');
const { panoSH } = await G('reflect.js');
const { waterParams } = await G('water.js');

function volume(dims, fn) {
  const [X, Y, Z] = dims, h = new Uint16Array(X * Y * Z * 13);
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) fn(x, y, z).forEach((v, i) => { h[((z * Y + y) * X + x) * 13 + i] = THREE.DataUtils.toHalfFloat(v); });
  return new L.Probes({ min: [0, 0, 0], max: dims, dims }, h.buffer);
}
const rec = (v, sun = 1) => [v, v, v, 0, 0, 0, 0, 0, 0, 0, 0, 0, sun];

test('tiers keep the contract fields and grow in cost', () => {
  for (const t of TIERS) for (const k of ['level', 'scale', 'maxPx', 'tex', 'shadow', 'pom', 'lights', 'detail', 'density']) assert.equal(typeof QUALITY[t][k], 'number', `${t}.${k}`);
  for (let i = 1; i < TIERS.length; i++) for (const k of ['maxPx', 'tex', 'shadow', 'pom', 'lights', 'taps']) assert.ok(QUALITY[TIERS[i]][k] >= QUALITY[TIERS[i - 1]][k], k);
  const m = QUALITY.min; assert.equal(m.shadow + m.pom + m.ao + m.taa + m.bloom + m.ssr + m.vol, 0);
  assert.equal(tier('nonsense').name, 'high');
});

test('colour helpers', () => {
  assert.deepEqual(C.rgb(undefined, [1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(C.rgb('#ffffff'), [1, 1, 1]);
  const warm = C.kelvin(2500), cold = C.kelvin(9000);
  assert.ok(warm[0] > warm[2] && cold[2] > cold[0]);
  assert.deepEqual(C.rolloff([0.5, 0.5, 0.5], 1), [0.5, 0.5, 0.5]);
  const r = C.rolloff([100, 50, 25], 4, 1);
  assert.ok(C.lumJS(...r) <= 8.001 && Math.abs(r[0] / r[1] - 2) < 1e-9);
  assert.equal(C.num(true), 1); assert.equal(C.num('x', 3), 3);
});

test('probes interpolate, clamp and wrap', () => {
  const p = volume([4, 2, 4], (x, y, z) => rec(x * 0.5 + z, z % 2));
  assert.ok(Math.abs(p.sample({ x: 0.5, y: 0.5, z: 0.5 }).sh[0]) < 1e-3);
  assert.ok(Math.abs(p.sample({ x: 1, y: 0.5, z: 0.5 }).sh[0] - 0.25) < 1e-3);
  assert.ok(Math.abs(p.sample({ x: 99, y: 0.5, z: -9 }).sh[0] - 1.5) < 1e-3);
  assert.ok(p.stats.median > 0 && Math.abs(p.stats.sun - 0.5) < 1e-6);
  assert.ok(volume([2, 2, 2], () => rec(500)).sample({ x: 1, y: 1, z: 1 }).sh[0] < 13, 'hot probes are rolled off');
  p.enableWrap(4, { value: 0 }); p.offset = 1;
  assert.ok(Math.abs(p.sample({ x: 0.5, y: 0.5, z: 2.5 }).sh[0] - 1) < 1e-3);
  assert.ok(Math.abs(p.sample({ x: 0.5, y: 0.5, z: 1 }).sh[0] - 1.5) < 1e-3, 'blends across the seam');
});

test('light pool keeps the important lights and puts full lights first', () => {
  const pool = new L.LightPool(3), cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld();
  const add = (z, power, diffuse = 1) => pool.add({ pos: new THREE.Vector3(0, 0, z), power, diffuse });
  add(-5, 100, 0); const a = add(-4, 10); add(-50, 0.1); add(-6, 5); add(40, 1000);
  pool.update(cam);
  assert.equal(pool.count.value, 3); assert.equal(pool.full.value, 2);
  assert.equal(pool.active[0], a); assert.equal(pool.active[2].diffuse, 0);
  const h = L.makeHandle(pool, { pos: [0, 0, -2], color: '#ff0000', power: 4 });
  h.set(2, new THREE.Vector3(0, 1, -2)); assert.equal(h.light.power, 2); assert.equal(h.light.pos.y, 1);
  h.stop(); assert.ok(!pool.list.has(h.light));
});

test('baked lights convert to pool lights', () => {
  const s = L.fromMeta({ type: 'spot', pos: [0, 4, 0], at: [0, 0, 0], cone: 60, color: [20, 10, 5] });
  assert.equal(s.power, 20); assert.ok(s.dir.y < -0.99);
  assert.ok(L.lightAt(s, new THREE.Vector3(0, 0, 0)) > 0.5);
  assert.equal(L.lightAt(s, new THREE.Vector3(8, 4, 0)), 0);
  const r = L.fromMeta({ type: 'rect', pos: [0, 3, 0], u: [1, 0, 0], v: [0, 0, 1], color: [1, 1, 1] });
  assert.ok(Math.abs(r.power - 4) < 1e-6 && r.dir.y < 0);
  assert.equal(L.fromMeta({ type: 'tube', a: [0, 0, 0], b: [2, 0, 0] }).pos.x, 1);
});

test('panorama harmonics match the probe convention', () => {
  const w = 64, h = 32, d = new Float32Array(w * h * 3).fill(1);
  assert.ok(Math.abs(panoSH({ data: d, w, h }).sh[0] - Math.PI) < 0.05);
  d.fill(0); d.fill(1, 0, w * h / 2 * 3);
  const s = panoSH({ data: d, w, h }).sh; assert.ok(s[2] > 1 && Math.abs(s[1]) < 1e-3);
});

test('water parameters accept loose input', () => {
  const p = waterParams({ kind: 'water', color: [1, 1, 1, 1], waves: 0.8 }, { clarity: 4, flow: 0.5 });
  assert.equal(p.waves, 0.8); assert.equal(p.clarity, 4); assert.deepEqual(p.flow, [0.5, 0]); assert.ok(p.deep[0] < 0.2);
});

test('figures stay readable in darkness and glare', async () => {
  const { Figure } = await G('figure.js');
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 3); cam.updateMatrixWorld();
  const make = v => {
    const probes = volume([2, 2, 2], () => rec(v, 0));
    const W = { probes, q: tier('high'), G: { camera: cam, sunDir: { value: new THREE.Vector3(0, 1, 0) } }, bake: { value: 1 }, lamps: [], hasSun: false, fig: { gain: 1, floor: 0.3, ceil: 2.5, grey: 0.2, fill: 0.8, rim: 0.4 } };
    const o = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.7, 0.3).translate(0, 0.85, 0), new THREE.MeshStandardNodeMaterial());
    const F = new Figure(W, o); F.bind(); F.update(0); return F;
  };
  const dark = make(0), bright = make(50);
  assert.ok(dark.person);
  assert.ok(dark.L.c0.value.x > 0.1 && dark.L.fill.value.x > 0);
  assert.ok(bright.L.c0.value.x < 5);
  assert.ok(dark.obj.material._gr);
  const { releaseFigures } = await G('figure.js'); releaseFigures(dark.W);
  assert.ok(!dark.obj.material._gr && !Object.hasOwn(dark.obj.material, 'setupLightingModel'));
});

test('every material key the pipeline passes on is read by the renderer', () => {
  const py = readFileSync(path.join(here, '../pipe/build.py'), 'utf8');
  const keys = [...py.match(/MAT_KEYS = \(([\s\S]*?)\)/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
  const dir = path.join(game, 'js/gfx'), src = readdirSync(dir).map(f => readFileSync(path.join(dir, f), 'utf8')).join('\n');
  for (const k of keys) assert.ok(new RegExp(`\\.${k}\\b|'${k}'`).test(src), `material key ${k} is unused`);
});

test('assets fit the budget and the cache stamp line survives', () => {
  const dir = path.join(game, 'assets/gfx');
  const size = readdirSync(dir).reduce((s, f) => s + statSync(path.join(dir, f)).size, 0);
  assert.ok(size < 4e6); assert.ok(existsSync(path.join(dir, 'CREDITS.md')));
  assert.match(readFileSync(path.join(game, 'js/gfx/assets.js'), 'utf8'), /const REV = '[^']*'; \/\/ set by tests\/gravitys-rainbow\/stamp\.mjs/);
});
