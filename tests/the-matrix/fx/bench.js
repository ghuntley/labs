// Interactive and scriptable proving ground for fx. Serve with `node tests/the-matrix/fx/shoot.mjs --serve`.
import * as THREE from '/games/the-matrix/vendor/three.module.min.js';
import { createRenderer } from '/games/the-matrix/gfx/index.js';
import { createFx } from '/games/the-matrix/fx/index.js';
import { createCast } from '/games/the-matrix/cast/index.js';
import { assets } from '/games/the-matrix/app/assets.js';
import { World } from '/games/the-matrix/core/world.js';
import { RoomEnvironment } from '/games/the-matrix/vendor/addons/environments/RoomEnvironment.js';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const R = await createRenderer(canvas, { tier: Q.get('q') || 'high', capture: Q.has('cap'), assets, settings: { shake: 1, flash: 1, motion: 1 } });
R.resize(innerWidth, innerHeight);
if (Q.has('hdr') && !R.fxLight) (await import('./hdr.js')).installHdr(R, { samples: +Q.get('hdr') > 1 ? 4 : 0 });
const fx = await createFx(R); fx.ctx.strict = Q.has('cap');
let cast = null; try { cast = await createCast(R); await cast.preload(['neo', 'smith']); } catch (e) { console.log('no cast', e); }

// ---- procedural stand-in textures for the stage
function tex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (kind === 'floor') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 70 + r() * 30; g.fillStyle = `rgb(${v},${v * 1.05},${v})`; g.fillRect(i * 128, j * 128, 128, 128); g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(i * 128, j * 128, 128, 128); } }
  if (kind === 'wall') { g.fillStyle = '#6d726c'; g.fillRect(0, 0, 512, 512); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = 95 + r() * 35; g.fillStyle = `rgb(${v},${v * 1.04},${v * 0.98})`; g.fillRect(i * 128 + (j % 2) * 64 + 2, j * 64 + 2, 124, 60); } }
  if (kind === 'city') { g.fillStyle = '#58706c'; g.fillRect(0, 0, 512, 512); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const v = 40 + r() * 120; g.fillStyle = `rgb(${v * 0.7},${v},${v})`; g.fillRect(i * 32 + 4, j * 32 + 6, 24, 20); } }
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.06)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const T = { floor: tex('floor'), wall: tex('wall'), city: tex('city') };
const mat = (k, rx, ry, o = {}) => { const t = T[k].clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, ...o }); };

const STAGES = {
  hall: { look: 'lobby', bg: 0x1c2422, sun: 1.6, amb: 0.5, env: 0.35, lib: ['granite_dark', 'marble', 'stone_tile'], lamp: ['#e8f4f0', 22] },
  night: { look: 'matrix-night', bg: 0x050807, sun: 0.25, amb: 0.12, env: 0.08, lamps: true, lib: ['asphalt_wet', 'brick_dark', 'concrete_dark'] },
  day: { look: 'rooftop', bg: 0xa9c4c0, sun: 3, amb: 1.0, env: 0.8, open: true, lib: ['concrete'] },
  corridor: { look: 'matrix-interior', bg: 0x0c100c, sun: 0.5, amb: 0.25, env: 0.15, lib: ['wood_worn', 'wallpaper_old', 'plaster_dirty'], lamp: ['#ffe0b0', 12] },
  white: { look: 'construct', bg: 0xf0f0f0, sun: 2, amb: 1.2, env: 1, open: true, bare: true, white: true },
  dark: { look: 'code', bg: 0x000000, sun: 0.2, amb: 0.1, env: 0.05, open: true, bare: true },
};
const real = !!R.fxLight;
// Library material on the full renderer, a plain one otherwise.
const solid = (id, color, o = {}, p) => (real ? R.material(id, p) : new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o }));
let root = null, stage = null, props = [], figs = [], bullets = [], hooks = [], time = 0, scale = 1;
const ownLights = [];
// The placeholder renderer ignores flashLight; emulate a small pool so lighting can be judged.
const placeholder = String(R.flashLight).replace(/\s/g, '').endsWith('{}');
const pool = [];
if (placeholder) {
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.userData.fxOwned = true; R.scene.add(l); pool.push({ l, t: 0, d: 1, I: 0 }); }
  let n = 0; R.flashLight = (p, c, I, d, r) => { const f = pool.find(f => f.t >= f.d) || pool[n++ % 6]; f.l.position.fromArray(p); f.l.color.set(c); f.l.distance = r * 1.5; f.I = I; f.t = 0; f.d = Math.max(d, 0.05); };
  R.fxAddLight = ({ pos, color, intensity, range }) => { const l = new THREE.PointLight(color, intensity, range, 2); l.userData.fxOwned = true; l.position.fromArray(pos); R.scene.add(l); return l; };
}
let pmrem = null;

