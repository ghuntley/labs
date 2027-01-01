// The launch complex: intake apron, pad, tower, garage, rocket and roadster.
import * as THREE from 'three';
import { Kit, surfaceMaterial } from './geo.js';
import { C, rocketGeos, CAR_MOUNT_Y } from './models.js';
import { carGeos, PAINTS } from './car.js';
import { feel as F } from './tuning.js';

const PI = Math.PI;
export const PAD = new THREE.Vector3(-1.2, 1.6, -1.0);
export const GARAGE = new THREE.Vector3(2.45, 0.5, 2.45);

function mesh(geo, mat, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

function apron() {
  const k = new Kit();
  k.matte().box(10, 0.3, 10, 0, 0, 0, C.concreteD, 0.08);
  k.box(9.7, 0.12, 9.7, 0, 0.28, 0, '#cfc8ba', 0.04);
  // intake bays on every edge cell
  for (let s = 0; s < 4; s++) {
    k.push(0, 0, 0, (s * PI) / 2);
    k.paint().box(0.7, 0.62, 9.0, 4.6, 0.3, 0, C.navy, 0.08);
    k.box(0.8, 0.12, 9.1, 4.6, 0.9, 0, C.orange, 0.04);
    for (let i = 0; i < 8; i++) {
      const z = -3.5 + i;
      k.matte().box(0.06, 0.36, 0.7, 4.95, 0.36, z, '#14161b', 0);
      k.glow(1.6).box(0.07, 0.06, 0.5, 4.96, 0.78, z, '#ffd27a', 0);
    }
    k.pop();
    if (s === 0) continue; // keep the view of the showroom corner clear
    k.push(0, 0, 0, (s * PI) / 2);
    k.paint().box(1.1, 1.3, 1.1, 4.4, 0.3, 4.4, C.cream, 0.12);
    k.box(1.16, 0.2, 1.16, 4.4, 1.0, 4.4, C.teal, 0.05);
    k.metal().cyl(0.05, 0.07, 0.8, 4.4, 1.6, 4.4, C.steel, 6);
    k.glow(2.5).ball(0.13, 4.4, 2.45, 4.4, '#ffb040', 1, 1, 1, 0);
    k.pop();
  }
  // painted markings
  k.matte();
  for (let i = 0; i < 12; i++) k.cbox(0.5, 0.02, 0.18, -3.6 + i * 0.45, 0.41, 3.9, i % 2 ? C.darker : C.yellow);
  // control bunker
  k.paint().box(2.6, 1.1, 1.5, -2.6, 0.4, 3.2, C.cream, 0.15);
  k.surf(0.1, 0.6).box(2.64, 0.35, 1.2, -2.6, 0.95, 3.25, '#23415c', 0.05);
  k.box(2.2, 0.35, 1.54, -2.6, 0.95, 3.2, '#23415c', 0.05);
  k.glow(0.9).box(2.0, 0.08, 1.56, -2.6, 1.08, 3.2, '#8fe8ff', 0);
  k.paint().box(2.8, 0.18, 1.7, -2.6, 1.5, 3.2, C.teal, 0.06);
  k.metal().cyl(0.04, 0.05, 1.4, -3.5, 1.6, 3.0, C.steel, 6);
  k.push(-1.9, 1.9, 3.2, 0.6, 0, 0.7).paint().lathe([[0, 0], [0.3, 0.06], [0.55, 0.25], [0.53, 0.27], [0, 0.05]], 0, 0, 0, C.white, 14).pop();
  k.cyl(0.06, 0.08, 0.3, -1.9, 1.65, 3.2, C.steel, 6);
  // crates
  for (const [x, z, s, c] of [[-0.75, 3.75, 0.55, C.orange], [-0.8, 3.1, 0.45, C.teal]]) k.paint().box(s, s, s, x, 0.4, z, c, 0.05, x);
  return k.build();
}

function padBase() {
  const k = new Kit();
  k.push(PAD.x, 0, PAD.z);
  k.matte().cyl(2.9, 3.2, 0.5, 0, 0.4, 0, '#a9a397', 8);
  k.cyl(2.5, 2.6, 0.1, 0, 0.9, 0, '#77736e', 24);
  k.cyl(1.5, 1.5, 0.02, 0, 1.0, 0, '#2b2a2c', 20);
  for (let i = 0; i < 16; i++) { k.push(0, 1.0, 0, (i * PI) / 8); k.paint().box(0.3, 0.02, 0.5, 2.25, 0, 0, i % 2 ? C.darker : C.yellow, 0); k.pop(); }
  k.pop();
  return k.build();
}
function mount() {
  const k = new Kit();
  k.push(PAD.x, 0, PAD.z);
  k.paint();
  for (let i = 0; i < 4; i++) {
    k.push(0, 0, 0, (i * PI) / 2);
    k.paint().box(0.5, 1.3, 0.7, 1.75, 0.95, 0, C.steelD, 0.06);
    k.beam([1.75, 2.2, 0], [1.3, 2.9, 0], 0.22, C.orange);
    k.box(0.3, 0.3, 0.5, 1.35, 2.75, 0, C.dark, 0.04);
    k.pop();
  }
  k.metal().torus(1.75, 0.14, 0, 1.5, 0, C.steelD, 'y', 24);
  // propellant spheres
  k.pop();
  for (const [x, z] of [[3.0, -3.0], [3.2, -1.2]]) {
    k.surf(0.35, 0.2).ball(0.85, x, 1.75, z, C.white, 1, 1, 1, 2);
    k.paint().torus(0.86, 0.06, x, 1.75, z, C.orange, 'y', 20);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.78; k.metal().cyl(0.06, 0.06, 1.3, x + Math.cos(a) * 0.65, 0.4, z + Math.sin(a) * 0.65, C.steelD, 6); }
  }
  k.metal().pipe([[3.0, 1.0, -3.0], [2.0, 0.7, -2.6], [1.2, 0.8, -2.2]], 0.1, C.steel);
  k.pipe([[3.2, 1.0, -1.2], [2.2, 0.7, -1.0], [1.4, 0.8, -1.0]], 0.1, C.brass);
  return k.build();
}
const TOWER = new THREE.Vector3(PAD.x - 0.2, 0, PAD.z - 2.75);
function tower() {
  const k = new Kit(), H = 17, w = 0.7;
  k.push(TOWER.x - 2.2, 0.4, TOWER.z + 0.6);
  const P = [[-w, -w], [w, -w], [w, w], [-w, w]];
  k.paint();
  for (const [x, z] of P) k.box(0.2, H, 0.2, x, 0, z, C.red, 0);
  for (let y = 0, i = 0; y < H; y += 1.7, i++) {
    const col = i % 2 ? C.white : C.red;
    for (let s = 0; s < 4; s++) {
      const [a, b] = P[s], [c, d] = P[(s + 1) % 4];
      k.beam([a, y + 1.7, b], [c, y + 1.7, d], 0.12, col);
      k.beam(i % 2 ? [a, y, b] : [c, y, d], i % 2 ? [c, y + 1.7, d] : [a, y + 1.7, b], 0.08, col);
    }
    if (i % 3 === 2) k.box(1.9, 0.12, 1.9, 0, y + 1.7, 0, C.steelD, 0);
  }
  k.box(0.6, H, 0.6, 0, 0, 0, '#59606b', 0);
  k.box(2.0, 0.5, 2.0, 0, H, 0, C.cream, 0.08);
  k.metal().cyl(0.05, 0.12, 3.5, 0, H + 0.5, 0, C.steel, 6);
  k.glow(3).ball(0.2, 0, H + 4.1, 0, '#ff3020', 1, 1, 1, 0);
  for (const y of [5.1, 10.2, 15.3]) k.glow(2).box(0.15, 0.15, 0.15, 0.95, y + 0.12, 0.95, '#ffe0a0', 0);
  k.pop();
  return k.build();
}
export const TOWER_POS = new THREE.Vector3(TOWER.x - 2.2, 0, TOWER.z + 0.6);

