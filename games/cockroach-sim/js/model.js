// The hero cockroach: sculpted chitin, planted six-leg gait, spring antennae,
// unfolding wings. Faces +z, feet on y = 0, about 4.4 cm long.
import * as THREE from 'three';
import { loft, sheet, tube, merge, sphG, V } from './geo.js';
import { canvas, ctex, once, tex } from './tex.js';
import { clamp, ease, rng } from './tuning.js';

import { COATS } from './coats.js';
export { COATS };

// Wing-case texture: u across (0 outer .. 1 inner seam is mapped per side), v along.
function wingTex(ci) {
  return once('wing' + ci, () => {
    const C = COATS[ci], [c, g] = canvas(256, 512), r = rng(5 + ci);
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, C.dark); gr.addColorStop(0.22, C.body); gr.addColorStop(0.72, C.body); gr.addColorStop(1, '#' + new THREE.Color(C.body).lerp(new THREE.Color(C.lite), 0.6).getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
    const side = g.createLinearGradient(0, 0, 256, 0);
    side.addColorStop(0, 'rgba(255,200,140,0.22)'); side.addColorStop(0.25, 'rgba(0,0,0,0)'); side.addColorStop(0.8, 'rgba(20,5,0,0.25)'); side.addColorStop(1, 'rgba(10,0,0,0.6)');
    g.fillStyle = side; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,200,140,0.05)'; g.fillRect(r() * 256, r() * 512, 2 + r() * 6, 4 + r() * 20); }
    // veins
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x0 = 150 + (i - 8) * 5, x1 = 10 + i * 16;
      g.strokeStyle = 'rgba(25,8,0,0.32)'; g.lineWidth = i % 4 === 0 ? 3 : 1.6;
      g.beginPath(); g.moveTo(x0, 0); g.bezierCurveTo(x0 + (x1 - x0) * 0.2, 160, x1, 260, x1 + (i - 8) * 2, 512); g.stroke();
      g.strokeStyle = 'rgba(255,210,150,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 3, 0); g.bezierCurveTo(x0 + 3 + (x1 - x0) * 0.2, 160, x1 + 3, 260, x1 + 3 + (i - 8) * 2, 512); g.stroke();
    }
    g.strokeStyle = 'rgba(25,8,0,0.14)'; g.lineWidth = 1;
    for (let i = 0; i < 160; i++) { const x = r() * 256, y = 80 + r() * 420; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14, y + 6 * (r() - 0.5)); g.stroke(); }
    // anal furrow
    g.strokeStyle = 'rgba(20,5,0,0.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(120, 0); g.quadraticCurveTo(150, 150, 256, 190); g.stroke();
    const t = ctex(c); t.flipY = false; return t;
  });
}
function shieldTex(ci) {
  return once('shield' + ci, () => {
    const C = COATS[ci], [c, g] = canvas(256);
    g.fillStyle = C.rim; g.fillRect(0, 0, 256, 256);
    let gr = g.createRadialGradient(128, 140, 10, 128, 128, 130);
    gr.addColorStop(0, C.body); gr.addColorStop(0.6, C.body); gr.addColorStop(0.76, C.lite); gr.addColorStop(0.88, C.rim); gr.addColorStop(0.95, C.lite); gr.addColorStop(1, C.body);
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    // the twin dark blotches of an American cockroach
    g.filter = 'blur(6px)'; g.fillStyle = C.dark; g.globalAlpha = 0.9;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(128 + s * 34, 124, 30, 44, s * 0.35, 0, 7); g.fill(); }
    g.beginPath(); g.ellipse(128, 200, 80, 26, 0, 0, 7); g.fill();
    g.filter = 'none'; g.globalAlpha = 1;
    g.strokeStyle = C.body; g.lineWidth = 14; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.stroke();
    return ctex(c);
  });
}
function membraneTex() {
  return once('membrane', () => {
    const [c, g] = canvas(256);
    g.fillStyle = 'rgba(210,160,110,0.38)'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(90,45,20,0.8)';
    for (let i = 0; i <= 22; i++) { g.lineWidth = i % 3 ? 1 : 2.2; const x = (i / 22) * 256; g.beginPath(); g.moveTo(128 + (x - 128) * 0.1, 0); g.lineTo(x, 256); g.stroke(); }
    g.lineWidth = 0.8; g.strokeStyle = 'rgba(90,45,20,0.4)';
    for (let y = 30; y < 256; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + 8); g.stroke(); }
    const t = ctex(c); t.flipY = false; return t;
  });
}

