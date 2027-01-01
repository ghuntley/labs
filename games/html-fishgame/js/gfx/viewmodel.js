// First-person arms, rod and guns, drawn in their own pass.
import * as THREE from 'three';
import { Kit, makeRig, col } from './kit.js';
import { surface } from './mat.js';
import { gunModel } from './guns.js';
import { GUNS } from '../content.js';
import { SPR } from './fx.js';
import { clamp, lerp, damp, sat, smooth, sstep, spring, outCubic, TAU } from '../util.js';

const SKIN = '#d99a72', SLEEVE = '#ff7a45';
export const RODS = [
  { c: '#8a6a48', c2: '#5a4030', grip: '#6a5038', reel: '#7a7a70', tex: 'bark' },
  { c: '#d8b860', c2: '#8a6a28', grip: '#3a2a20', reel: '#b08a40', tex: 'wood', nodes: 1 },
  { c: '#2a8ad8', c2: '#f4f4f4', grip: '#c8a070', reel: '#c0c8d0', tex: 'flat' },
  { c: '#26282e', c2: '#e83a2a', grip: '#1c1c20', reel: '#e83a2a', tex: 'cloth' },
  { c: '#a8b4c4', c2: '#3ad8ff', grip: '#2a3040', reel: '#3ad8ff', tex: 'metal', metal: 1 },
  { c: '#e0a82a', c2: '#7a2ad8', grip: '#3a1a50', reel: '#ffcf3a', tex: 'metal', metal: 1, glow: 1 },
];
export const BOBBERS = [['#e8402a', '#f4f0e6'], ['#ff8a2a', '#f4f0e6'], ['#ffd23a', '#2a6ad8'], ['#ff3a8a', '#f4f4f4'], ['#7a3aff', '#5ff0ff']];

