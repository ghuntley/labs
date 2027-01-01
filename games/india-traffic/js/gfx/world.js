// Assembles the static city and the pools of moving things.
import * as THREE from 'three';
import { Crowd } from './renderer.js';
import { Scenery, smashGeo, coach } from './scenery.js';
import { vehicleGeo, personGeo, cowGeo, VARIANTS, LOOKS } from './models.js';
import { Geo, M } from './geo.js';
import * as E from './env.js';
import { city, CHOWK, SEA_X } from '../city.js';
import { VEHICLES } from '../vehicles.js';

export const SKINS = [0x8d5a3b, 0xa86f4c, 0x6f4630, 0xc08a62, 0x7d4e33, 0xb57b55];
export const CLOTH = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xf06292, 0xfafafa, 0x7986cb, 0xff7043, 0x26a69a];
export const PANTS = [0x283593, 0x37474f, 0x4e342e, 0x212121, 0x8d8a7a, 0x1565c0, 0xd7ccc8];

function roadMask() {
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), k = N / 840, X = (v) => (v + 420) * k;
  g.fillStyle = 'rgb(255,120,0)'; g.fillRect(0, 0, N, N);
  const dust = { bazaar: 150, transport: 200, station: 110, colony: 90, maidan: 70, film: 40, sea: 30, tech: 10 };
  const pass = (inset, val) => {
    for (const e of city.edges) {
      const d = dust[e.district] ?? 80, w = (e.w - inset) * 2 * k;
      g.strokeStyle = `rgb(${val},${d},0)`; g.lineWidth = w; g.lineCap = 'square';
      g.beginPath(); g.moveTo(X(e.a.x), X(e.a.z)); g.lineTo(X(e.b.x), X(e.b.z)); g.stroke();
    }
    g.fillStyle = `rgb(${val},60,0)`; g.beginPath(); g.arc(X(0), X(0), (CHOWK.ring - inset) * k, 0, 7); g.fill();
  };
  for (let i = 0; i <= 6; i++) pass(i * 0.45 - 0.2, 255 - i * 42);
  for (let i = 6; i >= 0; i--) { g.fillStyle = `rgb(${255 - i * 42},60,0)`; g.beginPath(); g.arc(X(0), X(0), (CHOWK.island + i * 0.4) * k, 0, 7); g.fill(); }
  return cv;
}

export class World {
  constructor(r) {
    this.r = r;
    const sc = (this.scenery = new Scenery(r.q.detail));
    this.chunks = [];
    let tris = 0;
    for (const c of sc.chunks.values()) {
      const ch = { x: c.x, z: c.z };
      if (!c.main.empty) { ch.main = r.addStatic(c.main.build()); tris += c.main.ni / 3; }
      if (!c.fine.empty) { ch.fine = r.addStatic(c.fine.build(), r.q.detail >= 1); tris += c.fine.ni / 3; }
      this.chunks.push(ch);
      c.main = c.fine = null;
    }
    this.tris = tris;
    r.addStatic(sc.far.build(), false);
    r.bakeLights(sc.lights, roadMask());

    const road = new THREE.Mesh(new THREE.PlaneGeometry(2400, 3000, 48, 60).rotateX(-Math.PI / 2), r.envMaterial(E.roadFrag));
    road.position.set(SEA_X + 8 + 1200, 0, 0); road.renderOrder = 1;
    r.scene.add(road);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 5000, 30, 50).rotateX(-Math.PI / 2), r.envMaterial(E.seaFrag));
    sea.position.set(SEA_X + 8 - 1500, -1.8, 0);
    r.scene.add(sea);

    // vehicle pools, built lazily per variant
    this.cars = new Map();
    this.people = {};
    for (const l of LOOKS) this.people[l] = [new Crowd(r, 'person', personGeo(l, 0), 60), new Crowd(r, 'person', personGeo(l, 1), 160)];
    this.cows = [new Crowd(r, 'cow', cowGeo(0), 24), new Crowd(r, 'cow', cowGeo(1), 24)];
    this.props = {};
    for (const k of ['crates', 'pots', 'sacks', 'barrel', 'tyres', 'cones', 'chair', 'barrier']) this.props[k] = new Crowd(r, 'prop', smashGeo(k), k === 'barrier' ? 24 : 120);
    this.items = {};
    for (const [k, fn] of Object.entries(ITEMS)) this.items[k] = new Crowd(r, 'prop', fn(), 80);
    this.all = [...Object.values(this.people).flat(), ...this.cows, ...Object.values(this.props), ...Object.values(this.items)];
  }
  carPool(type, variant, lod) {
    const key = VEHICLES[type].key, nv = VARIANTS[key] || 1, v = lod && !['truck', 'bus', 'auto'].includes(key) ? 0 : variant % nv;
    const id = type * 16 + v * 2 + lod;
    let p = this.cars.get(id);
    if (!p) {
      const { geo, wheels } = vehicleGeo(key, v, lod);
      p = new Crowd(this.r, 'car', geo, lod ? 160 : 48, { uWheel: { value: wheels.map((w) => new THREE.Vector4(...w)) } });
      if (lod) p.mesh.userData.depth = this.r.q.detail >= 1 ? p.mesh.userData.depth : null;
      this.cars.set(id, p); this.all.push(p);
    }
    return p;
  }
  begin() { for (const p of this.all) p.begin(); }
  end() { for (const p of this.all) p.end(); }

  cull(cam, focus) {
    const far = this.r.q.far, fineR = this.r.q.detail < 0.6 ? 80 : 90 + 110 * this.r.q.detail;
    this.r.extraCasters = [];
    for (const c of this.chunks) {
      for (const [m, lim] of [[c.main, far + (this.r.q.detail < 0.6 ? 60 : 150)], [c.fine, fineR]]) {
        if (!m) continue;
        const s = m.geometry.boundingSphere;
        const d = Math.max(0, Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - Math.min(s.radius, 80));
        m.visible = d < lim;
        m.userData.castR = Math.max(0, Math.hypot(s.center.x - focus.x, s.center.z - focus.z) - 60);
      }
    }
  }
}