function box(w, h, d, x, y, z, m) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; root.add(b); return b; }
// Stages are built once on the full renderer and parked between scenarios.
const built = new Map(); let cutNext = false;
function leave() {
  for (const f of figs) f.dispose(); figs = []; props = []; bullets = []; hooks = []; fx.bullets([]);
  for (const l of ownLights) l.removeFromParent(); ownLights.length = 0;
  if (!root) return;
  const b = built.get(stage);
  if (b) { for (const c of root.children.slice(b.n)) root.remove(c); for (const c of root.children) c.visible = true; b.tok = R.stashSet(root); }
  root.removeFromParent(); root = null;
}
function setStage(name) {
  if (Q.get('bg')) name = Q.get('bg');
  leave();
  const b = built.get(name);
  if (b) { stage = name; root = b.root; R.scene.add(root); R.unstashSet(b.tok, b.def, root); fx.setWorld(new World(b.def), b.def); fx.ctx.building = false; cam([0, 1.7, 5], [0, 1.2, 0], 50); cutNext = true; return; }
  return buildStage(name);
}
function buildStage(name) {
  const S = STAGES[name]; stage = name;
  root = new THREE.Group(); root.name = 'set:' + name; R.scene.add(root);
  const def = { id: 'bench-' + name, look: S.look, bounds: [-60, -5, -60, 60, 60, 60], floor: 0, floorMat: 'stone', colliders: [], env: { interior: !S.open } };
  if (real) {
    if (S.white) { def.look = 'construct'; def.env = {}; }
    else if (S.bare) { def.look = 'neutral'; def.env = { void: true, sky: 'black', sun: false, fog: false, vol: false, ambient: 0.1, autoExposure: false }; }
    else if (S.lamps) def.env = { interior: false };
    else if (!S.open) { def.bounds = [-10, 0, -6, 10, 8, 15]; def.env.giBox = [-10, 0, -6, 10, 8, 15]; }
    R.beginSet(def, ''); R.setLook(def.look, {}, 0);
    if (!S.bare) {
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(S.open ? 200 : 60, S.open ? 200 : 60), R.material(S.lib[0])); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; root.add(fl);
      if (!S.open) {
        box(30, 8, 0.5, 0, 4, -6.25, R.material(S.lib[1])); def.colliders.push({ box: [0, 4, -6.25, 30, 8, 0.5], mat: 'stone' });
        box(0.5, 8, 30, -10.25, 4, 0, R.material(S.lib[2])); def.colliders.push({ box: [-10.25, 4, 0, 0.5, 8, 30], mat: 'concrete' });
        box(0.5, 8, 30, 10.25, 4, 0, R.material(S.lib[2])); def.colliders.push({ box: [10.25, 4, 0, 0.5, 8, 30], mat: 'metal' });
        if (S.lamp) {
          box(21, 0.4, 22, 0, 8.2, 4.5, R.material('ceiling_tile')); box(21, 8, 0.5, 0, 4, 15.25, R.material(S.lib[2]));
          for (const [x, z] of [[-5, -2], [5, -2], [-5, 6], [5, 6], [0, 2]]) { R.addLight({ pos: [x, 6.5, z], color: S.lamp[0], intensity: S.lamp[1], range: 18 }); box(1.6, 0.06, 0.5, x, 7.95, z, R.material('emissive', { color: S.lamp[0] })); }
        }
      } else for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, h = 30 + (i * 37) % 50; box(18, h, 18, Math.cos(a) * 70, h / 2 - 10, Math.sin(a) * 70, R.material(['facade_office', 'facade_glass', 'facade_old'][i % 3], { seed: i })); }
      if (S.lamps) for (const [x, z, c] of [[-3, -3, '#ffc890'], [4, 1, '#90c0ff']]) { R.addLight({ pos: [x, 4, z], color: c, intensity: 30, range: 16 }); const b = new THREE.Mesh(new THREE.SphereGeometry(0.12), R.material('emissive', { color: c })); b.position.set(x, 4, z); root.add(b); }
    }
    const me = { root, def, n: root.children.length, tok: null }; built.set(name, me);
    return R.endSet(def, root);
  }
  if (!S.bare) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat('floor', 40, 40, { roughness: S.lamps ? 0.35 : 0.6 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; root.add(fl);
    if (!S.open) {
      box(30, 8, 0.5, 0, 4, -6.25, mat('wall', 8, 2)); def.colliders.push({ box: [0, 4, -6.25, 30, 8, 0.5], mat: 'stone' });
      box(0.5, 8, 30, -10.25, 4, 0, mat('wall', 8, 2)); def.colliders.push({ box: [-10.25, 4, 0, 0.5, 8, 30], mat: 'concrete' });
      box(0.5, 8, 30, 10.25, 4, 0, mat('wall', 8, 2)); def.colliders.push({ box: [10.25, 4, 0, 0.5, 8, 30], mat: 'metal' });
    } else for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, h = 30 + (i * 37) % 50; box(18, h, 18, Math.cos(a) * 70, h / 2 - 10, Math.sin(a) * 70, mat('city', 2, 4)); }
  }
  R.beginSet?.(def, ''); R.setLook(S.look, {}, 0);
  if (placeholder) {
    R.scene.background = new THREE.Color(S.bg);
    R.scene.traverse(o => { if (o.isHemisphereLight) o.intensity = S.amb; if (o.isDirectionalLight) { o.intensity = S.sun; o.color.set(0xffffff); } });
    pmrem ||= new THREE.PMREMGenerator(R.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    R.scene.environment = Q.has('noenv') ? null : pmrem; R.scene.environmentIntensity = S.env;
    if (S.lamps) for (const [x, z, c] of [[-3, -3, 0xffc890], [4, 1, 0x90c0ff]]) { const l = new THREE.PointLight(c, 30, 16, 2); l.position.set(x, 4, z); R.scene.add(l); ownLights.push(l); const b = new THREE.Mesh(new THREE.SphereGeometry(0.12), new THREE.MeshBasicMaterial({ color: c })); b.position.copy(l.position); root.add(b); }
  }
  R.endSet?.(def, root);
  fx.setWorld(new World(def), def);
  cam([0, 1.7, 5], [0, 1.2, 0], 50);
}
function cam(p, l, fov = 50) { R.camera.position.fromArray(p); R.camera.lookAt(...l); const a = R.camera.aspect; R.camera.fov = a < 1.2 ? Math.min(100, fov * (1 + (1.2 - a) * 0.75)) : fov; R.camera.updateProjectionMatrix(); R.camera.updateMatrixWorld(); }
function fig(id = 'smith', p = [0, 0, 0], yaw = 0) {
  if (!cast) return null; const f = cast.create(id, { seed: 1 }); f.root.position.fromArray(p); f.root.rotation.y = yaw; R.scene.add(f.root);
  if (f.bones.upperArmL) { f.bones.upperArmL.rotation.z = -1.25; f.bones.upperArmR.rotation.z = 1.25; }
  f.root.updateMatrixWorld(true); figs.push(f); return f;
}
function actorFor(f) { const p = f.root.position.toArray(); return { pos: p, yaw: f.root.rotation.y, height: f.height || 1.8, chest: [p[0], p[1] + 1.3, p[2]], fx: {}, at(r, u, w) { return [p[0] - r, p[1] + u, p[2] + w]; } }; }

