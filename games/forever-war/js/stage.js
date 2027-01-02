// Scenery for rides, relativistic transits and scenes in deep space.
import * as THREE from './gfx/three.js';
import { World } from './world.js';
import { buildScene } from './gfx/scene.js';
import { ENVS } from './gfx/envs.js';
import { loadProps, makeProp, propInfo } from './gfx/props.js';
import { G } from './gfx/materials.js';
import { nextScene, trimTextures } from './gfx/assets.js';
import { rng, clamp, damp, lerp, smooth, fitFov } from './util.js';
import { skyDir } from './gfx/sky.js';

// Course dressing. `craft` is a model or a body.
export const COURSES = {
  sled: { env: 'darkside', body: 'suit', pose: 'prone', ground: { a: { m: 'snow', s: 10, c: 0xb0c8ff, r: 0.12, b: 0.2 }, b: { m: 'snow', s: 14, c: 0x90a8d8, r: 0.2, b: 0.3 }, c: { m: 'rock', s: 10, c: 0x707888 }, d: 'snow' }, side: ['rock2', 'cliff1'], rock: ['rock1', 'rock3'], cam: [4.2, 2.3], rockTint: 0x8090a8 },
  crawler: { env: 'charon', craft: 'crawler', ground: { a: { m: 'gravel', s: 6, k: 2.2 }, b: { m: 'regolith', s: 6 }, c: { m: 'rock', s: 10 }, d: { m: 'dirt', s: 6 } }, side: ['rock2', 'cliff1'], rock: ['rock2', 'rock3'], cam: [13, 5], road: true },
  cab: { env: 'columbia', craft: 'cab', city: true, crags: true, rock: ['car', 'car2', 'truck'], cam: [8, 3] },
  trike: { env: 'london', craft: 'trike', city: true, rock: ['trike', 'car', 'car2'], cam: [6, 2.4], stone: true },
  bike: { env: 'prairie', craft: 'bike', body: 'mandella_c', pose: 'sit', ground: { a: { m: 'grass', s: 5 }, b: { m: 'meadow', s: 6 }, c: 'rock', d: { m: 'dirt', s: 5 } }, side: ['tree', 'hay', 'bush'], rock: ['hay'], cam: [5, 2], road: true, grass: true },
  sea: { env: 'aleph', craft: 'scout', water: true, rock: ['spire'], foe: 'tdrone', cam: [30, 8] },
  air: { env: 'air', craft: 'flyer', clouds: true, rock: ['flyer'], cam: [24, 6], escort: 'airship' },
  heaven: { env: 'heaven', craft: 'flyer', ground: { a: { m: 'meadow', s: 12, c: 0xa0d090 }, b: { m: 'forest', s: 12 }, c: { m: 'moss', s: 20 }, d: 'sand' }, side: ['far', 'tree'], cam: [24, 6], hills: 30 },
  drop: { env: 'descent', craft: 'scout', space: true, rock: ['rock2'], foe: 'tdrone', cam: [30, 8] },
  assault: { env: 'tet', craft: 'frame', ground: { a: { m: 'basalt', s: 12, k: 3 }, b: { m: 'burnt', s: 12, k: 1.6 }, c: { m: 'rock', s: 16 }, d: { m: 'burnt', s: 8, g: 0.5 }, web: 0.7, webC: 0xff5010, webK: 2, glow: 0xff4a10, glowK: 2.5, webFar: 3, bt: 0.6 }, side: ['cliff1'], rock: ['frame', 'tcarrier'], traffic: true, foe: 'tdrone', cam: [28, 7], rockTint: 0x807878, hills: 10 },
  dogfight: { env: 'lmc', craft: 'fighter', space: true, rock: ['rock2'], foe: 'tdrone', cam: [32, 8] },
  deep: { env: 'deep', craft: 'drone', space: true, rock: ['rock2'], foe: 'tdrone', cam: [12, 3] },
};