const item = (fn) => () => { const g = new Geo(512); fn(g); return g.build(true); };
const ITEMS = {
  metro: item((g) => { for (let i = 0; i < 4; i++) coach(g, 0, 0, (i - 1.5) * 20, 0, 0xe8ecf0, 0xd81b60); for (const s of [-1, 1]) { g.paint(0x1a2430, { mode: M.GLASS, gloss: 1 }); g.panel(0, 2.5, s * 39.75, 2.4, 1.1, s > 0 ? 0 : Math.PI); g.paint(0xfff4d8, { emit: 4 }); for (const x of [-1, 1]) g.box(x, 1.3, s * 39.75, 0.4, 0.2, 0.1, ''); } }),
  mango: item((g) => {
    g.paint(0xffb300, { gloss: 0.7, emit: 0.5 }); g.ball(0, 0, 0, 0.42, 0.52, 0.4, 10, 8);
    g.paint(0xff5722, { gloss: 0.7, emit: 0.5 }); g.ball(0.08, 0.14, 0.05, 0.36, 0.36, 0.36, 8, 6);
    g.paint(0x43a047, { emit: 0.3 }); g.push(0.15, 0.58, 0, 0, 0, 0.5); g.ball(0.15, 0, 0, 0.25, 0.04, 0.12, 6, 3); g.pop();
  }),
  tiffin: item((g) => {
    for (let i = 0; i < 3; i++) { g.paint(0xdfe3e6, { mode: M.CHROME, gloss: 0.9 }); g.cyl(0, i * 0.24 - 0.36, 0, 0.3, 0.3, 0.21, 12, 2); }
    g.paint(0xffc107, { gloss: 0.8, emit: 0.4 }); for (const s of [-1, 1]) g.box(s * 0.33, 0.05, 0, 0.05, 0.9, 0.08, ''); g.box(0, 0.5, 0, 0.7, 0.06, 0.08, '');
  }),
  kite: item((g) => {
    g.paint(0xffffff, { mode: M.TINT, emit: 0.6 });
    g.quad([0, -0.8, 0], [0.65, 0, 0.1], [0, 0.7, 0], [-0.65, 0, 0.1]);
    g.paint(0xffffff, { mode: M.TINT2, emit: 0.6 }); g.tri3([0, -0.75, 0], [0.25, -1.1, 0], [-0.25, -1.1, 0]);
    g.tri3([0, 0.1, 0.08], [0.3, 0.05, 0.1], [0, 0.45, 0.06]); g.tri3([0, 0.1, 0.08], [0, 0.45, 0.06], [-0.3, 0.05, 0.1]);
    g.paint(0x5d4037); g.box(0, -0.05, 0.06, 0.03, 1.5, 0.03, '');
  }),
  chai: item((g) => {
    g.paint(0xb5651d, { gloss: 0.8, emit: 0.35 }); g.cyl(0, -0.35, 0, 0.17, 0.25, 0.5, 8, 2);
    g.paint(0xe8c090, { emit: 0.4 }); g.cyl(0, 0.15, 0, 0.25, 0.255, 0.05, 8);
    g.paint(0xdff4ff, { gloss: 1, emit: 0.3 }); g.cyl(0, 0.2, 0, 0.255, 0.28, 0.14, 8, false);
    g.paint(0xffffff, { emit: 0.8 }); for (let i = 0; i < 3; i++) g.ball(Math.sin(i * 2) * 0.08, 0.5 + i * 0.16, 0, 0.06 - i * 0.012, 0.08, 0.06, 5, 3);
  }),
  cash: item((g) => { g.paint(0x9ccc65, { emit: 0.5 }); g.box(0, 0, 0, 0.7, 0.22, 0.36, ''); g.paint(0xffffff, { emit: 0.4 }); g.box(0, 0, 0, 0.14, 0.24, 0.38, ''); }),
  wrench: item((g) => { g.paint(0x40c4ff, { gloss: 0.8, emit: 0.8 }); g.box(0, 0, 0, 0.18, 1, 0.1, ''); g.push(0, 0.55, 0, 0, Math.PI / 2); g.lathe(0, -0.06, 0, [[0.3, 0], [0.3, 0.12], [0.15, 0.12], [0.15, 0]], 10, { a0: 0.6, a1: 5.6 }); g.pop(); }),
  coconut: item((g) => { g.paint(0x7cb342, { gloss: 0.4 }); g.ball(0, 0, 0, 0.24, 0.27, 0.24, 8, 6); g.paint(0x33691e); g.cyl(0, 0.22, 0, 0.1, 0.02, 0.1, 5); }),
  tomato: item((g) => { g.paint(0xff3d00, { gloss: 0.6, emit: 0.5 }); g.ball(0, 0, 0, 0.26, 0.22, 0.26, 8, 6); g.paint(0x2e7d32); g.cyl(0, 0.18, 0, 0.14, 0.02, 0.08, 5); }),
  arrow: item((g) => { g.paint(0xffffff, { mode: M.TINT, emit: 1.6 }); g.push(0, 0, 0, 0, Math.PI); g.lathe(0, -0.6, 0, [[0.7, 0], [0, 0.9]], 4); g.cyl(0, -1.3, 0, 0.3, 0.3, 0.72, 4); g.pop(); }),
  heli: item((g) => {
    g.paint(0xf5f5f5, { gloss: 0.7 }); g.ball(0, 0, 0, 1.3, 1.3, 2.4, 12, 8);
    g.paint(0x1e4fb8, { gloss: 0.7 }); g.ball(0, -0.35, -0.1, 1.34, 0.9, 2.3, 12, 6); g.rod([0, 0.2, -1.5], [0, 0.5, -6.5], 0.5, 0.18, 8); g.box(0, 1.1, -6.4, 0.15, 1.6, 0.8, '');
    g.paint(0x1a2430, { mode: M.GLASS, gloss: 1 }); g.ball(0, 0.25, 1.1, 1.15, 0.95, 1.5, 10, 6);
    g.paint(0x222222); for (const s of [-1, 1]) { g.rod([s * 1.1, -1.6, -1.6], [s * 1.1, -1.6, 1.8], 0.07, 0.07, 4); g.rod([s * 1.1, -1.6, 0.6], [s * 0.7, -1, 0.6], 0.06, 0.06, 4); g.rod([s * 1.1, -1.6, -0.8], [s * 0.7, -1, -0.8], 0.06, 0.06, 4); }
    g.cyl(0, 1.2, 0, 0.15, 0.15, 0.6, 6);
  }),
  rotor: item((g) => { g.paint(0x222222); g.box(0, 0, 0, 11, 0.05, 0.35, ''); g.box(0, 0, 0, 0.35, 0.05, 11, ''); }),
  fodder: item((g) => { g.paint(0x7cb342, { emit: 0.3 }); for (let i = 0; i < 9; i++) g.rod([Math.cos(i) * 0.1, -0.4, Math.sin(i) * 0.1], [Math.cos(i * 2.4) * 0.35, 0.5, Math.sin(i * 2.4) * 0.35], 0.05, 0.01, 4); g.paint(0xd84315); g.cyl(0, -0.15, 0, 0.17, 0.17, 0.1, 8); }),
};