// A hand closed around a handle, built in an explicit frame and joined to its forearm.
// o: c centre of the grip, up along the handle toward the thumb, fwd the way the knuckles point,
// right true for a right hand, rx/rz half-width and half-depth of the handle, elbow, trigger, thumb ('wrap'|'fwd'), s scale.
function hand(k, o) {
  const V = a => new THREE.Vector3(...a);
  const C = V(o.c), U = V(o.up).normalize(); let F = V(o.fwd); F.addScaledVector(U, -F.dot(U)).normalize();
  const S = new THREE.Vector3().crossVectors(F, U).multiplyScalar(o.right ? 1 : -1); // toward the back of the hand
  const sc = o.s || 1, rx = (o.rx ?? 0.016) + 0.009 * sc, rz = (o.rz ?? o.rx ?? 0.02) + 0.009 * sc;
  const P = (x, y, z) => [C.x + S.x * x + U.x * y * sc + F.x * z, C.y + S.y * x + U.y * y * sc + F.y * z, C.z + S.z * x + U.z * y * sc + F.z * z];
  // point on the ring around the handle: a=0 back of hand, a=90deg front, a=180deg far side
  const ring = (a, y, g = 0) => P(Math.cos(a) * (rx + g), y, Math.sin(a) * (rz + g));
  k.mat(SKIN, 'flat', { r: 0.6 });
  const wrist = P(rx * 0.75 + 0.006, -0.012, -(rz + 0.05 * sc));
  // palm: a flattened mass from the knuckles back to the wrist
  const frame = new THREE.Matrix4().makeBasis(S, U, new THREE.Vector3().crossVectors(S, U)).setPosition(C);
  const zs = new THREE.Vector3().crossVectors(S, U).dot(F);
  k.pushM(frame);
  k.ball(rx + 0.004, -0.004 * sc, -0.012 * sc * zs, 0.016 * sc, 0.043 * sc, 0.04 * sc, 14);
  k.ball(rx * 0.7, -0.008 * sc, -(rz + 0.018 * sc) * zs, 0.019 * sc, 0.036 * sc, 0.03 * sc, 12);
  k.pop();
  k.limb(P(rx * 0.8, -0.008, -(rz + 0.015)), wrist, 0.026 * sc, 0.024 * sc, 10);
  for (let i = 0; i < 4; i++) {
    const y = 0.027 - i * 0.0185, fr = (0.0102 - i * 0.0006) * sc;
    if (i === 0 && o.trigger) {
      const t = o.trigger;
      const pts = [ring(0.1, y), ring(0.75, y + 0.004, 0.004), [lerp(ring(1.2, y)[0], t[0], 0.6) + S.x * 0.012, lerp(ring(1.2, y)[1], t[1], 0.6), lerp(ring(1.2, y)[2], t[2], 0.6) + S.z * 0.012], t];
      k.tube(pts, q => fr * (1 - q * 0.15), 8, { sub: 10 }); k.ball(...t, fr * 0.85, fr * 0.85, fr * 0.85, 8); continue;
    }
    const end = (o.wrap ?? 3.5) - i * 0.12, pts = [];
    for (let j = 0; j <= 7; j++) pts.push(ring(lerp(-0.15, end, j / 7), y - j * 0.0006));
    k.tube(pts, q => fr * (1 - q * 0.18) * (1 + 0.06 * Math.sin(q * 12)), 8, { sub: 12 });
    k.ball(...pts[7], fr * 0.82, fr * 0.82, fr * 0.82, 8);
  }
  // thumb hugs the handle
  const th = o.thumb === 'fwd'
    ? [P(rx * 0.4, 0.018, -(rz + 0.03)), P(rx * 0.95, 0.04, -rz * 0.6), P(rx * 0.95, 0.05, rz * 0.6), P(rx * 0.85, 0.052, rz + 0.022)]
    : o.thumb === 'side'
    ? [P(rx * 0.5, 0.015, -(rz + 0.03)), ring(-0.5, 0.04, 0.004), ring(-0.35, 0.06, 0.002), ring(-0.25, 0.078, 0)]
    : [P(rx * 0.3, 0.012, -(rz + 0.028)), ring(-1.6, 0.026, 0), ring(-2.6, 0.03, -0.002), ring(-3.5, 0.026, 0)];
  k.tube(th, q => (0.015 - q * 0.005) * sc, 8, { sub: 10 }); k.ball(...th[3], 0.01 * sc, 0.01 * sc, 0.01 * sc, 8);
  forearm(k, wrist, o.elbow, !o.right, sc);
}
// Forearm + rolled sleeve from wrist w to elbow e.
function forearm(k, w, e, watch, sc = 1) {
  const L = t => [lerp(w[0], e[0], t), lerp(w[1], e[1], t), lerp(w[2], e[2], t)];
  k.mat(SKIN, 'flat', { r: 0.6 });
  k.ball(w[0], w[1], w[2], 0.024 * sc, 0.024 * sc, 0.024 * sc, 10);
  const r = t => lerp(0.024, 0.04, Math.min(1, t)) * sc;
  k.tube([w, L(0.5), e, L(1.5)], t => r(t * 1.5), 12, { sub: 8, caps: false });
  const len = k.along(L(0.5), L(1.6)), q = r(0.5) + 0.008;
  k.mat(SLEEVE, 'cloth', { s: 5, r: 0.9 }); k.lathe([[q - 0.012, 0], [q + 0.004, 0.006], [q + 0.006, 0.035], [q + 0.002, 0.045], [q + 0.006, 0.12], [q + 0.012, len]], 14);
  k.mat('#ffe08a', 'cloth', { s: 5 }); for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 0.07 + ((i * 0.37) % 1) * 0.2; k.ball(Math.cos(a) * (q + 0.004), y, Math.sin(a) * (q + 0.004), 0.008, 0.011, 0.008, 6); }
  k.pop();
  if (watch) { k.along(L(0.12), L(0.3)); k.mat('#3a2a20', 'flat', { r: 0.5 }).cyl(0, 0, 0, r(0.12) + 0.003, r(0.18) + 0.003, 0.02, 14); k.pop(); }
  else { k.along(L(0.14), L(0.3)); k.mat('#2ab8a8', 'rope', { s: 20 }).torus(0, 0, 0, r(0.14) + 0.002, 0.005, 14, 5); k.mat('#f4f0e6', 'rope', { s: 20 }).torus(0, 0.012, 0, r(0.17) + 0.002, 0.004, 14, 5); k.pop(); }
}

// Per-gun hold: hip position, ads distance, and how each hand sits (gun space, +z forward, +x = left).
const HOLD = {
  pistol: { hip: [0.14, -0.135, -0.44], ads: 0.4, kick: 1.0, rot: 0.12, s: 1 },
  smg: { hip: [0.17, -0.175, -0.4], ads: 0.3, kick: 0.5, rot: 0.13, s: 0.9 },
  ak47: { hip: [0.17, -0.175, -0.4], ads: 0.3, kick: 0.8, rot: 0.13, s: 0.85 },
  mg45: { hip: [0.19, -0.2, -0.42], ads: 0.32, kick: 0.6, rot: 0.14, s: 0.8 },
  minigun: { hip: [0.24, -0.25, -0.56], ads: 0.3, kick: 0.35, rot: 0.14, s: 0.8 },
};