const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function parts(lod) {
  return once('roachGeo' + lod, () => {
    const q = lod ? 0.5 : 1, n = k => Math.max(4, Math.round(k * q));
    const G = {};
    // Abdomen with tergite ridges, built tail to head.
    const bodyW = z => { // half width of the trunk along z
      const t = clamp((1.0 - z) / 3.3, 0, 1); // 0 front .. 1 tail
      return 0.92 * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * Math.pow(t, 0.85))), 0.62);
    };
    G.abdomen = loft(n(40), n(16), t => {
      const z = -2.2 + t * 2.9, s = 1 - t;
      const seg = (s * 9) % 1, ridge = 1 + 0.05 * sm(0, 0.8, seg) * (1 - sm(0.85, 1, seg));
      const w = Math.max(0.02, bodyW(z) * 0.9 * (t < 0.08 ? 0.4 + t * 7.5 : 1)) * ridge;
      return { z, w, h: w * 0.36, hb: w * 0.36, y: 0.56 - s * 0.06 };
    }, { color: (u, v, c) => { const seg = ((1 - u) * 9) % 1; const k = 0.5 + 0.5 * sm(0.05, 0.85, seg); c.setRGB(k, k * 0.8, k * 0.7); } });
    G.thorax = loft(n(10), n(12), t => ({ z: 0.3 + t * 1.2, w: 0.6 * Math.sin(Math.PI * (0.1 + t * 0.85)) + 0.05, h: 0.24, hb: 0.2 * Math.sin(Math.PI * t) + 0.05, y: 0.55 }));
    // Pronotum: a broad domed shield overhanging the head.
    G.shield = sheet(n(14), n(32), (u, v, p) => {
      const a = v * Math.PI * 2, rr = Math.sin(u * Math.PI / 2);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const wdt = 0.9 * (1 - 0.22 * Math.max(0, z) * Math.max(0, z)), len = z > 0 ? 0.72 : 0.5;
      const dome = Math.pow(Math.max(0, 1 - rr * rr), 0.7);
      p.set(x * wdt, 0.34 * dome - 0.12 * x * x - 0.1 * Math.max(0, z) * Math.max(0, z), z * len);
    }, { flip: true });
    { const p = G.shield.attributes.position, uv = G.shield.attributes.uv; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); uv.setXY(i, 0.5 + p.getX(i) / 1.8, 0.5 + (z > 0 ? z / 1.44 : z / 1.0)); } }
    // Head, tucked under the shield.
    const head = loft(n(12), n(12), t => { const k = Math.sin(Math.PI * t) ** 0.6; return { z: t * 0.42 - 0.22, w: 0.25 * k + 0.02, h: 0.24 * k + 0.02, y: -t * 0.16 }; });
    const palps = [-1, 1].map(s => tube([[s * 0.08, -0.36, 0.22], [s * 0.18, -0.44, 0.4], [s * 0.22, -0.52, 0.5]], t => 0.03 - t * 0.012, 4, 4));
    G.head = merge([head, ...palps]);
    G.eyes = merge([-1, 1].map(s => sphG(0.11, 10, 8).scale(0.7, 1.25, 1).translate(s * 0.22, 0.0, 0.06)));
    // Tegmina: each wraps half the trunk and overlaps at the seam. Origin at hinge (0.3, 0.75, 0.75).
    const teg = s => {
      const g = sheet(n(26), n(12), (u, v, p) => {
        const z = 0.95 - u * 3.3;
        const w = Math.max(bodyW(Math.max(z, -1.6)) * 1.05 + 0.03, 0.7);
        const tip = u > 0.72 ? Math.sqrt(Math.max(0, 1 - ((u - 0.72) / 0.28) ** 2)) : 1;
        const root = 0.75 + 0.25 * sm(0, 0.12, u);
        // v: 0 at outer edge -> 1 past the midline
        const ang = -0.1 + v * 1.95;
        const a2 = 1.05 + (ang - 1.05) * Math.max(0.02, tip);
        const hgt = (0.46 - 0.14 * u) * (0.55 + 0.45 * sm(0, 0.2, u)) * (0.75 + 0.25 * tip);
        const X = Math.cos(a2) * w * root - (1 - tip) * 0.12, Y = 0.52 - u * 0.1 + Math.sin(a2) * hgt + (s > 0 ? 0.025 : 0) * sm(0.6, 1, v);
        p.set((X - 0.3) * s, Y - 0.75, z - 0.75);
      }, { flip: s > 0 });
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const a = uv.getX(i), b = uv.getY(i); uv.setXY(i, b, a); }
      return g;
    };
    G.tegR = teg(1); G.tegL = teg(-1);
    // Hind wing fan.
    const fan = s => {
      const g = sheet(n(8), n(14), (u, v, p) => {
        const a = 0.15 + v * 1.75, R = (2.9 - v * 1.3) * (0.96 + 0.04 * Math.cos(v * 60));
        const rr = 0.05 + u * R;
        p.set(s * Math.sin(a) * rr, 0.04 * Math.sin(v * 70) * u + 0.1 * Math.sin(u * 3), -Math.cos(a) * rr);
      });
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const a = uv.getX(i), b = uv.getY(i); uv.setXY(i, b, a); }
      return g;
    };
    G.fanR = fan(1); G.fanL = fan(-1);
    G.cerci = merge([-1, 1].map(s => tube([[s * 0.16, 0.5, -2.0], [s * 0.32, 0.52, -2.4], [s * 0.46, 0.56, -2.7]], t => 0.06 * (1 - t) + 0.01, 6, 5)));
    // Leg segments along +y, unit length.
    const segG = (r0, r1, spines, flat = 1) => {
      const list = [tube([[0, 0, 0], [0, 0.5, 0.001], [0, 1, 0]], t => (r0 + (r1 - r0) * t) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.4), n(6), n(7)).scale(1, 1, flat)];
      if (!lod) for (let i = 0; i < spines; i++) {
        const t = 0.25 + (i / spines) * 0.7, a = i * 2.4, r = r0 + (r1 - r0) * t;
        const d = V(Math.cos(a), 0, Math.sin(a));
        list.push(new THREE.ConeGeometry(0.012, 0.16, 4, 1, true).translate(0, 0.08, 0).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(d.x, 0.9, d.z).normalize()))).translate(d.x * r * 0.7, t, d.z * r * 0.7));
      }
      return merge(list);
    };
    G.femur = segG(0.085, 0.06, 3, 0.65);
    G.tibia = segG(0.045, 0.035, 8);
    G.tarsus = merge([tube([[0, 0, 0], [0, 0.5, 0.04], [0, 1, 0]], t => 0.028 * (1 - t * 0.5) * (1 + 0.25 * Math.sin(t * 30)), n(10), 5)]);
    return G;
  });
}

