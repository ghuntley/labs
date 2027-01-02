import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as THREE from '../runtime/three.js';
import { Engine } from '../runtime/core/engine.js';
import * as D from '../runtime/core/descriptors.js';
import * as X from '../runtime/core/exposure.js';
import * as Gr from '../runtime/core/grade.js';
import * as H from '../runtime/core/hdri.js';
import * as I from '../runtime/core/irradiance.js';
import { deriveEnvironment, EnvState, fitHaze, giGains, daylightOf, applyToEnv } from '../runtime/core/envstate.js';
import { LightList, attenuation, flickerAt, lightToward } from '../runtime/core/lightlist.js';
import { PostState, FlashLimiter, CHANNELS, passUniforms, makePost } from '../runtime/core/poststate.js';
import { Governor } from '../runtime/core/governor.js';
import { tierForGpu, autoTier } from '../runtime/core/device.js';
import { resolveCutaway, cutawayAt, focusParams, projectionInfo, targetPoint } from '../runtime/core/view.js';
import { evalSH, hemisphereSH } from '../runtime/core/lighting.js';
import { TIERS } from '../runtime/core/quality.js';
import { featuresFor, FEATURES } from '../runtime/render/tuning.js';
import { install, bust } from '../tools/install.mjs';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);

test('colours and colour temperature', () => {
  near(D.rgb('#ffffff')[0], 1); near(D.rgb(0x808080)[0], 0.2158, 0.01);
  const w = D.blackbody(6500); assert.ok(Math.min(...w) > 0.97);
  const warm = D.kelvin(2700), raw = D.blackbody(2700); assert.ok(warm[0] > warm[2] && warm[2] > raw[2]);
  assert.ok(D.kelvin(12000)[2] > D.kelvin(12000)[0]);
});

test('environment descriptors', () => {
  for (const k of Object.keys(D.ENVIRONMENTS)) { const d = D.resolveEnvironment(k), r = deriveEnvironment(d, { width: 32 }); assert.ok([...r.sh].every(Number.isFinite), k); }
  const d = D.resolveEnvironment({ preset: 'day', fog: 0.01, volumetric: true, sun: { temp: 3000 } });
  assert.equal(d.fog.density, 0.01); assert.ok(d.volumetric.density > 0); assert.ok(d.sun.color[2] < 0.8);
  assert.equal(D.resolveEnvironment({ sun: false }).sun.intensity, 0);
  assert.equal(D.resolveEnvironment({ gi: 'auto' }).gi.mode, 'auto');
  const u = D.resolveEnvironment({ fog: { density: 0.5 } }, d); assert.equal(u.sun.intensity, d.sun.intensity); assert.equal(u.preset, 'day');
  const n = D.resolveEnvironment({ source: 'nature', sunDir: [0, 1, 0], sunColor: [1, 1, 1], sunIntensity: 2, exposure: 1.5 }, d);
  assert.equal(n.sun.intensity, 2); assert.equal(n.suggestedExposure, 1.5);
  const e = new Engine(); applyToEnv(e.env, d, deriveEnvironment(d, { width: 0 })); assert.equal(e.env.fogDensity, 0.01);
});

test('haze and indoor gains', () => {
  assert.equal(fitHaze(0.004, false), 0.004); assert.ok(fitHaze(0.05, false) < 0.03); assert.ok(fitHaze(0.05, false) > fitHaze(0.02, false));
  assert.deepEqual(giGains(D.resolveEnvironment('day')), { sky: 1, bounce: 1 });
  assert.ok(giGains(D.resolveEnvironment({ indoor: true })).sky > 1);
  assert.equal(giGains(D.resolveEnvironment({ indoor: true }), {}, 0).sky, 1);
  const lit = k => { const d = deriveEnvironment(D.resolveEnvironment(k), { width: 0 }), up = evalSH(d.sh, 0, 1, 0); return daylightOf(d.sun.intensity, 0.2126 * up[0] + 0.7152 * up[1] + 0.0722 * up[2]); };
  assert.equal(lit('day'), 1); assert.equal(lit('overcast'), 1); assert.equal(lit('night'), 0); assert.ok(lit('interior') < 0.5);
});

test('looks and crossfades', () => {
  for (const k of Object.keys(D.LOOKS)) { const l = D.resolveLook(k); const c = Gr.gradeColor(0.18, 0.1, 0.05, Gr.prepareGrade(l.grade)); assert.ok(c.every(v => v >= 0 && v <= 1), k); }
  const s = new EnvState(); s.setLook({ vignette: 0 }); s.setLook({ vignette: 1 }, 1); s.step(0.5); near(s.lookNow.vignette, 0.5); s.step(1); assert.equal(s.lookNow.vignette, 1);
  assert.equal(D.resolveLook({ bloom: 0.2, contrast: 1.1 }).grade.contrast, 1.1);
});