function handsFor(id, G) {
  // Built in gun space. The right hand is on -x.
  const R = new Kit(), L = new Kit(), up = [0, 0.96, 0.28];
  if (id === 'minigun') hand(R, { right: true, c: [0, -0.005, -0.17], up: [0, 1, 0.08], fwd: [0.2, 0, 1], rx: 0.017, elbow: [-0.2, -0.2, -0.6] });
  else hand(R, { right: true, c: [0, id === 'pistol' ? -0.04 : -0.03, -0.026], up, fwd: [0.25, 0, 1], rx: 0.014, rz: 0.022, trigger: [-0.004, id === 'pistol' ? 0.006 : 0.012, 0.045], elbow: [-0.17, -0.24, -0.45] });
  const [gx, gy, gz] = G.gripL;
  if (id === 'pistol') hand(L, { c: [0.004, -0.058, -0.022], up, fwd: [-0.55, 0, 1], rx: 0.026, rz: 0.03, wrap: 2.9, thumb: 'fwd', s: 0.95, elbow: [0.24, -0.3, -0.4] });
  else if (id === 'ak47') hand(L, { c: [0, 0.06, 0.28], up: [0, 0, 1], fwd: [-1, 0.15, 0.35], rx: 0.024, rz: 0.024, wrap: 2.7, thumb: 'side', elbow: [0.26, -0.26, -0.05] });
  else if (id === 'minigun') hand(L, { c: [0, 0.156, 0.2], up: [0, 0, 1], fwd: [-0.5, 0.85, 0.3], rx: 0.019, wrap: 3.2, elbow: [0.34, -0.2, 0.0] });
  else { const z = id === 'mg45' ? 0.37 : gz; hand(L, { c: [gx, id === 'mg45' ? -0.022 : -0.014, z], up: [0, 1, 0], fwd: [-0.6, 0, 1], rx: 0.016, elbow: [gx + 0.27, gy - 0.28, z - 0.36] }); }
  return { R: R.geometry(), L: L.geometry() };
}

export function bobberGeo(tier) {
  const k = new Kit(), [a, b] = BOBBERS[tier] || BOBBERS[0];
  if (tier === 4) { k.mat(b, 'flat', { e: 2.5 }).ball(0, 0, 0, 0.09, 0.09, 0.09, 12); k.mat(a, 'metal', { m: 0.8, r: 0.3 }); k.push(0, 0, 0, 0, 0.4); k.torus(0, 0, 0, 0.15, 0.02, 18, 6); k.pop(); k.rod([0, 0.08, 0], [0, 0.26, 0], 0.012, 0.006, 5); k.mat(b, 'flat', { e: 4 }).ball(0, 0.27, 0, 0.025, 0.025, 0.025, 6); }
  else if (tier >= 2) { k.mat(a, 'flat', { r: 0.3 }).lathe([[0.001, -0.12], [0.06, -0.08], [0.075, 0.02]], 12); k.mat(b, 'flat', { r: 0.3 }).lathe([[0.075, 0.02], [0.06, 0.1], [0.02, 0.17], [0.001, 0.18]], 12); k.mat(a, 'flat', { r: 0.3, e: tier === 3 ? 0.6 : 0 }); for (let i = 0; i < 3; i++) { k.push(0, 0, 0, i * 2.094); k.extrude([[0.05, -0.1], [0.13, -0.14], [0.12, -0.04], [0.06, 0.04]], 0.012); k.pop(); } k.rod([0, 0.17, 0], [0, 0.3, 0], 0.01, 0.008, 5); }
  else { k.mat(b, tier ? 'flat' : 'wood', { r: 0.4, s: 8 }).ball(0, 0, 0, 0.1, 0.1, 0.1, 14, { t1: 0.5 }); k.mat(a, 'flat', { r: 0.3 }).ball(0, 0, 0, 0.1, 0.1, 0.1, 14, { t0: 0.5 }); k.mat('#222').cyl(0, -0.005, 0, 0.101, 0.101, 0.012, 14, false); k.mat(a, 'flat', { e: 0.5 }).rod([0, 0.09, 0], [0, 0.24, 0], 0.012, 0.01, 5); }
  return k.geometry();
}

const ROD_N = 16, ROD_L = 1.25;