function materials(ci, physical) {
  return once(`roachMat${ci}${physical}`, () => {
    const C = COATS[ci], ch = tex('chitin');
    const M = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const coat = physical ? { clearcoat: 0.7, clearcoatRoughness: 0.16, specularIntensity: 0.6 } : {};
    const body = new THREE.Color(C.body), env = { envMapIntensity: 0.7 };
    return {
      wing: new M({ map: wingTex(ci), roughness: 0.36, metalness: 0, side: THREE.DoubleSide, normalMap: ch.normalMap, normalScale: new THREE.Vector2(0.12, 0.12), ...env, ...coat }),
      shield: new M({ map: shieldTex(ci), roughness: 0.34, side: THREE.DoubleSide, ...env, ...coat }),
      body: new M({ color: body.clone().lerp(new THREE.Color(C.dark), 0.3), vertexColors: true, roughness: 0.4, ...env, ...coat }),
      limb: new M({ color: body.clone().lerp(new THREE.Color(C.lite), 0.12).multiplyScalar(0.8), roughness: 0.38, ...env }),
      eye: new THREE.MeshStandardMaterial({ color: 0x0a0605, roughness: 0.12, metalness: 0.3 }),
      fan: new THREE.MeshStandardMaterial({ map: membraneTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.3, metalness: 0.2, emissive: new THREE.Color(0x2a1a10) }),
    };
  });
}