// Dark hulls need a lift to read against space.
const HULL = { masaryk: 2.8, tcruiser: 2.6 };
const both = l => l.flatMap(([x, y, z, r]) => [[x, y, z, r], [-x, y, z, r]]);
const NOZZLES = {
  cruiser: both([[20, -2, -78, 5.5], [6, 0, -82, 6]]),
  masaryk: both([[8, -9, -112, 5.5], [20, -9, -112, 5.5], [8, 9, -112, 5.5], [20, 9, -112, 5.5]]),
  hope: [0, 1, 2].map(k => [Math.cos(k * 2.094) * 6, Math.sin(k * 2.094) * 6, -74, 5]),
};

function courseWorld(C, def) {
  const half = def.half || 12, len = (def.len || 1200) + 400, W = 160 + half * 4;
  const hills = C.hills || 0;
  const w = new World({ id: 'course-' + def.course, bounds: [-W, -100, W, len], rockTint: C.rockTint, terrain: C.ground ? { amp: hills || 2, freq: hills ? 0.006 : 0.02, fn: (x) => (hills ? 0 : smooth((Math.abs(x) - half * 2) / 80) * 25) } : { none: true },
    ground: C.crags ? { a: { m: 'grass', s: 6, c: 0xb0d080 }, b: { m: 'meadow', s: 8, c: 0xb0d080 }, c: 'concrete', d: { m: 'asphalt', s: 6 }, ext: 700 } : C.city ? { a: { m: 'cobble', s: 4, r: 1.2, k: 1.4 }, b: { m: 'cobble', s: 5, r: 1.2, k: 1.4 }, bt: 2, c: 'concrete', d: { m: 'paving', s: 4 }, ext: 300, bt: 2 } : C.ground && { ...C.ground, ext: 300 },
    water: C.water ? 0 : undefined, sea: { c: 0x30383c, c2: 0x586064, r: 0.1, amp: 0.3, s: 0.02, size: [6000, 8000], z: len / 2 },
    city: C.city ? { m: C.stone ? 'ashlar' : C.crags ? 'rock' : 'concrete', lit: C.stone ? 0.25 : C.crags ? 0.05 : 0.12, litK: 1.6 } : C.clouds ? { lit: 0.15, litK: 1.4 } : undefined, grass: C.grass ? { d: 0.5, h: 0.6 } : undefined });
  const R = w.rand;
  if (C.road) w.path([[0, -100], [0, len]], half * 2.2);
  if (C.crags) {
    // Columbia: formal gardens under mountain-like towers
    w.zone('paint', 0, 0, 0, { box: [-half - 1.5, -300, half + 1.5, len + 300] });
    for (const s of [-1, 1]) {
      w.box('paving', s * (half + 4), 0, len / 2, 5, 0.15, len + 300, { col: false, noshadow: true });
      for (let z = -80; z < len; z += 30) w.prop('streetlamp', s * (half + 2.5), z, { r: -s * 1.57, col: 0 });
      for (let z = -80; z < len; z += 14) { w.prop('tree', s * (half + 10), z + 7, { r: z, s: 0.9, v: (z / 14 + 10) | 0, col: 0 }); w.box('plain', s * (half + 7.5), 0, z, 1.2, 1, 9, { col: false, c: 0x3a5228, rough: 0.95 }); }
      for (let z = -60; z < len; z += 60) { w.box('plain', s * (half + 30), 0, z, 24, 0.5, 40, { col: false, c: 0x3e5a2c, rough: 0.95 }); w.box('plain', s * (half + 30), 0.5, z, 20, 0.15, 36, { col: false, noshadow: true, c: R.pick([0x9a4a50, 0xb09040, 0x6a5a90, 0x5a7a3a]), rough: 0.95 }); w.cyl('slab', s * (half + 30), 0, z, 4, 1, { col: false, seg: 16 }); }
      for (let z = 0; z < len + 300; z += 170) w.crag(s * R.range(150, 220), z + R.range(-30, 30) + (s > 0 ? 80 : 0), R.range(55, 75), R.range(160, 280));
      for (let z = 100; z < len + 500; z += 260) w.crag(s * R.range(380, 520), z, R.range(60, 80), R.range(250, 400), { trees: 1, ts: 1.5, tiers: 6 });
    }
    w.crag(30, len + 350, 80, 420, { ts: 1.5 });
    for (let z = -80; z < len; z += 12) w.box('plain', 0, 0, z, 0.2, 0.02, 5, { col: false, c: 0xc0b080, noshadow: true });
  } else if (C.clouds) {
    // Manhattan standing out of the smog
    w.shape('clouds', '', 0, -230, len / 2, { rad: 7000, cover: 1.2, lit: 0xc8b8a0, shade: 0x706860, k2: 1.2 });
    for (let i = 0; i < 160; i++) {
      const x = R.range(500, 1300), z = R.range(700, 2600), k = 1 - Math.hypot((x - 900) / 450, (z - 1650) / 1100), s = R.range(30, 60);
      w.bldg(x, z, s, s * R.range(0.8, 1.3), 90 + Math.max(0, k) * 240 + R.range(0, 100), { y: -260, abs: true, col: false, fl: 5, c: R.pick([0x8a8478, 0x707478, 0xa09888, 0x606870]) });
    }
  } else if (C.city) {
    for (const s of [-1, 1]) {
      w.zone('paint', 0, 0, 0, { box: s < 0 ? [-half - 8, -200, -half - 1, len + 200] : [half + 1, -200, half + 8, len + 200] });
      for (let z = -80; z < len; z += 30) { const h = C.stone ? R.range(14, 26) : R.range(20, 120); w.bldg(s * (half + 20), z, 24, 26, h, { col: false, c: C.stone ? 0xb0a490 : R.pick([0x8a8478, 0x707478, 0xa09888]), style: C.stone ? 0.1 : undefined, fl: C.stone ? 4 : undefined }); w.prop('streetlamp', s * (half + 2), z, { r: -s * 1.57, col: 0 }); w.light(s * half, 6, z, 0xffc890, 140, 34); }
      if (!C.stone) for (let z = 0; z < len; z += 90) w.bldg(s * R.range(120, 250), z, 40, 40, R.range(150, 400), { col: false });
    }
    for (let z = -80; z < len; z += 12) w.box('plain', 0, 0, z, 0.2, 0.02, 5, { col: false, c: 0xc0b080, noshadow: true });
  } else if (C.side) {
    const n = Math.round(len / (hills ? 6 : 8));
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, x = s * R.range(hills ? 0 : half * 1.6, W), z = R.range(-80, len), m = R.pick(C.side);
      if (hills && Math.abs(x) < half) continue;
      w.prop(m, x, z, { r: R() * 6, s: m === 'cliff1' ? R.range(3, 10) : m.startsWith('rock') ? R.range(1, 4) : R.range(1, hills ? 2.5 : 1.5), col: 0, v: i, y: m.startsWith('rock') || m === 'cliff1' ? -0.5 : 0 });
    }
  }
  return w;
}

