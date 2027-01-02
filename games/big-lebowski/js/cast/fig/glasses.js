// Eyewear modelled to fit each face.
import * as THREE from '../../gfx/three.js';
import { Model, surface } from './geom.js';
import { marksLayer } from './textures.js';
import { finishLevel } from './surface.js';

// Outline functions return [x, y] in -1..1 for angle t; x>0 is toward the temple.
const sq = (e, taper = 0, lift = 0) => t => { const c = Math.cos(t), s = Math.sin(t); let x = Math.sign(c) * Math.abs(c) ** e, y = Math.sign(s) * Math.abs(s) ** e; if (y < 0) x *= 1 + taper * y; return [x, y + lift * x]; };
// teardrop: flat across the top, swelling low toward the cheek
const drop = t => { const [x, y] = sq(0.8)(t); return y > 0 ? [x, y * 0.72] : [x * (1 + 0.25 * y) + 0.18 * -y, y * (1.15 - 0.2 * Math.max(0, -x))]; };
const CLEAR = { lens: '#8090a0', mirror: 0.2, alpha: 0.15 };
const SHAPES = {
  // w,h half extents (m); rim thickness; arms
  aviator: { w: 0.0295, h: 0.0265, o: drop, rim: 0.001, lens: '#d8a030', mirror: 0.25, alpha: 0.14, tint: 0.75, frame: ['#c0a060', 0.3, 1], wrap: 0.2, top: true, bar: true, dy: -0.001, dz: 0.003, gap: 0.0065 },
  cop: { w: 0.028, h: 0.022, o: drop, rim: 0.0009, lens: '#1a1c14', mirror: 0.6, alpha: 0.92, frame: ['#b8a070', 0.3, 1], wrap: 0.15, top: true },
  wayfarer: { w: 0.026, h: 0.018, o: sq(0.45, 0.18, 0.08), rim: 0.0026, lens: '#121410', mirror: 0.5, alpha: 0.93, frame: ['#0c0c0c', 0.25, 0, 0, 0.8], wrap: 0.15, arm: 0.0025 },
  big: { w: 0.029, h: 0.023, o: sq(0.55, 0.15), rim: 0.0014, ...CLEAR, frame: ['#8a6a48', 0.3, 0.6], wrap: 0.1, top: true },
  clear: { w: 0.025, h: 0.018, o: sq(0.55, 0.1), rim: 0.0016, ...CLEAR, frame: ['#2a2018', 0.35, 0, 0, 0.5], wrap: 0.12 },
  horn: { w: 0.026, h: 0.019, o: sq(0.5, 0.15, 0.06), rim: 0.0024, ...CLEAR, frame: ['#3a2010', 0.3, 0, 0, 0.6], wrap: 0.12, arm: 0.0022 },
  wire: { w: 0.023, h: 0.019, o: sq(0.9), rim: 0.0008, ...CLEAR, frame: ['#a89878', 0.3, 1], wrap: 0.1 },
  granny: { w: 0.018, h: 0.017, o: sq(1), rim: 0.0008, lens: '#a070b0', mirror: 0.2, alpha: 0.12, tint: 0.7, frame: ['#b0a080', 0.3, 1], wrap: 0.1 },
  round: { w: 0.022, h: 0.021, o: sq(1), rim: 0.0016, lens: '#141414', mirror: 0.5, alpha: 0.92, frame: ['#111111', 0.3, 0], wrap: 0.15 },
  oval: { w: 0.024, h: 0.015, o: sq(0.95), rim: 0.0014, lens: '#1a1410', mirror: 0.55, alpha: 0.92, frame: ['#2a1a10', 0.3, 0, 0, 0.6], wrap: 0.25 },
  wrap: { w: 0.029, h: 0.017, o: sq(0.6, 0.25, 0.1), rim: 0.002, lens: '#101214', mirror: 0.7, alpha: 0.95, frame: ['#111111', 0.3, 0, 0, 0.6], wrap: 0.5, arm: 0.003 },
};

const _n = new THREE.Vector3(), mix = (a, b, t) => a + (b - a) * t;