test('tone curve is monotonic and middle grey lands mid-range', () => {
  const G = Gr.prepareGrade({}); let prev = -1;
  for (let e = -10; e < 6; e += 0.25) { const v = Math.pow(2, e), o = Gr.gradeColor(v, v, v, G)[1]; assert.ok(o >= prev - 1e-6); prev = o; }
  const g = Gr.gradeColor(0.18, 0.18, 0.18, G)[1]; assert.ok(g > 0.45 && g < 0.6, g);
  const lut = Gr.buildLUT({}, 8); assert.equal(lut.length, 8 * 8 * 8 * 4); assert.equal(lut[3], 255);
  near(Gr.logDecode(Gr.logEncode(0.5)), 0.5, 1e-6);
});

test('exposure metering and adaptation', () => {
  const e = D.resolveLook('neutral').exposure, logs = Array.from({ length: 200 }, (_, i) => -4 + (i / 200) * 2);
  const m = X.meter(logs); near(m.mean, -2.93, 0.05); assert.ok(m.low < m.mean && m.mean < m.high && m.high <= m.top);
  near(X.targetEV({ mean: -3, high: -10 }, e), Math.log2(e.key) + 3);
  assert.equal(X.targetEV({ mean: -20, high: -30 }, { ...e, dim: 0 }), e.max);
  assert.ok(X.targetEV({ mean: -3, high: 5 }, e) < X.targetEV({ mean: -3, high: -10 }, e));
  assert.ok(X.targetEV({ mean: -3, high: -10 }, e, -5) > X.targetEV({ mean: -3, high: -10 }, e));
  assert.ok(X.dimming(-8, e) < 0 && X.dimming(-2, e) === 0);
  const x = new X.Exposure(); x.setScene(-3); x.measure(m, e); const a = x.update(0, e);
  x.measure({ ...m, mean: m.mean + 1, high: m.high + 1 }, e); const b = x.update(0.1, e), c = x.update(0, e, 0, 1, true);
  assert.ok(b < a && c < b);
  assert.equal(new X.Exposure().update(0, { ...e, auto: false, fixed: 2, bias: 1 }), 4);
  const dimAt = daylit => { const q = new X.Exposure(); q.setScene(-6, null, daylit); q.measure({ mean: -6, high: -20 }, e); return q.target; };
  assert.ok(dimAt(true) > dimAt(false));
  const flat = X.levels({ mean: -6, high: -5.5, low: -6.5, top: -5.4 }, e, 3); assert.ok(flat.veil > 0 && flat.gain > 1);
  const wb = X.whiteBalance([1, 0.7, 0.4], 0.5); assert.ok(wb[0] < 1 && wb[2] > 1);
  assert.deepEqual(X.whiteBalance([0, 1, 0], 0.5), [1, 1, 1]);
});