export class ViewModel {
  constructor(fxTex) {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(54, 1.6, 0.01, 10);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x806040, 0.8);
    this.flashL = new THREE.PointLight(0xffb060, 0, 3, 1.5); this.scene.add(this.sun, this.sun.target, this.hemi, this.flashL);
    this.mat = surface({ char: true, rim: 0.25, texK: 0.8 });
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.sway = new THREE.Group(); this.root.add(this.sway);
    this.guns = {}; this.cur = null; this.held = 'rod';
    this.kick = { x: 0, v: 0 }; this.kickR = { x: 0, v: 0 }; this.sx = { x: 0, v: 0 }; this.sy = { x: 0, v: 0 }; this.jumpY = { x: 0, v: 0 };
    this.t = 0; this.bob = 0; this.raise = 1; this.flashT = 0; this.spinA = 0;
    // muzzle flash
    const fm = new THREE.MeshBasicMaterial({ map: fxTex, color: new THREE.Color(6, 3.6, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const fg = new THREE.PlaneGeometry(1, 1); const uv = fg.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) + (SPR.flash % 4)) / 4, (uv.getY(i) + 3 - Math.floor(SPR.flash / 4)) / 4);
    this.flash = new THREE.Group(); const f1 = new THREE.Mesh(fg, fm), f2 = new THREE.Mesh(fg, fm), f3 = new THREE.Mesh(fg, fm);
    f2.rotation.y = Math.PI / 2; f2.scale.set(1.8, 0.7, 1); f2.position.z = 0.5; f3.rotation.set(0, Math.PI / 2, 0); f3.rotateX(Math.PI / 2); f3.scale.set(1.8, 0.7, 1); f3.position.z = 0.5;
    this.flash.add(f1, f2, f3); this.flash.visible = false;
    this.buildRod(0);
    this.rodPose = { x: 0.2, y: -0.2, z: -0.42, rx: 0.5, ry: 0.3, rz: -0.25, bend: 0, side: 0 };
    this.tip = new THREE.Vector3(); this.muzzleW = new THREE.Vector3();
  }

  buildRod(tier) {
    if (this.rodTier === tier) return; this.rodTier = tier;
    if (this.rod) { this.rod.removeFromParent(); }
    const S = RODS[tier] || RODS[0], g = new THREE.Group(); this.rod = g; this.sway.add(g);
    // rod space: handle at origin, shaft toward -z
    const k = new Kit();
    k.push(0, 0, 0, 0, -Math.PI / 2); // +y -> -z
    k.mat(S.grip, tier < 4 && tier !== 3 ? 'wood' : 'skin', { s: 10, r: 0.8 }); k.lathe([[0.001, -0.3], [0.02, -0.3], [0.022, -0.28], [0.019, -0.1], [0.02, 0.06], [0.017, 0.2], [0.012, 0.24]], 12);
    k.mat(S.reel, 'metal', { m: 0.9, r: 0.3 }).cyl(0, 0.06, 0, 0.021, 0.021, 0.07, 12); k.cyl(0, -0.31, 0, 0.023, 0.023, 0.03, 12);
    k.pop();
    // spinning reel under the rod
    k.mat('#8a8f98', 'metal', { m: 0.9, r: 0.3 }); k.rod([0, -0.015, -0.1], [0, -0.07, -0.09], 0.008, 0.01, 6);
    k.mat(S.reel, 'metal', { m: 0.8, r: 0.3, e: S.glow ? 0.3 : 0 }).ball(0, -0.095, -0.085, 0.026, 0.036, 0.042, 12);
    k.rod([0, -0.095, -0.11], [0, -0.095, -0.16], 0.03, 0.03, 14); k.mat('#e8f0e0', 'rope', { s: 30 }).rod([0, -0.095, -0.122], [0, -0.095, -0.15], 0.031, 0.031, 14, false);
    hand(k, { right: true, c: [0, 0, 0.0], up: [0, 0, -1], fwd: [-0.6, -0.8, -0.3], rx: 0.019, elbow: [0.2, -0.25, 0.42] });
    g.add(new THREE.Mesh(k.geometry(), this.mat));
    // crank + left hand
    const c = new Kit(); c.mat('#b0b4bc', 'metal', { m: 1, r: 0.3 }); c.rod([0, 0, 0], [-0.03, 0, 0], 0.006, 0.006, 6); c.rod([-0.03, 0, 0], [-0.03, -0.05, 0], 0.006, 0.006, 6); c.mat('#222', 'flat', { r: 0.5 }).rod([-0.03, -0.05, 0], [-0.065, -0.05, 0], 0.011, 0.011, 8);
    this.crank = new THREE.Mesh(c.geometry(), this.mat); this.crank.position.set(-0.022, -0.095, -0.085); g.add(this.crank);
    const h = new Kit(); hand(h, { c: [0.012, 0, 0], up: [-0.6, 0.8, 0], fwd: [0.6, 0.3, -0.8], rx: 0.008, s: 0.85, elbow: [-0.3, -0.25, 0.36] });
    this.rodL = new THREE.Mesh(h.geometry(), this.mat); g.add(this.rodL);
    // flexible shaft, rebuilt each frame on the CPU (cheap)
    const n = ROD_N, sides = 6, geo = new THREE.BufferGeometry();
    this.shaft = { pos: new Float32Array((n + 1) * sides * 3), nor: new Float32Array((n + 1) * sides * 3), pts: Array.from({ length: n + 1 }, () => new THREE.Vector3()), sides };
    const idx = [], colr = [], c1 = col(S.c), c2 = col(S.c2);
    for (let i = 0; i <= n; i++) for (let j = 0; j < sides; j++) { const cc = (S.nodes ? i % 3 === 0 : i % 4 === 0) ? c2 : c1; colr.push(...cc); if (i < n) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); idx.push(a, a + sides, b + sides, a, b + sides, b); } }
    geo.setAttribute('position', new THREE.BufferAttribute(this.shaft.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(this.shaft.nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); geo.setIndex(idx);
    this.shaftMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: S.metal ? 0.3 : 0.45, metalness: S.metal ? 0.8 : 0.1, side: THREE.DoubleSide, emissive: S.glow ? 0x442200 : 0 }));
    this.shaftMesh.frustumCulled = false; g.add(this.shaftMesh);
    const rg = new THREE.TorusGeometry(0.009, 0.0016, 4, 10), rm = new THREE.MeshStandardMaterial({ color: S.glow ? 0xffd060 : 0xc0c4cc, metalness: 1, roughness: 0.3 });
    this.guides = [3, 6, 9, 11, 13].map((i, j) => { const m = new THREE.Mesh(rg, rm); m.userData.i = i; m.scale.setScalar(1.5 - j * 0.22); g.add(m); return m; });
  }
  bendRod(bend, side) {
    const { pos, nor, pts, sides } = this.shaft; let a = 0, b = 0; const seg = ROD_L / ROD_N;
    pts[0].set(0, 0, -0.22);
    const d = new THREE.Vector3();
    for (let i = 1; i <= ROD_N; i++) { const t = i / ROD_N; a = bend * Math.pow(t, 1.7) * 1.25; b = side * t * t; d.set(Math.sin(b), -Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b)); pts[i].copy(pts[i - 1]).addScaledVector(d, seg); }
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), up = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= ROD_N; i++) {
      d.subVectors(pts[Math.min(ROD_N, i + 1)], pts[Math.max(0, i - 1)]).normalize(); Y.crossVectors(d, up).normalize(); X.crossVectors(Y, d);
      const r = lerp(0.0085, 0.0022, Math.pow(i / ROD_N, 0.8));
      for (let j = 0; j < sides; j++) { const an = (j / sides) * TAU, cx = Math.cos(an), sy = Math.sin(an), o = (i * sides + j) * 3; const nx = X.x * cx + Y.x * sy, ny = X.y * cx + Y.y * sy, nz = X.z * cx + Y.z * sy; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; pos[o] = pts[i].x + nx * r; pos[o + 1] = pts[i].y + ny * r; pos[o + 2] = pts[i].z + nz * r; }
    }
    this.shaftMesh.geometry.attributes.position.needsUpdate = this.shaftMesh.geometry.attributes.normal.needsUpdate = true;
    for (const m of this.guides) { const i = m.userData.i; m.position.copy(pts[i]); m.lookAt(this.rod.localToWorld(d.copy(pts[i + 1]))); m.translateY(-0.011 * m.scale.x); }
  }

  gun(i) {
    const id = GUNS[i].id;
    if (!this.guns[id]) {
      const G = gunModel(id), rig = makeRig(G.def, G.geo, this.mat), H = handsFor(id, G);
      const g = new THREE.Group(), inner = new THREE.Group(); inner.rotation.y = Math.PI; g.add(inner); inner.add(rig.mesh);
      const R = new THREE.Mesh(H.R, this.mat), L = new THREE.Mesh(H.L, this.mat); inner.add(R, L);
      for (const m of [R, L]) m.frustumCulled = false;
      inner.scale.setScalar(HOLD[id].s); this.sway.add(g); g.visible = false;
      this.guns[id] = { g, inner, rig, G, L, id, hold: HOLD[id] };
    }
    return this.guns[id];
  }

  fire(i) {
    const h = HOLD[GUNS[i].id];
    this.kick.v += 1.6 * h.kick + 0.4; this.kick.x = Math.min(0.06, this.kick.x + 0.012 * h.kick + 0.004);
    this.kickR.v += 5 * h.kick; this.kickR.x = Math.min(0.25, this.kickR.x + 0.03 * h.kick);
    this.flashT = 0.045; this.slideT = 1; this.flash.rotation.z = Math.random() * 6.28; this.flashSeed = 0.8 + Math.random() * 0.5;
    this.rollK = (Math.random() - 0.5) * 0.04 * h.kick;
  }
  onSwap() { this.raise = 0; }
  castFlick() { this.flick = 1; }
  yank() { this.yankT = 1; }
  hookJolt() { this.yankT = 0.6; }

  // s: { game, dt, lookDX, lookDY, aspect, motion }
  update(g, dt, look) {
    const p = g.p, L = g.line; this.t += dt;
    const motion = look.motion ?? 1;
    this.cam.aspect = look.aspect;
    // keep the weapon framed on narrow screens
    const narrow = sat((1.5 - look.aspect) / 0.9);
    this.cam.fov = lerp(54, 68, narrow) - p.aiming * 6; this.cam.updateProjectionMatrix();
    this.root.visible = !p.down && !look.hide;
    if (!this.root.visible) return;

    const sp = Math.hypot(p.vx, p.vz), mv = p.ground ? sat(sp / 6) : 0;
    this.mv = lerp(this.mv || 0, mv, damp(10, dt)); this.bob += dt * (5 + sp * 1.1);
    const ads = smooth(p.held === 'gun' ? p.aiming : 0), amp = (1 - ads * 0.85) * motion;
    // look sway lags behind the view
    this.sx.v += clamp(-look.dx, -0.2, 0.2) * 2.2; this.sy.v += clamp(look.dy, -0.2, 0.2) * 2.2;
    spring(this.sx, 0, 120, 16, dt); spring(this.sy, 0, 120, 16, dt); spring(this.kick, 0, 320, 26, dt); spring(this.kickR, 0, 260, 22, dt); spring(this.jumpY, clamp(-p.vy * 0.004, -0.03, 0.03), 150, 14, dt);
    this.sx.x = clamp(this.sx.x, -0.06, 0.06); this.sy.x = clamp(this.sy.x, -0.06, 0.06);
    const bx = Math.sin(this.bob) * 0.012 * this.mv, by = -Math.abs(Math.cos(this.bob)) * 0.012 * this.mv + Math.sin(this.t * 1.6) * 0.0025;
    this.dashK = lerp(this.dashK || 0, p.dashT > 0 ? 1 : 0, damp(14, dt));
    this.sway.position.set((bx + this.sx.x * 0.5) * amp - narrow * 0.07 * (1 - ads), (by + this.sy.x * 0.5 + this.jumpY.x) * amp - this.dashK * 0.04, this.dashK * 0.03);
    this.sway.rotation.set(this.sy.x * 0.8 * amp, this.sx.x * 1.2 * amp, (this.sx.x * 1.5 + (look.strafe || 0) * -0.03) * amp + this.dashK * 0.15);
    this.raise = Math.min(1, this.raise + dt / 0.24);
    const rz = 1 - outCubic(this.raise), lowY = -rz * 0.3 - (look.lower || 0) * 0.35, lowR = -rz * 0.7 - (look.lower || 0) * 0.5;

    const want = p.held === 'gun' ? this.gun(p.gun) : null;
    if (want !== this.cur) { if (this.cur) this.cur.g.visible = false; this.cur = want; if (want) { want.g.visible = true; want.inner.add(this.flash); this.flash.position.set(want.G.muzzle[0], want.G.muzzle[1], want.G.muzzle[2] + 0.04); } this.raise = Math.min(this.raise, 0.05); }
    this.rod.visible = !want;
    const U = this.mat.userData.u; U.uGold.value = 0;
    if (p.frenzyT > 0) { U.uRim.value = 1.2 + Math.sin(this.t * 20) * 0.4; U.uRimCol.value.setRGB(1, 0.6, 0.15); } else { U.uRim.value = 0.22; U.uRimCol.value.setRGB(1, 0.95, 0.9); }

    if (want) this.poseGun(want, g, dt, ads, lowY, lowR, look);
    else { this.buildRod(g.lv('pole')); this.poseRod(g, L, dt, lowY, lowR); this.flashL.intensity = 0; }
  }

  poseGun(W, g, dt, ads, lowY, lowR, look) {
    const p = g.p, G = GUNS[p.gun], h = W.hold, b = W.rig.b, info = W.G;
    let x = h.hip[0], y = h.hip[1], z = h.hip[2], rx = 0, ry = h.rot, rz = 0;
    if (info.heavy) { x = lerp(x, 0.17, ads); y = lerp(y, -0.23, ads); ry = lerp(ry, 0.1, ads); }
    else { x = lerp(x, 0, ads); y = lerp(y, -info.sight * h.s - 0.006, ads); z = lerp(z, -h.ads, ads); ry = lerp(ry, 0, ads); rz = lerp(0.06, 0, ads); rx = lerp(0.02, 0, ads); }
    const kk = 1 - ads * 0.6;
    z += this.kick.x * kk; rx += this.kickR.x * kk; rz += (this.rollK || 0) * this.kickR.x * 8;
    // reload choreography
    let lx = 0, ly = 0, lz = 0, magY = 0, magR = 0, bolt = 0;
    if (p.reloadT > 0) {
      const u = 1 - p.reloadT / G.reloadS, inn = sstep(0, 0.18, u) * (1 - sstep(0.82, 1, u));
      rz += -0.55 * inn * (info.heavy ? -0.5 : 1); rx += 0.22 * inn; x -= 0.04 * inn; y += 0.02 * inn; ry += 0.25 * inn;
      const out = sstep(0.18, 0.38, u), back = sstep(0.45, 0.68, u);
      magY = -(out - back) * 0.35; magR = (out - back) * 0.4;
      const reach = sstep(0.05, 0.2, u) * (1 - sstep(0.68, 0.8, u));
      const mz = b.mag.rest.z - info.gripL[2], my = b.mag.rest.y - info.gripL[1] - 0.08;
      if (W.id !== 'pistol') { lz = mz * reach; ly = (my + magY) * reach; lx = (b.mag.rest.x - info.gripL[0]) * reach + 0.02 * reach; } else { ly = magY * reach - 0.05 * reach; lx = 0.03 * reach; }
      const slap = Math.exp(-(((u - 0.68) / 0.03) ** 2)); y += slap * 0.012; rx += slap * 0.06;
      bolt = Math.exp(-(((u - 0.84) / 0.04) ** 2)); rz += bolt * 0.15;
      if (W.id === 'pistol' && u > 0.75) { ly += 0.08 * sstep(0.75, 0.82, u) * (1 - sstep(0.88, 1, u)); }
    }
    b.mag.position.y = b.mag.rest.y + magY; b.mag.rotation.x = magR; b.mag.visible = magY > -0.33;
    W.L.position.set(lx, ly, lz);
    this.slideT = Math.max(0, (this.slideT || 0) - dt * 14);
    const empty = p.ammo[p.gun] === 0 && W.id === 'pistol';
    b.slide.position.z = b.slide.rest.z - Math.max(this.slideT, bolt, empty ? 1 : 0) * (W.id === 'pistol' ? 0.035 : 0.06);
    b.trig.rotation.x = -this.slideT * 0.3;
    if (b.spin) { this.spinA += dt * p.spin * 28; b.spin.rotation.z = this.spinA; const s = p.spin * (this.flashT > 0 || p.spin >= 1 && g.inp?.fire ? 1 : 0.15); x += Math.sin(this.t * 90) * 0.002 * s * p.spin; y += Math.cos(this.t * 77) * 0.002 * s * p.spin; }
    W.g.position.set(x, y + lowY, z); W.g.rotation.set(rx + lowR, ry, rz, 'YXZ');
    this.flashT -= dt;
    const fl = this.flashT > 0 && (look.flash ?? 1) > 0.01;
    this.flash.visible = fl;
    if (fl) { const s = (W.id === 'pistol' ? 0.11 : W.id === 'smg' ? 0.12 : 0.17) * this.flashSeed * (0.5 + 0.5 * (look.flash ?? 1)) * (1 - ads * 0.4); this.flash.scale.setScalar(s); }
    this.flashL.intensity = fl ? 1.5 * (look.flash ?? 1) : 0; this.flashL.position.set(x, y + 0.15, z - 0.4);
  }

  poseRod(g, L, dt, lowY, lowR) {
    const P = this.rodPose, T = { x: 0.22, y: -0.2, z: -0.42, rx: 0.42, ry: 0.16, rz: -0.2, bend: 0.05, side: 0, lh: 0 };
    let rate = 12;
    this.flick = Math.max(0, (this.flick || 0) - dt * 2.6); this.yankT = Math.max(0, (this.yankT || 0) - dt * 2.2);
    switch (L.st) {
      case 'charge': { const c = outCubic(sat(L.t / 0.4)) * 0.6 + L.charge * 0.4; Object.assign(T, { x: 0.22 + c * 0.06, y: -0.2 + c * 0.04, z: -0.42 + c * 0.02, rx: 0.42 + c * 0.5, ry: 0.16 - c * 0.4, rz: -0.2 - c * 0.25, bend: -0.1 * c, side: 0.25 * c }); rate = 16; break; }
      case 'fly': Object.assign(T, { x: 0.17, y: -0.21, z: -0.5, rx: 0.22, ry: 0.2, rz: -0.15, bend: 0.3 * this.flick }); rate = 30; break;
      case 'wait': Object.assign(T, { x: 0.19, y: -0.19, z: -0.44, rx: 0.36, ry: 0.2, bend: 0.08 + (L.nibbling > 0 ? 0.15 : 0), lh: 1 }); break;
      case 'bite': Object.assign(T, { x: 0.17, y: -0.2, z: -0.46, rx: 0.28, ry: 0.26, bend: 0.55 + Math.sin(this.t * 40) * 0.08, lh: 1 }); rate = 25; break;
      case 'reel': {
        const ten = L.ten || 0, surge = L.mode === 'surge' ? 1 : L.mode === 'warn' ? 0.4 : 0;
        Object.assign(T, { x: 0.19 + L.lean * 0.05, y: -0.2, z: -0.44, rx: 0.6 + ten * 0.15 - surge * 0.12 + (L.reeling ? Math.sin(this.t * 9) * 0.025 : 0), ry: 0.2 - L.lean * 0.3, rz: -0.2 - L.lean * 0.35, bend: 0.4 + ten * 0.6 + Math.sin(this.t * 31) * 0.04 * (surge + ten), side: (L.swing || 0) * 0.5 - L.lean * 0.2, lh: 1 });
        rate = 10; break;
      }
    }
    if (this.yankT > 0) { const u = Math.sin(this.yankT * Math.PI); T.rx += u * 0.5; T.y += u * 0.04; T.z += u * 0.03; T.bend += u * 0.4; rate = 28; }
    const k = damp(rate, dt);
    for (const c in T) P[c] = lerp(P[c] ?? T[c], T[c], k);
    this.rod.scale.setScalar(0.8); this.rod.position.set(P.x * 1.05, P.y + 0.0 + lowY, P.z - 0.04); this.rod.rotation.set(P.rx + lowR, P.ry, P.rz, 'YXZ');
    const cranking = L.st === 'reel' && L.reeling;
    this.crankA = (this.crankA || 0) + dt * (cranking ? 16 * g.st.reelK : 0);
    this.crank.rotation.x = this.crankA;
    // left hand follows the crank knob, or drops out of view
    const ka = this.crankA, ky = -Math.cos(ka) * 0.05, kz = -Math.sin(ka) * 0.05;
    this.rodL.position.set(-0.085 - (1 - P.lh) * 0.1, -0.095 + ky - (1 - P.lh) * 0.4, -0.085 + kz);
    this.rodL.visible = P.lh > 0.05;
    this.root.updateMatrixWorld(true);
    this.bendRod(P.bend, P.side);
  }

  // Project a viewmodel-space point into the world so tracers and line meet the drawn tip.
  toWorld(v, worldCam, out) {
    out.copy(v).project(this.cam); const d = v.length();
    out.z = 0.5; out.unproject(worldCam).sub(worldCam.position).normalize().multiplyScalar(Math.max(0.3, d)).add(worldCam.position);
    return out;
  }
  tipWorld(cam, out) { this.root.updateMatrixWorld(true); return this.toWorld(this.rod.localToWorld(this.tip.copy(this.shaft.pts[ROD_N])), cam, out); }
  muzzleWorld(cam, out) { if (!this.cur) return out.copy(cam.position); this.root.updateMatrixWorld(true); return this.toWorld(this.cur.inner.localToWorld(this.muzzleW.set(...this.cur.G.muzzle)), cam, out); }
  ejectWorld(cam, out) { if (!this.cur) return out.copy(cam.position); return this.toWorld(this.cur.inner.localToWorld(this.muzzleW.set(...this.cur.G.eject)), cam, out); }
}