// Cross-section of a frame: a flat band with chamfered corners. [across, deep, normal across, normal deep, edge]
const SECTION = (() => {
  const s = [], c = 0.45;
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const q = x * y > 0 ? [[1, 1 - c, 1, 0, 0.5], [1 - c * 0.3, 1 - c * 0.3, 0.707, 0.707, 1], [1 - c, 1, 0, 1, 0.5]] : [[1 - c, 1, 0, 1, 0.5], [1 - c * 0.3, 1 - c * 0.3, 0.707, 0.707, 1], [1, 1 - c, 1, 0, 0.5]];
    for (const [a, b, na, nb, e] of q) s.push([a * x, b * y, na * x, nb * y, e]);
  }
  return s;
})();

/** Sweeps that section along a path. `side(p, t)` gives the direction across the band; size(u) scales it. */
function band(path, a, b, side, closed = false, size = () => 1) {
  const P = [], N = [], I = [], E = [], n = path.length, S = SECTION.length, t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = path[i], p0 = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], p1 = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    t.subVectors(p1, p0).normalize(); side(p, u); u.addScaledVector(t, -u.dot(t)).normalize(); v.crossVectors(t, u);
    const k = size(i / (n - 1));
    for (const [x, y, nx, ny, e] of SECTION) {
      P.push(p.x + (u.x * x * a + v.x * y * b) * k, p.y + (u.y * x * a + v.y * y * b) * k, p.z + (u.z * x * a + v.z * y * b) * k);
      N.push(u.x * nx + v.x * ny, u.y * nx + v.y * ny, u.z * nx + v.z * ny); E.push(e);
    }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < S; j++) {
    const p = i * S + j, q = i * S + (j + 1) % S, r = ((i + 1) % n) * S + j, s = ((i + 1) % n) * S + (j + 1) % S;
    I.push(p, q, s, p, s, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I); g.userData.edge = E; return g;
}
const along = (pts, n) => new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a))).getPoints(n);
const UP = (p, o) => o.set(0, 1, 0);