test('panoramas, harmonics and sun extraction', () => {
  const p = H.renderPano((x, y, z, o) => { o[0] = o[1] = o[2] = 1; return o; }, 128);
  near(H.projectSH(p)[0], Math.PI, 0.02);
  const back = H.decodeRGBE(H.encodeRGBE(p), p.width, p.height); near(back.rgb[0], 1, 0.02);
  const dir = D.norm([0.5, 0.6, -0.4]);
  const s = H.renderPano((x, y, z, o) => { const v = x * dir[0] + y * dir[1] + z * dir[2] > 0.9995 ? 4000 : 0.3; o[0] = o[1] = o[2] = v; return o; }, 512);
  const r = H.extractSun(s); assert.ok(r.sun); assert.ok(r.sun.dir[0] * dir[0] + r.sun.dir[1] * dir[1] + r.sun.dir[2] * dir[2] > 0.999);
  assert.ok(H.panoStats(r.pano).peak < 20); assert.equal(H.extractSun(p).sun, null);
  const d = deriveEnvironment(D.resolveEnvironment({ hdri: { data: s } }), { width: 64 }); near(d.sun.dir[1], dir[1], 0.02);
  const d2 = deriveEnvironment(D.resolveEnvironment({ hdri: { data: s }, sun: { dir: [1, 0.6, 0] } }), { width: 64 });
  const moved = H.rotateY(r.sun.dir, d2.rotation); near(moved[2], 0, 0.02);
  const sh = new Float32Array(12); sh[3] = 1; const o = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
  const rs = H.rotateSH(sh, 0.7); near(rs[3], o.x); near(rs[9], o.z); near(H.rotateY([1, 0, 0], 0.7)[2], o.z);
  const [u, v] = H.uvOf(...dir); near(H.dirOf(u, v)[0], dir[0]);
  const hdr = Buffer.concat([Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 4\n'), Buffer.from(H.encodeRGBE(H.makePano(4, 2)).fill(0).map((_, i) => [128, 64, 32, 129][i % 4]))]);
  near(H.parseHDR(hdr).rgb[0], 1, 0.01);
});

test('lights: falloff, selection, fading, flicker', () => {
  near(attenuation(4, 1000), 0.25); assert.equal(attenuation(100, 10), 0);
  const L = new LightList();
  for (let i = 0; i < 20; i++) L.add({ pos: [i * 2, 0, 0], intensity: 10, range: 8 });
  L.update(0); const act = L.select(new THREE.Vector3(), null, 8, true);
  assert.equal(act.length, 8); assert.equal(L.overflow, 12); assert.equal(act[0].fade, 1); assert.ok(act[7].fade < 1);
  const s = L.add({ type: 'spot', pos: [0, 5, 50], target: [0, 0, 50], angle: 0.3, range: 20 }); L.update(0);
  assert.ok(lightToward(s, 0, 0, 50, [0, 0, 0]) > 0); assert.equal(lightToward(s, 5, 0, 50, [0, 0, 0]), 0);
  s.set({ intensity: 3 }); assert.equal(s.intensity, 3); s.set({ angle: 0.5 }); assert.equal(s.intensity, 3);
  assert.equal(L.keysAt(0, 0, 50).length, 1);
  const f = L.flash([0, 0, 0], [1, 1, 1], 10, 5, 0.2); L.update(0.1); assert.ok(f.power < 10 && f.power > 0); L.update(0.2); assert.equal(L.flashes.length, 0);
  for (const k of ['fire', 'candle', 'pulse', 'fluorescent', 0.3]) for (let t = 0; t < 5; t += 0.1) { const v = flickerAt(k, t); assert.ok(v >= 0 && v <= 1.3); }
  const t = D.resolveLight({ type: 'tube', pos: [0, 0, 0], to: [2, 0, 0] }); assert.equal(t.length, 2); assert.equal(t.pos[0], 1);
  assert.equal(D.resolveLight({ type: 'area', size: [2, 3] }).power, 6);
});

function room(rho = 0.5, window = false) {
  const root = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: new THREE.Color(rho, rho, rho) });
  const add = (w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); root.add(o); };
  add(7, 0.3, 7, 0, -0.15, 0); add(7, 0.3, 7, 0, 6.15, 0); add(0.4, 6, 6, 3.2, 3, 0); add(6, 6, 0.4, 0, 3, 3.2); add(6, 6, 0.4, 0, 3, -3.2);
  if (window) { add(0.4, 1.5, 6, -3.2, 0.75, 0); add(0.4, 1.5, 6, -3.2, 5.25, 0); } else add(0.4, 6, 6, -3.2, 3, 0);
  return root;
}
test('irradiance solver conserves energy in a closed room', () => {
  const v = I.solveIrradiance(room(0.5), { bounds: [-3, 0, -3, 3, 6, 3], sky: new Float32Array(12), probes: 300, rays: 48, indoor: true, lights: [{ p: [0, 3, 0], d: [0, -1, 0], c: [20, 20, 20], r: 1000, co: -2, ci: 1 }] });
  const expect = (4 * Math.PI * 20) / 216; // flux / area * rho / (1 - rho)
  assert.ok(Math.abs(I.volumeMean(v) / expect - 1) < 0.25, `${I.volumeMean(v)} vs ${expect}`);
  assert.ok(I.visible(v, -1, 3, 0, 1, 3, 0)); assert.ok(!I.visible(v, 0, 3, 0, 6, 3, 0));
});
test('sun through a window bounces and is shadowed', () => {
  const dir = D.norm([-1, 0.8, 0]);
  const v = I.solveIrradiance(room(0.5, true), { bounds: [-3, 0, -3, 3, 6, 3], sky: new Float32Array(12), probes: 400, rays: 48, indoor: true, sun: { dir, color: [10, 10, 10] } });
  const sh = new Float32Array(12), a = { ...I.sampleVolume(v, -2, 2.2, 0, sh) }, b = { ...I.sampleVolume(v, 2, 5.5, 2, sh) };
  assert.ok(a.sun > 0.5 && b.sun < 0.2, `${a.sun} ${b.sun}`); assert.ok(I.volumeMean(v) > 0.05);
  const w = I.makeVolume([0, 0, 0], [1, 1, 1], [2, 2, 2], hemisphereSH([2, 2, 2], [0, 0, 0]));
  assert.equal(I.sampleVolume(w, 0.5, 0.5, 0.5, sh).inside, 1); near(evalSH(sh, 0, 1, 0)[0], 2); assert.equal(I.sampleVolume(w, 5, 0, 0, sh).inside, 0);
  assert.equal(I.pickVolume([v, w], 0.5, 0.5, 0.5), w);
});

