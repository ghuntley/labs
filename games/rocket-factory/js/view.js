// Scene renderer: factory instances, belts, items, overlays and camera.
import * as THREE from 'three';
import { Kit, surfaceMaterial, shared } from './geo.js';
import { C, machineModel, itemGeo, depositGeo, droneGeo } from './models.js';
import { buildWorld, buildSky, HALF } from './world.js';
import { Complex } from './complex.js';
import { Particles } from './fx.js';
import { Post } from './post.js';
import { ITEMS, I, MACHINES, SIZE, PHASES, ORE_PHASE } from './data.js';
import { BELT, BRIDGE, SPLIT, DX, DZ, N, ST, cx, cz, cellOf, port, hasOutput, hasInput, step } from './sim.js';
import { feel as F, rules as T } from './tuning.js';

export const QUALITY = {
  // Chosen automatically for CPU rasterisers.
  soft: { label: 'Minimal', dpr: 0.5, shadows: 0, post: false, tex: 512, terrainSeg: 70, trees: 70, fx: 0.25, lite: true },
  low: { label: 'Low', dpr: 1, shadows: 0, post: false, tex: 1024, terrainSeg: 110, trees: 200, fx: 0.4 },
  medium: { label: 'Medium', dpr: 1.5, shadows: 1024, post: false, tex: 1024, terrainSeg: 150, trees: 340, fx: 0.7 },
  high: { label: 'High', dpr: 2, shadows: 2048, post: true, tex: 2048, terrainSeg: 190, trees: 520, fx: 1 },
};
export const wx = (x) => x - HALF;
const BELT_Y = 0.24;
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const rotY = (d) => -d * Math.PI / 2;
export const CREW = ['#ff7a2e', '#2ec4b6', '#b07cff', '#ffd23e'];

function beltTexture() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#3a3d44'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2c2e34'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 16, 128, 4);
  g.fillStyle = '#44474f'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 16 + 4, 128, 2);
  g.strokeStyle = 'rgba(232,170,80,.55)'; g.lineWidth = 7; g.lineJoin = 'miter';
  for (const y of [64]) { g.beginPath(); g.moveTo(40, y + 12); g.lineTo(64, y - 10); g.lineTo(88, y + 12); g.stroke(); }
  g.fillStyle = '#1f2126'; g.fillRect(0, 0, 10, 128); g.fillRect(118, 0, 10, 128);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Centre line of a belt cell in local coords; u in 0..1. Returns [x,z].
function beltPoint(from, dir, u, out) {
  const ix = -DX[from] * 0.5, iz = -DZ[from] * 0.5, ox = DX[dir] * 0.5, oz = DZ[dir] * 0.5;
  if (from === dir || ((from ^ dir) & 1) === 0) { out[0] = -ox + 2 * ox * u; out[1] = -oz + 2 * oz * u; return out; }
  // quarter arc around the shared corner
  const ccx = ix + ox, ccz = iz + oz, a0 = Math.atan2(iz - ccz, ix - ccx);
  let da = Math.atan2(oz - ccz, ox - ccx) - a0;
  if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
  const a = a0 + da * u;
  out[0] = ccx + Math.cos(a) * 0.5; out[1] = ccz + Math.sin(a) * 0.5;
  return out;
}

class BeltMesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.idx = []; this.k = new Kit(); }
  strip(x, z, from, dir, y, lift = 0, w = 0.36) {
    const curve = ((from ^ dir) & 1) === 1, segs = curve ? 6 : lift ? 6 : 1, a = [0, 0], b = [0, 0];
    const base = this.p.length / 3;
    const H = (u) => y + (lift ? Math.sin(u * Math.PI) * lift : 0);
    const edge = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      beltPoint(from, dir, u, a);
      beltPoint(from, dir, Math.min(1, u + 0.01), b);
      let tx = b[0] - a[0], tz = b[1] - a[1];
      if (i === segs) { beltPoint(from, dir, u - 0.01, b); tx = a[0] - b[0]; tz = a[1] - b[1]; }
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = -tz, nz = tx, h = H(u);
      this.p.push(x + a[0] + nx * w, h, z + a[1] + nz * w, x + a[0] - nx * w, h, z + a[1] - nz * w);
      this.n.push(0, 1, 0, 0, 1, 0);
      this.uv.push(0, u, 1, u);
      if (i < segs) { const j = base + i * 2; this.idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
      edge.push([x + a[0], h, z + a[1], nx, nz]);
    }
    return edge;
  }
  rails(edge, w = 0.36, color = C.steel) {
    const k = this.k;
    for (const s of [-1, 1]) for (let i = 0; i < edge.length - 1; i++) {
      const [x0, y0, z0, a0, b0] = edge[i], [x1, y1, z1, a1, b1] = edge[i + 1];
      const o = (w + 0.04) * s;
      railSeg(k, x0 + a0 * o, y0, z0 + b0 * o, x1 + a1 * o, y1, z1 + b1 * o, color);
    }
  }
}
function railSeg(k, x0, y0, z0, x1, y1, z1, color) {
  // open-bottom rail: top and two sides
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * 0.045, nz = (dx / l) * 0.045;
  _c.set(color);
  const t = 0.06, b = -0.16;
  const quad = (A, B, Cc, D, n, sh) => {
    for (const v of [A, B, Cc, A, Cc, D]) { k.p.push(...v); k.n.push(...n); k.c.push(_c.r * sh, _c.g * sh, _c.b * sh); k.s.push(0.45, 0.5, 0); }
  };
  const P = (x, y, z, s, h) => [x + nx * s, y + h, z + nz * s];
  const ux = nx / 0.045, uz = nz / 0.045;
  // winding chosen per side; material is double sided to be safe
  quad(P(x0, y0, z0, 1, t), P(x1, y1, z1, 1, t), P(x1, y1, z1, -1, t), P(x0, y0, z0, -1, t), [0, 1, 0], 1.1);
  quad(P(x0, y0, z0, 1, t), P(x0, y0, z0, 1, b), P(x1, y1, z1, 1, b), P(x1, y1, z1, 1, t), [ux, 0, uz], 0.8);
  quad(P(x0, y0, z0, -1, t), P(x1, y1, z1, -1, t), P(x1, y1, z1, -1, b), P(x0, y0, z0, -1, b), [-ux, 0, -uz], 0.8);
}

function deadEnd(l) {
  for (let i = 0; i < 200 && l; i++) {
    if (l.tile.kind === SPLIT) return !l.tile.outs.length;
    if (!l.next) return true;
    l = l.next.lane;
  }
  return false;
}