export function glassesGeometry(style, fit, fine = true) {
  const S = { ...(SHAPES[style.s || style] || SHAPES.wayfarer), ...(typeof style === 'object' ? style : {}) };
  const { eye, nasion, temple, ear, k = 1, clear } = fit; // eye: left eye centre; all relative to the same origin
  const frame = new Model({ wear: 0.6 }), lens = new Model({ wear: 0 }), lensUV = [];
  const cx = Math.max(eye.x, S.w * k + (S.gap ?? 0.0085) * k) + (S.dx || 0) * k, cy = eye.y + (S.dy || 0) * k;
  const z0 = Math.max(eye.z + 0.0275 * k, nasion.z + 0.004 * k) + (S.dz || 0) * k;
  const w = S.w * k, h = S.h * k, N = fine ? 40 : 28;
  const pt = (sg, t, sc = 1, dz = 0) => {
    const [ox, oy] = S.o(t), x = ox * w * sc, y = oy * h * sc, bulge = (1 - sc * sc) * 0.0025 * k;
    const X = cx + x, Z = z0 - Math.max(0, X - 0.012 * k) ** 2 * S.wrap * 14 / k - x * x * 2 + bulge + dz;
    return [sg * X, cy + y, Z];
  };
  for (const sg of [1, -1]) {
    const at = u => (sg > 0 ? u : 1 - u) * Math.PI * 2, g = surface(N, 4, (u, v) => pt(sg, at(u), Math.max(0.001, v)));
    // Lenses are optically more curved than they are modelled, so each gathers a wide view of the room.
    const P = g.attributes.position, Nn = g.attributes.normal, dome = S.dome ?? 0.32, uv = [], back = Nn.getZ(P.count >> 1) < 0 ? -1 : 1;
    if (back < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const s = I[i]; I[i] = I[i + 1]; I[i + 1] = s; } }
    for (let i = 0; i < P.count; i++) {
      const t = at((i % (N + 1)) / N), sc = Math.max(0.001, Math.floor(i / (N + 1)) / 4), [ox, oy] = S.o(t);
      const x = sg * ox * sc, y = oy * sc; uv.push(x, y);
      _n.set(Nn.getX(i) * back + x * dome, Nn.getY(i) * back + y * dome * Math.max(0.6, h / w), Math.abs(Nn.getZ(i))).normalize(); Nn.setXYZ(i, _n.x, _n.y, _n.z);
    }
    lens.add(g, '#ffffff'); lensUV.push(...uv);
    const ring = []; for (let i = 0; i < N; i++) ring.push(pt(sg, (i / N) * Math.PI * 2));
    const out = (p, o) => o.set(p.x - sg * cx, p.y - cy, 0), rr = S.rim * k;
    if (S.rim) { if (fine) frame.add(band(ring.map(p => new THREE.Vector3(...p)), rr * 0.9, rr * 1.25, out, true), S.frame); else frame.tube(ring, rr, S.frame, 40, 5, true); }
    if (S.top) {
      const top = []; for (let i = 0; i <= 10; i++) top.push(pt(sg, 0.15 + (i / 10) * 2.8, 1.02, 0.0005));
      if (fine) frame.add(band(along(top, 16), rr * 1.7, rr * 1.9, out, false, u => 0.6 + 0.4 * Math.sin(Math.PI * u) ** 0.3), S.frame); else frame.tube(top, rr * 1.9, S.frame, 16, 5);
    }
    const outer = pt(sg, 0.25);
    if (S.arms !== false) {
      const ex = Math.max(Math.abs(outer[0]), temple.x + 0.006 * k), ar = (S.arm || 0.0011) * k;
      const path = [outer, [sg * (Math.abs(outer[0]) + 0.004 * k), outer[1], outer[2] - 0.006 * k], [sg * ex, cy + 0.004 * k, temple.z], [sg * (ear.x + 0.004 * k), ear.y + 0.002 * k, ear.z + 0.005 * k], [sg * (ear.x + 0.001 * k), ear.y - 0.012 * k, ear.z - 0.018 * k]];
      if (clear) {
        // keep the arm outside a broad head
        const a = path[2], b = path[3], m = [0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        a[0] = sg * Math.max(Math.abs(a[0]), clear(a[1], a[2]) + 0.003 * k); b[0] = sg * Math.max(Math.abs(b[0]), clear(b[1] + 0.004 * k, b[2] + 0.008 * k) + 0.002 * k);
        m[0] = sg * Math.max((Math.abs(a[0]) + Math.abs(b[0])) / 2, clear(m[1], m[2]) + 0.003 * k); path.splice(3, 0, m);
      }
      if (fine) frame.add(band(along(path, 16), S.arm ? ar * 1.5 : ar * 1.1, S.arm ? ar * 0.55 : ar * 0.8, UP, false, u => 1 - 0.4 * u), S.frame);
      else if (S.arm) frame.add(surface(12, 4, (u, v) => { const c = new THREE.CatmullRomCurve3(path.map(a => new THREE.Vector3(...a))).getPoint(u), a = v * Math.PI * 2; return [c.x + Math.cos(a) * ar * 0.5, c.y + Math.sin(a) * ar * 1.6 * (1 - u * 0.5), c.z]; }), S.frame);
      else frame.tube(path, ar, S.frame, 16, 4);
    }
    if (S.clip) {
      // pince-nez: one arched bridge and a small mount on each lens, nothing strung across the nose below it
      const m = pt(sg, Math.PI - 0.2, 0.97);
      frame.ball(0.0013 * k, S.frame, [m[0], m[1], m[2] - 0.0006 * k], [1, 1.5, 1.2], 8);
    } else {
      // nose pad, tucked back behind the inner edge of the lens
      const inner = pt(sg, Math.PI + 0.35), ix = Math.abs(inner[0]);
      frame.tube([inner, [sg * Math.max(0.0085 * k, ix - 0.0035 * k), inner[1] - 0.0015 * k, Math.min(inner[2] - 0.004 * k, nasion.z - 0.004 * k)]], 0.0007 * k, S.frame, 4, 4);
    }
  }
  if (S.clip) {
    const a = pt(1, Math.PI - 0.2, 0.8), c = pt(1, Math.PI - 0.2), z = Math.max(c[2], nasion.z + 0.005 * k), top = c[1] + 0.0042 * k;
    const half = [a, c, [c[0] * 0.62, mix(c[1], top, 0.72), mix(c[2], z, 0.7)]];
    frame.tube([...half, [0, top, z], ...half.reverse().map(p => [-p[0], p[1], p[2]])], 0.0009 * k, S.frame, 20, 6);
  } else {
    const a = pt(1, Math.PI - 0.35), b = pt(-1, Math.PI - 0.35);
    frame.tube([a, [0, a[1] + 0.004 * k, Math.max(a[2], nasion.z + 0.006 * k)], b], Math.max(0.0011, S.rim) * k, S.frame, 8, 5);
  }
  if (S.bar) {
    // the straight brow bar of shooting glasses
    const a = pt(1, 2.0), b = pt(-1, 2.0), y = Math.max(a[1], pt(1, 1.57)[1]) + 0.0005 * k;
    frame.tube([a, [a[0] * 0.5, y, z0 + 0.0005 * k], [0, y, z0 + 0.001 * k], [b[0] * 0.5, y, z0 + 0.0005 * k], b], 0.0011 * k, S.frame, 12, 5);
  }
  const lg = lens.geometry(); lg.setAttribute('uv', new THREE.Float32BufferAttribute(lensUV, 2));
  return { frame: frame.geometry(), lens: lg, S };
}