test('post channels, comfort and flash limit', () => {
  const p = new PostState(); for (const k of CHANNELS) assert.equal(typeof p.channels[k], 'number', k);
  p.channels.radialBlur = 1; p.channels.posterize = 2; p.setLayer({ speedBlur: 0, posterise: 0, glitch: 0.5 });
  let o = p.update(0.016, { motion: 0.5, flash: 1 }); near(o.radialBlur, 0.5); assert.equal(o.posterize, 1); near(o.glitch, 0.25);
  p.pulse('flash', 1, 0.2); o = p.update(0.016, { flash: 0 }); assert.equal(o.flash, 0);
  const f = new FlashLimiter(); let n = 0; for (let i = 0; i < 10; i++) if (f.allow(i * 0.05)) n++; assert.equal(n, 3);
  p.to('fade', 1, 1); p.update(0.5, {}); near(p.channels.fade, 0.5);
  const u = { value: 2 }, r = passUniforms({ a: 1, b: u, c: [1, 2] }); assert.equal(r.a.value, 1); assert.equal(r.b, u); assert.deepEqual(r.c.value, [1, 2]);
  assert.ok(makePost().center);
});

test('governor lowers scale, then tier, and accepts a 30 fps cap', () => {
  const g = new Governor(); let drop = false; for (let i = 0; i < 2000 && !drop; i++) drop = g.update(0.05) === 'drop'; assert.ok(drop);
  const c = new Governor(); for (let i = 0; i < 3000; i++) assert.notEqual(c.update(1 / 30), 'drop'); assert.ok(c.capMs > 0); assert.equal(c.scale, 1);
});

test('tiers and features', () => {
  assert.equal(tierForGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), 'min'); assert.equal(tierForGpu('NVIDIA GeForce RTX 4070'), 'high');
  assert.equal(autoTier({ gpu: 'NVIDIA GeForce RTX 4070', hdr: false }, {}), 'low');
  for (let i = 1; i < TIERS.length; i++) assert.ok(FEATURES[TIERS[i]].maxLights >= FEATURES[TIERS[i - 1]].maxLights);
  assert.equal(featuresFor('high', { taa: false }).aa, 'fxaa'); assert.equal(featuresFor('high', { shadows: false }).cascades, 0);
  assert.ok(featuresFor('low').dof > 0); assert.equal(featuresFor('min', { dof: true }).dof, 8); assert.equal(featuresFor('high', {}, { hdr: false }).post, 0);
});

test('cutaway, focus and projection helpers', () => {
  const c = resolveCutaway({ target: [0, 0, -10], radius: 1 }), V = (x, y, z) => new THREE.Vector3(x, y, z), eye = V(0, 0, 0), t = V(0, 0, -10);
  assert.equal(cutawayAt(c, eye, t, V(0, 0, -5)), 0); assert.equal(cutawayAt(c, eye, t, V(3, 0, -5)), 1); assert.equal(cutawayAt(c, eye, t, V(0, 0, -12)), 1);
  assert.equal(cutawayAt(resolveCutaway({ target: t, floor: 0.5 }), eye, t, V(0, -0.6, -9)) , 1);
  assert.equal(targetPoint([1, 2, 3]).y, 2);
  const look = D.resolveLook().dof, f = focusParams({ distance: 5, aperture: 2, depth: 1, near: 0 }, look, 2);
  assert.equal(f.band, 1); assert.equal(f.near, 0); assert.equal(f.far, 1); assert.ok(focusParams({ distance: 5, aperture: 4 }, look, 2).scale < f.scale);
  assert.equal(focusParams({ distance: 5 }, look, 2, 5, 0), null);
  const cam = new THREE.PerspectiveCamera(50, 1.5, 0.1, 100); cam.setViewOffset(1500, 1000, 200, -80, 1500, 1000);
  const P = projectionInfo(cam.projectionMatrix.elements), q = V(1, 2, -8), n = q.clone().applyMatrix4(cam.projectionMatrix);
  near((n.x + P.shiftX) * P.tanX * 8, 1); near((n.y + P.shiftY) * P.tanY * 8, 2);
});