function iconAtlas() {
  // Status badges drawn above machines: shape + colour.
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  const badge = (i, bg, draw) => {
    g.save(); g.translate(i * 64 + 32, 32);
    g.fillStyle = 'rgba(20,22,28,.85)'; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
    g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill();
    g.fillStyle = g.strokeStyle = '#1b1d22'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round';
    draw(); g.restore();
  };
  badge(0, '#ffc93c', () => { g.beginPath(); g.moveTo(0, -14); g.lineTo(0, 3); g.stroke(); g.beginPath(); g.arc(0, 13, 3.6, 0, 7); g.fill(); }); // needs input
  badge(1, '#ff8a5c', () => { g.fillRect(-12, -12, 8, 24); g.fillRect(4, -12, 8, 24); }); // blocked
  badge(2, '#ff5a5a', () => { g.beginPath(); g.moveTo(4, -17); g.lineTo(-10, 3); g.lineTo(-1, 3); g.lineTo(-4, 17); g.lineTo(10, -4); g.lineTo(1, -4); g.closePath(); g.fill(); });
  badge(3, '#9aa5b1', () => { g.beginPath(); g.moveTo(-10, -10); g.lineTo(10, 10); g.moveTo(10, -10); g.lineTo(-10, 10); g.stroke(); }); // unplugged
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class View {
  constructor(canvas, quality) {
    this.canvas = canvas;
    this.qName = quality; this.q = QUALITY[quality];
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.q.post && !this.q.lite, powerPreference: 'high-performance', stencil: false }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = !!this.q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(F.camFovDeg, 1, 0.5, 4000);
    this.cam = { x: 0, z: 4, dist: F.camStartDist, yaw: 0, tx: 0, tz: 4, tdist: F.camStartDist, tyaw: 0, vx: 0, vz: 0, pitch: null };
    this.override = null;
    this.trauma = 0; this.shake = 1; this.flash = 1; this.time = 0;
    this.scale = 1;

    this.sky = buildSky();
    this.scene.add(this.sky);
    this.sunDir = new THREE.Vector3(-0.62, 0.55, 0.38).normalize();
    this.sky.material.uniforms.uSun.value.copy(this.sunDir);
    this.scene.fog = new THREE.Fog('#e9d3b8', 90, 520);
    this.hemi = new THREE.HemisphereLight('#bcd6ff', '#7a5c44', 0.95);
    this.sun = new THREE.DirectionalLight('#ffdcae', 3.1);
    this.sun.castShadow = !!this.q.shadows;
    if (this.q.shadows) {
      this.sun.shadow.mapSize.set(this.q.shadows, this.q.shadows);
      const sc = this.sun.shadow.camera; sc.left = sc.bottom = -34; sc.right = sc.top = 34; sc.near = 1; sc.far = 160;
      this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    shared.lite = !!this.q.lite;
    if (this.q.lite) { this.hemi.intensity = 1.9; this.sun.intensity = 2.6; } else this.makeEnv();

    this.post = this.q.post ? new Post(r) : null;
    this.mat = surfaceMaterial();
    this.matI = surfaceMaterial({ instGlow: true });
    this.smoke = new Particles(this.scene, 1400, false);
    this.sparks = new Particles(this.scene, 900, true);
    this.factory = new THREE.Group();
    this.scene.add(this.factory);
    this.complex = new Complex(this.scene, !!this.q.shadows);
    this.complex.reset();
    this.initFactory();
    this.initOverlay();
    this.resize();
  }

  makeEnv() {
    const s = new THREE.Scene();
    const g = new THREE.SphereGeometry(10, 32, 16), col = [];
    const top = new THREE.Color('#6f9fd8'), hor = new THREE.Color('#ffe0b8'), bot = new THREE.Color('#6a5040');
    for (let i = 0; i < g.attributes.position.count; i++) {
      const y = g.attributes.position.getY(i) / 10;
      _c.copy(hor).lerp(y > 0 ? top : bot, Math.min(1, Math.abs(y) * (y > 0 ? 1.6 : 4)));
      col.push(_c.r, _c.g, _c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const sun = new THREE.Mesh(new THREE.SphereGeometry(1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(12, 10, 8) }));
    sun.position.copy(this.sunDir).multiplyScalar(8); s.add(sun);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(s, 0.02).texture;
    pm.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.55;
  }

  resize(w = innerWidth, h = innerHeight) {
    this.w = w; this.h = h;
    const dpr = Math.min(devicePixelRatio || 1, this.q.dpr) * this.scale;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post?.setSize(v.x, v.y);
    this.camera.aspect = w / h;
    // Keep enough width in portrait.
    this.baseFov = w < h ? F.camFovDeg * 1.45 : F.camFovDeg;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ factory
  inst(geo, max, mat = this.matI, shadow = true) {
    const g = geo.clone();
    const glow = new THREE.InstancedBufferAttribute(new Float32Array(max).fill(1), 1);
    g.setAttribute('iglow', glow);
    const im = new THREE.InstancedMesh(g, mat, max);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.setColorAt(0, _c.set(1, 1, 1));
    im.count = 0; im.frustumCulled = false;
    im.castShadow = shadow && !!this.q.shadows; im.receiveShadow = true;
    this.factory.add(im);
    return im;
  }
  initFactory() {
    this.kinds = {};
    for (const id of [...MACHINES.map((m) => m.id), 'pump']) {
      const model = machineModel(id), max = id === 'drill' || id === 'smelter' ? 80 : id === 'pump' ? 12 : 60;
      this.kinds[id] = { model, max, body: this.inst(model.body, max), parts: model.parts.map((p) => ({ ...p, im: this.inst(p.geo, max) })) };
    }
    this.items = ITEMS.map((_, i) => this.inst(itemGeo(i), 700, this.matI, false));
    this.beltTex = beltTexture();
    this.beltMat = new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide });
    this.railMat = surfaceMaterial({ side: THREE.DoubleSide });
    this.belts = new THREE.Mesh(new THREE.BufferGeometry(), this.beltMat);
    this.rails = new THREE.Mesh(new THREE.BufferGeometry(), this.railMat);
    for (const m of [this.belts, this.rails]) { m.receiveShadow = true; m.frustumCulled = false; this.factory.add(m); }
    this.rails.castShadow = !!this.q.shadows;

    // status badges
    const bg = new THREE.InstancedBufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    bg.setIndex([0, 1, 2, 0, 2, 3]);
    this.badgeAttr = new THREE.InstancedBufferAttribute(new Float32Array(T.maxMachines * 4), 4).setUsage(THREE.DynamicDrawUsage);
    bg.setAttribute('ib', this.badgeAttr);
    bg.instanceCount = 0;
    this.badges = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: iconAtlas() }, uS: { value: 1 } },
      vertexShader: 'attribute vec4 ib; uniform float uS; varying vec2 vU; void main(){ vU=vec2((position.x+.5+ib.w)/4.,position.y+.5); vec4 mv=viewMatrix*vec4(ib.xyz,1.); mv.xy+=position.xy*uS; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vU; void main(){ vec4 c=texture2D(map,vU); if(c.a<.05) discard; gl_FragColor=c;\n#include <colorspace_fragment>\n}',
    }));
    this.badges.frustumCulled = false; this.badges.renderOrder = 10;
    this.factory.add(this.badges);

    // blob shadows / contact darkening under machines
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 8, 32, 32, 32);
    gr.addColorStop(0, 'rgba(40,25,10,.55)'); gr.addColorStop(1, 'rgba(40,25,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), T.maxMachines);
    this.blobs.frustumCulled = false; this.blobs.count = 0;
    this.factory.add(this.blobs);
    this.vis = new Map();
    this.dying = [];
    this.cargo = [];
    this.cargoMesh = this.inst(droneGeo(C.yellow, true), 12, this.matI, false);
  }

  setSim(sim) {
    if (!this.world || this.variant !== sim.site.variant) {
      if (this.world) { this.scene.remove(this.world.root); this.world.root.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); }); }
      this.world = buildWorld(this.scene, sim.site, { ...this.q, shadows: !!this.q.shadows });
      this.world.sea.material.uniforms.uSun.value.copy(this.sunDir);
      this.variant = sim.site.variant;
      if (this.deposits) { this.factory.remove(this.deposits); this.deposits.geometry.dispose(); }
      this.depGeos = sim.site.nodes.map((n, i) => depositGeo(n.ore, i));
      this.depKey = null;
      this.deposits = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
      this.deposits.receiveShadow = true; this.deposits.castShadow = !!this.q.shadows;
      this.factory.add(this.deposits);
    }
    const h = sim.site.hub;
    this.complex.root.position.set(wx(h.x + h.w / 2), 0, wx(h.z + h.h / 2));
    this.sim = sim;
    this.vis.clear(); this.dying = []; this.cargo = [];
    this.rev = -1;
    this.smoke.clear(); this.sparks.clear();
    this.complex.reset();
    this.syncComplex(false);
    for (const m of sim.machines) this.vis.set(m, this.newVis(m, 1));
  }
  kindOf(m) { const id = MACHINES[m.type].id; return id === 'drill' && m.outItem === I.crude ? 'pump' : id; }
  newVis(m, age = 0) { return { m, kind: this.kindOf(m), age, phase: Math.random() * 10, spin: Math.random() * 6, act: 0, puff: Math.random(), flash: 0, yaw: rotY(m.rot), bad: 0 }; }

  syncComplex(animate = true) {
    const s = this.sim, cx_ = this.complex;
    if (this.cinematic) return;
    const stage = s.ready ? 5 : Math.min(5, s.phase);
    const encore = s.phase >= PHASES.length;
    let shown = stage, car = 0;
    const frac = s.goals.reduce((a, [, n], i) => a + s.goal[i] / n, 0) / s.goals.length;
    if (encore && !s.ready) { shown = 2 + Math.min(2, Math.floor(frac * 3)); car = Math.floor(frac * 5); }
    else if (s.phase === 4 && !s.ready) car = Math.min(4, 1 + Math.floor(frac * 4));
    if (s.ready) car = 5;
    const paint = s.launches % 5;
    if (cx_.paint !== paint) cx_.setPaint(paint);
    cx_.setStage(shown, animate);
    cx_.setCar(car, animate);
    cx_.parkCar(false);
  }

  rebuildDeposits() {
    const sim = this.sim, key = sim.site.nodes.map((n) => (sim.occ[cellOf(n.x, n.z)] ? 1 : 0)).join('') + sim.phase;
    if (key === this.depKey) return;
    this.depKey = key;
    const k = new Kit();
    sim.site.nodes.forEach((n, i) => {
      const used = key[i] === '1', locked = sim.phase < ORE_PHASE[n.ore];
      k.add(this.depGeos[i], locked ? '#b8b0a8' : '#ffffff', wx(n.x + 1), 0, wx(n.z + 1), 0.95, used ? 0.25 : 0.95, 0.95, 0, i * 1.3);
    });
    this.deposits.geometry.dispose();
    this.deposits.geometry = k.build();
  }
  rebuildBelts() {
    this.rebuildDeposits();
    const sim = this.sim, B = new BeltMesh(), k = B.k;
    const express = sim.has(0), rail = express ? '#e0603a' : '#aab3bd';
    for (let c = 0; c < N; c++) {
      const t = sim.tiles[c];
      if (!t) continue;
      const x = wx(cx(c) + 0.5), z = wx(cz(c) + 0.5);
      if (t.kind === BELT) {
        const from = t.from < 0 ? t.dir : t.from;
        const e = B.strip(x, z, from, t.dir, BELT_Y);
        B.rails(e, 0.36, rail);
        k.matte().box(0.5, BELT_Y - 0.02, 0.5, x, 0, z, C.darker, 0);
        if (t.from < 0) k.paint().box(Math.abs(DZ[t.dir]) * 0.8 + 0.08, 0.24, Math.abs(DX[t.dir]) * 0.8 + 0.08, x - DX[t.dir] * 0.47, 0.08, z - DZ[t.dir] * 0.47, C.yellow, 0);
      } else if (t.kind === BRIDGE) {
        B.rails(B.strip(x, z, t.dir, t.dir, BELT_Y), 0.36, rail);
        B.rails(B.strip(x, z, t.dir2, t.dir2, BELT_Y, 0.62, 0.32), 0.32, C.orange);
      } else {
        k.paint().box(0.96, 0.26, 0.96, x, 0, z, C.teal, 0.06);
        k.matte().box(0.7, 0.03, 0.7, x, 0.26, z, C.darker, 0);
        for (const [kk, bit] of [[0, 0], [1, 1], [3, 2]]) {
          if (bit && !(t.dir2 & bit)) continue;
          k.push(x, 0.3, z, rotY((t.dir + kk) & 3));
          k.glow(0.8).prism([[0.12, -0.16], [0.36, 0], [0.12, 0.16]], 0.03, 0, 0, 0, C.yellow, 0, 0, -Math.PI / 2);
          k.pop();
        }
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.paint().box(0.16, 0.5, 0.16, x + a * 0.4, 0, z + b * 0.4, C.cream, 0.03);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setIndex(B.idx);
    this.belts.geometry.dispose(); this.belts.geometry = g;
    this.rails.geometry.dispose(); this.rails.geometry = k.build();
  }

  // ------------------------------------------------------------ effects
  burst(x, y, z, n, color, { speed = 3, up = 3, size = 0.12, life = F.sparkLifeSec, grav = 9, glow = 3 } = {}) {
    if (!F.on.sparks) return;
    _c.set(color);
    n = Math.ceil(n * Math.max(0.5, this.q.fx));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.8);
      this.sparks.add({ x, y, z, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.7), s0: size, s1: 0.02, r: _c.r * glow, g: _c.g * glow, b: _c.b * glow, grav, drag: 1.5, floor: 0.05 });
    }
  }
  dust(x, z, n = F.dustCount, rad = 1, color = '#d9c3a0') {
    if (!F.on.dust) return;
    _c.set(color);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + Math.random() * 0.5, s = 1.5 + Math.random() * 1.5;
      this.smoke.add({ x: x + Math.cos(a) * rad * 0.8, y: 0.2, z: z + Math.sin(a) * rad * 0.8, vx: Math.cos(a) * s, vy: 0.4 + Math.random() * 0.6, vz: Math.sin(a) * s, life: F.dustLifeSec * (0.7 + Math.random() * 0.6), s0: 0.3, s1: 0.75, r: _c.r, g: _c.g, b: _c.b, a: 0.55, drag: 4 });
    }
  }
  ring(x, z, color = '#ffd27a', size = 3, life = 0.5) {
    const m = new THREE.Mesh(size > 6 ? this.ringThin : this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(x, 0.12, z); m.renderOrder = 4;
    this.scene.add(m);
    this.rings.push({ m, t: 0, size, life });
  }
  kick(a) { if (F.on.shake) this.trauma = Math.min(1, this.trauma + a); }

  onEvent(e) {
    if (e.e === 'put') {
      const v = this.newVis(e.m, 0); v.flash = 1; this.vis.set(e.m, v);
      const x = wx(e.m.x + 1), z = wx(e.m.z + 1);
      this.dust(x, z); this.burst(x, 0.4, z, F.sparkCount, '#ffcf80', { speed: 3.5 });
      this.ring(x, z, '#ffb860', 2.2, 0.35);
    } else if (e.e === 'del') {
      const v = this.vis.get(e.m);
      if (v) { this.vis.delete(e.m); v.die = 0; this.dying.push(v); }
      const x = wx(e.m.x + 1), z = wx(e.m.z + 1);
      this.dust(x, z, 12, 1, '#bfb2a0'); this.burst(x, 0.8, z, F.sparkCount, '#ffb070');
    } else if (e.e === 'unbelt') {
      if (Math.random() < 0.5) this.dust(wx(cx(e.c) + 0.5), wx(cz(e.c) + 0.5), 2, 0.3);
    } else if (e.e === 'belt') {
      e.cells.forEach((c, i) => { if (i % 2 === 0 || i === e.cells.length - 1) this.pops.push({ c, t: -Math.min(F.placeStaggerMaxSec, i * F.placeStaggerSec) }); });
    } else if (e.e === 'rot') {
      const v = this.vis.get(e.m); if (v) { v.age = 0.45; }
    } else if (e.e === 'got') {
      if (e.from && this.cargo.length < 10 && !this.cargo.some((d) => d.from === e.from && d.t < 0.5)) {
        this.cargo.push({ from: e.from, t: 0, x: wx(e.from.x + 1), z: wx(e.from.z + 1) });
      }
    }
  }

  // ------------------------------------------------------------ overlays
  initOverlay() {
    this.rings = []; this.pops = [];
    this.ringGeo = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
    this.ringThin = new THREE.RingGeometry(0.975, 1, 96).rotateX(-Math.PI / 2);
    const ov = (this.overlay = new THREE.Group());
    this.scene.add(ov);
    const basic = (color, o) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false });
    this.ghost = new THREE.Group();
    this.ghostMat = new THREE.MeshLambertMaterial({ color: '#7dffb0', emissive: '#1d6a40', transparent: true, opacity: 0.6, depthWrite: false });
    this.ghostMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMat);
    this.ghostMesh.renderOrder = 8;
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), basic('#7dffb0', 0.35));
    this.pad.position.y = 0.06;
    const arrow = new THREE.Shape([[0.75, 0], [0.35, 0.36], [0.35, 0.14], [-0.1, 0.14], [-0.1, -0.14], [0.35, -0.14], [0.35, -0.36]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.arrowGeo = new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2);
    this.arrow = new THREE.Mesh(this.arrowGeo, new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.95, depthTest: false }));
    this.arrow.renderOrder = 12;
    this.ghost.add(this.ghostMesh, this.pad);
    this.ghost.visible = this.arrow.visible = false;
    ov.add(this.ghost, this.arrow);

    const chev = new THREE.ShapeGeometry(new THREE.Shape([[0.4, 0], [0, 0.4], [-0.25, 0.4], [0.12, 0], [-0.25, -0.4], [0, -0.4]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2);
    const tile = new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2);
    const mk = (geo, n, o, order = 9) => {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: o, depthWrite: false, depthTest: false, toneMapped: false }), n);
      im.setColorAt(0, _c.set('#fff')); im.count = 0; im.frustumCulled = false; im.renderOrder = order; ov.add(im); return im;
    };
    this.pathTiles = mk(tile, 200, 0.55);
    this.pathArrows = mk(chev, 200, 0.95, 10);
    this.marks = mk(tile, 400, 0.4);
    this.hintArrows = mk(chev, 300, 0.9, 7);
    this.popMesh = mk(tile, 200, 0.5, 7);
    this.popMesh.material.blending = THREE.AdditiveBlending;
    // square selection frame
    const L = 1.08, l2 = 0.5, t = 0.1;
    const fk = new Kit();
    for (const a of [-1, 1]) for (const b of [-1, 1]) { fk.box(l2, 0.05, t, a * (L - l2 / 2), 0, b * L, '#fff', 0); fk.box(t, 0.05, l2, a * L, 0, b * (L - l2 / 2), '#fff', 0); }
    this.sel = new THREE.Mesh(fk.build(), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false }));
    this.sel.renderOrder = 11; this.sel.visible = false; ov.add(this.sel);
    this.hoverBox = new THREE.Mesh(this.sel.geometry, new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0.55, depthTest: false }));
    this.hoverBox.renderOrder = 11; this.hoverBox.visible = false; ov.add(this.hoverBox);
    this.hints = new THREE.Group(); ov.add(this.hints);
    this.hintMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: true, uniforms: { uT: shared.uTime },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vY=position.y; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform float uT; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float scan=.5+.5*sin(vY*14.-uT*5.); float a=.16+.55*f*f+.08*scan+.06*sin(uT*4.); gl_FragColor=vec4(mix(vec3(1.,.62,.1),vec3(1.,.9,.55),f),min(a,.85)); }',
    });
    this.hintBase = new THREE.MeshBasicMaterial({ color: '#ffc23e', transparent: true, opacity: 0.45, depthWrite: false });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 9, 12, 1, true).translate(0, 7.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: shared.uTime, uC: { value: new THREE.Color('#ffc94a') } },
      vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 vU; uniform float uT; uniform vec3 uC; void main(){ float a=(1.-vU.y)*(.35+.15*sin(vU.y*30.-uT*5.)); gl_FragColor=vec4(uC*a*.7,1.); }',
    }));
    this.beacon.visible = false; ov.add(this.beacon);
    // crew drones
    this.crew = CREW.map((c) => {
      const g = new THREE.Group();
      const d = new THREE.Mesh(droneGeo(c), this.mat); d.scale.setScalar(1.8); d.position.y = 3.2; g.add(d);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthTest: false }));
      ring.position.y = 0.1; ring.renderOrder = 11; g.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.5, 3, 12, 1, true).translate(0, 1.6, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      g.add(beam);
      g.visible = false; this.scene.add(g);
      return g;
    });
  }

  showGhost(g) {
    this.ghost.visible = !!g;
    this.arrow.visible = !!g && hasOutput(g.type);
    if (!g) return;
    const n = this.sim.nodeAt(cellOf(Math.max(0, Math.min(SIZE - 1, g.x)), Math.max(0, Math.min(SIZE - 1, g.z))));
    const id = MACHINES[g.type].id === 'drill' && n?.ore === I.crude ? 'pump' : MACHINES[g.type].id;
    this.ghostMesh.geometry = machineModel(id).body;
    this.ghostTarget = g;
    if (!this.ghostOn) this.ghost.position.set(wx(g.x + 1), 0, wx(g.z + 1));
    this.ghostOn = true;
    this.ghostMesh.rotation.y = rotY(g.rot);
    const col = g.ok ? '#7dffb0' : '#ff6a5a';
    this.ghostMat.color.set(col); this.ghostMat.emissive.set(g.ok ? '#1d6a40' : '#7a1a10'); this.pad.material.color.set(col);
    this.placeArrow(g.x, g.z, g.rot);
  }
  hideGhost() { this.ghost.visible = false; this.arrow.visible = false; this.ghostOn = false; }
  placeArrow(x, z, rot) {
    const [px, pz] = port(x, z, rot);
    this.arrow.visible = true;
    this.arrow.position.set(wx(px + 0.5) - DX[rot] * 0.2, 0.5, wx(pz + 0.5) - DZ[rot] * 0.2);
    this.arrow.rotation.y = rotY(rot);
    this.arrowBase = this.arrow.position.clone(); this.arrowDir = rot;
  }
  fillPath(tiles, arrows, cells, color) {
    let n = 0;
    _c.set(color);
    for (const { c, dir } of cells) {
      if (n >= tiles.instanceMatrix.count) break;
      _m.compose(_p.set(wx(cx(c) + 0.5), 0.42, wx(cz(c) + 0.5)), _q.setFromAxisAngle(UP, rotY(dir)), _s.set(1, 1, 1));
      tiles.setMatrixAt(n, _m); tiles.setColorAt(n, arrows ? _c.clone().multiplyScalar(0.35) : _c);
      if (arrows) { arrows.setMatrixAt(n, _m); arrows.setColorAt(n, _c); }
      n++;
    }
    for (const im of [tiles, arrows]) if (im) { im.count = n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
  }
  showPath(cells, ok = true) { this.fillPath(this.pathTiles, this.pathArrows, cells || [], ok ? '#5dffa0' : '#ff5a4a'); }
  showMarks(cells, color = '#ff5a4a') { this.fillPath(this.marks, null, (cells || []).map((c) => ({ c, dir: 0 })), color); }
  select(m, cell) {
    this.sel.visible = !!(m || cell != null);
    if (m) { this.sel.position.set(wx(m.x + 1), 0.1, wx(m.z + 1)); this.sel.scale.setScalar(1); if (hasOutput(m.type)) this.placeArrow(m.x, m.z, m.rot); else this.arrow.visible = false; }
    else { this.arrow.visible = false; if (cell != null) { this.sel.position.set(wx(cx(cell) + 0.5), 0.3, wx(cz(cell) + 0.5)); this.sel.scale.setScalar(0.5); } }
  }
  hover(m) { this.hoverBox.visible = !!m; if (m) this.hoverBox.position.set(wx(m.x + 1), 0.1, wx(m.z + 1)); }
  showHint(plan) {
    this.hints.clear();
    const cells = [];
    let first = null;
    for (const o of plan || []) {
      if (o.t === 'put') {
        const n = this.sim.nodeAt(cellOf(o.x, o.z));
        const id = MACHINES[o.k].id === 'drill' && n?.ore === I.crude ? 'pump' : MACHINES[o.k].id;
        const m = new THREE.Mesh(machineModel(id).body, this.hintMat);
        m.position.set(wx(o.x + 1), 0, wx(o.z + 1)); m.rotation.y = rotY(o.d); m.renderOrder = 7;
        this.hints.add(m);
        const base = new THREE.Mesh(this.pad.geometry, this.hintBase); base.position.set(m.position.x, 0.08, m.position.z); base.renderOrder = 6; this.hints.add(base);
        first ||= m.position;
      } else if (o.t === 'belt') {
        let c = o.c;
        for (const d of o.dirs) { cells.push({ c, dir: d }); first ||= new THREE.Vector3(wx(cx(c)), 0, wx(cz(c))); c = step(c, d); if (c < 0) break; }
      }
    }
    let n = 0;
    for (const { c, dir } of cells.slice(0, 300)) {
      _m.compose(_p.set(wx(cx(c) + 0.5), 0.4, wx(cz(c) + 0.5)), _q.setFromAxisAngle(UP, rotY(dir)), _s.set(0.9, 1, 0.9));
      this.hintArrows.setMatrixAt(n, _m); this.hintArrows.setColorAt(n++, _c.set('#ffd75e'));
    }
    this.hintArrows.count = n; this.hintArrows.instanceMatrix.needsUpdate = true; this.hintArrows.instanceColor.needsUpdate = true;
    this.beacon.visible = !!first;
    if (first) this.beacon.position.copy(first);
  }

  // ------------------------------------------------------------ camera
  lookAt(x, z, dist, snap = false) {
    const c = this.cam;
    c.tx = x; c.tz = z; if (dist) c.tdist = dist;
    c.vx = c.vz = 0;
    if (snap) { c.x = c.tx; c.z = c.tz; c.dist = c.tdist; c.yaw = c.tyaw; }
  }
  clampCam() {
    const c = this.cam, L = HALF + 2;
    c.tx = Math.max(-L, Math.min(L, c.tx)); c.tz = Math.max(-L, Math.min(L, c.tz));
    c.tdist = Math.max(F.camMinDist, Math.min(F.camMaxDist, c.tdist));
  }
  panBy(dx, dz) {
    // screen-space ground delta → world
    const c = this.cam, s = Math.sin(c.yaw), k = Math.cos(c.yaw);
    c.tx += dx * k + dz * s; c.tz += -dx * s + dz * k;
    this.clampCam();
  }
  updateCamera(dt) {
    const c = this.cam, cam = this.camera;
    if (this.override) {
      const o = this.override;
      cam.position.copy(o.pos); cam.up.set(0, 1, 0); cam.lookAt(o.at);
      if (o.roll) cam.rotateZ(o.roll);
      if (cam.fov !== (o.fov || 45)) { cam.fov = o.fov || 45; cam.updateProjectionMatrix(); }
    } else {
      if (c.vx || c.vz) {
        c.tx += c.vx * dt; c.tz += c.vz * dt; this.clampCam();
        const d = Math.exp(-F.camInertiaDecayK * dt); c.vx *= d; c.vz *= d;
        if (Math.hypot(c.vx, c.vz) < 0.05) c.vx = c.vz = 0;
      }
      const a = 1 - Math.exp(-(c.k || F.camFollowK) * dt);
      c.x += (c.tx - c.x) * a; c.z += (c.tz - c.z) * a;
      c.dist += (c.tdist - c.dist) * (1 - Math.exp(-(c.k || F.camZoomK) * dt));
      c.yaw += (c.tyaw - c.yaw) * (1 - Math.exp(-(c.k || F.camRotateK) * dt));
      const u = Math.min(1, Math.max(0, (c.dist - F.camMinDist) / (F.camMaxDist - F.camMinDist)));
      const pitch = THREE.MathUtils.degToRad(c.pitch ?? F.camPitchNearDeg + (F.camPitchFarDeg - F.camPitchNearDeg) * u);
      const hd = Math.cos(pitch) * c.dist;
      cam.position.set(c.x + Math.sin(c.yaw) * hd, Math.sin(pitch) * c.dist + (c.lift || 0), c.z + Math.cos(c.yaw) * hd);
      cam.up.set(0, 1, 0);
      cam.lookAt(c.x, c.lift || 0, c.z);
      if (cam.fov !== this.baseFov) { cam.fov = this.baseFov; cam.updateProjectionMatrix(); }
    }
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.shake;
    if (s > 0.0001) {
      const t = this.time * 38, amp = THREE.MathUtils.degToRad(F.shakeMaxDeg) * s * 1.5;
      cam.rotateX((Math.sin(t) + Math.sin(t * 1.7 + 1)) * 0.5 * amp);
      cam.rotateY((Math.sin(t * 1.3 + 2) + Math.sin(t * 2.3)) * 0.5 * amp);
      cam.rotateZ(Math.sin(t * 0.9 + 4) * amp);
    }
    cam.updateMatrixWorld();
  }
  // Ground intersection under a screen point → grid coords (float).
  pick(sx, sy, h = 0) {
    _p.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const o = this.camera.position;
    if (_p.y > -1e-4) return null;
    const t = (h - o.y) / _p.y;
    return { x: o.x + _p.x * t + HALF, z: o.z + _p.z * t + HALF };
  }
  // Pick a machine by its volume so tall buildings are easy to click.
  pickMachine(sx, sy) {
    const o = this.camera.position;
    const d = new THREE.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.camera).sub(o).normalize();
    const ray = new THREE.Ray(o, d), box = new THREE.Box3(), hit = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const m of this.sim.machines) {
      const top = Math.min(1.6, this.kinds[this.kindOf(m)].model.top * 0.7);
      box.min.set(wx(m.x) + 0.15, 0, wx(m.z) + 0.15); box.max.set(wx(m.x + 2) - 0.15, top, wx(m.z + 2) - 0.15);
      if (ray.intersectBox(box, hit)) { const dd = hit.distanceToSquared(o); if (dd < bd) { bd = dd; best = m; } }
    }
    return best;
  }
  toScreen(x, y, z, out = {}) {
    _p.set(x, y, z).project(this.camera);
    out.x = (_p.x * 0.5 + 0.5) * this.w; out.y = (-_p.y * 0.5 + 0.5) * this.h; out.on = _p.z < 1 && _p.z > -1;
    return out;
  }

  // ------------------------------------------------------------ frame
  drawFactory(dt, alpha) {
    const sim = this.sim;
    if (sim.dirty) sim.rebuild();
    if (this.rev !== sim.rev || this.revUp !== sim.upgrades * 10000 + sim.phase) {
      this.rev = sim.rev; this.revUp = sim.upgrades * 10000 + sim.phase;
      this.rebuildBelts();
      const live = new Set(sim.machines);
      for (const [m, v] of this.vis) if (!live.has(m)) { this.vis.delete(m); v.die = 0; this.dying.push(v); }
      for (const m of sim.machines) if (!this.vis.has(m)) this.vis.set(m, this.newVis(m, 0));
    }
    for (const k of Object.values(this.kinds)) { k.body.count = 0; for (const p of k.parts) p.im.count = 0; }
    const boost = sim.boosting();
    let nb = 0, nblob = 0;
    const fx = this.q.fx;
    const draw = (v) => {
      const K = this.kinds[v.kind], m = v.m;
      if (K.body.count >= K.max) return;
      const x = wx(m.x + 1), z = wx(m.z + 1);
      if (this.cutaway && this.cutaway(x, z)) return;
      let sy = 1, sxz = 1, y = 0;
      if (v.die !== undefined) { const u = v.die / F.removeSec; sy = sxz = Math.max(0.01, 1 - u * u); y = -u * 0.3; }
      else if (v.age < 1) {
        v.age = Math.min(1, v.age + dt / F.placeDropSec);
        if (F.on.squash) {
          const u = v.age, w = Math.sin(u * Math.PI * 2.5) * (1 - u) * F.placeSquash;
          sy = (0.6 + 0.4 * Math.min(1, u * 4)) * (1 + w); sxz = (0.8 + 0.2 * Math.min(1, u * 4)) * (1 - w * 0.6);
        }
      }
      const target = rotY(m.rot); let dyaw = target - v.yaw;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      v.yaw += dyaw * (1 - Math.exp(-18 * dt));
      const status = sim.shown(m, F.workingGraceTicks), working = status === ST.work && v.die === undefined;
      v.act += ((working ? 1 : 0) - v.act) * (1 - Math.exp(-5 * dt));
      v.spin += dt * v.act * (boost ? 2.2 : 1) * (0.4 + 0.6 * sim.power / 100);
      if (working && v.kind === 'drill') y += Math.sin(this.time * 50 + v.phase) * 0.012;
      _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, v.yaw), _s.set(sxz, sy, sxz));
      const i = K.body.count++;
      K.body.setMatrixAt(i, _m);
      v.flash = Math.max(0, v.flash - dt / (F.flashSec * 3));
      const f = 1 + v.flash * 1.5 * this.flash * (F.on.flash ? 1 : 0);
      if (boost && working) _c.setRGB(f * 1.25, f * 1.05, f * 0.85); else _c.setRGB(f, f, f);
      K.body.setColorAt(i, _c);
      const flick = v.kind === 'smelter' ? 0.8 + 0.25 * Math.sin(this.time * 9 + v.phase) * Math.sin(this.time * 5.3 + v.phase) : 1;
      K.body.geometry.attributes.iglow.setX(i, (0.15 + 0.85 * v.act) * flick);
      for (const p of K.parts) {
        let [px, py, pz] = p.at; _e.set(0, 0, 0); _s.set(1, 1, 1);
        const t = v.spin;
        switch (p.anim) {
          case 'drill': _e.y = t * 9; py += Math.sin(t * 3) * 0.12; break;
          case 'spin': _e.y = t * (v.kind === 'generator' ? 14 : 2.5); break;
          case 'nod': _e.z = Math.sin(t * 2.6) * 0.28; break;
          case 'press': pz += Math.sin(t * 2.2) * 0.35; py -= Math.max(0, Math.sin(t * 8.8)) * 0.14; break;
          case 'hover': py += Math.sin(this.time * 2 + v.phase) * 0.12 + v.act * 0.5; _e.y = this.time * 0.6 + v.phase; if (this.cargo.some((d) => d.from === m)) _s.set(0, 0, 0); break;
          case 'flame': { const s = v.act * (0.8 + 0.3 * Math.sin(this.time * 23 + v.phase) + 0.15 * Math.sin(this.time * 37)); _s.set(s, s * 1.2, s); break; }
          case 'scan': py += Math.sin(t * 3) * 0.3; _e.y = t * 4; break;
        }
        _m2.compose(_p.set(px, py, pz), _q.setFromEuler(_e), _s).premultiply(_m);
        const j = p.im.count++;
        p.im.setMatrixAt(j, _m2);
        p.im.geometry.attributes.iglow.setX(j, 0.2 + v.act);
      }
      if (v.die !== undefined) return;
      this.blobs.setMatrixAt(nblob++, _m2.makeTranslation(x, 0.03, z));
      // ambient effects
      const M = K.model;
      if (working && dt > 0) {
        v.puff -= dt * fx * (boost ? 2 : 1);
        if (v.puff <= 0) {
          if (M.smoke.length) {
            const s = M.smoke[(Math.random() * M.smoke.length) | 0];
            _p.set(s[0], s[1], s[2]).applyMatrix4(_m);
            const dark = v.kind === 'drill' || v.kind === 'refinery', g = M.steam ? 0.8 : dark ? 0.22 : 0.36;
            this.smoke.add({ x: _p.x, y: _p.y, z: _p.z, vx: 0.5 + Math.random() * 0.3, vy: 1.1 + Math.random() * 0.5, vz: 0.2 + Math.random() * 0.2, life: 2.4 + Math.random(), s0: v.kind === 'drill' ? 0.12 : 0.22, s1: M.steam ? 1.1 : v.kind === 'drill' ? 0.45 : 0.8, r: g, g: g * 0.97, b: g * 0.95, a: M.steam ? 0.5 : 0.5, fin: 4 });
            v.puff = (v.kind === 'drill' ? 0.9 : 0.38) + Math.random() * 0.3;
          } else v.puff = 0.5 + Math.random();
          if (M.spark && Math.random() < 0.6) { _p.set(...M.spark).applyMatrix4(_m); this.burst(_p.x, _p.y, _p.z, 4, v.kind === 'fabricator' ? '#c49bff' : '#ffc060', { speed: 1.6, up: 2, size: 0.07 }); }
        }
        if (M.fire) { _p.set(...M.fire).applyMatrix4(_m); this.sparks.glow(_p.x, _p.y + 0.2, _p.z, 1.7, 1.0, 0.42, 0.1, 0.22 * flick); }
      }
      if (boost && working) this.sparks.glow(x, 1, z, 1.8, 1, 0.6, 0.2, 0.12 + 0.05 * Math.sin(this.time * 10 + v.phase));
      // badges only after a sustained problem
      let b = -1;
      // Back-pressure on a connected belt is normal; only flag real problems.
      if (status === ST.starved) b = 0;
      else if (status === ST.blocked) b = !m.outs.length ? 3 : m.outs.every((o) => o.m ? !sim.accepts(o.m, m.outItem) : o.lane && deadEnd(o.lane)) ? 1 : -1;
      else if (status === ST.nopower || (working && sim.power < 60 && v.phase < 3)) b = 2;
      if ((v.jamT = (v.jamT || 0) - dt) <= 0) { v.jamT = 1; v.jam = hasInput(m.type) && sim.jamAt(m) >= 0; }
      if (v.jam) { b = 1; v.bad = Math.max(v.bad, 1); }
      if (b < 0) v.bad = Math.max(0, v.bad - dt * 3); else v.bad += dt;
      if (b >= 0 && v.bad > (b === 0 ? 4 : 0.6) && this.showBadges !== false) {
        this.badgeAttr.setXYZW(nb++, x, M.top + 0.5 + Math.sin(this.time * 4 + v.phase) * 0.08, z, b);
      }
    };
    for (const v of this.vis.values()) draw(v);
    for (const v of this.dying) { v.die += dt; draw(v); }
    this.dying = this.dying.filter((v) => v.die < F.removeSec);
    for (const k of Object.values(this.kinds)) for (const im of [k.body, ...k.parts.map((p) => p.im)]) {
      im.visible = im.count > 0;
      if (im.count) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.geometry.attributes.iglow.needsUpdate = true; }
    }
    this.badges.geometry.instanceCount = nb; this.badgeAttr.needsUpdate = true;
    this.badges.material.uniforms.uS.value = Math.max(0.7, Math.min(1.5, this.cam.dist / 28));
    this.blobs.count = nblob; this.blobs.instanceMatrix.needsUpdate = true;

    // items
    for (const im of this.items) im.count = 0;
    const adv = sim.beltSpeed() * alpha, pt = [0, 0];
    for (const l of sim.order) {
      if (!l.items.length) continue;
      const t = l.tile, x = wx(cx(t.c) + 0.5), z = wx(cz(t.c) + 0.5);
      const moving = l.moving === sim.tick;
      const from = t.kind === BELT ? (t.from < 0 ? t.dir : t.from) : l.dir;
      for (let i = 0; i < l.items.length; i++) {
        const it = l.items[i], im = this.items[it.id];
        if (im.count >= 700) continue;
        const u = t.kind === SPLIT ? 0.5 : Math.min(1, (it.p + (moving ? adv : 0)) / 1000);
        beltPoint(from, l.dir, u, pt);
        let y = BELT_Y + 0.01;
        if (t.kind === BRIDGE && l.dir & 1) y += Math.sin(u * Math.PI) * 0.62;
        if (t.kind === SPLIT) { y += 0.06; if (i) continue; }
        const j = im.count++;
        const a = im.instanceMatrix.array, o = j * 16, s = 1.4;
        const cs = l.dir & 1 ? 0 : s, sn = l.dir & 1 ? s : 0;
        a[o] = cs; a[o + 2] = sn; a[o + 5] = s; a[o + 8] = -sn; a[o + 10] = cs;
        a[o + 12] = x + pt[0]; a[o + 13] = y; a[o + 14] = z + pt[1];
      }
    }
    for (const im of this.items) { im.visible = im.count > 0; if (im.visible) im.instanceMatrix.needsUpdate = true; }
    this.beltTex.offset.y -= (dt * sim.beltSpeed() * (1000 / T.tickMs)) / 1000 * (this.simRunning === false ? 0 : 1);

    // cargo drones
    const hub = this.complex.root.position;
    let nd = 0;
    for (const d of this.cargo) {
      d.t += dt / 2.6;
      const u = d.t < 0.5 ? d.t * 2 : 2 - d.t * 2, e = u * u * (3 - 2 * u);
      _p.set(d.x + (hub.x - d.x) * e, 1.6 + Math.sin(e * Math.PI) * 5 + e, d.z + (hub.z - d.z) * e);
      _q.setFromAxisAngle(UP, Math.atan2(-(hub.z - d.z), hub.x - d.x) + (d.t > 0.5 ? Math.PI : 0));
      this.cargoMesh.setMatrixAt(nd++, _m.compose(_p, _q, _s.set(1.3, 1.3, 1.3)));
    }
    this.cargo = this.cargo.filter((d) => d.t < 1);
    this.cargoMesh.count = nd; this.cargoMesh.instanceMatrix.needsUpdate = true;
  }

  drawOverlay(dt) {
    if (this.ghost.visible && this.ghostTarget) {
      const a = 1 - Math.exp(-F.ghostFollowK * dt), g = this.ghost.position;
      g.x += (wx(this.ghostTarget.x + 1) - g.x) * a; g.z += (wx(this.ghostTarget.z + 1) - g.z) * a;
    }
    if (this.arrow.visible && this.arrowBase) {
      const o = Math.sin(this.time * 7) * 0.1;
      this.arrow.position.set(this.arrowBase.x + DX[this.arrowDir] * o, 0.5, this.arrowBase.z + DZ[this.arrowDir] * o);
    }
    this.hintBase.opacity = 0.35 + Math.sin(this.time * 4) * 0.15;
    this.hintArrows.material.opacity = 0.65 + Math.sin(this.time * 4) * 0.25;
    for (const r of this.rings) {
      r.t += dt / r.life;
      const e = 1 - Math.pow(1 - Math.min(1, r.t), 3);
      r.m.scale.setScalar(0.3 + e * r.size); r.m.material.opacity = (1 - Math.min(1, r.t)) * 0.6;
      if (r.t >= 1) { this.scene.remove(r.m); r.m.material.dispose(); }
    }
    this.rings = this.rings.filter((r) => r.t < 1);
    let n = 0;
    for (const p of this.pops) {
      p.t += dt;
      if (p.t < 0 || n >= 200) continue;
      const u = Math.min(1, p.t / 0.3), s = 1.25 - u * 0.4;
      this.popMesh.setMatrixAt(n, _m.compose(_p.set(wx(cx(p.c) + 0.5), 0.35 + u * 0.1, wx(cz(p.c) + 0.5)), _q.identity(), _s.set(s, 1, s)));
      this.popMesh.setColorAt(n++, _c.setRGB(1, 0.85, 0.5).multiplyScalar(1 - u));
    }
    this.pops = this.pops.filter((p) => p.t < 0.3);
    this.popMesh.count = n;
    if (n) { this.popMesh.instanceMatrix.needsUpdate = true; this.popMesh.instanceColor.needsUpdate = true; }
    for (const g of this.crew) if (g.visible) { g.children[0].position.y = 3.2 + Math.sin(this.time * 3 + g.id) * 0.15; }
  }

  frame(dt, alpha = 0, simDt = dt) {
    this.time += dt;
    shared.uTime.value = this.time;
    this.updateCamera(dt);
    if (this.sim) {
      if (!this.hideFactory) this.drawFactory(simDt, alpha);
      this.syncComplex(true);
    }
    this.complex.update(dt, this.time);
    this.drawOverlay(dt);
    this.smoke.update(dt); this.sparks.update(dt);
    this.sky.position.copy(this.camera.position);
    if (this.world) {
      const ring = this.world.ring, o = 1 - Math.min(1, Math.max(0, (this.camera.position.y - 70) / 80));
      ring.visible = o > 0;
      for (const m of ring.children) m.material.opacity = o;
    }
    if (!this.cinematic || !this.inSpace) {
      const fx = this.override ? this.override.at.x : this.cam.x, fz = this.override ? this.override.at.z : this.cam.z;
      const snap = 68 / (this.q.shadows || 1024) * 8;
      const tx = Math.round(Math.max(-20, Math.min(20, fx)) / snap) * snap, tz = Math.round(Math.max(-20, Math.min(20, fz)) / snap) * snap;
      this.sun.target.position.set(tx, 0, tz);
      this.sun.position.set(tx, 0, tz).addScaledVector(this.sunDir, 80);
    }
    this.render();
  }
  render() {
    if (this.post) this.post.render(this.scene, this.camera);
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
  }
}
