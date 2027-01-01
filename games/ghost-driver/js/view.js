// Draws a Game: owns the renderer, the world, every vehicle and the camera.
import { THREE, Kit } from './kit.js';
import { makeShared, surface, MAXL } from './shade.js';
import { Post } from './post.js';
import { World } from './world.js';
import { Sprites, Particles, Trails } from './fx.js';
import * as M from './models.js';
import { LOOKS, OTHER, mixLook } from './scenery.js';
import { T, F } from './tuning.js';
import { CIV, blendAt, slopeY, slopeX, curvature } from './road.js';
import { rng, FLAG } from './rules.js';

export const QUALITY = {
  min: { scale: 0.5, maxPx: 3e5, msaa: 0, edges: false, bloom: 0, taps: 1, lights: 2, hatch: false, detail: 0, props: 0.35, view: 480, fogK: 1.5, parts: 150 },
  low: { scale: 0.75, maxPx: 6e5, msaa: 0, edges: false, bloom: 3, taps: 1, lights: 4, hatch: false, detail: 0, props: 0.55, view: 640, fogK: 1.25, parts: 300 },
  medium: { scale: 1, maxPx: 1.3e6, msaa: 0, edges: true, bloom: 4, taps: 5, lights: 6, hatch: true, detail: 1, props: 0.8, view: 800, fogK: 1.1, parts: 600 },
  high: { scale: 1, maxPx: 2.4e6, msaa: 4, edges: true, bloom: 5, taps: 8, lights: 8, hatch: true, detail: 1, props: 1, view: 960, fogK: 1, parts: 1000 },
  ultra: { scale: 1, maxPx: 5e6, msaa: 4, edges: true, bloom: 6, taps: 12, lights: 8, hatch: true, detail: 1, props: 1.3, view: 1280, fogK: 0.9, parts: 1400 },
};

// The hero is always red. Other ghosts and unlockable finishes vary the glow.
export const FINISHES = [
  { name: 'Rosso', paint: [0.62, 0.008, 0.006], glow: [1, 0.06, 0.05], need: 0 },
  { name: 'Ember', paint: [0.7, 0.07, 0.005], glow: [1, 0.3, 0.05], need: 20 },
  { name: 'Blood Moon', paint: [0.3, 0.004, 0.02], glow: [1, 0.02, 0.2], need: 60 },
  { name: 'Phantom', paint: [0.5, 0.02, 0.03], glow: [0.75, 0.85, 1], need: 150 },
  { name: 'Black Sun', paint: [0.03, 0.03, 0.035], glow: [1, 0.08, 0.06], need: 300 },
];
const RIVALS = [[0.1, 0.5, 1], [0.6, 0.25, 1], [0.1, 0.9, 0.7], [1, 0.6, 0.1], [1, 0.25, 0.7], [0.7, 1, 0.3]];
export const rivalColor = i => RIVALS[((i % 6) + 6) % 6];
const CIV_TINT = [[0.16, 0.2, 0.26], [0.3, 0.32, 0.35], [0.08, 0.12, 0.2], [0.22, 0.2, 0.17], [0.1, 0.17, 0.17], [0.4, 0.4, 0.42]];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1), _one = new THREE.Vector3(1, 1, 1), _g = [0, 0], _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();

class Pool {
  constructor(scene, geo, mat, max) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.max = max; this.n = 0;
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iTint', this.tint);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
  }
  add(m, c, f = 0) { if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, m); this.tint.setXYZW(this.n, c[0], c[1], c[2], f); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.tint.needsUpdate = true; } this.n = 0; }
}

