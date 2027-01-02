// Eyewear modelled to fit each face.
import * as THREE from '../vendor/three.module.min.js';
import { Model, surface } from './geom.js';

// Outline functions return [x, y] in -1..1 for angle t; x>0 is toward the temple.
const sq = (e, taper = 0, lift = 0) => t => { const c = Math.cos(t), s = Math.sin(t); let x = Math.sign(c) * Math.abs(c) ** e, y = Math.sign(s) * Math.abs(s) ** e; if (y < 0) x *= 1 + taper * y; return [x, y + lift * x]; };
const SHAPES = {
  // w,h half extents (m); rim thickness; arms
  neo: { w: 0.0235, h: 0.0125, o: t => { const [x, y] = sq(0.75, 0.25, 0.12)(t); return [x, y > 0 ? y * 0.8 : y]; }, rim: 0.0009, lens: '#15181a', mirror: 0.75, alpha: 0.93, frame: ['#1a1a1c', 0.3, 1], wrap: 0.28, dy: -0.001 },
  trinity: { w: 0.026, h: 0.0135, o: t => { const [x, y] = sq(0.8, 0.3, 0.22)(t); return [x * (1 + 0.08 * Math.max(0, y)), y > 0 ? y * 0.85 : y]; }, rim: 0.0016, lens: '#0c0d10', mirror: 0.6, alpha: 0.95, frame: ['#0a0a0a', 0.2, 0, 0, 1], wrap: 0.38, arm: 0.0022 },
  morpheus: { w: 0.0165, h: 0.0165, o: sq(1), rim: 0.0008, lens: '#8fa39a', mirror: 1, alpha: 1, frame: ['#9aa0a0', 0.25, 1], wrap: 0.12, arms: false, dx: -0.002, dy: 0.001 },
  agent: { w: 0.026, h: 0.0165, o: sq(0.42, 0.12, 0.03), rim: 0.0011, lens: '#1c1a16', mirror: 0.55, alpha: 0.9, frame: ['#55585a', 0.3, 1], wrap: 0.18, top: true },
  round: { w: 0.021, h: 0.02, o: sq(1), rim: 0.0012, lens: '#141414', mirror: 0.5, alpha: 0.92, frame: ['#222222', 0.3, 1], wrap: 0.15 },
  small: { w: 0.021, h: 0.012, o: sq(0.9), rim: 0.001, lens: '#1a1410', mirror: 0.5, alpha: 0.9, frame: ['#6a5a40', 0.3, 1], wrap: 0.2 },
  switch: { w: 0.025, h: 0.012, o: sq(0.6, 0.2, 0.1), rim: 0.001, lens: '#c8a040', mirror: 0.8, alpha: 0.85, frame: ['#cccccc', 0.25, 1], wrap: 0.35 },
  wrap: { w: 0.029, h: 0.017, o: sq(0.6, 0.25, 0.1), rim: 0.002, lens: '#101214', mirror: 0.7, alpha: 0.95, frame: ['#111111', 0.3, 0, 0, 0.6], wrap: 0.5, arm: 0.003 },
  clear: { w: 0.025, h: 0.018, o: sq(0.55, 0.1), rim: 0.0016, lens: '#8090a0', mirror: 0.2, alpha: 0.18, frame: ['#2a2018', 0.35, 0, 0, 0.5], wrap: 0.12 },
  wire: { w: 0.023, h: 0.019, o: sq(0.9), rim: 0.0008, lens: '#8090a0', mirror: 0.2, alpha: 0.15, frame: ['#a89878', 0.3, 1], wrap: 0.1 },
  goggle: { w: 0.03, h: 0.02, o: sq(0.5, 0.1), rim: 0.004, lens: '#20282a', mirror: 0.6, alpha: 0.9, frame: ['#151515', 0.6, 0], wrap: 0.45, arm: 0.006 },
};