function garage() {
  const k = new Kit();
  k.push(GARAGE.x, 0.4, GARAGE.z, -PI * 0.25);
  // Open-air assembly turntable so the roadster is always on show.
  k.matte().cyl(1.6, 1.7, 0.12, 0, 0, 0, C.dark, 32);
  k.metal().cyl(1.45, 1.45, 0.02, 0, 0.12, 0, '#59606b', 32);
  k.glow(1.6).torus(1.52, 0.035, 0, 0.13, 0, '#ffcf6a', 'y', 40);
  // tool wall and light mast behind
  k.paint().box(0.3, 1.5, 2.6, -1.85, 0, 0, C.cream, 0.08);
  k.box(0.34, 0.3, 2.64, -1.85, 1.5, 0, C.red, 0.06);
  k.box(0.36, 0.7, 1.0, -1.55, 0.05, -0.7, C.red, 0.04);
  for (let i = 0; i < 3; i++) k.metal().box(0.02, 0.03, 0.8, -1.36, 0.25 + i * 0.18, -0.7, C.steel, 0);
  for (let i = 0; i < 3; i++) k.matte().torus(0.2, 0.09, -1.5, 0.1 + i * 0.17, 0.85, '#1d1e22', 'y', 14);
  for (let i = 0; i < 6; i++) k.metal().box(0.03, 0.3 + (i % 3) * 0.08, 0.05, -1.69, 0.95, -0.2 + i * 0.16 - 0.6, C.steelD, 0);
  for (const s of [-1, 1]) {
    k.paint().box(0.14, 2.6, 0.14, -1.85, 0, s * 1.35, C.teal, 0.03);
    k.beam([-1.85, 2.55, s * 1.35], [-0.6, 2.75, s * 1.35], 0.1, C.teal);
    k.paint().box(0.7, 0.1, 0.3, -0.5, 2.68, s * 1.35, C.dark, 0.03);
    k.glow(2.5).box(0.6, 0.03, 0.22, -0.5, 2.66, s * 1.35, '#fff0d0', 0);
  }
  // two little robot arms
  for (const s of [-1, 1]) {
    k.push(-0.9, 0.1, s * 1.45, s * 0.9);
    k.paint().cyl(0.16, 0.2, 0.2, 0, 0, 0, C.dark, 10);
    k.beam([0, 0.2, 0], [0.1, 0.85, 0], 0.13, C.yellow);
    k.ball(0.1, 0.1, 0.85, 0, C.dark, 1, 1, 1, 0);
    k.beam([0.1, 0.85, 0], [0.6, 0.75, 0], 0.1, C.yellow);
    k.metal().ccyl(0.04, 0.2, 0.68, 0.72, 0, C.steel, 'x', 6);
    k.pop();
  }
  k.pop();
  return k.build();
}

