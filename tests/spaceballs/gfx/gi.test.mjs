// Baked light: the shipped volumes, how they are read, and when live light takes over.
//   node --test tests/spaceballs/gfx/gi.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const G = new URL('../../../games/spaceballs/js/', import.meta.url).href, A = new URL('../../../games/spaceballs/assets/gfx/bake/', import.meta.url);
globalThis.fetch = async u => { const f = fileURLToPath(String(u).split('?')[0]); if (!existsSync(f)) return { ok: false }; const b = readFileSync(f); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const load = f => import(G + f);
const THREE = await load('gfx/three.js');
const GI = await load('gfx/gi.js'), { BAKES } = await load('gfx/bakes.js'), L = await load('gfx/light.js'), { SEAMS, adopt } = await load('gfx/seams.js');
const { inflate, decode } = await load('core/pack.js');
const { GT } = await load('gfx/tuning.js');
const { trimFor, trimmed } = await load('gfx/trims.js'), { resolveLook } = await load('gfx/looks.js');
const read = async f => { const b = readFileSync(f); return decode(await inflate(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); };
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

function renderer(o = {}) {
  return { q: { bake: 1, shadow: 1024 }, inside: true, trim: {}, exposure: 1, envI: 0.4, hemiI: 0.2, sunBase: 1, counterBase: 0.3, dim: 1, raw: { id: 'rv' },
    hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight(), counter: new THREE.DirectionalLight(), ...o };
}
function set(id = 'x') { return { id, variant: '', root: new THREE.Group(), lights: [], def: {}, indoors: true, out: {} }; }

test('every listed bake exists and is sound', async () => {
  const files = new Set(Object.values(BAKES));
  assert.ok(files.size >= 3);
  for (const f of readdirSync(A)) assert.ok(files.has(f), `${f} is not listed`);
  for (const f of files) {
    const { m, data } = GI.unpack(await read(new URL(f, A)));
    assert.equal(data.length, m.dim[0] * m.dim[1] * m.dim[2] * m.slabs * 4, f);
    assert.ok(m.scale > 0 && m.mean.every(Number.isFinite) && m.mid > 0, f);
    assert.ok(m.heroes.length <= 8); for (const h of m.heroes) { assert.ok(h.ch < (m.slabs - 2) * 4); assert.ok(m.lamps.includes(h.id)); }
    assert.ok(m.dim[2] * m.slabs <= 2048, 'fits a 3D texture');
  }
  for (const k of ['rv', 'rv:desert', 'bridge', 'bridge:maid']) assert.equal(GI.bakeKey(...k.split(':')), k);
  assert.equal(GI.bakeKey('rv', 'nowhere'), 'rv'); assert.equal(GI.bakeKey('nowhere', ''), null);
});

test('leaning light keeps its energy and falloffs end at their range', () => {
  for (const d of [0, 0.5, 1, 1.9]) {
    let s = 0; const N = 2000;
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N; s += GI.lean(0, d, 0, Math.sqrt(1 - y * y), y, 0); }
    near(s / N, 1, 0.02);
  }
  assert.ok(GI.lean(0, 1, 0, 0, 1, 0) > 1.8 && GI.lean(0, 1, 0, 0, -1, 0) < 0.5);
  for (const h of [{ kind: 'stage', range: 5, fall: 0.2 }, { kind: 'point', range: 5, size: 0.2 }]) { assert.ok(GI.falloff(h, 1) > GI.falloff(h, 9)); assert.equal(GI.falloff(h, 25), 0); }
});

test('a rebuilt set is noticed', () => {
  const B = set(), box = [-5, 0, -5, 5, 4, 5];
  const add = (x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2, 4, 4, 4), new THREE.MeshStandardMaterial()); m.position.set(x, 1, z); B.root.add(m); return m; };
  add(-3, -3); add(3, 3);
  const a = GI.signature(B, box); assert.equal(GI.alike(a, GI.signature(B, box)), 1);
  const ghost = add(0, 0); ghost.userData.bake = false; assert.equal(GI.alike(a, GI.signature(B, box)), 1);
  B.root.clear(); add(3, -3); add(-3, 3);
  assert.ok(GI.alike(a, GI.signature(B, box)) < GT.giMatchK);
  const rv = set('rv'), dash = new THREE.Group(); dash.name = 'dash'; dash.visible = false; dash.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())); rv.root.add(dash);
  let n = 0; GI.eachStatic(rv, () => n++); assert.equal(n, 1, 'the dash hidden for the lens still counts');
});