function rigid(g, bone) {
  const n = g.attributes.position.count, j = new Uint16Array(n * 4), w = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { j[i * 4] = bone; w[i * 4] = 255; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); return g;
}

export function buildGlasses(fig, style, W) {
  const A = fig.asm, k = fig.k, sc = v => v.clone().multiplyScalar(k);
  if (!A.glasses) {
    const P = fig.face.base, n = fig.K.face.nskin;
    const clear = (y, z) => { let m = 0; for (let i = 0; i < n * 3; i += 3) if (P[i] > m && Math.abs(P[i + 1] - y) < 0.008 && Math.abs(P[i + 2] - z) < 0.008) m = P[i]; return m; };
    const G = glassesGeometry(style, { eye: sc(fig.eyesB[0]), nasion: sc(fig.fit.nasion), temple: sc(fig.fit.temple), ear: sc(fig.fit.earTop), k: k * fig.body.s, clear: fig.headDef.own ? clear : null }, fig.detail > 0);
    rigid(G.frame, fig.K.bi.head); rigid(G.lens, fig.K.bi.head); A.glasses = G; A.geos.push(G.frame, G.lens);
  }
  const { frame, lens, S } = A.glasses;
  const finish = W?.finish ?? finishLevel(fig.detail);
  const fm = fig.mesh(frame, fig.mat('plain', finish ? { tMarks: marksLayer(fig.C.tex, fig.detail), uProp: { value: new THREE.Vector2(1, 30) } } : {}, { physical: false, finish, params: { side: THREE.DoubleSide } }), 'glassesFrame', { shadow: false });
  const opaque = S.alpha >= 1;
  const lm = fig.mesh(lens, fig.mat('lens', { uLensC: { value: new THREE.Color(S.lens) }, uLensP: { value: new THREE.Vector4(S.mirror, S.alpha, 0.04, 0) } },
    { physical: false, params: { transparent: !opaque, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: S.alpha > 0.5 } }), 'glassesLens', { shadow: false });
  lm.renderOrder = 3;
  const all = [fm, lm];
  if (S.tint) {
    // coloured glass filters the light passing through it
    const c = new THREE.Color(S.tintc || S.lens).lerp(new THREE.Color(1, 1, 1), 1 - S.tint);
    const tm = new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, side: THREE.FrontSide, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    fig.mats.push(tm);
    const t = fig.mesh(lens, tm, 'glassesTint', { shadow: false, receive: false }); t.renderOrder = 2.5; t.userData.fx = true; all.push(t);
  }
  for (const m of all) { m.userData.glasses = true; m.userData.maxLod = 1; }
}