export class Complex {
  constructor(scene, shadows) {
    this.root = new THREE.Group();
    scene.add(this.root);
    const mat = (this.mat = surfaceMaterial());
    const add = (g, parent = this.root) => { const m = mesh(g, mat, shadows); parent.add(m); return m; };
    add(apron()); add(padBase()); add(garage());
    this.mount = add(mount());
    this.tower = add(tower());
    // swing arms
    this.arms = [7.5, 12.5].map((y) => {
      const k = new Kit().paint();
      const len = Math.hypot(PAD.x - TOWER_POS.x, PAD.z - TOWER_POS.z) - 1.3;
      k.box(len, 0.35, 0.5, len / 2, 0, 0, C.cream, 0.05).box(len, 0.1, 0.56, len / 2, 0.12, 0, C.orange, 0);
      const a = add(k.build());
      a.position.set(TOWER_POS.x, y, TOWER_POS.z);
      a.userData.base = -Math.atan2(PAD.z - TOWER_POS.z, PAD.x - TOWER_POS.x);
      a.rotation.y = a.userData.base;
      return a;
    });

    const rg = rocketGeos();
    this.rocket = new THREE.Group();
    this.rocket.position.copy(PAD);
    this.root.add(this.rocket);
    this.lower = new THREE.Group(); this.upper = new THREE.Group();
    this.rocket.add(this.lower, this.upper);
    this.parts = { engines: add(rg.engines, this.lower), booster: add(rg.booster, this.lower), upper: add(rg.upper, this.upper), adapter: add(rg.adapter, this.upper) };
    this.fairing = rg.fairing.map((g) => add(g, this.upper));
    // blueprint hologram of the finished stack
    this.ghost = new THREE.Group();
    const gk = new THREE.CylinderGeometry(1.25, 1.25, 11, 16, 6, true).translate(0, 6.8, 0);
    const nose = new THREE.ConeGeometry(1.6, 5, 16, 3, true).translate(0, 15.5, 0);
    const gmat = new THREE.MeshBasicMaterial({ color: '#7fdcff', wireframe: true, transparent: true, opacity: 0.16, depthWrite: false });
    this.ghost.add(new THREE.Mesh(gk, gmat), new THREE.Mesh(nose, gmat));
    this.ghost.position.copy(PAD);
    this.root.add(this.ghost);

    this.carMat = surfaceMaterial(); this.coatMat = surfaceMaterial({ coat: true });
    this.car = new THREE.Group();
    this.carTilt = new THREE.Group();
    this.car.add(this.carTilt);
    this.root.add(this.car);
    this.setPaint(0);
    this.anim = [];
    this.flame = makeFlame();
    this.flame.visible = false;
    this.rocket.add(this.flame);
    this.light = new THREE.PointLight('#ff9a40', 0, 60, 1.4);
    this.root.add(this.light);
    this.shown = -1;
    this.carLevel = -1;
  }
  setPaint(i) {
    this.paint = i;
    const g = carGeos(PAINTS[i % PAINTS.length]);
    this.carTilt.clear();
    this.carParts = ['chassis', 'wheels', 'body', 'trim', 'driver'].map((n) => { const m = mesh(g[n], n === 'body' ? this.coatMat : this.carMat); this.carTilt.add(m); return m; });
    const l = this.carLevel; this.carLevel = -1;
    if (l >= 0) this.setCar(l);
  }
  // stage 0..5 = number of completed phases.
  setStage(n, animate = false) {
    if (n === this.shown) return;
    const prev = this.shown;
    this.shown = n;
    const vis = [[this.mount, 1], [this.tower, 2], [this.arms[0], 2], [this.arms[1], 3], [this.parts.booster, 3], [this.parts.engines, 4], [this.parts.upper, 4], [this.parts.adapter, 4], [this.fairing[0], 5], [this.fairing[1], 5]];
    let delay = 0;
    for (const [o, at] of vis) {
      const on = n >= at;
      o.visible = on;
      o.scale.set(1, 1, 1); o.position.y = o.userData.y ?? (o.userData.y = o.position.y);
      if (on && animate && prev >= 0 && prev < at) { this.anim.push({ o, t: -delay, grow: o === this.tower || o === this.mount }); delay += 0.5; o.visible = false; }
    }
    this.ghost.visible = n < 4;
  }
  setCar(level, animate = false) {
    if (level === this.carLevel) return;
    const prev = this.carLevel;
    this.carLevel = level;
    this.carParts.forEach((m, i) => {
      m.visible = i < level;
      m.position.y = 0; m.scale.set(1, 1, 1);
      if (m.visible && animate && prev >= 0 && i >= prev) this.anim.push({ o: m, t: 0, drop: 1.5 });
    });
  }
  parkCar(mounted) {
    if (mounted) {
      if (this.car.parent !== this.upper) this.upper.add(this.car);
      this.car.position.set(0, CAR_MOUNT_Y, 0);
      this.car.rotation.set(0, 0.6, 0);
      this.carTilt.rotation.set(0, 0, 1.05);
      this.carTilt.position.set(0.25, -0.2, 0);
    } else {
      if (this.car.parent !== this.root) this.root.add(this.car);
      this.car.position.copy(GARAGE).setY(0.54);
      this.car.rotation.set(0, -PI * 0.25, 0);
      this.carTilt.rotation.set(0, 0, 0);
      this.carTilt.position.set(0, 0, 0);
    }
  }
  reset() {
    this.root.add(this.rocket);
    this.rocket.add(this.lower, this.upper);
    this.rocket.position.copy(PAD); this.rocket.rotation.set(0, 0, 0); this.rocket.visible = true; this.rocket.scale.setScalar(1);
    for (const g of [this.lower, this.upper]) { g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.visible = true; }
    for (const f of this.fairing) { f.position.set(0, 0, 0); f.rotation.set(0, 0, 0); }
    for (const a of this.arms) a.rotation.y = a.userData.base;
    this.rocket.add(this.flame); this.flame.position.set(0, 0, 0); this.flame.visible = false; this.flame.scale.setScalar(1);
    this.light.intensity = 0;
    this.car.visible = true; this.car.scale.setScalar(1);
    this.anim = [];
    this.shown = -1; this.carLevel = -1;
    this.parkCar(false);
  }
  update(dt, time) {
    for (const a of this.anim) {
      a.t += dt / F.stageDropSec;
      if (a.t < 0) continue;
      a.o.visible = true;
      const t = Math.min(1, a.t), y0 = a.o.userData.y ?? 0;
      if (a.grow) a.o.scale.y = Math.max(0.01, 1 - Math.pow(1 - t, 3));
      else {
        const b = t < 0.7 ? 1 - Math.pow(t / 0.7, 2) : Math.sin(((t - 0.7) / 0.3) * PI) * 0.04;
        a.o.position.y = y0 + b * (a.drop || 8);
        if (t >= 0.7 && !a.hit) { a.hit = true; this.onThud?.(a.o); }
      }
    }
    this.anim = this.anim.filter((a) => a.t < 1);
    this.ghost.children[0].material.opacity = 0.12 + Math.sin(time * 2) * 0.04;
  }
}