test('lamps are gathered in one form; flickering and switched ones stay live', () => {
  const B = set();
  B.lights.push({ pos: new THREE.Vector3(0, 2, 0), color: 0xffffff, i: 5, range: 8 }, { pos: new THREE.Vector3(1, 2, 0), color: 0xffffff, i: 5, range: 8, flicker: true }, { pos: new THREE.Vector3(2, 2, 0), color: 0xffffff, i: 0, range: 8 });
  const u = new THREE.Vector4(1, 1, 1, 1);
  B.out.stage = { U: { uFill: { value: new THREE.Vector4(1, 1, 1, 1) } }, lights: [{ p: [0, 3, 0], i: 1, r: 4, base: new THREE.Color(1, 1, 1), u }, { p: [1, 3, 0], i: 1, r: 4, ch: 4, base: new THREE.Color(1, 0, 0), u: u.clone() }], real: [] };
  const l = GI.lampsOf(B, null);
  assert.deepEqual(l.map(x => x.live), [false, true, false, true, true]);
  near(l[0].color[0], Math.PI);
});

test('a bake that no longer fits, or is switched off, leaves live light', async () => {
  const R = renderer(), gi = new GI.BakedLight(R), B = set('rv');
  await gi.enter(B); assert.equal(gi.why, 'changed'); assert.ok(!gi.on); assert.equal(SEAMS.gi.sample(new THREE.Vector3()), null);
  B.lit = { bake: false }; await gi.enter(B); assert.equal(gi.why, 'off');
  await gi.enter(set('nowhere')); assert.equal(gi.why, 'none');
});

test('an active bake follows its lamps and gives everything back on leaving', async () => {
  const { m } = GI.unpack(await read(new URL(BAKES.rv, A)));
  const R = renderer(), gi = new GI.BakedLight(R), B = set('rv');
  B.giSig = { key: 'rv', v: 1 };
  const lights = m.lamps.map((id, i) => { const p = id.slice(1).split(',').map(v => v / 10), r = m.rest[i]; return { p, i: 1, r: 4, base: new THREE.Color(1, 1, 1), u: new THREE.Vector4(r, r, r, 1), live: false }; });
  B.out.stage = { U: { uFill: { value: new THREE.Vector4(1, 1, 1, 1) }, uDirK: { value: new THREE.Vector4(0.3, 0, 0, 0) }, uSky: { value: new THREE.Color(0.06, 0.06, 0.06) }, uGnd: { value: new THREE.Color(0.02, 0.02, 0.02) } }, lights, real: [] };
  const wall = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); wall.castShadow = true; B.root.add(wall);
  await gi.enter(B);
  assert.ok(gi.on, gi.why); assert.equal(SEAMS.gi.k.value, 1); assert.equal(wall.castShadow, false);
  const p = new THREE.Vector3(0, 1.4, 2), a = lum(SEAMS.gi.sample(p));
  assert.ok(a > 0.05 && a < 10, `${a}`);
  near(SEAMS.gi.dir(p).length(), 1);
  for (const l of lights) l.u.multiplyScalar(0.5).setW(1);
  gi.update(); near(lum(SEAMS.gi.sample(p)), a / 2, a * 0.01);
  gi.leave(); assert.equal(SEAMS.gi.k.value, 0); assert.equal(wall.castShadow, true); assert.equal(L.slot(L.SL.gi)[3], 0);
});