function step(dt, draw = true) {
  const sdt = dt * scale; time += sdt;
  for (const h of hooks) h(sdt, dt);
  for (const b of bullets) if (!b.frozen && !b.manual) { b.t += sdt; for (let i = 0; i < 3; i++) b.pos[i] += b.vel[i] * sdt; }
  for (const f of pool) { f.t += Math.max(sdt, dt * 0.2); const u = Math.min(1, f.t / f.d); f.l.intensity = f.I * (1 - u) * (1 - u); }
  for (const f of figs) f.update?.(sdt, { camera: R.camera, ground: () => 0 });
  fx.bullets(bullets); fx.update(sdt, dt, R.camera);
  if (draw) R.render({ dt: sdt, rdt: dt, time, realTime: time, post: {}, focus: 5, aperture: 0, cut: cutNext }); if (draw) cutNext = false;
}

// ---- scenarios
const P = [0, 1.3, 0], W = [0, 1.4, -6];
const fire = (from, to, speed = 30, o = {}) => { const d = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize(); const b = { pos: [...from], from: [...from], vel: d.multiplyScalar(speed).toArray(), t: 0, hostile: true, ...o }; bullets.push(b); return b; };
const S = {
  muzzle: () => { cam([0.6, 1.5, 1.6], [0.2, 1.3, 0]); fx.spawn('muzzle', { pos: P, dir: [1, 0, 0], weapon: 'rifle' }); return 0.017; },
  muzzle_big: () => { cam([0.6, 1.5, 1.8], [0.2, 1.3, 0]); fx.spawn('muzzle_big', { pos: P, dir: [1, 0, 0], weapon: 'deagle' }); return 0.017; },
  tracer: () => { cam([1, 1.6, 4], [0, 1.3, -3]); for (let i = 0; i < 4; i++) fx.spawn('tracer', { pos: [-6, 1.2 + i * 0.15, -1 - i], to: [8, 1.4, -4], speed: 60 - i * 8 }); return 0.1; },
  impacts: () => { cam([0, 1.6, -1.5], [0, 1.3, -6], 60); ['concrete', 'stone', 'brick', 'plaster', 'wood', 'metal', 'tile', 'dirt'].forEach((s, i) => fx.spawn('impact', { pos: [-2.8 + i * 0.8, 1.4 + (i % 2) * 0.5, -6], normal: [0, 0, 1], dir: [0.3, 0, -1], surface: s })); return 0.12; },
  holes: () => { cam([0, 1.5, -3.6], [0, 1.5, -6], 50); ['concrete', 'stone', 'brick', 'plaster', 'wood', 'metal', 'glass', 'tile'].forEach((s, i) => { for (let j = 0; j < 3; j++) fx.spawn('bullet_hole', { pos: [-1.6 + i * 0.45, 1.1 + j * 0.4, -6], normal: [0, 0, 1], surface: s, scale: 1.5 }); }); return 0.1; },
  barrage: () => { cam([2.5, 1.6, -1], [0, 1.3, -6], 55); let t = 0, n = 0; hooks.push(dt => { t += dt; while (t > 0.05) { t -= 0.05; n++; const a = n * 2.4; fx.spawn('impact', { pos: [Math.sin(a) * 1.2, 1.4 + Math.cos(a * 1.3) * 0.6, -6], normal: [0, 0, 1], dir: [0.4, 0, -1], surface: 'stone' }); } }); return 1.5; },
  sparks: () => { cam([0, 1.5, 3], P); fx.spawn('sparks', { pos: P, dir: [0.5, 0.5, 0.3], count: 50 }); return 0.15; },
  blood: () => { const f = fig('smith'); cam([1.5, 1.5, 2.2], P); fx.spawn('blood', { pos: [0, 1.3, 0.1], dir: [1, 0, -0.3], scale: 1.2 }); fx.spawn('blood_mist', { pos: [0, 1.5, 0.1], dir: [1, 0.2, 0] }); return 0.12; },
  hit: () => { fig('smith'); cam([1, 1.6, 2.5], P); fx.spawn('hit_heavy', { pos: [0, 1.4, 0.15], dir: [1, 0.1, 0] }); return 0.07; },
  explosion: () => { cam([0, 2.5, 11], [0, 2, 0], 55); fx.spawn('explosion', { pos: [0, 0.5, 0] }); return [0.15, 0.5, 1.2, 3]; },
  elevator: () => { cam([7, 2.2, 6], [0, 1.5, -2], 60); fx.spawn('explosion', { pos: [0, 0, -5.8], dir: [0, 0, 1], kind: 'elevator' }); return [0.5, 1.4]; },
  crash: () => { setStage('day'); cam([10, 22, 45], [0, 18, 0], 55); fx.spawn('explosion', { pos: [0, 18, 0], kind: 'crash', dir: [0, 0, 1] }); return [0.6, 1.5, 3.5]; },
  // `--args seq=pillar` shows one baked fire element on its own.
  flipbook: () => { const n = Q.get('seq') || 'blast1'; cam([0, 2, 8], [0, 1.8, 0], 50); fx.register('flipbook', (e, K) => { const p = K.fire(0, 0, 0, { seq: n, life: 4, s: 1.4, grav: 0, cool: 0, rot: 0, spin: 0, flip: 1, fout: 0.05, fin: 0 }); if (!p.upright) p.y = 1.8; }); fx.spawn('flipbook', { pos: P }); return [0.4, 1.2, 2.2, 3.4]; },
  airburst: () => { setStage('day'); cam([0, 8, 14], [0, 9, 0], 55); fx.spawn('explosion', { pos: [0, 9, 0], kind: 'air' }); return [0.2, 0.6, 1.3, 3]; },
  fireball: () => { cam([0, 2, 9], [0, 2, 0]); fx.spawn('fireball', { pos: [0, 1, 0] }); return 0.7; },
  bullets: () => { setStage('day'); fig('neo'); scale = 0.06; cam([2.2, 1.5, 2.2], [0, 1.3, 0], 50); for (let i = 0; i < 5; i++) { const b = fire([-8, 1.4, -1 + i * 0.3], [2, 1.1 + (i % 3) * 0.25, -0.5 + i * 0.25], 27, { trail: true }); for (let k = 0; k < 3; k++) b.pos[k] += b.vel[k] / 27 * (9.5 - i * 1.1); } return 0.3; },
  bullets_front: () => { S.bullets(); cam([3.5, 1.5, 0.9], [-2, 1.3, -0.2], 50); return 0.3; },
  bullets_close: () => { S.bullets(); cam([1.2, 1.9, 1.0], [0, 1.2, 0], 55); return 0.3; },
  trail: () => { setStage('day'); scale = 0.06; cam([0, 1.3, 2.6], [0, 1.3, 0], 50);
    [[0.9, 1.7, 0, 0], [0.2, 1.3, -0.3, 0.5], [0.6, 0.85, 0.3, -0.8], [-1.2, 1.5, 0.5, 3]].forEach(([x, y, z, dz], i) => { const b = fire([x - 9, y, z - dz * 9], [x, y, z], 27, { trail: true }); b.pos = [x, y, z]; });
    return 0.3; },
  frozen: () => { setStage('corridor'); fig('neo', [0, 0, -1.5]); scale = 1; cam([2.4, 1.6, -2.6], [0, 1.35, 0.4], 55); const L = [];
    for (let i = 0; i < 9; i++) { const x = ((i * 0.618) % 1 - 0.5) * 1.5, y = 0.95 + ((i * 0.382 + 0.2) % 1) * 0.95; const b = fire([x * 1.6, 1.4, 9], [x, y, 0], 20); b.pos = [x, y, ((i * 0.754) % 1) * 0.9]; L.push(b); }
    step(0.016, false); for (const b of L) b.frozen = true; return 0.8; },
  frozen_front: () => { S.frozen(); cam([0.25, 1.45, -0.9], [0, 1.4, 3], 60); return 0.8; },
  pillar: () => { const m = box(1.2, 4, 1.2, 0, 2, -1, solid('marble', 0x8d918c, { roughness: 0.6 })); cam([4, 2, 5], [0, 1.5, -1]); fx.shatter(m, { surface: 'stone', point: [0.6, 1.5, -1], dir: [-1, 0, 0.2], force: 5 }); return [0.25, 0.8, 3]; },
  chipping: () => { const m = box(1.2, 4, 1.2, 0, 2, -1, solid('marble', 0x8d918c, { roughness: 0.6 })); cam([2, 1.8, 2.5], [0, 1.4, -1]); let t = 0, n = 0; hooks.push(dt => { t += dt; while (t > 0.06) { t -= 0.06; n++; fx.spawn('impact', { pos: [Math.sin(n * 2.4) * 0.4, 1.4 + Math.cos(n * 1.7) * 0.4, -0.4], normal: [0, 0, 1], dir: [0, 0, -1], surface: 'stone', obj: m }); } }); return 1.6; },
  glass: () => { const m = box(2.4, 2.4, 0.02, 0, 1.4, 0, solid('glass', 0x88aaaa, { transparent: true, opacity: 0.3 })); cam([2.5, 1.6, 3.5], [0, 1.2, 0]); fx.shatter(m, { surface: 'glass', point: [0.3, 1.5, 0], dir: [0, 0, 1], force: 3 }); return [0.15, 0.45]; },
  crate: () => { const m = box(1, 1, 1, 0, 0.5, 0, solid('wood_worn', 0x8a6238)); cam([2, 1.5, 3], [0, 0.5, 0]); fx.shatter(m, { surface: 'wood', dir: [1, 0.3, 0], force: 5 }); return 0.3; },
  wall: () => { const m = box(3, 2.6, 0.12, 0, 1.3, 0, solid('paint', 0xb8b0a0)); cam([3, 1.8, 4], [0, 1.2, 0]); fx.shatter(m, { surface: 'plaster', point: [0, 1.2, 0], dir: [0, 0, 1], force: 6 }); return 0.35; },
  shells: () => { cam([0.8, 0.8, 1.5], [0, 0.4, 0]); fx.spawn('brass_rain', { pos: [0, 1.2, 0], count: 80, dur: 0.5 }); return 1.0; },
  code: () => { setStage('dark'); fx.codeRain({ mode: 'screen' }); return 0.5; },
  code_volume: () => { setStage('dark'); cam([0, 1.6, 5], [0, 3, 0], 70); fx.codeRain({ mode: 'volume' }); return 0.5; },
  rain: () => { setStage('night'); cam([0, 1.7, 5], [0, 1.5, -3], 60); fx.emit('rain', { prewarm: true }); return 1; },
  fire: () => { setStage('night'); cam([0, 1.6, 4.5], [0, 1.2, 0]); fx.emit('fire', { pos: [0, 0, 0], scale: 1.3, prewarm: true }); return 3; },
  smoke: () => { setStage('day'); cam([0, 2, 10], [0, 3, 0]); fx.emit('smoke', { pos: [-2, 0, 0], scale: 1.5, prewarm: true }); fx.emit('steam', { pos: [2, 0.2, 0], prewarm: true }); return 3; },
  sprinkler: () => { cam([0, 1.7, 5], [0, 1.8, -1], 60); fx.emit('sprinkler', { pos: [0, 3.5, -1], size: [7, 0, 4], prewarm: true }); return 1.5; },
  fog: () => { setStage('night'); cam([0, 1.7, 6], [0, 0.5, -4], 60); fx.emit('fog', { pos: [0, 0, -2], size: [20, 1.2, 20], prewarm: true, density: 0.8 }); fx.emit('dust_motes', { pos: [0, 2, 0], size: [8, 4, 8], prewarm: true }); return 2; },
  lights: () => { setStage('night'); cam([0, 2, 8], [0, 2, 0], 60); fx.emit('searchlight', { pos: [-4, 6, -4], to: [0, 0, 0], prewarm: true }); fx.emit('alarm_light', { pos: [3, 3, -5.8], prewarm: true }); fx.emit('police_lights', { pos: [3, 1.5, 0], prewarm: true }); fx.emit('laser', { pos: [-5, 1, 2], to: [5, 1.5, -3], prewarm: true }); return 0.6; },
  god_rays: () => { setStage('night'); cam([2, 1.7, 6], [0, 2, -2], 60); fx.emit('god_rays', { pos: [-2, 6, -3], dir: [0.4, -1, 0.2], size: [4, 0.5, 3], length: 7, prewarm: true, count: 5 }); return 1; },
  arcs: () => { setStage('night'); cam([0, 1.6, 4], P); fx.emit('electric_arc', { pos: [-1.5, 1.3, 0], to: [1.5, 1.3, 0], prewarm: true }); fx.emit('sparks', { pos: [0, 2.5, -1], steady: true, prewarm: true }); return 0.8; },
  waterfall: () => { cam([3, 2, 6], [0, 1.5, 0]); fx.emit('waterfall', { pos: [0, 3.5, 0], width: 2, prewarm: true }); return 1.5; },
  wind: () => { setStage('day'); cam([0, 1.7, 6], [0, 1, 0], 60); fx.emit('wind_debris', { prewarm: true, count: 120 }); fx.emit('ash', { prewarm: true }); return 1.5; },
  shockwave: () => { cam([0, 3, 9], [0, 0.5, 0], 60); fx.spawn('shockwave', { pos: [0, 0, 0] }); fx.spawn('ground_crack', { pos: [0, 0, 0] }); return [0.2, 1.5]; },
  rings: () => { cam([0, 1.5, 2], [0, 1.5, -6]); fx.spawn('sound_rings', { pos: [0, 1.5, -3], scale: 1.5 }); fx.spawn('shockwave', { pos: [2, 1.5, -3], scale: 0.4 }); return 0.25; },
  electric: () => { setStage('night'); const f = fig('neo'); cam([1, 1.5, 3.5], [0, 1.1, 0]); fx.spawn('electric', { figure: f, actor: actorFor(f), onActor: true, pos: [0, 0, 0] }); fx.spawn('lightning', { pos: [-4, 2, -2], to: [-0.2, 1.3, 0] }); return 0.15; },
  emp: () => { setStage('dark'); cam([0, 20, 110], [0, 20, 0], 60); fx.spawn('emp', { pos: [0, 20, 0], screen: false }); return [0.9, 1.8]; },
  jack_in: () => { const f = fig('neo'); cam([1.5, 1.5, 3.5], [0, 1.2, 0]); fx.spawn('jack_in', { figure: f, actor: actorFor(f), onActor: true, pos: [0, 0, 0] }); return 0.5; },
  tunnel: () => { fx.spawn('jack_in', {}); return 0.3; },
  tunnel_out: () => { fx.spawn('jack_in', {}); return 0.9; },
  overlay: () => { fig('neo'); cam([0.5, 1.5, 3.5], [0, 1.2, 0]); Object.assign(fx.ctx.screen.hold, { speed: 1, vignette: 0.8, warp: 0.6 }); return 0.2; },
  morph: () => { const f = fig('smith'); cam([0.5, 1.5, 2.6], [0, 1.1, 0]); fx.spawn('agent_morph', { figure: f, actor: actorFor(f), onActor: true, pos: [0, 0, 0] }); return 0.6; },
  glitch: () => { fig('neo'); cam([0.5, 1.5, 3], [0, 1.1, 0]); fx.spawn('glitch', { intensity: 1.5 }); return 0.05; },
  code_burst: () => { const f = fig('neo'); cam([1, 1.5, 3.5], [0, 1.2, 0]); fx.spawn('code_burst', { figure: f, actor: actorFor(f), pos: [0, 1.3, 0] }); return 0.25; },
  light_burst: () => { setStage('corridor'); const f = fig('smith'); f.bones.upperArmL.rotation.z = 0; f.bones.upperArmR.rotation.z = 0; cam([0, 1.5, 5], [0, 1.3, 0], 55); fx.spawn('light_burst', { figure: f, actor: actorFor(f), onActor: true, pos: [0, 0, 0], screen: false }); return [1.0, 1.9]; },
  shatter_body: () => { setStage('corridor'); const f = fig('smith'); cam([1, 1.5, 4.5], [0, 1.2, 0], 55); fx.spawn('shatter_body', { figure: f, actor: actorFor(f), pos: [0, 1.3, 0] }); f.root.visible = false; return [0.1, 0.35]; },
  sonic: () => { setStage('day'); cam([8, 12, 14], [0, 12, 0], 60); fx.spawn('sonic_boom', { pos: [0, 12, 0], dir: [0, 1, 0.2], screen: false }); return 0.3; },
  goo: () => { cam([1, 1.4, 2.5], [0, 0.8, 0]); fx.liquid({ pos: [0, 0.3, 0], w: 2, h: 3, kind: 'goo', shape: 'ellipse' }).ripple([0, 0.3, 0], 2); fx.spawn('goo', { pos: [0, 0.5, 0], scale: 1.5 }); return 0.3; },
  splash: () => { cam([1.5, 1.5, 3], [0, 0.4, 0]); fx.liquid({ pos: [0, 0.1, 0], w: 8, h: 8 }).splash([0, 0.1, 0], 1.2); return 0.3; },
  chrome: () => { cam([0.8, 1.5, 2.2], [0, 1.4, 0]); const c = fx.chrome({ pos: [0, 1.4, 0], w: 1.4, h: 2, cracked: true }); c.heal([0.2, 1.5, 0], 2); c.touch([0.2, 1.5, 0], { dur: 2 }); return [0.4, 1.2]; },
  facade: () => { setStage('day'); const f = fx.facade({ pos: [0, 40, -30], w: 50, h: 80 }); cam([25, 75, 15], [0, 45, -30], 55); f.impact([5, 50, -30], { hole: 0 }); return [0.5, 1.2]; },
  facade_break: () => { setStage('day'); const f = fx.facade({ pos: [0, 40, -30], w: 50, h: 80 }); cam([25, 60, 30], [0, 45, -30], 55); f.impact([5, 50, -30], { explode: true, delay: 0.3 }); return 1.5; },
  rubber: () => { setStage('day'); const r = fx.rubber({ pos: [0, 0.02, 0], w: 24, h: 40 }); root.children[0].visible = false; cam([0, 5, 9], [0, -0.5, 0], 55); r.impact([0, 0, 0], { depth: 3 }); return 0.15; },
  cloth: () => { cam([1, 1.8, 5], [0, 1.5, 0], 55); fx.setWind([1.5, 0, 2.5]); fx.cloth({ kind: 'curtain', pos: [-2, 1.5, 0], w: 1.8, h: 2.6 }); fx.cloth({ kind: 'plastic', pos: [0.2, 1.4, 0], w: 1.8, h: 2.4 }); fx.cloth({ kind: 'flag', pos: [2.4, 2.2, 0], w: 1.4, h: 0.9, wind: [5, 0, 1] }); fx.rope({ a: [-3, 3.2, 1], b: [3, 3.2, 1], slack: 0.08 }); fx.rope({ a: [-3, 3.6, 0.5], b: [3, 3.4, 0.5], kind: 'cable', slack: 0.05 }); return 1.5; },
  code_misc: () => { setStage('dark'); cam([0, 1.6, 5], [0, 1.4, 0], 55); fx.codeRain({ mode: 'plane', pos: [-2.2, 1.5, 0], w: 2, h: 2.5 }); const t = fx.codeRain({ mode: 'texture', width: 256, height: 256, rows: 16 }); const m = box(1.4, 1.4, 1.4, 0.2, 1.2, 0, new THREE.MeshBasicMaterial({ map: t.texture })); m.rotation.y = 0.6; const s = fx.codeRain({ mode: 'surface', geometry: new THREE.TorusKnotGeometry(0.6, 0.22, 96, 16), pos: [2.4, 1.4, 0], cell: 0.08 }); s.object.rotation.y = 0.3; return 0.5; },
  lightning: () => { setStage('night'); cam([0, 2, 8], [0, 25, -60], 70); root.children.slice(1).forEach(c => (c.visible = false)); fx.spawn('lightning', { pos: [0, 0, -80], screen: false }); return 0.1; },
  laser_cut: () => { setStage('night'); cam([1.5, 1.6, 0], [0, 1.3, -5]); fx.emit('laser', { pos: [-2, 2.5, -1], to: [0, 1.3, -6], kind: 'cut', prewarm: true }); fx.emit('tv_glow', { pos: [2, 1, -5], prewarm: true }); fx.emit('embers', { pos: [0, 0.5, -4], prewarm: true }); return 1; },
  decals: () => { cam([0, 4, 3], [0, 0, 0], 55); ['blood', 'blood_dir', 'blood_pool', 'scorch', 'crack', 'spall', 'wet'].forEach((k, i) => fx.decal(k, [(i % 4 - 1.5) * 1.6, 0, Math.floor(i / 4) * 1.6 - 0.8], [0, 1, 0], { size: 1.5 })); return 0.1; },
  mirror: () => { cam([0.5, 1.5, -3.5], [0, 1.5, -6]); fx.spawn('ripple', { pos: [0, 1.5, -6], normal: [0, 0, 1], kind: 'mirror', scale: 1.5 }); return 0.4; },
  drain: () => { cam([0, 3, 3], [0, 0.3, 0]); const l = fx.liquid({ pos: [0, 0.8, 0], w: 4, h: 4, kind: 'sewage', shape: 'disc', foam: 0.4 }); l.drain([0, 0.8, 0], { dur: 2 }); fx.chrome({ geometry: new THREE.SphereGeometry(0.4, 48, 32), pos: [1.8, 1.8, 0], flow: 1 }).ripple([0, 0]); return 1.5; },
  ambient: () => { setStage('night'); cam([0, 1.6, 4], [0, 1.3, 0], 60); fx.emit('bubbles', { pos: [-1.5, 1, 0], prewarm: true }); fx.emit('drip', { pos: [0, 3, 0], interval: 0.2, prewarm: true }); fx.emit('flies', { pos: [1.2, 1.3, 0], prewarm: true }); fx.emit('strobe', { pos: [0, 4, -3], prewarm: true }); fx.emit('snow', { prewarm: true }); return 1.2; },
  release: () => { setStage('corridor'); const f = fig('smith'); cam([1, 1.5, 5], [0, 1.2, 0], 55); fx.spawn('shatter_body', { figure: f, actor: actorFor(f), pos: [0, 1.3, 0] }); fx.spawn('light_burst', { pos: [0, 1.3, 0], scale: 2 }); f.root.visible = false; return 0.2; },
  jack_out: () => { const f = fig('neo'); cam([1.5, 1.5, 3.5], [0, 1.2, 0]); fx.spawn('jack_out', { figure: f, actor: actorFor(f), onActor: true, pos: [0, 0, 0] }); fx.spawn('glitch', { pos: [1.5, 1.2, 0] }); return 0.6; },
  bodies: () => { cam([2, 2, 5], [0, 0.8, 0]); for (let i = 0; i < 6; i++) { const m = box(0.5, 0.5, 0.5, (i % 2) * 0.6 - 0.3, 0.25 + Math.floor(i / 2) * 0.5, 0, solid('metal_painted', 0x557766, {}, { color: '#557766' })); fx.body(m, { vel: [0, 0, 0] }); } fx.blast([0, 0.2, -1], 5, 8); return 0.4; },
  libmats: () => { setStage('day'); const r = fx.rubber({ pos: [0, 0.02, 0], w: 24, h: 40, material: 'asphalt' }); root.children[0].visible = false; fx.cloth({ kind: 'curtain', pos: [-3, 2, -2], w: 2, h: 3, material: 'curtain' }); const m = box(1.5, 1.5, 1.5, 3, 0.8, -2, solid('brick', 0x8a4a38)); fx.shatter(m, { force: 4 }); cam([0, 5, 9], [0, 0, 0], 55); r.impact([0, 0, 0], { depth: 3 }); return 0.2; },
  misc: () => { cam([0, 1.8, 5], [0, 1, 0], 60); fx.spawn('paper_burst', { pos: [-2, 1, 0] }); fx.spawn('feathers', { pos: [0, 1.3, 0] }); fx.spawn('splinters', { pos: [2, 1, 0] }); fx.spawn('land_dust', { pos: [0, 0, 1.5], scale: 1.5 }); return 0.4; },
};