// Leg layout: hip, rest foot, segment lengths (right side).
const LEGS = [
  { hip: [0.28, 0.45, 1.05], foot: [1.2, 0, 2.1], a: 0.66, b: 0.7, c: 0.42 },
  { hip: [0.36, 0.42, 0.6], foot: [1.8, 0, 0.6], a: 0.8, b: 0.9, c: 0.48 },
  { hip: [0.36, 0.42, 0.15], foot: [1.75, 0, -1.95], a: 1.05, b: 1.4, c: 0.55 },
];
const UP = V(0, 1, 0), _a = V(), _b = V(), _c = V(), _d = V(), _k = V(), _f = V(), _h = V(), _q = new THREE.Quaternion(), _inv = new THREE.Matrix4(), _basis = new THREE.Matrix4();

function place(mesh, from, to, thick = 1) {
  _d.subVectors(to, from); const len = _d.length() || 1e-3;
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / len));
  mesh.scale.set(thick, len, thick);
}

class Antenna {
  constructor(side, mat, n = 12, len = 4.6) {
    this.side = side; this.n = n; this.seg = len / n;
    this.p = Array.from({ length: n + 1 }, () => V()); this.o = this.p.map(() => V());
    const rs = 4, cnt = (n + 1) * rs;
    this.rs = rs;
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cnt * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cnt * 3), 3));
    const I = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < rs; j++) { const a = i * rs + j, b = i * rs + ((j + 1) % rs), c = a + rs, d = b + rs; I.push(a, b, c, c, b, d); }
    g.setIndex(I);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
    this.init = false;
  }
  // base & rest direction in world space
  update(dt, base, frame, t, droop, sweep) {
    const { n, p, o, side, seg } = this;
    if (!this.init || p[0].distanceToSquared(base) > 100) { for (let i = 0; i <= n; i++) { this.rest(i / n, t, droop, sweep, _a).applyMatrix4(frame); p[i].copy(_a); o[i].copy(_a); } this.init = true; }
    // Carry most of the body's travel rigidly so fast moves and slow frames stay stable.
    _b.subVectors(base, p[0]).multiplyScalar(0.75);
    for (let i = 1; i <= n; i++) { p[i].add(_b); o[i].add(_b); }
    p[0].copy(base);
    const steps = dt > 0 ? 1 : 0, damp = Math.pow(0.86, dt * 60) * (dt > 0.05 ? 0 : 1);
    for (let s = 0; s < steps; s++) for (let i = 1; i <= n; i++) {
      const u = i / n;
      this.rest(u, t, droop, sweep, _a).applyMatrix4(frame);
      _b.subVectors(p[i], o[i]).multiplyScalar(damp);
      o[i].copy(p[i]);
      p[i].add(_b);
      p[i].lerp(_a, 1 - Math.exp(-(26 - 20 * u) * dt));
    }
    for (let i = 1; i <= n; i++) { _b.subVectors(p[i], p[i - 1]); const l = _b.length() || 1; p[i].copy(p[i - 1]).addScaledVector(_b, seg / l); }
    const P = this.g.attributes.position.array, N = this.g.attributes.normal.array;
    for (let i = 0; i <= n; i++) {
      _b.subVectors(p[Math.min(n, i + 1)], p[Math.max(0, i - 1)]).normalize();
      _c.crossVectors(_b, UP); if (_c.lengthSq() < 1e-4) _c.set(1, 0, 0); _c.normalize(); _d.crossVectors(_c, _b);
      const r = 0.034 * (1 - i / n) + 0.01;
      for (let j = 0; j < 4; j++) {
        const cx = j === 0 ? 1 : j === 2 ? -1 : 0, cy = j === 1 ? 1 : j === 3 ? -1 : 0, k = (i * 4 + j) * 3;
        const nx = _c.x * cx + _d.x * cy, ny = _c.y * cx + _d.y * cy, nz = _c.z * cx + _d.z * cy;
        P[k] = p[i].x + nx * r; P[k + 1] = p[i].y + ny * r; P[k + 2] = p[i].z + nz * r; N[k] = nx; N[k + 1] = ny; N[k + 2] = nz;
      }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
  rest(u, t, droop, sweep, out) {
    const s = this.side, ph = s * 1.7;
    const wig = Math.sin(t * 2.3 + ph) * 0.5 + Math.sin(t * 5.1 + ph * 2) * 0.18;
    const spread = 0.5 + sweep * 0.5 + wig * 0.25;
    const L = u * this.seg * this.n;
    const back = droop; // 0 forward .. 1 swept back in flight/dash
    const ang = spread + back * 1.6 + u * 0.35;
    const x = 0.14 + Math.sin(ang) * L * (0.6 + 0.4 * u) + Math.sin(ang * 0.6) * L * 0.3 * (1 - u);
    const z = 1.85 + Math.cos(ang) * L;
    const y = 0.62 + Math.sin(u * 2.6) * 0.6 * (1 - back * 0.6) - u * u * 0.5 + Math.sin(t * 3.1 + ph + u * 3) * 0.18 * u;
    return out.set(s * x, y, z);
  }
}

export class RoachModel {
  constructor(coat = 0, { hero = false, physical = true } = {}) {
    this.coat = coat; this.hero = hero;
    const G = parts(hero ? 0 : 1);
    let M = materials(coat, physical && hero);
    if (hero) { // own copies so hit flashes stay local
      M = Object.fromEntries(Object.entries(M).map(([k, m]) => [k, m.clone()]));
    }
    this.M = M;
    const root = (this.root = new THREE.Group());
    const tilt = (this.tilt = new THREE.Group()); root.add(tilt);
    const body = (this.body = new THREE.Group()); tilt.add(body);
    const add = (g, m, parent = body, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = false; parent.add(o); return o; };
    this.abdomen = add(G.abdomen, M.body);
    add(G.thorax, M.limb); add(G.cerci, M.limb, body, false);
    this.shield = add(G.shield, M.shield); this.shield.position.set(0, 0.7, 1.2); this.shield.rotation.x = 0.12;
    this.head = new THREE.Group(); this.head.position.set(0, 0.6, 1.62); body.add(this.head);
    add(G.head, M.limb, this.head); add(G.eyes, M.eye, this.head, false);
    this.wings = [1, -1].map(s => {
      const hinge = new THREE.Group(); hinge.position.set(s * 0.3, 0.75, 0.75); body.add(hinge);
      add(s > 0 ? G.tegR : G.tegL, M.wing, hinge);
      const fh = new THREE.Group(); fh.position.set(s * 0.3, 0.86, 0.45); body.add(fh);
      const f = add(s > 0 ? G.fanR : G.fanL, M.fan, fh, false); f.renderOrder = 2;
      fh.visible = false;
      return { s, hinge, fh };
    });
    this.legs = [];
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const L = LEGS[i];
      const leg = { i, s, L, grp: (i + (s > 0 ? 0 : 1)) % 2, hip: V(L.hip[0] * s, L.hip[1], L.hip[2]), rest: V(L.foot[0] * s, 0, L.foot[2]),
        foot: V(), from: V(), to: V(), t: 1, fem: add(G.femur, M.limb, tilt), tib: add(G.tibia, M.limb, tilt), tar: add(G.tarsus, M.limb, tilt, false) };
      this.legs.push(leg);
    }
    this.antMat = M.limb;
    this.ants = [1, -1].map(s => new Antenna(s, this.hero ? M.limb : once('antm' + coat, () => new THREE.MeshStandardMaterial({ color: M.limb.color, roughness: 0.4, side: THREE.DoubleSide })), hero ? 14 : 8));
    if (hero) { this.antMat = new THREE.MeshStandardMaterial({ color: M.limb.color, roughness: 0.4, side: THREE.DoubleSide }); this.ants.forEach(a => (a.mesh.material = this.antMat)); }
    this.group = new THREE.Group();
    this.group.add(root, ...this.ants.map(a => a.mesh));
    this.load = new THREE.Group(); this.load.position.set(0, 1.25, -0.6); body.add(this.load);
    this.t = Math.random() * 10; this.open = 0; this.flip = 0; this.climbK = 0; this.sq = 0; this.sqV = 0; this.air = 0; this.planted = false;
    this.pitch = 0; this.roll = 0; this.lastYaw = 0; this.gait = 0; this.look = 0;
    this.orient = new THREE.Quaternion();
  }

  squash(v) { this.sqV += v; }
  resetPose() { this.planted = false; this.ants.forEach(a => (a.init = false)); this.snap = true; }

  // st: { x,y,z,yaw,speed,vx,vz,air,glide,dash,climb:{nx,nz}|null,down,turn,lookAt,groundAt }
  update(dt, st) {
    this.t += dt;
    const t = this.t, root = this.root;
    root.position.set(st.x, st.y, st.z);
    // Orientation: upright, or belly to the wall.
    const snap = this.snap || !this.planted; this.snap = false;
    if (st.climb) {
      const n = _a.set(st.climb.nx, 0, st.climb.nz), dir = st.climbDir || 0;
      _f.set(0, 1, 0).addScaledVector(_d.set(-n.z, 0, n.x), Math.sin(dir) * 0.8).normalize();
      const x = _c.crossVectors(n, _f).normalize();
      _q.setFromRotationMatrix(_basis.makeBasis(x, n, _f));
      root.position.x -= n.x * 1.25; root.position.z -= n.z * 1.25; root.position.y += 1.2;
    } else {
      _q.setFromAxisAngle(UP, st.yaw);
    }
    if (snap) this.orient.copy(_q); else this.orient.slerp(_q, ease(st.climb || this.wasClimb > 0 ? 14 : 40, dt));
    this.wasClimb = st.climb ? 0.3 : Math.max(0, (this.wasClimb || 0) - dt);
    root.quaternion.copy(this.orient);

    const sp = st.speed || 0, moving = clamp(sp / 30, 0, 1.6);
    this.open += ((st.glide ? 1 : 0) - this.open) * ease(st.glide ? 16 : 9, dt);
    this.flip += ((st.down ? 1 : 0) - this.flip) * ease(10, dt);
    this.air += ((st.air && !st.climb ? 1 : 0) - this.air) * ease(14, dt);
    if (snap) { this.open = st.glide ? 1 : 0; this.flip = st.down ? 1 : 0; this.air = st.air ? 1 : 0; }

    // Body attitude
    const targetPitch = st.climb ? 0 : clamp(-(st.vy || 0) * 0.008, -0.35, 0.3) * this.air + (st.dash ? 0.05 : 0) - (st.rear || 0) * 0.5;
    const targetRoll = clamp(-(st.turn || 0) * 0.025, -0.22, 0.22) * (st.glide ? 2.5 : 1);
    this.pitch += (targetPitch - this.pitch) * ease(10, dt); this.roll += (targetRoll - this.roll) * ease(10, dt);
    // spring squash
    const k = 260, c = 18; this.sqV += (-k * this.sq - c * this.sqV) * Math.min(dt, 0.033); this.sq = clamp(this.sq + this.sqV * Math.min(dt, 0.033), -0.35, 0.35);
    this.gait += dt * (sp * 0.9);
    const bob = Math.sin(this.gait * 2) * 0.025 * Math.min(1, moving) + Math.sin(t * 2.2) * 0.012;
    const b = this.body;
    b.position.y = bob - (st.dash ? 0.1 : 0) + this.sq * 0.4 + (st.rear || 0) * 0.4;
    b.rotation.set(this.pitch, Math.sin(this.gait) * 0.03 * Math.min(1, moving), this.roll);
    b.scale.set(1 - this.sq * 0.25, 1 + this.sq * 0.6, 1 + this.sq * 0.35 + (st.dash ? 0.06 : 0));
    this.tilt.rotation.z = this.flip * Math.PI + (st.down ? Math.sin(t * 9) * 0.12 * this.flip : 0);
    this.tilt.position.y = this.flip * 1.25;
    const br = 1 + Math.sin(t * 3) * 0.015 + (st.hiss || 0) * 0.08;
    this.abdomen.scale.set(br, br, 1);

    // Head look
    let look = Math.sin(t * 0.7) * 0.25 * (1 - Math.min(1, moving * 3));
    if (st.lookAt !== undefined && st.lookAt !== null) look = clamp(st.lookAt, -0.6, 0.6);
    this.look += (look - this.look) * ease(8, dt);
    this.head.rotation.set((st.eat || 0) * (0.3 + Math.sin(t * 30) * 0.15), this.look, 0);

    // Wings
    for (const w of this.wings) {
      const o = this.open, fl = Math.sin(t * 70 + w.s) ;
      const threat = st.rear || 0;
      w.hinge.rotation.set(0, 0, 0);
      w.hinge.rotation.order = 'YZX';
      w.hinge.rotation.y = -w.s * (o * 0.95 + threat * 0.25);
      w.hinge.rotation.z = w.s * (o * (0.35 + fl * 0.12) + threat * 0.3);
      w.hinge.rotation.x = o * 0.25 + threat * 0.2 + (st.dash ? 0.04 : 0);
      w.fh.visible = o > 0.04;
      if (w.fh.visible) {
        w.fh.scale.set(0.2 + o * 0.8, 1, 0.5 + o * 0.5);
        w.fh.rotation.order = 'ZYX';
        w.fh.rotation.set(0, -w.s * 0.25 * o + w.s * (1 - o) * 0.8, w.s * (0.15 + fl * 0.55 * o));
      }
    }

    root.updateMatrixWorld(true);
    _inv.copy(this.tilt.matrixWorld).invert();
    this.stepLegs(dt, st, snap);

    const sweepBack = Math.max(this.open, st.dash ? 0.8 : moving * 0.25, this.flip * 0.5);
    for (const a of this.ants) {
      _h.set(a.side * 0.14, 0.62, 1.85).applyMatrix4(this.tilt.matrixWorld);
      a.update(dt, _k.copy(_h), this.tilt.matrixWorld, t, clamp(sweepBack, 0, 1) * 0.8, (st.alert || 0) - (1 - Math.min(1, moving)) * 0.2);
    }
    if (this.hero) {
      const f = st.flash || 0, glow = st.glow || 0;
      for (const key of ['wing', 'shield', 'body', 'limb']) this.M[key].emissive.setRGB(f * 0.9 + glow * 0.5, f * 0.5 + glow * 0.28, f * 0.4 + glow * 0.05);
    }
  }

  stepLegs(dt, st, snap) {
    const M = this.tilt.matrixWorld;
    const free = this.air > 0.5 || this.flip > 0.3 || !!st.climb || this.wasClimb > 0;
    const sp = st.speed || 0;
    const stride = clamp(0.5 + sp * 0.035, 0.5, 1.5);
    const dur = clamp(0.9 / Math.max(sp, 4), 0.045, 0.16);
    const vx = st.vx || 0, vz = st.vz || 0;
    let stepping = [false, false];
    for (const l of this.legs) if (l.t < 1) stepping[l.grp] = true;
    for (const l of this.legs) {
      const { L, s } = l;
      if (free) {
        // Procedural pose in body space.
        _f.copy(l.rest);
        if (this.flip > 0.3) { _f.y = -0.5 + Math.sin(this.t * 22 + l.i * 2 + s) * 0.35; _f.x *= 0.75; _f.z += Math.cos(this.t * 19 + l.i) * 0.4; }
        else if (st.climb) { const ph = this.gait * 1.3 + l.grp * Math.PI; const m = Math.min(1, sp / 8); _f.z += Math.sin(ph) * 0.55 * m; _f.y = Math.max(0, Math.cos(ph)) * 0.3 * m; }
        else { _f.x *= 0.8; _f.y = -0.35 + Math.sin(this.t * 12 + l.i) * 0.06; _f.z = _f.z * 0.8 - 0.5 - l.i * 0.25 - this.open * 0.4; }
        if (!l.cur || snap) l.cur = _f.clone(); else l.cur.lerp(_f, ease(20, dt));
        l.foot.copy(l.cur).applyMatrix4(M); l.t = 1;
        _f.copy(l.cur);
      } else {
        _a.copy(l.rest).applyMatrix4(M);
        if (snap || !this.planted || l.foot.distanceToSquared(_a) > 16) { l.foot.copy(_a); l.t = 1; }
        _b.copy(_a); _b.x += vx * dur * 1.1; _b.z += vz * dur * 1.1;
        if (l.t >= 1) {
          const err = Math.hypot(l.foot.x - _a.x, l.foot.z - _a.z);
          const lim = sp > 2 ? stride * 0.75 : 0.35;
          if ((err > lim && !stepping[1 - l.grp]) || err > 2.2) { l.from.copy(l.foot); l.to.copy(_b); l.t = 0; stepping[l.grp] = true; }
        }
        if (l.t < 1) {
          l.t = Math.min(1, l.t + dt / dur);
          l.to.lerp(_b, 0.3);
          l.foot.lerpVectors(l.from, l.to, l.t);
          l.foot.y = _a.y + Math.sin(l.t * Math.PI) * (0.22 + stride * 0.15);
        } else l.foot.y = _a.y;
        _f.copy(l.foot).applyMatrix4(_inv);
        (l.cur ||= V()).copy(_f);
      }
      // Two-bone IK hip -> ankle; tarsus lies along the ground toward the foot.
      _h.copy(l.hip); _h.y += this.body.position.y;
      _c.subVectors(_f, _h); _c.y = 0; const hl = _c.length() || 1; _c.multiplyScalar(1 / hl);
      const ank = _k.copy(_f).addScaledVector(_c, -L.c * 0.8); ank.y += L.c * 0.45;
      _d.subVectors(ank, _h); let d = _d.length();
      const maxd = (L.a + L.b) * 0.98;
      if (d > maxd) { ank.copy(_h).addScaledVector(_d, maxd / d); _f.lerp(ank, 0.5); d = maxd; _d.subVectors(ank, _h); }
      d = Math.max(d, 0.2); _d.normalize();
      const along = (L.a * L.a - L.b * L.b + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, L.a * L.a - along * along));
      // pole: up and outward
      _b.set(s * 1.0, 0.55, l.i === 2 ? -0.3 : 0.1); _b.addScaledVector(_d, -_b.dot(_d)).normalize();
      const knee = (l.knee ||= V()).copy(_h).addScaledVector(_d, along).addScaledVector(_b, hgt);
      const A = (l.ank ||= V()).copy(ank), Fp = (l.fp ||= V()).copy(_f), H = (l.hp ||= V()).copy(_h);
      place(l.fem, H, knee); place(l.tib, knee, A); place(l.tar, A, Fp);
    }
    this.planted = true;
  }

  setVisible(v) { this.group.visible = v; }
}