export function makeFlame() {
  const g = new THREE.Group();
  const mk = (r, len, c0, c1, a) => {
    const geo = new THREE.CylinderGeometry(r, r * 1.9, len, 20, 8, true).translate(0, -len / 2, 0);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, c0: { value: new THREE.Color(c0) }, c1: { value: new THREE.Color(c1) }, uA: { value: a } },
      vertexShader: `varying vec2 vU; varying float vF; uniform float uT;
        void main(){ vU=uv; vec3 p=position; float k=1.-uv.y; p.xz*=1.+.12*sin(uT*40.+k*12.) ;
          p.xz*=mix(1.,.55,k*k);
          vec4 mv=modelViewMatrix*vec4(p,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vU; varying float vF; uniform float uT,uA; uniform vec3 c0,c1;
        void main(){ float k=clamp(1.-vU.y,0.,1.); float n=.75+.25*sin(k*30.-uT*50.+vU.x*18.)+.15*sin(vU.x*40.+uT*30.);
          float a=pow(1.-k,1.6)*pow(clamp(vF,0.,1.),1.5)*n*uA; gl_FragColor=vec4(mix(c0,c1,smoothstep(0.,.6,k))*a,1.); }`,
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    g.add(mesh);
  };
  mk(1.0, 16, [2.4, 1.0, 0.25], [1.3, 0.25, 0.03], 1.0);
  mk(0.6, 7, [3.2, 2.4, 1.4], [2.2, 0.8, 0.15], 1.2);
  return g;
}