if (real) {
  await R.loadMaterials(['marble', 'glass', 'wood_worn', 'paint', 'metal_painted', 'asphalt', 'curtain']);
  for (const k of (Q.get('stages') || Object.keys(STAGES).join(',')).split(',')) { leave(); await buildStage(k); }
}
function play(name) {
  scale = 1; fx.clear(); setStage(Q.get('stage') || 'hall'); step(1 / 60, false);
  const t = S[name]();
  if (real) {
    // Let the renderer publish this stage's lighting before effects are drawn.
    const keep = fx.group.visible; fx.group.visible = false; R.render({ dt: 0, rdt: 0, time, realTime: time, post: {}, focus: 5, aperture: 0, cut: true }); fx.group.visible = keep;
    fx.ctx.light.scan(R.camera); fx.ctx.reflDirty = true; fx.ctx.light.warm = 0;
  }
  return Array.isArray(t) ? t : [t];
}
function advance(sec, fps = 30) { const n = Math.max(1, Math.round(sec * fps)); for (let i = 0; i < n; i++) step(sec / n, i === n - 1); }
window.bench = { R, fx, S, THREE, play, advance, step, cam, setStage, fig, fire, get bullets() { return bullets; }, set bullets(b) { bullets = b; }, set scale(s) { scale = s; }, ready: true };

if (Q.has('cap')) document.body.classList.add('clean');
else {
  const ui = document.getElementById('ui'); let cur = Q.get('s') || 'explosion';
  for (const k of Object.keys(S)) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => { cur = k; play(k); }; ui.append(b); }
  addEventListener('keydown', e => { if (e.code === 'Space') play(cur); if (e.code === 'KeyT') scale = scale < 1 ? 1 : 0.15; });
  play(cur); let last = performance.now();
  const loop = now => { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); document.getElementById('info').textContent = cur + '  [space] replay [t] slow\n' + JSON.stringify(fx.stats(), null, 1); };
  requestAnimationFrame(loop);
}