test('a set with its own bake lends that light to the people in it', async () => {
  const n = [6, 4, 6], N = 144, ind = new Float32Array(N * 12), dir = new Float32Array(N * 12);
  for (let i = 0; i < N; i++) { if (i % 6 === 0) continue; for (let k = 0; k < 3; k++) { ind[i * 12 + k] = 0.1; dir[i * 12 + k] = 0.5; dir[i * 12 + 6 + k] = 0.8; } }
  const vol = { lo: [-3, 0, -3], hi: [3, 4, 3], n, ind: { sh: ind }, dir: { sh: dir } };
  const R = renderer(), gi = new GI.BakedLight(R), B = set('vault');
  const stBake = { value: new THREE.Vector3(1, 1, 1) };
  const lamp = { pos: new THREE.Vector3(0, 3, 0), i: 10, range: 10, own: true };
  B.baked = { stage: { vol, gain: 1, level: 1, file: 'vault' }, uniforms: { stBake }, keys: [], lamps: [lamp] };
  await gi.enter(B);
  assert.ok(gi.on && gi.own); assert.ok(gi.lends(lamp) && !gi.lends({}));
  const p = new THREE.Vector3(0.5, 1.5, 0.5);
  near(SEAMS.gi.sample(p).g, 0.6, 0.03);
  assert.ok(SEAMS.gi.sample(p, null, { x: 0, y: 1, z: 0 }).g > SEAMS.gi.sample(p, null, { x: 0, y: -1, z: 0 }).g * 2);
  assert.ok(SEAMS.gi.sample(new THREE.Vector3(-2.5, 1.5, 0)).g > 0.5, 'cells inside walls borrow from their neighbours');
  assert.ok(SEAMS.gi.dir(p).y > 0.9);
  const c = new THREE.Color(); assert.ok(gi.ambient(p, c)); assert.ok(lum(c) >= gi.even[0] - 1e-3 && lum(c) <= gi.even[1] + 1e-3);
  stBake.value.set(1, 0.1, 0.1); gi.update(); const red = SEAMS.gi.sample(p); assert.ok(red.r > red.g * 5, 'follows the tint of the set');
  gi.leave();
});

test('the shipped self-baked volume converts', async () => {
  const f = new URL('../../stage/set/vault.lit.bin', A); if (!existsSync(f)) return;
  const { decodeSH } = await load('stage/codec.js'), pk = await read(f), v = pk.meta.vol;
  const got = GI.fromStage({ ...v, ind: decodeSH(pk, v.ind), dir: decodeSH(pk, v.dir) });
  assert.ok(got.m.mid > 0.05 && got.m.mid < 10); assert.equal(got.data.length, v.n[0] * v.n[1] * v.n[2] * 8);
});

test('baked light reaches materials, except those lit by their own bake', () => {
  const build = (fam, ud = {}, extra = '') => {
    const m = new THREE.MeshStandardMaterial(); Object.assign(m.userData, ud);
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + extra); };
    adopt(m, fam);
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    m.onBeforeCompile(sh, {}); return sh.fragmentShader;
  };
  L.install({ on: true, shadow: 1, taps: 8, gi: GI.shader(true) });
  for (const fam of ['body', 'surf']) {
    const f = build(fam);
    assert.match(f, /sbFetch\(sbW/); assert.match(f, /float sbSh0/); assert.match(f, /directLight\.color \*= sbSunVis/); assert.doesNotMatch(f, /undefined|NaN/);
  }
  assert.doesNotMatch(build('stage', { baked: true, sbOwnFill: true }), /sbFetch/);
  L.install({ on: false, gi: null }); SEAMS.light = null; SEAMS.lightKey = '';
});

test('a look authored afresh keeps what it says', () => {
  const l = resolveLook({ base: 'bridge', fresh: true, shade: [1.1, 1, 0.9], amb: 0.7 });
  const o = trimmed(l, trimFor(l, 'vault', '', { fresh: true, own: true }, {}));
  assert.deepEqual(o.shade, [1.1, 1, 0.9]); assert.equal(o.amb, 0.7); assert.ok(o.fill < l.fill);
  assert.equal(trimmed(l, trimFor(l, 'vault', '', { fresh: true }, { 'vault|bridge': [2, 1, 1] })).expK, undefined);
  assert.equal(trimmed(l, trimFor(l, 'vault', '', { fresh: true }, { '+vault|bridge': [2, 1, 1] })).expK, 2);
  const t = trimFor(resolveLook('alarm'), 'vault', '', { fresh: true, own: true }, {});
  assert.equal(t.calm, undefined); assert.ok(t.shotLight.play > 0);
});