test('engine clock, groups and inert fallbacks', () => {
  const items = []; const impl = { addLight: () => { const h = { enabled: true, remove() { h.gone = true; } }; items.push(h); return h; }, update: (w, r) => { impl.w = w; impl.r = r; }, setIrradiance: v => v };
  const e = new Engine({ impl, fixedStep: true }); assert.equal(globalThis.__KIT__, e);
  e.timeScale = 0; e.update(0.5); assert.equal(e.time, 0); assert.equal(e.realTime, 0.5); assert.equal(impl.w, 0); assert.equal(impl.r, 0.5);
  const root = new THREE.Group(), g = e.group('a', { root }); assert.equal(e.group('a'), g);
  const a = g.addLight({}), b = e.addLight({ group: 'a' }), c = g.within(() => e.addLight({})); b.enabled = false;
  const vol = {}; g.setIrradiance(vol); g.suspend();
  assert.ok(!a.enabled && !c.enabled && !root.visible && e.journal.irradiance === null);
  const late = g.addLight({}); assert.equal(late.enabled, false);
  g.resume(); assert.ok(a.enabled && !b.enabled && c.enabled && late.enabled && root.visible && e.journal.irradiance === vol);
  g.remove(); assert.ok(a.gone && !e.groups.has('a'));
  e.dispose(); assert.equal(globalThis.__KIT__, null);
  const bare = new Engine(); assert.equal(bare.view({}).texture, null); bare.setScale(0.5); bare.setCutaway(null); assert.ok(bare.addLight({}).inert);
});

test('installer resolves dependencies, keeps assets and gathers credits', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kitinst-')), w = (f, s) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), s); };
  w('src/three.js', 'export const a = 1;'); w('src/core/assets.js', "export const config = { base: new URL('../../../assets/kit/', import.meta.url).href, rev: '' };");
  w('src/core/engine.js', "import '../three.js'; export const f = async () => await import('../webgpu/index.js');");
  w('src/render/index.js', "import '../core/engine.js';"); w('src/render/README.md', 'doc');
  w('src/base/index.js', 'export const b = 1;'); w('src/base/CREDITS.md', '# Credits\n- someone');
  w('src/top/index.js', "// import { x } from './kit/top/index.js';\n/** import y from '../nope.js' */\nimport { b } from '../base/index.js'; export const go = () => import('./gpu/index.js');"); w('src/top/gpu/index.js', '');
  w('src/other/index.js', ''); w('assets/top/x.bin', 'xx'); w('game/assets/kit/old.glb', 'old');
  const o = { game: path.join(tmp, 'game'), src: path.join(tmp, 'src'), modules: ['top'], assets: [path.join(tmp, 'assets')] };
  const r = install(o), read = f => fs.readFileSync(path.join(r.dest, f), 'utf8');
  assert.deepEqual(r.pulledIn, { base: 'top' }); assert.ok(!r.files.includes('other/index.js') && !r.files.includes('top/gpu/index.js') && !r.files.includes('render/README.md'));
  assert.ok(read('core/assets.js').includes(`rev: '${r.version}'`)); assert.ok(!read('core/engine.js').includes('webgpu/index.js'));
  assert.ok(read('CREDITS.md').includes('someone')); assert.ok(fs.existsSync(path.join(tmp, 'game/assets/kit/old.glb')) && fs.existsSync(path.join(tmp, 'game/assets/kit/top/x.bin')));
  assert.ok(r.total.bytes > 0);
  const r2 = install({ ...o, dest: 'kit', assetDest: 'data/k', cacheBust: true });
  assert.ok(fs.readFileSync(path.join(r2.dest, 'core/assets.js'), 'utf8').includes("'../../data/k/'"));
  assert.ok(fs.readFileSync(path.join(r2.dest, 'top/index.js'), 'utf8').includes(`../base/index.js?v=${r2.version}`));
  assert.throws(() => install({ ...o, modules: ['nope'] }), /unknown module/); assert.throws(() => install({ ...o, dest: '../x' }));
  assert.throws(() => install({ ...o, dest: 'assets/kit', assetDest: 'other' }), /not made by this installer/); assert.throws(() => install({ ...o, dest: 'assets', force: true }), /outside/);
  assert.equal(bust("import {\n a,\n b } from './a.js';\nexport * from '../b.js';", '1'), "import {\n a,\n b } from './a.js?v=1';\nexport * from '../b.js?v=1';");
  const real = install({ game: o.game, modules: [], compat: true, dryRun: true });
  assert.ok(real.files.includes('three.compat.js') && real.files.includes('render/gl/backend.js'));
  fs.rmSync(tmp, { recursive: true, force: true });
});