function cloudField(len, R) {
  const n = 500, pos = new Float32Array(n * 3), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([R.range(-1500, 1500), R.range(-260, -120), R.range(-500, len + 1500)], i * 3); sz[i] = R.range(150, 400); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tNoise: G.tNoise },
    vertexShader: 'attribute float sz; varying float vS; varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vS = fract(position.x * 0.137); vF = 1.0 - smoothstep(1200.0, 2600.0, -mv.z); gl_PointSize = min(sz * 700.0 / max(-mv.z, 1.0), 900.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D tNoise; varying float vS; varying float vF; void main(){ vec2 u = gl_PointCoord * 2.0 - 1.0; float n = texture2D(tNoise, u * 0.3 + vS).r; float a = smoothstep(1.0, 0.1, length(u) + (n - 0.5) * 0.8); gl_FragColor = vec4(vec3(1.1, 1.1, 1.15) * (0.75 + 0.4 * (0.5 - u.y * 0.5)), a * 0.7 * vF); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

export class Stage {
  constructor(view) { this.v = view; this.R = view.R; this.root = new THREE.Group(); this.R.scene.add(this.root); this.own = []; this.actors = []; }
  clear() {
    for (const a of this.actors) a.dispose(); this.actors = [];
    this.S?.dispose(); this.S = null; this.root.clear(); for (const o of this.own) o.dispose?.(); this.own = [];
    this.mode = null; this.v.extra = null; this.R.fx.warp = 0; this.R.fx.flash = [1, 1, 1, 0]; this.ships = []; this.dust = null;
  }
  async env(id) {
    this.clear(); this.v.unload(); nextScene(); this.v.W = null; this.v.cine = null;
    const e = this.v.env = ENVS[id]; this.v.envId = id; await this.R.setEnv(e); this.v.fx.setEnv(e, null);
    Object.assign(this.R.fx, { nv: e.nv || 0, stasis: 0, frenzy: 0, warp: 0, dof: 0, far: 0, blur: 0, hurt: 0, exp: 1 });
    this.t = 0;
  }