export function glassesGeometry(style, fit) {
  const S = { ...(SHAPES[style.s || style] || SHAPES.agent), ...(typeof style === 'object' ? style : {}) };
  const { eye, nasion, temple, ear, k = 1 } = fit; // eye: left eye centre; all relative to the same origin
  const frame = new Model(), lens = new Model();
  const cx = Math.max(eye.x, S.w * k + 0.0085 * k) + (S.dx || 0) * k, cy = eye.y + (S.dy || 0) * k;
  const z0 = Math.max(eye.z + 0.0275 * k, nasion.z + 0.004 * k);
  const w = S.w * k, h = S.h * k, N = 28;
  const pt = (sg, t, sc = 1, dz = 0) => {
    const [ox, oy] = S.o(t), x = ox * w * sc, y = oy * h * sc, bulge = (1 - sc * sc) * 0.0025 * k + (sc < 1 ? 0 : 0);
    const X = cx + x, Z = z0 - Math.max(0, X - 0.012 * k) ** 2 * S.wrap * 14 / k - x * x * 2 + bulge * 1.0 + dz;
    return [sg * X, cy + y, Z];
  };
  for (const sg of [1, -1]) {
    const g = surface(N, 4, (u, v) => pt(sg, (sg > 0 ? u : 1 - u) * Math.PI * 2, Math.max(0.001, v)));
    lens.add(g, '#ffffff');
    const ring = []; for (let i = 0; i < N; i++) ring.push(pt(sg, (i / N) * Math.PI * 2));
    if (S.rim) frame.tube(ring, S.rim * k, S.frame, 40, 5, true);
    if (S.top) { const top = []; for (let i = 0; i <= 10; i++) top.push(pt(sg, 0.15 + (i / 10) * 2.8, 1.02, 0.0005)); frame.tube(top, S.rim * 1.9 * k, S.frame, 16, 5); }
    const outer = pt(sg, 0.25);
    if (S.arms !== false) {
      const ex = Math.max(Math.abs(outer[0]), temple.x + 0.006 * k), ar = (S.arm || 0.0011) * k;
      const path = [outer, [sg * (Math.abs(outer[0]) + 0.004 * k), outer[1], outer[2] - 0.006 * k], [sg * ex, cy + 0.004 * k, temple.z], [sg * (ear.x + 0.004 * k), ear.y + 0.002 * k, ear.z + 0.005 * k], [sg * (ear.x + 0.001 * k), ear.y - 0.012 * k, ear.z - 0.018 * k]];
      if (S.arm) frame.add(surface(12, 4, (u, v) => { const c = new THREE.CatmullRomCurve3(path.map(a => new THREE.Vector3(...a))).getPoint(u), a = v * Math.PI * 2; return [c.x + Math.cos(a) * ar * 0.5, c.y + Math.sin(a) * ar * 1.6 * (1 - u * 0.5), c.z]; }), S.frame);
      else frame.tube(path, ar, S.frame, 16, 4);
    }
    // nose pad
    const inner = pt(sg, Math.PI + 0.5);
    frame.tube([inner, [sg * 0.0085 * k, cy - 0.006 * k, nasion.z - 0.004 * k]], 0.0007 * k, S.frame, 4, 4);
  }
  const a = pt(1, Math.PI - 0.35), b = pt(-1, Math.PI - 0.35);
  frame.tube([a, [0, a[1] + 0.004 * k, Math.max(a[2], nasion.z + 0.006 * k)], b], Math.max(0.0011, S.rim) * k, S.frame, 8, 5);
  return { frame: frame.geometry(), lens: lens.geometry(), S };
}

function rigid(g, bone) {
  const n = g.attributes.position.count, j = new Uint16Array(n * 4), w = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { j[i * 4] = bone; w[i * 4] = 255; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); return g;
}

export function buildGlasses(fig, style, W) {
  const A = fig.asm, k = fig.k, sc = v => v.clone().multiplyScalar(k);
  if (!A.glasses) {
    const G = glassesGeometry(style, { eye: sc(fig.eyesB[0]), nasion: sc(fig.fit.nasion), temple: sc(fig.fit.temple), ear: sc(fig.fit.earTop), k: k * fig.body.s });
    rigid(G.frame, fig.K.bi.head); rigid(G.lens, fig.K.bi.head); A.glasses = G; A.geos.push(G.frame, G.lens);
  }
  const { frame, lens, S } = A.glasses;
  const fm = fig.mesh(frame, fig.mat('plain', {}, { physical: false, params: { side: THREE.DoubleSide } }), 'glassesFrame', { shadow: false });
  const opaque = S.alpha >= 1;
  const lm = fig.mesh(lens, fig.mat('lens', { uLensC: { value: new THREE.Color(S.lens) }, uLensP: { value: new THREE.Vector4(S.mirror, S.alpha, 0.04, 0) } },
    { params: { transparent: !opaque, side: THREE.DoubleSide, depthWrite: S.alpha > 0.5 } }), 'glassesLens', { shadow: false });
  lm.renderOrder = 3;
  for (const m of [fm, lm]) { m.userData.glasses = true; m.userData.maxLod = 1; }
}