export class View {
  constructor(canvas, qname, { preserve = false } = {}) {
    const q = this.q = typeof qname === 'string' ? QUALITY[qname] : qname;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    if (!r.capabilities.isWebGL2) throw new Error('WebGL 2 is required');
    r.autoClear = true;
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(T.fovDeg, 16 / 9, 0.3, 5000);
    this.S = makeShared();
    this.post = new Post(r, q);
    this.world = new World(this.scene, this.S, q);
    this.settings = { shake: 1, flash: 1, motion: 1, finish: 0, camMode: 0 };
    this.rand = rng(99);
    this.glow = new Sprites(this.scene, 1400 + q.parts, { shared: this.S });
    this.smoke = new Sprites(this.scene, 500, { additive: false, shared: this.S });
    this.parts = new Particles(q.parts, this.rand);
    this.trails = new Trails(this.scene, q.detail ? 20 : 8, q.detail ? 36 : 20);
    this.dyn = 1;

    const nl = q.lights;
    const carMat = (extra = {}) => { const m = surface(this.S, { nl, hatch: false, defines: { PAINT: 1, ...extra } }); m.uniforms.uRim.value.set(0.05, 0.08, 0.14); return m; };
    this.carMat = carMat;
    // hero
    this.heroG = M.heroGeo(q.detail); this.heroLow = q.detail ? M.heroGeo(0) : this.heroG;
    this.wheelF = M.wheelGeo(0.32, 0.25, 'star', q.detail ? 20 : 10); this.wheelR = M.wheelGeo(0.345, 0.32, 'star', q.detail ? 20 : 10);
    this.hero = this.makeCar(this.heroG, true);
    this.echoes = []; // afterimages
    this.ghostMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color(1, 0.1, 0.1) }, uA: { value: 0.5 }, uTime: this.S.uTime },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA, uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2); float sc=.65+.35*sin(vP.y*70.+uTime*30.); gl_FragColor=vec4(uC*(f*1.8+.06)*sc*uA,1.); }` });
    for (let i = 0; i < (q.detail ? 6 : 3); i++) this.echoes.push(this.makeEcho());
    this.mateCars = [];

    const inst = carMat({ INST: 1 });
    this.civ = CIV.map((c, i) => new Pool(this.scene, M.civGeo(i), inst, 40));
    this.copPools = {}; for (const k of ['cruiser', 'interceptor', 'heavy']) this.copPools[k] = new Pool(this.scene, M.copGeo(k), inst, k === 'heavy' ? 4 : 16);
    this.barrier = new Pool(this.scene, M.barrierGeo(), inst, 40);
    this.spikes = new Pool(this.scene, M.spikesGeo(), inst, 12);
    const one = (geo) => { const m = new THREE.Mesh(geo, carMat()); m.visible = false; this.scene.add(m); return m; };
    this.enf = one(M.copGeo('enforcer')); this.enf.material = this.carMat({ GHOSTABLE: 1 });
    this.fence = one(M.fenceGeo(30)); this.fence.material.side = THREE.DoubleSide;
    this.heli = new THREE.Group(); this.heliBody = new THREE.Mesh(M.heliGeo(), carMat()); this.rotor = new THREE.Mesh(M.rotorGeo(), this.heliBody.material);
    this.rotor.position.set(0, 1.6, 0.2); this.heli.add(this.heliBody, this.rotor); this.heli.visible = false; this.scene.add(this.heli);
    // searchlight cone
    const cg = new THREE.CylinderGeometry(0.3, 4, 1, 20, 1, true); cg.translate(0, -0.5, 0);
    this.cone = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 1 } },
      vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT=-position.y; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uA; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),1.5); gl_FragColor=vec4(vec3(.7,.8,1.)*e*e*(.5-.4*vT)*.16*uA,1.); }` }));
    this.cone.frustumCulled = false; this.cone.visible = false; this.cone.renderOrder = 18; this.scene.add(this.cone);
    // relic crystal
    const k = new Kit(); k.mat([1, 0.75, 0.3], 0, 4); k.cyl(0, 0, 0, 0.7, 0, 1.1, 4, false, false); k.cyl(0, -1.1, 0, 0, 0.7, 1.1, 4, false, false);
    this.relicG = k.geometry();
    this.relicPool = new Pool(this.scene, this.relicG, surface(this.S, { nl: 1, hatch: false, defines: { INST: 1 } }), 6);

    this.look = {}; this.look2 = {};
    this.reset();
  }

  makeCar(geo, hero) {
    const mat = this.carMat({ GHOSTABLE: 1 });
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); g.rotation.order = 'YXZ';
    const shell = new THREE.Mesh(geo, mat); body.add(shell);
    const wheels = M.HERO.wheels.map(([x, y, z], i) => {
      const piv = new THREE.Group(); piv.position.set(x, y, z);
      const w = new THREE.Mesh(i < 2 ? this.wheelF : this.wheelR, mat); if (x < 0) w.rotation.y = Math.PI;
      const spin = new THREE.Group(); spin.add(w); piv.add(spin); g.add(piv); return { piv, spin };
    });
    this.scene.add(g);
    return { g, body, mat, wheels, shell };
  }
  makeEcho() {
    const m = new THREE.Mesh(this.heroLow, this.ghostMat.clone()); m.material.uniforms.uTime = this.S.uTime;
    m.visible = false; m.rotation.order = 'YXZ'; m.renderOrder = 17; this.scene.add(m); return m;
  }

  reset() {
    this.time = 0; this.trauma = 0; this.kick = 0; this.flashA = 0; this.flashC = [1, 1, 1]; this.hurtA = 0; this.warp = 0;
    this.camS = { init: false, x: 0, y: 0, fov: T.fovDeg, dist: T.camDistM, roll: 0, surge: 0, look: 0 };
    this.car = { yaw: 0, roll: 0, pitch: 0, spin: 0, ghost: 0, lastV: 0, hist: [] };
    this.other = 0; this.fade = 0; this.bolt = 0; this.boltT = 5; this.rings = []; this.booms = [];
    this.parts.clear(); this.trails.clear(); this.streaks = [];
    this.override = null; this.lights = []; this.vhs = 0; this.hideTele = false; this.hideHero = false;
    this.siren = 0;
  }
  resize(w, h) {
    const q = this.q; let sc = q.scale * this.dyn;
    if (w * h * sc * sc > q.maxPx) sc = Math.sqrt(q.maxPx / (w * h));
    const W = Math.max(2, Math.round(w * sc)), H = Math.max(2, Math.round(h * sc));
    this.r.setSize(W, H, false); this.post.setSize(W, H); this.S.uRes.value.set(W, H);
    this.aspect = w / h;
  }
  get glowCol() { return FINISHES[this.settings.finish]?.glow || FINISHES[0].glow; }

  W(s, x, y, out = _v) { return this.world.toWorld(s, x, y, out); }
  place(o, s, x, y, yaw = 0, pitch = 0, roll = 0) {
    this.W(s, x, y, o.position);
    o.rotation.set(Math.atan(slopeY(s)) + pitch, this.world.yaw(s) + yaw, roll, 'YXZ');
  }
  matrix(s, x, y, yaw = 0, pitch = 0, roll = 0, sc = 1) {
    this.W(s, x, y, _u); _e.set(Math.atan(slopeY(s)) + pitch, this.world.yaw(s) + yaw, roll, 'YXZ'); _q.setFromEuler(_e);
    return _m.compose(_u, _q, sc === 1 ? _one : _s.set(sc, sc, sc));
  }
  sprite(s, x, y, size, c, a, kind = 0, k = 1) { const v = this.W(s, x, y); this.glow.add(v.x, v.y, v.z, size, c[0] * k, c[1] * k, c[2] * k, a, kind); }
  grad(s) { const sl = slopeX(s), k = slopeY(s) / (1 + sl * sl); _g[0] = k * sl; _g[1] = -k; return _g; }
  ground(s, x, size, len, c, a, kind = 4, seed = 0, y = 0.06, rot = 0) { const v = this.W(s, x, y), gr = this.grad(s); this.glow.add(v.x, v.y, v.z, size, c[0], c[1], c[2], a, kind, this.world.yaw(s) + rot, seed, len, gr[0], gr[1]); }
  shadow(s, x, hw, hl, a = 0.75, yaw = 0) { const v = this.W(s, x, 0.04), gr = this.grad(s); this.smoke.add(v.x, v.y, v.z, hw * 1.35, 0, 0, 0, a, 9, this.world.yaw(s) + yaw, 0, hl * 1.2, gr[0], gr[1]); }
  // how squarely the camera faces a lamp pointing along dir (+1 forward, -1 back)
  facing(s, x, y, dir) { const v = this.W(s, x, y), cp = this.cam.position, sl = slopeX(s), inv = 1 / Math.sqrt(1 + sl * sl); const dx = cp.x - v.x, dz = cp.z - v.z, l = Math.hypot(dx, dz) || 1; return dir * (dx * sl * inv - dz * inv) / l; }
  light(s, x, y, r, c, k, pri = 1) { this.lights.push({ s, x, y, r, c, k, pri }); }

  // ------------------------------------------------------------ events
  shake(a) { if (F.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(c, a) { this.flashC = c; this.flashA = Math.max(this.flashA, Math.min(a, 0.35) * this.settings.flash); }
  ring(s, x, c, size = 12, life = 0.5, follow = true) { this.rings.push({ s, x, c, size, life, t: 0, follow }); }
  boom(s, x, y, vs, big = 1) {
    const n = this.q.parts / 1000 + 0.3, P = this.parts;
    P.burst(Math.round(26 * n * big), s, x, y, { speed: 16 * big, vs, up: 9, life: 0.8, size: 0.07, r: 4, g: 1.6, b: 0.5, grav: 14, stretch: 0.03, drag: 1, carry: vs * 0.6 });
    P.burst(Math.round(8 * n * big), s, x, y, { speed: 5 * big, vs, up: 4, life: 0.55, size: 0.9 * Math.min(big, 1.6), grow: 2.2, r: 2.2, g: 0.6, b: 0.15, kind: 1, drag: 2, carry: vs, a: 0.55 });
    P.burst(Math.round(8 * n * big), s, x, y + 0.5, { speed: 4, vs, up: 5, life: 1.6, size: 1.5 * big, grow: 3.5, r: 0.02, g: 0.02, b: 0.025, kind: 1, smoke: true, drag: 1.5, carry: vs * 0.7, a: 0.7 });
    this.booms.push({ s, x, y, vs, t: 0, big });
  }
  handle(g, events) {
    const p = g.p, G = this.glowCol, P = this.parts, n = this.q.parts / 1000 + 0.3;
    for (const e of events) switch (e.type) {
      case 'surge': this.kick = 1; this.shake(0.25); this.ring(p.s, p.x, G, 10, 0.45); this.flash(G, 0.08);
        P.burst(Math.round(30 * n), p.s - 2, p.x, 0.5, { speed: 8, vs: p.v * 0.8, up: 3, life: 0.5, size: 0.08, r: G[0] * 4, g: G[1] * 4, b: G[2] * 4, stretch: 0.04, drag: 2, carry: p.v * 0.7 }); break;
      case 'vanish': this.warp = 1; this.ring(p.s, p.x, G, e.perfect ? 16 : 9, 0.5); this.flash(e.perfect ? [1, 0.9, 0.9] : G, e.perfect ? 0.22 : 0.07);
        P.burst(Math.round(40 * n), p.s, p.x, 0.7, { speed: 6, vs: p.v, up: 3, spread: 3, life: 0.7, size: 0.12, r: G[0] * 3, g: G[1] * 3 + 0.3, b: G[2] * 3 + 0.3, drag: 3, carry: p.v * 0.9, stretch: 0.03 }); break;
      case 'appear': this.ring(p.s, p.x, G, 6, 0.3); break;
      case 'hurt': this.shake(0.75); this.hurtA = 1; this.flash([1, 0.1, 0.05], 0.18);
        P.burst(Math.round(40 * n), p.s + 1.5, p.x, 0.6, { speed: 12, vs: p.v, up: 6, life: 0.7, size: 0.07, r: 4, g: 2, b: 0.8, grav: 16, stretch: 0.03 }); break;
      case 'scrape': case 'clip': case 'bump': this.shake(0.15);
        P.burst(Math.round(10 * n), e.s ?? p.s, e.side ? p.x + e.side : (p.x + e.x) / 2, 0.5, { speed: 5, vs: p.v, up: 3, life: 0.4, size: 0.05, r: 4, g: 2.2, b: 0.8, grav: 14, stretch: 0.03 }); break;
      case 'smash': this.shake(e.big ? 0.45 : 0.25); this.kick = Math.max(this.kick, 0.4);
        P.burst(Math.round(24 * n), e.s, e.x, 0.8, { speed: 12, vs: p.v, up: 7, life: 0.6, size: 0.07, r: 4, g: 1.5, b: 0.6, grav: 14, stretch: 0.03 }); break;
      case 'takedown': { const c = e.c, near = Math.abs(c.s - p.s) < 40; this.boom(c.s, c.x, 0.8, c.v, c.kind === 'heavy' ? 1.6 : 1);
        if (near) { this.shake(e.how === 'surge' ? 0.5 : 0.25); if (e.how === 'surge') { this.ring(c.s, c.x, G, 12, 0.4, false); this.flash([1, 0.5, 0.3], 0.1); } } break; }
      case 'dent': this.shake(0.35); P.burst(30, e.c.s - 2, e.c.x, 1, { speed: 12, vs: p.v, up: 6, life: 0.6, size: 0.08, r: 4, g: 2, b: 1, grav: 14, stretch: 0.03 }); break;
      case 'breakthrough': this.boom(e.s, e.x, 0.8, p.v * 0.8, 1.3); this.shake(0.6); this.flash([1, 0.6, 0.4], 0.15); break;
      case 'wisp': P.burst(3, e.s, e.x, 1, { speed: 3, vs: p.v, up: 2, life: 0.35, size: 0.12, r: 1.5, g: 2.5, b: 4, kind: 0 }); break;
      case 'style': if (e.kind === 'close' || e.kind === 'near') P.burst(e.kind === 'close' ? 14 : 6, p.s, p.x + e.side * 1.1, 0.6, { speed: 2, vs: p.v * 0.9, up: 1, spread: 2, life: 0.35, size: 0.05, r: 2, g: 2.6, b: 4, stretch: 0.06 });
        if (e.kind === 'phase') P.burst(Math.round(16 * n), e.s, e.x, 0.8, { speed: 5, vs: p.v * 0.8, up: 3, spread: 2, life: 0.5, size: 0.1, r: G[0] * 3, g: G[1] * 3, b: G[2] * 3, stretch: 0.03 }); break;
      case 'feint': this.kick = 1; this.ring(p.s, p.x, G, 18, 0.6); this.flash(G, 0.15); this.shake(0.4); break;
      case 'possess': case 'shockwave': this.ring(p.s, p.x, G, 40, 0.8); this.flash(G, 0.3); this.shake(0.5); this.kick = 1; break;
      case 'rift': case 'riftExit': this.flash(e.type === 'rift' ? [1, 0.2, 0.2] : [0.8, 0.9, 1], 0.6); this.warp = 1.5; this.kick = 1; this.ring(p.s, p.x, G, 25, 0.7); break;
      case 'snare': this.booms.push({ s: e.z.s, x: e.z.x, y: 0.5, vs: p.v * 0.9, t: 0, big: 0.7, blue: true });
        P.burst(Math.round(20 * n), e.z.s, e.z.x, 0.3, { speed: 9, vs: p.v, up: 8, life: 0.5, size: 0.08, r: 1, g: 2, b: 5, grav: 12, stretch: 0.04 }); break;
      case 'busted': this.shake(1); this.flash([1, 0, 0], 0.35); this.boom(p.s, p.x, 0.8, p.v, 1.2); break;
      case 'escape': this.flash([1, 0.9, 0.9], 0.7); this.ring(p.s, p.x, G, 40, 1.2); this.warp = 1.5; if (!e.ghosted) this.boom(p.s + 3, p.x, 1, p.v, 1.5); break;
      case 'relic': if (e.mine) { this.ring(p.s, p.x, [1, 0.7, 0.2], 10, 0.5); P.burst(30, p.s, p.x, 1, { speed: 8, vs: p.v, up: 5, life: 0.6, size: 0.12, r: 4, g: 2.6, b: 0.8, stretch: 0.03 }); } break;
      case 'enfKill': if (g.enforcer) { this.boom(g.enforcer.s, g.enforcer.x, 1.5, p.v, 2.5); this.shake(0.7); this.flash([1, 0.7, 0.4], 0.3); } break;
      case 'respawn': case 'joined': case 'heat': this.ring(p.s, p.x, G, 10, 0.6); if (e.type !== 'respawn') { this.camS.init = false; this.trails.clear(); this.parts.clear(); } break;
    }
  }

  // ------------------------------------------------------------ frame
  frame(g, dt, aspect = this.aspect) {
    const p = g.p, st = this.settings, G = this.glowCol;
    this.time += dt; const t = this.time;
    this.S.uTime.value = t;
    this.lights.length = 0;

    // palette
    let b = blendAt(p.s, 500);
    // hold the finale's sky through the escape
    if (g.mode === 'solo' && !g.endless && g.chapter % 5 === 4 && b.a === 4) b = { a: 4, b: 4, t: 0 };
    mixLook(LOOKS[b.a], LOOKS[b.b], b.t, this.look);
    this.other += ((p.riftT > 0 ? 1 : 0) - this.other) * damp(p.riftT > 0 ? 8 : 4, dt);
    if (dt === 0 && !this.camS.init) this.other = p.riftT > 0 ? 1 : 0;
    const L = this.other > 0.01 ? mixLook(this.look, OTHER, this.other, this.look2) : this.look;
    this.world.setLook(L, this.other);
    // lightning over the last stretch
    if ((b.a === 4 || b.a === 2) && st.flash > 0) {
      this.boltT -= dt;
      if (this.boltT <= 0) { this.boltT = 5 + this.rand() * 8; this.bolt = 1; this.world.skyU.uBoltDir.value.set(this.rand() - 0.7, 0.3, -1).normalize(); this.onThunder?.(); }
    }
    this.bolt = Math.max(0, this.bolt - dt * 2.5);
    const fl = this.bolt * (0.6 + 0.4 * Math.sin(this.bolt * 20)) * st.flash;
    this.world.skyU.uBolt.value = fl * 0.5;
    this.S.uSkyCol.value.multiplyScalar(1 + fl * 1.5);

    this.world.rebase(p.s);
    this.updateCamera(g, dt, aspect);
    this.world.update(this.camRoadS ?? p.s, this.cam, this.loading ? 99 : 1);

    this.glow.begin(); this.smoke.begin();
    this.drawHero(g, dt);
    this.drawTraffic(g, dt);
    this.drawCops(g, dt);
    this.drawHazards(g, dt);
    this.drawMates(g, dt);
    this.drawFx(g, dt);

    // pick the lights that matter
    const cs = p.s;
    this.lights.sort((a, b) => (Math.abs(a.s - cs) / a.pri) - (Math.abs(b.s - cs) / b.pri));
    for (let i = 0; i < MAXL; i++) {
      const l = this.lights[i];
      if (l && i < this.q.lights) { const v = this.W(l.s, l.x, l.y); this.S.uLP.value[i].set(v.x, v.y, v.z, l.r); this.S.uLC.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k); }
      else { this.S.uLP.value[i].set(0, -999, 0, 0.001); this.S.uLC.value[i].set(0, 0, 0); }
    }
    this.glow.end(); this.smoke.end();
    this.trails.draw(dt, this.world, this.cam.position, _t1, _t2);

    // grade
    const U = this.post.u, mo = st.motion;
    this.kick = Math.max(0, this.kick - dt * 2.2); this.flashA = Math.max(0, this.flashA - dt * 1.6); this.hurtA = Math.max(0, this.hurtA - dt * 1.8); this.warp = Math.max(0, this.warp - dt * 2);
    const sg = this.camS.surge;
    U.uTime.value = t;
    U.uBlur.value = F.speedBlur ? (sg * 0.75 + this.kick * 0.4 + clamp((p.v - 60) / 60, 0, 1) * 0.15) * mo * (this.override?.still ? 0 : 1) : 0;
    U.uCA.value = (sg * 0.006 + this.kick * 0.01 + this.hurtA * 0.012 + this.car.ghost * 0.006) * mo;
    U.uStreak.value = (sg * 0.45 + this.kick * 0.4) * mo * (this.override ? 0.25 : 1);
    U.uStreakCol.value.set(G[0] * 0.8 + 0.3, G[1] * 0.8 + 0.3, G[2] * 0.8 + 0.35);
    U.uFlash.value.set(this.flashC[0], this.flashC[1], this.flashC[2], this.flashA);
    U.uHurt.value = this.hurtA * 0.7 * st.flash + (p.alive && p.hp < 30 && g.phase === 'run' ? (0.18 + 0.1 * Math.sin(t * 6)) * st.flash : 0);
    U.uWarp.value = (this.warp + this.other * 0.5) * mo;
    const poss = p.possessT > 0 ? 1 : 0;
    U.uEdge.value.set(G[0], G[1], G[2], (sg * 0.06 + poss * 0.14 + this.car.ghost * 0.08) * st.flash);
    const ph = (t * 2) % 1, sAmt = this.siren * st.flash * 0.22;
    U.uSiren.value.set(sAmt * (ph < 0.5 ? 1 : 0.1), sAmt * (ph < 0.5 ? 0.1 : 1));
    U.uShadow.value.set(...L.grade); U.uHigh.value.set(...L.high);
    U.uFade.value = this.fade;
    U.uSat.value = 1.08 - this.car.ghost * 0.25 + (g.phase === 'busted' ? -0.5 : 0);
    U.uVhs.value = this.vhs || (g.phase === 'escape' && !this.override ? Math.min(0.8, g.phaseT) * (0.3 + 0.7 * mo) : 0);
    U.uBloom.value = 0.22; U.uExposure.value = this.exposure ?? 1.2;
    // keep the vanishing point as the blur centre
    const vp = this.W(p.s + 80, p.x, 1).project(this.cam);
    if (vp.z < 1 && !this.override) U.uCenter.value.set(clamp(vp.x * 0.5 + 0.5, 0.2, 0.8), clamp(vp.y * 0.5 + 0.5, 0.3, 0.8)); else U.uCenter.value.set(0.5, 0.5);
    if (!this.dry) this.post.render(this.scene, this.cam);
  }

  updateCamera(g, dt, aspect) {
    const p = g.p, c = this.camS, cam = this.cam, st = this.settings, mo = st.motion;
    const surgeOn = (p.surge || p.burst > 10) && p.alive ? 1 : 0;
    if (!c.init) { c.x = p.x * T.camLateralFollow; c.surge = surgeOn; c.roll = 0; c.fov = 0; c.yoff = 0; c.look = 0; }
    c.surge += (surgeOn - c.surge) * damp(surgeOn ? 5 : 2.5, dt);
    c.x += (p.x * T.camLateralFollow - c.x) * damp(T.camFollowK, dt);
    if (Math.abs(p.x - c.x) > 3.2) c.x = p.x - Math.sign(p.x - c.x) * 3.2;
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);

    const portrait = clamp((1.2 - aspect) / 0.7, 0, 1);
    let fov = T.fovDeg + portrait * 22, eye, at, roll = 0;
    this.camRoadS = p.s;
    cam.clearViewOffset();
    if (this.override) {
      const o = this.override(this, g, this.time);
      eye = this.W(o.eye[0], o.eye[1], o.eye[2], new THREE.Vector3()); at = this.W(o.at[0], o.at[1], o.at[2], new THREE.Vector3());
      fov = o.fov || 50; roll = o.roll || 0; this.camRoadS = o.eye[0];
      this.shift = [o.shiftX || 0, o.shiftY || 0];
      this.vhs = o.vhs || 0;
      c.shakeK = o.shake ?? 0.3;
    } else {
      this.shift = null; this.vhs = 0; c.shakeK = 1;
      const far = st.camMode === 1 ? 1 : 0, low = st.camMode === 2;
      // pull back a little to frame a cruiser winding up alongside
      const flank = g.cops.some(k => !k.dead && k.move === 'side' && (k.state === 'windup' || k.state === 'strike')) ? 1 : 0;
      c.frame = (c.frame || 0) + (flank - (c.frame || 0)) * damp(flank ? 4 : 1.5, dt);
      const sp = clamp((p.v - T.cruiseMps) / 50, 0, 1);
      const lens = F.speedLens ? mo : 0;
      fov += (sp * T.fovSpeedDeg * 0.5 + c.surge * T.fovSurgeDeg + this.kick * 5) * lens * (1 - portrait * 0.5);
      let dist = T.camDistM + far * 2.6 + portrait * 3.2 + c.frame * 1.2 + (c.surge * T.camSurgePullM + this.kick * 0.8) * lens - (p.brake ? 0.6 : 0);
      let h = T.camHeightM + far * 1.0 + portrait * 1.5 + c.frame * 0.4 - c.surge * 0.35 * lens;
      if (low) { dist = 5.2; h = 1.25; fov += 6; }
      c.dist = c.init ? c.dist + (dist - c.dist) * damp(6, dt) : dist;
      c.look += (clamp(curvature(p.s + 40) * 2500, -4, 4) - c.look) * damp(2, dt);
      let cs = p.s - c.dist, cx = c.x, ch = h;
      // swing out when busted
      if (g.phase === 'busted') { const u = Math.min(1, g.phaseT / 2); cs = p.s - c.dist - u * 3; cx = c.x + u * 5 * (p.x > 0 ? -1 : 1); ch = h + u * 2.5; }
      // the camera stops at the fence and watches the taillights go
      if (g.phase === 'escape' && g.fence) { cs = Math.min(cs, g.fence.s - 11); ch = 2.6; cx = c.x * 0.3; fov = T.fovDeg - Math.min(18, g.phaseT * 4); }
      c.cs = cs;
      eye = this.W(cs, cx, ch, new THREE.Vector3());
      const fixed = g.phase === 'busted' || (g.phase === 'escape' && g.fence);
      at = this.W(fixed ? p.s : p.s + T.camLookM, fixed ? p.x : c.x + (p.x - c.x) * 0.5 + c.look * 0.6, 1.0 + portrait * 0.5, new THREE.Vector3());
      const wantRoll = (-p.vx / T.steerMps) * T.camRollDeg * (0.5 + p.drift * 0.5) * Math.PI / 180 * mo;
      c.roll += (wantRoll - c.roll) * damp(5, dt); roll = c.roll;
    }
    c.fov = c.fov && c.init && !this.override ? c.fov + (fov - c.fov) * damp(8, dt) : fov;
    c.init = true;
    // shake
    const tr = this.trauma * this.trauma * st.shake * c.shakeK, t = this.time * 30;
    const rumble = (c.surge * 0.025 + (p.scrape ? 0.04 : 0)) * st.shake * mo * c.shakeK;
    const nz = k => Math.sin(t * 1.1 + k) * 0.5 + Math.sin(t * 1.73 + k * 2) * 0.3 + Math.sin(t * 2.9 + k * 3) * 0.2;
    const amp = tr * T.shakeMaxM + rumble;
    eye.x += nz(1) * amp; eye.y += nz(2) * amp; at.x += nz(3) * amp; at.y += nz(4) * amp;
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(at);
    cam.rotateZ(roll + nz(5) * tr * T.shakeMaxDeg * Math.PI / 180);
    cam.fov = c.fov; cam.aspect = aspect;
    cam.near = 0.3; cam.far = 6000;
    cam.updateProjectionMatrix();
    if (!this.shift && this.lift) this.shift = [0, this.lift * portrait];
    if (this.shift && (this.shift[0] || this.shift[1])) { cam.projectionMatrix.elements[8] = this.shift[0]; cam.projectionMatrix.elements[9] = this.shift[1]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
    cam.updateMatrixWorld();
  }

  poseCar(car, s, x, y, yaw, roll, pitch, steer, spin, stretch = 0) {
    this.place(car.g, s, x, y, yaw);
    car.body.rotation.set(pitch, 0, roll);
    car.body.scale.set(1 - stretch * 0.06, 1 - stretch * 0.08, 1 + stretch * 0.25);
    car.wheels.forEach((w, i) => { w.spin.rotation.x = -spin; if (i < 2) w.piv.rotation.y = steer; });
  }

  drawHero(g, dt) {
    const p = g.p, C = this.car, H = this.hero, fin = FINISHES[this.settings.finish] || FINISHES[0], G = fin.glow;
    const D = Math.PI / 180;
    const lat = clamp(p.vx / T.steerMps, -1.2, 1.2);
    let yaw = -lat * (T.bodyYawDeg + p.drift * T.driftYawDeg) * D * (p.v > 100 ? 0.7 : 1);
    if (!p.alive && g.mode === 'solo') { C.spinOut = (C.spinOut || 0) + dt * Math.max(0, 3 - g.phaseT * 1.5); yaw = C.spinOut; } else C.spinOut = 0;
    C.yaw += (yaw - C.yaw) * damp(p.alive ? 10 : 30, dt);
    C.roll += (lat * T.bodyRollDeg * D - C.roll) * damp(8, dt);
    const acc = dt > 0 ? (p.v - C.lastV) / dt : 0; C.lastV = p.v;
    C.pitch += (clamp(acc * 0.0006, -0.035, 0.04) - C.pitch) * damp(6, dt);
    C.spin += p.v * dt / 0.33;
    const ghosting = p.vanishT > 0 ? 1 : 0;
    C.ghost += (ghosting - C.ghost) * damp(ghosting ? 30 : 12, dt);
    const hidden = (!p.alive && g.mode === 'pack') || this.hideHero;
    H.g.visible = !hidden;
    const bob = Math.sin(this.time * 23) * 0.004 * (p.v / 60) + (p.riftT > 0 ? 0.25 + Math.sin(this.time * 3) * 0.1 : 0);
    this.poseCar(H, p.s, p.x, bob, C.yaw, C.roll, C.pitch, -p.steer * 0.3 * (1 - p.drift * 1.8), C.spin, this.kick * 0.5 * this.settings.motion + C.ghost * 0.3);
    const u = H.mat.uniforms;
    u.uTint.value.set(...fin.paint);
    u.uGhost.value = Math.max(C.ghost * 0.92, p.riftT > 0 ? 0.35 : 0);
    u.uGhostCol.value.set(G[0], G[1] + 0.05, G[2] + 0.08);
    u.uGlowK.value = (p.brake ? 1.6 : 1) * (1 + this.camS.surge * 0.5);
    const sg = this.camS.surge, pw = p.possessT > 0 ? 1 : 0;
    const rk = sg * 0.35 + pw * 0.5; u.uRim.value.set(0.06 + G[0] * rk, 0.09 + G[1] * rk, 0.16 + G[2] * rk);
    u.uFlash.value = p.hurtT > 0.3 ? 0.5 * this.settings.flash : 0;
    u.uFade.value = p.inv > 0 && p.alive && !ghosting && p.possessT <= 0 && g.phase === 'run' && this.settings.flash > 0 && p.hurtT > -0.9 && g.stats.hits ? (Math.sin(this.time * 40) > 0 ? 1 : 0.45) : 1;

    // headlight
    const hv = this.W(p.s + 2, p.x, 0.8, _w), hd = this.W(p.s + 30, p.x - C.yaw * 10, 0, new THREE.Vector3()).sub(hv).normalize();
    this.S.uHead.value.set(hv.x, hv.y, hv.z, hidden ? 0 : 1.6 * (1 - C.ghost)); this.S.uHeadDir.value.copy(hd);
    if (hidden) { for (const e of this.echoes) e.visible = false; return; }

    const cy = Math.cos(C.yaw), sy = Math.sin(C.yaw);
    const off = (lx, lz) => [p.s - (lz * cy - lx * sy), p.x + lx * cy + lz * sy]; // local -> road
    this.shadow(p.s, p.x, 1.05, 2.3, 0.85 * (1 - C.ghost), C.yaw);
    const tailK = (p.brake ? 1.6 : 1) * (1 - C.ghost * 0.6) * clamp(this.facing(p.s, p.x, 0.6, -1) * 1.6 + 0.1, 0, 1);
    const headK = clamp(this.facing(p.s, p.x, 0.6, 1) * 1.8 - 0.3, 0, 1) * (1 - C.ghost);
    this.trails.near = this.override ? 1.5 : 4;
    const away = g.phase === 'escape' ? clamp((p.s - (this.override ? this.camRoadS : this.camS.cs ?? p.s)) / 25, 1, 8) : 1;
    for (const [lx, ly, lz] of M.HERO.tail) {
      const [s, x] = off(lx, lz);
      if (away > 1) this.sprite(s, x, ly + 0.2, 1.3 * away, [1, 0.05, 0.03], 1, 0, 4);
      this.sprite(s, x, ly + bob, 0.42 + sg * 0.35, [1, 0.03, 0.02], 0.3 * tailK, 0, 1.3);
      const v = this.W(s, x, ly + bob); this.glow.add(v.x, v.y, v.z, 0.12, 1.5, 0.06, 0.05, 0.25 * tailK, 3);
      const ti = lx < 0 ? 'L' : 'R', k = (this.override ? 0.18 : 0) + sg * 1.6 + C.ghost * 2 + pw * 2 + (p.riftT > 0 ? 2 : 0) + p.drift * 0.5;
      this.trails.push('h' + ti, s, x, ly + bob, G[0] * k, G[1] * k, G[2] * k, 0.06 + sg * 0.08 + pw * 0.05, (this.override ? 0.35 : 0.12) + sg * 0.35 + C.ghost * 0.3 + pw * 0.3);
    }
    if (headK > 0.01) for (const [lx, ly, lz] of M.HERO.head) { const [s, x] = off(lx, lz - 0.1); this.sprite(s, x, ly, 0.4, [0.8, 0.9, 1], 0.35 * headK, 0, 1.2); const v = this.W(s, x, ly); this.glow.add(v.x, v.y, v.z, 0.1, 1.2, 1.3, 1.6, 0.25 * headK, 3); }
    // the driver's eye
    { const [s, x] = off(-0.32, -0.62); const k = 0.5 + sg + C.ghost * 2 + pw * 2, seen = Math.max(clamp(this.facing(p.s, p.x, 1, 1) * 2 + 0.3, 0, 1), C.ghost); if (seen > 0.01) { this.sprite(s, x, 1.0 + bob, 0.3 + 0.08 * k, [1, 0.04, 0.03], 0.9 * seen, 0, 3); this.sprite(s, x, 1.0 + bob, 0.05, [1, 1, 1], seen, 0, 5); } }
    this.ground(p.s - 3.2, p.x, 1.3, 2.2, [1, 0.03, 0.02], 0.07 * tailK);
    this.light(p.s - 4, p.x, 0.7, 8, [1, 0.05, 0.03], 0.25 * tailK + sg * 0.4, 4);
    // key light so the bodywork always reads
    this.light(p.s - 1, p.x + 2.5, 5, 9, [0.9, 0.9, 1], 0.45, 10);
    if (sg > 0.05 || pw || C.ghost > 0.05) {
      this.ground(p.s, p.x, 2.6, 4.5, G, 0.14 * Math.max(sg, C.ghost, pw));
      this.light(p.s + 1, p.x, 2.2, 16, G, 0.5 * Math.max(sg, C.ghost) + pw * 0.5, 5);
    }
    // exhaust fire and spectral wake
    const R = this.rand, n = this.q.parts / 600;
    if (dt > 0 && p.alive) {
      if (sg > 0.3 || p.burst > 10) for (const [lx, ly, lz] of M.HERO.exhaust) {
        const [s, x] = off(lx, lz);
        this.sprite(s - 0.3, x, ly, 0.22 + R() * 0.1, [G[0], G[1] + 0.12, G[2] + 0.15], 0.7 * Math.max(tailK, 0.3), 0, 1.6);
        if (R() < 0.5 * n + 0.15) this.parts.emit({ s, x, y: ly, vs: p.v - 15 - R() * 20, vx: (R() - 0.5) * 4, vy: (R() - 0.2) * 2, life: 0.15 + R() * 0.2, size: 0.018 + R() * 0.02, r: G[0] * 3, g: G[1] * 3 + 0.3, b: G[2] * 3 + 0.3, stretch: 0.015 });
      }
      if ((p.drift > 0.5 || (p.brake && p.v > 35)) && R() < 0.5 * n + 0.2) for (const sd of [-0.85, 0.85]) {
        const [s, x] = off(sd, 1.3);
        this.parts.emit({ s, x, y: 0.25, vs: p.v * 0.75, vx: (R() - 0.5) * 2, vy: 0.8 + R(), life: 0.5, size: 0.35, grow: 1.6, r: 0.16, g: 0.18, b: 0.24, a: 0.16, kind: 1, smoke: true });
      }
      if (p.scrape && R() < 0.9) this.parts.burst(2, p.s, p.x + p.scrape * 1.05, 0.5, { speed: 4, vs: p.v * 0.95, up: 3, life: 0.35, size: 0.04, r: 4, g: 2, b: 0.7, grav: 15, stretch: 0.03 });
      if ((C.ghost > 0.3 || pw) && R() < n) this.parts.emit({ s: p.s + (R() - 0.5) * 4, x: p.x + (R() - 0.5) * 2, y: 0.3 + R(), vs: p.v * 0.85, vy: 1 + R() * 2, life: 0.6, size: 0.09, r: G[0] * 3, g: G[1] * 3 + 0.2, b: G[2] * 3 + 0.3, kind: 0 });
    }
    // afterimages and decoys
    C.hist.unshift({ s: p.s, x: p.x, yaw: C.yaw }); if (C.hist.length > 40) C.hist.pop();
    let ei = 0;
    const echo = (s, x, yaw, a, col = G, sc = 1) => {
      const e = this.echoes[ei++]; if (!e) return;
      e.visible = true; this.place(e, s, x, 0.02, yaw); e.scale.set(sc, sc, sc * (1 + (1 - a) * 0.3));
      e.material.uniforms.uC.value.setRGB(col[0] * 1.5, col[1] * 1.5 + 0.05, col[2] * 1.5 + 0.08); e.material.uniforms.uA.value = a;
    };
    for (const d of g.decoys) { const a = (1 - d.t / T.decoySec) * (this.override ? 1 : clamp((d.s - this.camRoadS - 5) / 6, 0, 1)); if (a <= 0.01) continue; echo(d.s, d.x, 0, a * (0.7 + 0.3 * Math.sin(this.time * 50))); this.ground(d.s, d.x, 2.2, 3.5, G, a * 0.2); }
    const ek = Math.max(sg * (this.override ? 0.45 : 0.2), C.ghost * 0.7, pw * 0.5);
    if (ek > 0.08) for (let i = 1; ei < this.echoes.length && i < 5; i++) {
      const h = C.hist[Math.min(C.hist.length - 1, i * 5)];
      // from the chase camera echoes fan sideways; from outside they stream behind
      if (this.override) { if (i < 4) echo(p.s - i * (3 + sg * 2.5), h.x, h.yaw, ek * (1 - i / 4) * 0.4); }
      else if (i < 3) { const sd = i === 1 ? -1 : 1; echo(p.s + 0.6, p.x + sd * (0.5 + 0.5 * ek + Math.sin(this.time * 13 + i * 2) * 0.25) - p.vx * 0.03, C.yaw, ek * 0.4); }
    }
    for (; ei < this.echoes.length; ei++) this.echoes[ei].visible = false;
  }

  visible(s, g) { const d = s - this.camRoadS; return this.override ? Math.abs(d) < 500 : d > -30 && d < 480; }

  drawTraffic(g) {
    const other = this.other;
    for (const c of g.cars) {
      if (c.skip || !this.visible(c.s, g)) continue;
      const D = CIV[c.kind];
      if (other > 0.5) { this.ground(c.s, c.x, D.hw, D.hl, [1, 0.1, 0.1], 0.25, 9); continue; }
      if (c.hit && c.t > 4) continue;
      const yaw = c.hit ? c.rot || 0 : 0, roll = c.hit ? Math.sin(c.t * 5) * 0.5 * Math.min(1, c.y) + (c.y > 0 ? c.t * 3 : 0) : 0;
      this.civ[c.kind].add(this.matrix(c.s, c.x, c.y + (c.hit && c.y > 0 ? 0.5 : 0), yaw, 0, roll), CIV_TINT[c.tint], c.hit && c.t < 0.08 ? 0.6 * this.settings.flash : 0);
      if (!c.hit) {
        this.shadow(c.s, c.x, D.hw, D.hl);
        const d = c.s - g.p.s, y = c.kind >= 4 ? 0.95 : c.kind >= 2 ? 0.95 : 0.75;
        const far = clamp(d / 150, 0, 1);
        const bk = this.override ? clamp(this.facing(c.s, c.x, 0.7, -1) * 1.6 + 0.2, 0, 1) : 1;
        for (const sd of [-1, 1]) this.sprite(c.s - D.hl - 0.1, c.x + sd * (D.hw - 0.28), y, 0.4 + far * 1.3, [1, 0.12, 0.06], 0.5 * bk, 0, 1.3);
        if (d < 120) this.ground(c.s - D.hl - 2, c.x, 1.4, 4, [1, 0.08, 0.04], 0.10);
        if (d < 60 && d > -5) this.light(c.s - D.hl - 1.5, c.x, 0.8, 7, [1, 0.1, 0.05], 0.35, 0.5);
        if (this.override) { const fk = clamp(this.facing(c.s, c.x, 0.7, 1) * 1.8 - 0.3, 0, 1); if (fk > 0) for (const sd of [-1, 1]) this.sprite(c.s + D.hl + 0.1, c.x + sd * (D.hw - 0.3), 0.7, 0.8, [1, 0.9, 0.8], 0.5 * fk); }
      }
    }
    for (const pl of this.civ) pl.end();
    // wisps
    for (const w of g.wisps) {
      if (w.got) continue; const d = w.s - g.p.s; if (d > 260 || d < -10) continue;
      const y = 0.9 + Math.sin(this.time * 4 + w.id) * 0.15, a = clamp((260 - d) / 80, 0, 1);
      const col = w.spirit ? [1, 0.5, 0.5] : w.gift ? [1, 0.3, 0.3] : [0.45, 0.75, 1];
      this.sprite(w.s, w.x, y, 0.9, col, 0.7 * a, 0, 1.6);
      this.sprite(w.s, w.x, y, 0.32, [1, 1, 1], a, 7, 2.5);
      if (d < 80) this.ground(w.s, w.x, 1.2, 1.6, col, 0.18 * a);
    }
  }

  sirenLights(kind, s, x, y, id, yaw, k = 1, dead = false) {
    const L = M.COP_LIGHTS[kind], t = this.time * (this.settings.flash < 0.5 ? 1.2 : 2.6) + id * 0.37;
    const ph = t % 1, calm = this.settings.flash < 0.5;
    const on = i => { if (dead) return 0.15; const q = (ph + i * 0.5) % 1; if (calm) return 0.4 + 0.4 * Math.sin(q * 6.283); return q < 0.5 ? ((q * 8) % 1 < 0.6 ? 1 : 0.25) : 0.05; };
    const d = Math.abs(s - this.camRoadS), far = 1 + clamp(d / 60, 0, 2.5);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    L.forEach(([lx, ly, lz], i) => {
      const a = on(i) * k, col = i ? [0.1, 0.3, 1] : [1, 0.05, 0.1];
      const ss = s - (lz * cy - lx * sy), xx = x + lx * cy + lz * sy;
      this.sprite(ss, xx, y + ly + 0.1, (0.8 + a * 0.7) * far, col, a * 0.7, 0, 2);
      if (d < 150) { const v = this.W(ss, xx, y + ly + 0.1); this.glow.add(v.x, v.y, v.z, 0.35 * far, col[0] * 2, col[1] * 2, col[2] * 2, a * 0.5, 3); }
      if (a > 0.3 && d < 140) this.light(ss, xx + (i ? 1 : -1), y + ly + 1.2, 20, col, a * 1.2, 2);
    });
    if (d < 100 && !dead) this.ground(s, x, 5, 7, ph < 0.5 ? [1, 0.05, 0.1] : [0.1, 0.3, 1], 0.16 * k);
  }

  drawCops(g, dt) {
    const p = g.p; let siren = 0;
    const W1 = [1, 1, 1];
    for (const c of g.cops) {
      if (!this.visible(c.s, g) && Math.abs(c.s - p.s) > 60) continue;
      const d = c.s - p.s;
      let yaw = c.dead ? c.rot : clamp(-c.vx * 0.02, -0.3, 0.3), roll = c.dead ? c.roll || 0 : -c.vx * 0.006, y = c.y;
      if (c.dead) { y += Math.abs(Math.sin(roll)) * 0.8; if (c.t > T.wreckSec + 0.5) continue; }
      if (c.state === 'windup') yaw += Math.sin(this.time * 60) * 0.015;
      this.copPools[c.kind].add(this.matrix(c.s, c.x, y, yaw, 0, roll), W1, c.flash > 0 || (c.dead && c.t < 0.08) ? 0.8 * this.settings.flash : 0);
      if (!c.dead) {
        this.shadow(c.s, c.x, c.hw, c.hl);
        this.sirenLights(c.kind, c.s, c.x, 0, c.id, yaw, c.state === 'windup' ? 1.5 : 1);
        if (Math.abs(d) < 50 && c.state !== 'leave') siren = Math.max(siren, 1 - Math.abs(d) / 50);
        for (const sd of [-0.65, 0.65]) { this.sprite(c.s - c.hl, c.x + sd, 0.75, 0.5, [1, 0.1, 0.05], 0.5); if (d < 0) this.sprite(c.s + c.hl, c.x + sd, 0.7, 1.0, [0.9, 0.95, 1], 0.6); }
        // telegraphs
        if ((c.state === 'windup' || c.state === 'strike') && !this.hideTele) {
          const u = c.state === 'strike' ? 1 : c.t / c.windup, col = [1, 0.1 + 0.3 * (1 - u), 0.08], a = (0.3 + 0.35 * u + 0.1 * Math.sin(this.time * 40));
          if (c.move === 'side') { const len = Math.abs(c.lockX - c.x) + 3; const mx = (c.x + c.lockX) / 2 - c.side; this.ground(c.s, mx, 2.2, len / 2 + 1, [col[0] * 1.5, col[1] * 1.5, col[2]], a, 8, 2, 0.08, c.side * Math.PI / 2); }
          else if (c.move === 'ram') this.ground(p.s + 2, c.lockX, 1.5, 26, col, a, 8, 8);
          else if (c.move === 'check') this.ground((c.s + p.s) / 2, c.lockX, 1.5, Math.max(4, (c.s - p.s) / 2 + 4), col, a, 8, -6);
          else if (c.move === 'drop') this.ground(c.s - 6, c.x, 5, 3, col, a * 0.7, 8, 2);
          this.sprite(c.s, c.x, c.kind === 'heavy' ? 4 : 2.6, 0.7 + u * 0.4, [1, 0.2, 0.1], 1, 7, 3);
        }
      } else if (dt > 0 && c.t < 2.5 && this.rand() < 0.6) {
        this.parts.emit({ s: c.s, x: c.x, y: c.y + 1, vs: c.v * 0.8, vy: 2 + this.rand() * 2, vx: (this.rand() - 0.5) * 2, life: 1.0, size: 0.8, grow: 2.5, r: 0.03, g: 0.03, b: 0.035, a: 0.55, kind: 1, smoke: true });
        this.parts.emit({ s: c.s, x: c.x, y: c.y + 0.8, vs: c.v, vy: 2, life: 0.3, size: 0.9, grow: 1, r: 3, g: 1, b: 0.2, a: 0.7, kind: 1 });
        if (c.y <= 0.01 && c.v > 10) this.parts.burst(2, c.s, c.x, 0.1, { speed: 5, vs: c.v, up: 3, life: 0.4, size: 0.05, r: 4, g: 2, b: 0.6, grav: 14, stretch: 0.03 });
      }
    }
    this.siren += (siren - this.siren) * damp(4, dt);

    // helicopter
    const h = g.heli;
    this.heli.visible = this.cone.visible = !!h;
    if (h) {
      const hy = 24 + Math.sin(this.time) * 1;
      this.place(this.heli, h.s, h.x, hy, Math.sin(this.time * 0.5) * 0.4 + 0.5, -0.15, Math.sin(this.time * 0.7) * 0.1);
      this.rotor.rotation.y = this.time * 25;
      const top = this.W(h.s, h.x, hy - 1.2, new THREE.Vector3()), bot = this.W(h.ls, h.lx, 0, new THREE.Vector3());
      const dir = top.clone().sub(bot), len = dir.length();
      this.cone.position.copy(top); this.cone.scale.set(1, len, 1); this.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      this.cone.material.uniforms.uA.value = h.on * (g.ghost ? 0.4 : 1);
      this.ground(h.ls, h.lx, 6, 7, [0.6, 0.7, 1], 0.22 * h.on);
      this.light(h.ls, h.lx, 7, 16, [0.7, 0.8, 1], 0.5 * h.on, 3);
      this.sprite(h.s, h.x, hy - 1.2, 3, [0.8, 0.9, 1], 0.9 * h.on, 0, 2);
      const bl = (this.time * 2) % 1 < 0.5; this.sprite(h.s - 3, h.x + (bl ? 1 : -1), hy, 2.5, bl ? [1, 0.1, 0.1] : [0.1, 0.3, 1], 0.9, 0, 2);
    }
  }

  drawHazards(g, dt) {
    const p = g.p, W1 = [1, 1, 1], G = this.glowCol;
    this.fence.visible = false;
    for (const b of g.blocks) {
      if (b.kind === 'fence') { if (Math.abs(b.s - p.s) < 900) { this.fence.visible = !b.torn || g.phaseT < 0.05; this.place(this.fence, b.s, 0, 0); for (let i = -2; i <= 2; i++) this.sirenLights('cruiser', b.s - 0.6, i * 4.4, 5.6, i, 0, 0.8); if (!b.done) this.ground(b.s - 8, 0, 10, 7, G, 0.12 + 0.05 * Math.sin(this.time * 8), 8, 3); } continue; }
      if (!this.visible(b.s, g)) continue;
      const y = b.hit ? b.y : 0;
      if (b.kind === 'spikes') { if (!b.hit) { this.spikes.add(this.matrix(b.s, b.x, 0), W1); if (!this.hideTele) this.ground(b.s - 12, b.x, 1.7, 10, [1, 0.4, 0.05], 0.16, 8, 5); this.sprite(b.s, b.x, 0.4, 1.6, [1, 0.5, 0.1], 0.5); } continue; }
      const roll = b.hit ? b.t * 6 : 0;
      if (b.kind === 'patrol') {
        const yaw = 1.25 + b.rot;
        this.copPools.cruiser.add(this.matrix(b.s, b.x, y, yaw, 0, roll), W1);
        if (!b.hit) { this.sirenLights('cruiser', b.s, b.x, 0, b.id, yaw, 0.9); this.shadow(b.s, b.x, 1, 2.4, 0.7, yaw); }
      } else {
        const sc = b.hw < 1.5 ? 0.65 : 1;
        this.barrier.add(this.matrix(b.s, b.x, y, b.hit ? b.rot : 0, roll, 0, sc), W1);
        if (!b.hit && (this.time * 3 + b.id) % 1 < 0.6) this.sprite(b.s, b.x + 1.6 * sc, 1.45 * sc, 1.2, [1, 0.5, 0.1], 0.8, 0, 2);
      }
      if (b.sealed && !b.hit) { this.ground(b.s - 1, b.x, 2.2, 1.5, G, 0.5, 9, 0, 0.1); }
    }
    if (!this.hideTele) for (const m of g.blockMeta || []) {
      const d = m.s - p.s; if (d < 0 || d > 340) continue;
      if (m.gapX !== null) { this.ground(m.s - 30, m.gapX, 1.6, 26, [0.2, 0.9, 0.7], 0.25, 8, 7); this.sprite(m.s, m.gapX, 3.5, 1.6, [0.2, 1, 0.7], 0.9, 7, 2); }
      else { const v = this.W(m.s, 0, 2.2), yaw = this.world.yaw(m.s); this.glow.add(v.x, v.y, v.z, 10.5, G[0] * 2, G[1] * 2, G[2] * 2, 0.9, 11, 2.4, 0, -Math.sin(yaw), 0, -Math.cos(yaw)); this.ground(m.s - 14, 0, 8, 10, G, 0.1, 8, 4); }
    }
    this.barrier.end(); this.spikes.end();

    for (const z of g.snares) {
      const r = z.kind === 'mine' ? 2 : T.snareRadiusM;
      if (!z.done) {
        const u = z.kind === 'mine' ? clamp(1 - z.rel / 30, 0, 1) : z.t / z.warn;
        const col = [0.3 + u * 0.7, 0.5 - u * 0.4, 1 - u * 0.8];
        if (z.kind === 'mine') { this.sprite(z.s, z.x, 0.5, 1.3, [1, 0.2, 0.1], 1, 0, 2.5); this.sprite(z.s, z.x, 0.5, 0.5, [1, 0.8, 0.6], 1, 7, 3); this.ground(z.s, z.x, r, r * 1.5, [1, 0.2, 0.1], 0.8, 5, 0.3); this.ground((z.s + p.s) / 2, z.x, 1.2, Math.max(1, z.rel / 2), [1, 0.2, 0.1], 0.18, 8, -5); }
        else { this.ground(z.s, z.x, r, r * 2.2, col, 0.9, 5, 0.08); this.ground(z.s, z.x, r * u + 0.1, r * 2.2 * u + 0.1, col, 0.8, 5, 0.3); this.ground(z.s, z.x, r, r * 2.2, col, 0.3, 4); }
      } else { const a = 1 - (z.t - z.doneT) / 0.6; this.ground(z.s, z.x, r * (1.5 - a * 0.5), r * 2.2, [0.5, 0.7, 1], a, 5, 0.3); }
    }
    for (const r of g.rifts) {
      const d = r.s - p.s; if (r.used || d > 450 || d < -5) continue;
      const v = this.W(r.s, r.x, 4), yaw = this.world.yaw(r.s);
      this.glow.add(v.x, v.y, v.z, 4.2, 3, 0.15, 0.3, 1, 6, 5.5, 0, -Math.sin(yaw), 0, -Math.cos(yaw));
      this.glow.add(v.x, v.y, v.z, 9, 1, 0.05, 0.1, 0.6, 0);
      this.ground(r.s - 40, r.x, 1.3, 40, [1, 0.1, 0.15], 0.2, 8, 10);
      this.light(r.s - 3, r.x, 3, 30, [1, 0.1, 0.15], 2.5, 3);
      if (dt > 0 && d < 200 && this.rand() < 0.7) this.parts.emit({ s: r.s, x: r.x + (this.rand() - 0.5) * 5, y: this.rand() * 6, vs: -10, vy: (this.rand() - 0.5) * 3, life: 0.8, size: 0.12, r: 4, g: 0.4, b: 0.5, stretch: 0.05 });
    }
  }

  drawMates(g, dt) {
    let i = 0;
    for (const m of g.mates.values()) {
      if (m.s === undefined) continue;
      let car = this.mateCars[i];
      if (!car) car = this.mateCars[i] = Object.assign(this.makeCar(this.heroLow, false), { spin: 0, yaw: 0 });
      i++;
      const col = rivalColor(m.k ?? i); m.col = col;
      const crowd = !this.override && m.s - g.p.s < 1.5 && m.s - g.p.s > -14 && Math.abs(m.x - this.camS.x) < 3;
      const vis = !(m.f & FLAG.DOWN) && Math.abs(m.s - g.p.s) < 400 && !crowd;
      car.g.visible = vis; if (!vis) continue;
      const surge = m.f & FLAG.SURGE, van = m.f & FLAG.VANISH;
      car.spin += (m.v || 70) * dt / 0.33; car.yaw += (clamp(-(m.vx || 0) * 0.015, -0.3, 0.3) - car.yaw) * damp(8, dt);
      this.poseCar(car, m.s, m.x, 0, car.yaw, -car.yaw * 0.3, 0, 0, car.spin);
      const u = car.mat.uniforms; u.uTint.value.set(col[0] * 0.35, col[1] * 0.35, col[2] * 0.35);
      u.uGhost.value = van ? 0.95 : 0.28; u.uGhostCol.value.set(...col); u.uRim.value.set(col[0] * 0.6, col[1] * 0.6, col[2] * 0.6);
      // fade rivals sitting between the camera and the player
      const dc = m.s - this.camRoadS; if (!this.override && dc < 12) u.uGhost.value = Math.max(u.uGhost.value, 0.85);
      this.ground(m.s, m.x, 2.2, 3.6, col, 0.2);
      for (const sd of [-0.62, 0.62]) {
        this.sprite(m.s - 2.3, m.x + sd, 0.66, 0.8, col, 0.6, 0, 1.8);
        const k = surge ? 2.5 : 0.7; this.trails.push(`m${m.id}${sd}`, m.s - 2.3, m.x + sd, 0.66, col[0] * k, col[1] * k, col[2] * k, surge ? 0.14 : 0.07, surge ? 0.45 : 0.25);
      }
      if (Math.abs(m.s - g.p.s) < 50) this.light(m.s, m.x, 1.5, 10, col, 0.8, 1);
      for (const c of m.cops || []) {
        const cs = m.s + c.ds; if (Math.abs(cs - g.p.s) > 250) continue;
        (this.copPools[c.kind] || this.copPools.cruiser).add(this.matrix(cs, c.x, 0), [1, 1, 1]);
        this.sirenLights(M.COP_LIGHTS[c.kind] ? c.kind : 'cruiser', cs, c.x, 0, m.id + 3, 0, 0.7);
      }
    }
    for (; i < this.mateCars.length; i++) this.mateCars[i].g.visible = false;
    for (const k in this.copPools) this.copPools[k].end();

    for (const r of g.relics) {
      const d = r.s - g.p.s; if (r.got || d < -20 || d > 450) continue;
      const y = 1.8 + Math.sin(this.time * 3) * 0.3;
      this.relicPool.add(this.matrix(r.s, r.x, y, this.time * 3, 0, 0, 1.1), [1, 1, 1]);
      this.sprite(r.s, r.x, y, 4, [1, 0.65, 0.2], 0.7, 0, 1.5);
      const v = this.W(r.s, r.x, y + 10); this.glow.add(v.x, v.y, v.z, 0.5, 1.5, 0.9, 0.3, 0.5, 2, 0, 0, 0, 12, 0.001);
      this.ground(r.s, r.x, 3, 3, [1, 0.7, 0.2], 0.8, 5, 0.3);
      this.ground(r.s - 25, r.x, 1.3, 22, [1, 0.7, 0.2], 0.3, 8, 6);
    }
    this.relicPool.end();
    const E = g.enforcer;
    this.enf.visible = !!E;
    if (E) {
      if (E.dead) { this.place(this.enf, E.s, E.x + E.dt * 3, Math.max(0, Math.sin(Math.min(1, E.dt / 1.5) * 3.14)) * 5, E.dt * 2, 0, Math.min(3.14, E.dt * 2.5)); if (dt > 0 && this.rand() < 0.8) this.parts.emit({ s: E.s, x: E.x, y: 2, vs: 30, vy: 4, life: 1.2, size: 2, grow: 4, r: 0.03, g: 0.03, b: 0.03, a: 0.6, kind: 1, smoke: true }); }
      else {
        this.place(this.enf, E.s, E.x, 0); this.shadow(E.s, E.x, 1.6, 4.2);
        this.sirenLights('enforcer', E.s, E.x, 0, 1, 0, 1.3);
        this.ground(E.s, E.x, 3.5, 6.5, [0.2, 0.5, 1], 0.4, 5, 0.1);
        this.ground(E.s - 12, E.x, 1.5, 7, this.glowCol, 0.35, 8, 3);
      }
      this.enf.material.uniforms.uFlash.value = E.flash > 0 ? 0.15 * this.settings.flash : 0;
      // see through the Enforcer when it crowds the camera
      const near = !this.override && !E.dead ? clamp((E.s - g.p.s - 4) / 10, 0, 1) * 0.6 + 0.4 : 1;
      this.enf.material.uniforms.uGhost.value = (1 - near) * (Math.abs(E.x - g.p.x) < 5 ? 1.2 : 0); this.enf.material.uniforms.uGhostCol.value.set(0.2, 0.4, 1);
    }
  }

  drawFx(g, dt) {
    const p = g.p, R = this.rand;
    for (const r of this.rings) { r.t += dt; const u = r.t / r.life, e = 1 - (1 - u) ** 3; if (r.follow) { r.s = p.s; r.x = p.x; } const sz = 1 + r.size * e; this.ground(r.s, r.x, sz, sz, [r.c[0] * 1.6, r.c[1] * 1.6, r.c[2] * 1.6], (1 - u) * 0.8, 5, -Math.min(0.08, 0.7 / sz), 0.15); }
    this.rings = this.rings.filter(r => r.t < r.life);
    for (const b of this.booms) {
      b.t += dt; b.s += b.vs * dt; const a = Math.max(0, 1 - b.t / 0.5), col = b.blue ? [0.3, 0.5, 1] : [1, 0.45, 0.15];
      const fk = 0.25 + 0.75 * this.settings.flash;
      this.sprite(b.s, b.x, b.y + 0.5, 4.5 * Math.min(b.big, 1.8) * (1.3 - a * 0.5), col, a * a * fk * 0.8, 0, 1.5);
      this.light(b.s, b.x, b.y + 2, 26 * Math.min(b.big, 1.5), col, a * 2.5 * fk, 6);
    }
    this.booms = this.booms.filter(b => b.t < 0.5);

    // wind streaks rushing past sell the speed
    const sg = this.camS.surge, want = Math.round((10 + sg * 50) * (this.q.parts / 1000 + 0.2) * this.settings.motion);
    if (p.alive && !this.override?.still) {
      while (this.streaks.length < want) this.streaks.push({ s: this.camRoadS + 20 + R() * 120, x: (R() - 0.5) * 44, y: 0.3 + R() * 9 });
      if (this.streaks.length > want) this.streaks.length = want;
      const G = this.glowCol;
      for (const s of this.streaks) {
        if (s.s < this.camRoadS - 5 || s.s > this.camRoadS + 200) { s.s = this.camRoadS + 80 + R() * 80; s.x = p.x + (R() < 0.5 ? -1 : 1) * (4 + R() * 16); s.y = 0.2 + R() * 8; }
        const v = this.W(s.s, s.x, s.y), sl = slopeX(s.s), len = 1.5 + p.v * 0.03 + sg * 5;
        const a = (0.05 + sg * 0.22) * clamp((s.s - this.camRoadS) / 10, 0, 1);
        this.glow.add(v.x, v.y, v.z, 0.025 + sg * 0.02, 0.6 + G[0] * sg, 0.7 * (1 - sg * 0.6) + G[1] * sg, 1 * (1 - sg * 0.6) + G[2] * sg, a, 2, 0, 0, -sl * len, 0, len);
      }
    }
    this.parts.update(dt);
    for (const q of this.parts.list) {
      const u = q.t / q.life, v = this.W(q.s, q.x, q.y);
      if (q.smoke) this.smoke.add(v.x, v.y, v.z, q.size, q.r, q.g, q.b, q.a * (1 - u) * Math.min(1, u * 8), 1, q.rot + u, q.seed);
      else {
        const a = q.a * (1 - u * u), k = q.stretch;
        // stretch relative to the camera's motion
        this.glow.add(v.x, v.y, v.z, q.size, q.r, q.g, q.b, a, q.kind, q.rot, q.seed, k ? q.vx * k : 0, k ? q.vy * k : 0, k ? -(q.vs - p.v) * k - 0.01 : 0);
      }
    }
  }

  // project a road-space point to 0..1 screen coords; null when behind
  project(s, x, y, out = {}) {
    const v = this.W(s, x, y, _w).project(this.cam);
    out.x = v.x * 0.5 + 0.5; out.y = 0.5 - v.y * 0.5; out.behind = v.z > 1;
    return out;
  }
  warm(g) { this.loading = true; this.frame(g, 0); this.loading = false; }
  dispose() { this.world.clear(); this.post.dispose(); this.r.dispose(); this.r.forceContextLoss?.(); }
}