  // ------------------------------------------------------------ ride
  async ride(sim) {
    const def = sim.def, C = this.C = COURSES[def.course];
    await this.env(def.env || C.env);
    const names = [C.craft, ...(C.rock || []), C.foe, C.escort].filter(Boolean);
    await Promise.all([loadProps(names), C.body ? this.v.need([def.body || C.body]) : null]);
    if (!C.space) { const W = courseWorld(C, { ...def, len: sim.len }); this.W = W; this.S = await buildScene(W, this.R); this.root.add(this.S.root); this.v.fx.setEnv(this.v.env, W); }
    else this.W = null;
    trimTextures();
    if (C.clouds) { const c = cloudField(sim.len, rng(3)); c.position.y = -90; this.root.add(c); this.own.push(c.geometry, c.material); }
    if (C.space) { this.dust = Array.from({ length: 160 }, () => [Math.random() * 200 - 100, Math.random() * 120 - 40, Math.random() * 400]); }
    this.craft = new THREE.Group(); this.root.add(this.craft);
    if (C.craft) { const m = makeProp(C.craft); this.craft.add(m); this.engine = C.space ? propInfo(C.craft)?.o.marks.engine : null; } else this.engine = null;
    this.rider = null;
    if (C.body) { this.rider = this.v.figure(def.body || C.body, { camo: 'grey' }); this.craft.add(this.rider.root); }
    if (C.escort) { this.escort = makeProp(C.escort, { s: 5 }); this.root.add(this.escort); } else this.escort = null;
    this.meshes = new Map();
    const gateGeo = new THREE.TorusGeometry(1, 0.04, 8, 48), gateMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.8, 3), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.own.push(gateGeo, gateMat);
    for (const t of sim.things) {
      let m;
      if (t.k === 'gate') { m = new THREE.Mesh(gateGeo, gateMat); m.scale.setScalar(t.r); }
      else if (t.k === 'rock') { const n = C.rock[t.v % C.rock.length], I = propInfo(n); m = makeProp(n, { s: C.city || n === 'hay' ? 1 : t.r / (I.size * 0.8) }); m.rotation.y = C.city || C.traffic ? 0 : t.v;
        if (this.pillar(sim)) m = this.stack(t, n, t.y + t.r * 1.5 - (this.ground(t.x, t.z) - 2)); }
      else { const I = propInfo(C.foe || 'tdrone'); m = makeProp(C.foe || 'tdrone', { s: t.r / (I.size * 0.8) }); m.rotation.y = Math.PI; }
      m.position.set(t.x, this.gy(t, sim), t.z); this.root.add(m); this.meshes.set(t, m);
    }
    this.sim = sim; this.mode = 'ride'; this.cx = 0; this.cy = sim.y; this.v.extra = dt => this.drawRide(dt);
  }

  ground(x, z) { return this.W && !this.C.water && !this.C.city ? this.W.ground(x, z) : 0; }
  // A sea stack from the water up.
  stack(t, n, H) {
    const g = new THREE.Group(), b = propInfo(n).hi.boundingBox, w = (b.max.x - b.min.x + b.max.z - b.min.z) / 4, sy = H / (b.max.y - b.min.y), k = t.r / w;
    const m = makeProp(n); m.scale.set(k, sy, k); m.position.y = -b.min.y * sy; m.rotation.y = t.v; g.add(m);
    return g;
  }
  pillar(sim) { return sim.fly && sim.def.pillars; }
  gy(t, sim) { const g = this.ground(t.x, t.z); if (t.k === 'gate') return sim.fly ? t.y : g + t.r * 0.6; if (t.k === 'rock' && this.pillar(sim)) return g - 2; return sim.fly ? t.y : g; }
  drawRide(dt) {
    const s = this.sim, C = this.C, fx = this.v.fx, cam = this.R.camera; this.t += dt;
    const g = s.fly ? 0 : this.ground(s.x, s.z), y = s.fly ? s.y : g;
    this.craft.position.set(s.x, y, s.z);
    const rollK = s.roll > 0 && s.fly ? (1 - s.roll / 0.5) * Math.PI * 2 : 0;
    this.craft.rotation.set(s.fly ? -s.vy * 0.01 : 0, -s.vx * 0.012, s.vx * (s.fly ? 0.03 : 0.008) + rollK, 'YXZ');
    this.craft.visible = !(s.mercy > 0 && Math.floor(s.mercy * 12) % 2 && this.v.opt.flash > 0);
    if (this.rider) this.rider.update(dt, { x: 0, y: C.pose === 'sit' ? 0.45 : 0, z: C.pose === 'sit' ? -0.15 : 0, yaw: 0, st: C.pose });
    if (this.engine) { const e = new THREE.Vector3(...this.engine).applyMatrix4(this.craft.matrixWorld); fx.glow(e.x, e.y, e.z + 1.5, 2.4 * s.thr, 0xff9040, 1.2, 0.6); }
    if (!s.fly && Math.random() < 0.5) fx.puff(s.x, y + 0.2, s.z - 1, C.pose === 'prone' ? 0xc0d0ff : undefined, 1, 0.6, 0.8, 0.5, 0.3);
    if (this.escort) this.escort.position.set(-160, 20, s.z + 250);
    for (const [t, m] of this.meshes) {
      const dz = t.z - s.z; m.visible = !t.gone && dz > -40 && dz < 700 && !(t.k === 'gate' && t.hit);
      if (!m.visible) continue;
      if (t.k === 'foe') { m.position.set(t.x, this.gy(t, s), t.z); m.rotation.z = Math.sin(this.t * 2 + t.ph) * 0.4; fx.glow(t.x, m.position.y, t.z, t.r * 1.5, 0xff6020, 1.5); }
      if (t.k === 'gate') m.rotation.z += dt;
      if (t.k === 'rock' && C.space) { m.rotation.x += dt * 0.3; }
    }
    if (this.dust) for (const d of this.dust) { const z = s.z + ((((d[2] - s.z) % 400) + 400) % 400) - 20; fx.streak(d[0], d[1], z, 0, 0, 1, 0.08, 2 * s.thr + 1, 0x8090b0, 1); }
    this.cx = damp(this.cx, s.x, 5, dt); this.cy = damp(this.cy, y, 5, dt);
    const [back, up] = C.cam;
    cam.position.set(this.cx * 0.85 + s.x * 0.15, this.cy + up, s.z - back);
    cam.up.set(0, 1, 0); cam.lookAt(s.x, y + up * 0.4, s.z + back * 2);
    const fov = fitFov(62 + (s.thr - 1) * 20 * this.v.opt.motion, cam.aspect, 0.5);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 4, dt); cam.updateProjectionMatrix(); }
    this.applyShake(dt);
    this.v.cam.focus = this.craft.position;
    if (this.S) { this.S.update(dt, cam.position); for (const l of this.S.lights) if (Math.abs(l.p.z - s.z) < 90) this.v.lights.push(l); }
  }
  applyShake(dt) {
    const C = this.v.cam, k = C.trauma * C.trauma * this.v.opt.shake;
    if (k > 0.001) { this.R.camera.rotateX(Math.sin(this.t * 40) * 0.03 * k); this.R.camera.rotateZ(Math.sin(this.t * 33) * 0.04 * k); }
    this.R.camera.updateMatrixWorld();
  }
  handle(ev) {
    const fx = this.v.fx, s = this.sim;
    if (this.mode === 'ride') {
      const y = (s.fly ? ev.y : this.ground(ev.x || 0, ev.z || 0)) + 1;
      if (ev.type === 'rfire') { const a = { x: s.x, y: (s.fly ? s.y : y) + 1, z: s.z + 4 }; fx.tracer(a, { x: ev.to.x, y: (s.fly ? ev.to.y : y), z: ev.to.z }, 0xff4030, 0.1, 0.15); }
      if (ev.type === 'rkill') { fx.explode(ev.x, y, ev.z, 6); this.v.shake(0.2); }
      if (ev.type === 'crash') { fx.sparks(s.x, (s.fly ? s.y : y) + 1, s.z + 1, 0xffa040, 30, 14); this.v.shake(0.7); this.v.hurtK = 1; }
      if (ev.type === 'gate') fx.sparks(s.x, (s.fly ? s.y : y) + 1, s.z + 2, 0x60c0ff, 12, 8);
    } else if (ev.type === 'jump') this.flash = 1;
  }

  // ------------------------------------------------------------ space
  // ships: [{m, at:[x,y,z], r, s, v:[x,y,z]}]
  // cam: {orbit}, {from,to}, or a composed view {turn, dist, ship, mark, fov}. In a composed view the
  // formation is given relative to the camera: +z runs away from it and -x to the right of the screen.
  async space(env, ships = [], cam) {
    await this.env(env);
    await loadProps(ships.map(s => s.m)); trimTextures();
    const V = this.v.env.view, composed = V && ships.length && (!cam || (!cam.orbit && !cam.from));
    this.scam = cam || { orbit: [0, 0, 0, 320, 60, 0.6, 0.03] };
    if (composed) {
      const c = { ...V, turn: -1.0, dist: 1, ...(cam || {}) }, yaw = Math.PI / 2 - c.az * Math.PI / 180;
      const Y = new THREE.Vector3(0, 1, 0), rot = (a, k) => new THREE.Vector3(...a).applyAxisAngle(Y, k).toArray();
      // the lead ship crosses the frame; escorts marked `with` keep station on it
      const tall = this.R.camera.aspect < 1;
      ships = ships.map((s, i) => {
        const own = i === 0 || s.with, k = yaw + (own ? c.turn : 0), at = !own && tall ? [s.at[0] * 0.45, s.at[1] + 90, s.at[2] + 250] : s.at;
        return { ...s, at: rot(at, k), v: s.v && rot(s.v, k), r: (s.r || 0) + k };
      });
      if (c.key) { this.R.lightDir = skyDir(c.key[0], c.key[1]); }
      const lead = ships[0], len = (propInfo(lead.m)?.size || 90) * (lead.s || 1);
      this.scam = { view: c, dist: len * 3.3 * c.dist, fov: c.fov || 42 };
    }
    this.ships = ships.map(s => { const o = makeProp(s.m, { s: s.s || 1, hull: HULL[s.m] }); o.position.set(...s.at); o.rotation.set(s.rx || 0, s.r || 0, s.rz || 0, 'YXZ'); this.root.add(o); return { ...s, o, eng: propInfo(s.m)?.o.marks.engine }; });
    this.mode = 'space'; this.battle = false;
    this.v.extra = dt => this.drawSpace(dt);
  }
  drawShips(dt) {
    const fx = this.v.fx;
    for (const s of this.ships) {
      if (s.v) s.o.position.addScaledVector(new THREE.Vector3(...s.v), dt);
      if (s.spin) s.o.rotation.y += s.spin * dt;
      if (s.eng && s.o.visible) {
        s.o.updateMatrixWorld(); const e = new THREE.Vector3(...s.eng).applyMatrix4(s.o.matrixWorld), k = (s.s || 1) * (['scout', 'fighter', 'frame'].includes(s.m) ? 0.15 : 1);
        const g = (this.mode === 'transit' ? 0.8 : 1) * (s.glow ?? 1), c = s.m.startsWith('t') ? 0xff8030 : 0x70a0ff, fl = 0.95 + Math.sin(this.t * 23 + k) * 0.03 + Math.random() * 0.05;
        if (g <= 0) continue;
        const d = new THREE.Vector3(0, 0, -1).applyQuaternion(s.o.quaternion), L = (this.mode === 'transit' ? 48 : 26) * k * g * fl;
        const N = NOZZLES[s.m];
        if (N) {
          const q = new THREE.Vector3();
          for (const [x, y, z, r] of N) {
            q.set(x, y, z).applyMatrix4(s.o.matrixWorld); const w = r * k * g;
            fx.streak(q.x + d.x * L * 0.8, q.y + d.y * L * 0.8, q.z + d.z * L * 0.8, d.x, d.y, d.z, w * 0.9, L * 0.8, c, 1.1 * g, 1);
            fx.streak(q.x + d.x * L * 0.4, q.y + d.y * L * 0.4, q.z + d.z * L * 0.4, d.x, d.y, d.z, w * 0.4, L * 0.4, 0xd8e8ff, 1.1 * g, 1);
            fx.glow(q.x, q.y, q.z, w * 1.3 * fl, 0xc0d8ff, 2.2 * g);
          }
          fx.glow(e.x, e.y, e.z, (s.m === 'hope' ? 18 : 30) * k * g * fl, c, 1.0 * g, 0.6);
        } else {
          fx.streak(e.x + d.x * L, e.y + d.y * L, e.z + d.z * L, d.x, d.y, d.z, 6 * k * g, L, c, 1.3 * g, 1);
          fx.streak(e.x + d.x * L * 0.5, e.y + d.y * L * 0.5, e.z + d.z * L * 0.5, d.x, d.y, d.z, 2.6 * k * g, L * 0.5, 0xffffff, 1.3 * g, 1);
          fx.glow(e.x, e.y, e.z, 16 * k * g * fl, c, 1.6 * g, 0.7); fx.glow(e.x, e.y, e.z, 6 * k * g * fl, 0xffffff, 2.5 * g);
        }
      }
    }
    if (this.battle && this.ships.length > 1 && Math.random() < dt * 4) {
      const foe = s => s.m.startsWith('t'), a = this.ships[Math.floor(Math.random() * this.ships.length)], others = this.ships.filter(s => foe(s) !== foe(a)), b = others[Math.floor(Math.random() * others.length)];
      if (b) {
        const on = s => s.o.localToWorld(new THREE.Vector3(Math.random() * 30 - 15, Math.random() * 12, Math.random() * 100 - 50));
        const f = on(a), t = on(b), c = foe(a) ? 0xff8030 : 0xff3020, w = 1 + f.distanceTo(t) / 500;
        fx.tracer(f, t, c, 0.3, w * 1.6); fx.tracer(f, t, 0xffffff, 0.18, w * 0.4);
        if (Math.random() < 0.35) fx.explode(t.x, t.y, t.z, 14 + Math.random() * 10);
      }
    }
  }
  drawSpace(dt) {
    this.t += dt; this.drawShips(dt);
    const cam = this.R.camera, c = this.scam;
    if (c.view) {
      const V = c.view, fov = fitFov(c.fov, cam.aspect, 0.6), ty = Math.tan(fov * Math.PI / 360), tx = ty * cam.aspect, tall = cam.aspect < 1;
      const T2 = tall && V.tall, [mx, my] = (T2 ? T2.mark : V.mark) || [0, 0], [sx, sy] = (T2 ? T2.ship : V.ship) || [0, 0], sway = Math.sin(this.t * 0.06) * 0.07 * this.v.opt.motion;
      // look so that the landmark sits at its place on screen
      const look = skyDir(V.az, V.el), yaw = Math.atan2(look.x, look.z) + Math.atan(mx * (tall && !T2 ? 0.6 : 1) * tx) + sway, pitch = Math.asin(look.y) - Math.atan((tall && !T2 && V.mark ? 0.62 : my) * ty);
      const f = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)), u = new THREE.Vector3().crossVectors(r, f);
      const dist = c.dist * (tall ? 1.25 * (T2?.dist || 1) : 1) * (1 - 0.08 * smooth(this.t / 20) * this.v.opt.motion);
      cam.position.copy(this.ships[0].o.position).addScaledVector(f, -dist).addScaledVector(r, -(tall && !T2 ? 0 : sx) * tx * dist).addScaledVector(u, -(tall && !T2 ? 0.15 : sy) * ty * dist);
      cam.up.set(0, 1, 0); cam.lookAt(f.add(cam.position));
    } else if (c.orbit) { const [x, y, z, r, h, a0, sp] = c.orbit, a = a0 + this.t * sp; cam.position.set(x + Math.sin(a) * r, y + h, z + Math.cos(a) * r); cam.up.set(0, 1, 0); cam.lookAt(x, y, z); }
    else { const u = smooth(this.t / (c.dur || 10)), f2 = c.from2 || c.from; cam.position.set(lerp(c.from[0], f2[0], u), lerp(c.from[1], f2[1], u), lerp(c.from[2], f2[2], u)); cam.up.set(0, 1, 0); cam.lookAt(...c.to); }
    const fov = fitFov(c.fov || 45, cam.aspect, 0.6); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.applyShake(dt); this.v.cam.focus = this.ships[0]?.o.position || cam.position;
  }

  // ------------------------------------------------------------ transit
  async transit(sim) {
    await this.space(sim.def.env || 'deep', [{ m: sim.def.ship || 'cruiser', at: [0, 0, 0] }], { from: [0, 0, -230], to: [0, 0, 0] });
    this.sim = sim; this.mode = 'transit'; this.flash = 0; this.camY = undefined;
    const R = rng(8); this.stars = Array.from({ length: Math.round(500 * Math.max(0.4, this.R.q.fx)) }, () => { const a = R() * 6.283, r = R.range(120, 900); return [Math.cos(a) * r, Math.sin(a) * r, R() * 3000, R()]; });
    const geo = new THREE.TorusGeometry(1, 0.012, 6, 64);
    this.lane = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.root.add(m); this.own.push(m.material); return m; });
    this.own.push(geo); this.laneT = 0;
    this.travel = 0; this.v.extra = dt => this.drawTransit(dt);
  }
  drawTransit(dt) {
    this.t += dt; const s = this.sim, fx = this.v.fx, cam = this.R.camera, b = s.beta;
    this.travel += dt * (200 + b * 3000);
    const K = 110, ship = this.ships[0].o; ship.position.y = s.c * K; ship.rotation.x = -s.v * 0.2; ship.rotation.z = Math.sin(this.t * 0.7) * 0.08;
    this.drawShips(dt);
    for (const [x, y, z, k] of this.stars) {
      const zz = 2500 - ((z + this.travel) % 3000);
      // aberration crowds the stars ahead and shifts them blue
      const sq = 1 - b * 0.5 * clamp(zz / 2500, 0, 1);
      const warm = clamp(1 - (zz - 200) / 1400, 0, 1); fx.streak(x * sq, y * sq, zz, 0, 0, 1, 0.6 + k * 0.8, 4 + b * (30 + k * 60), warm > 0.66 ? 0xffb090 : warm > 0.33 ? 0xd0d8f0 : 0x90b4ff, (0.6 + k * 1.5) * clamp((2500 - zz) / 600, 0, 1) * clamp((zz + 500) / 400, 0, 1), 0.25);
    }
    // the safe corridor ahead, one ring for each half second to come
    const gap = 0.5, first = Math.ceil(s.t / gap);
    this.lane.forEach((m, i) => {
      const at = (first + i) * gap, ahead = at - s.t;
      m.position.set(0, s.bandAt(at) * K, ahead * 420); m.scale.setScalar(62);
      m.material.color.set(s.inside ? 0x70e090 : 0xffa040).multiplyScalar(1.6); m.material.opacity = Math.min(1, ahead * 3) * (1 - ahead / (gap * 10)) * 0.8;
    });
    this.camY = damp(this.camY ?? s.c * K, s.c * K, 2.5, dt);
    const side = cam.aspect < 1 ? 0 : 1;
    cam.position.set(Math.sin(this.t * 0.2) * 40 + 120 * side, 50 + this.camY, -230 - (1 - side) * 160); cam.up.set(0, 1, 0); cam.lookAt(-30 * side, this.camY + 10, 100);
    const fov = fitFov(55 + b * 15 * this.v.opt.motion, cam.aspect, 0.4); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.flash = Math.max(0, this.flash - dt * 1.5);
    this.R.fx.warp = (b * 0.22 + this.flash) * this.v.opt.motion;
    this.R.fx.flash = [0.8, 0.9, 1, this.flash * 0.6 * this.v.opt.flash];
    this.v.cam.focus = ship.position;
  }
}
