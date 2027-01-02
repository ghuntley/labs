// Dressing tools mixed into Builder: shaped geometry, trim and seams, pipes and cables, clutter,
// consoles, light cards, practical fixtures, markings and reflective floors. See README.md.
import * as THREE from './three.js';
import * as S from './shapes.js';
import { MARKS, markName, markMeshes, labelMeshes, STYLES } from './marks.js';
import { cardMesh, CARD } from './cards.js';
import { mirrored, settings } from './materials.js';
import { baseOf } from './library.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const arr = v => [v.x, v.y, v.z];

// Moulding profiles in a unit square: x out from the wall, y up.
export const PROFILES = {
  flat: [[0, 0], [1, 0], [1, 1], [0, 1]],
  bevel: [[0, 0], [0.7, 0], [1, 0.3], [1, 0.7], [0.7, 1], [0, 1]],
  round: [[0, 0], ...Array.from({ length: 7 }, (_, i) => { const a = -PI / 2 + i / 6 * PI; return [Math.cos(a), 0.5 + Math.sin(a) * 0.5]; })],
  step: [[0, 0], [1, 0], [1, 0.35], [0.7, 0.35], [0.7, 0.7], [0.4, 0.7], [0.4, 1], [0, 1]],
  base: [[0, 0], [1, 0], [1, 0.7], [0.8, 0.8], [0.6, 0.82], [0.5, 1], [0, 1]],
  crown: [[0, 0], [0.15, 0], [0.2, 0.15], [0.35, 0.25], [0.45, 0.5], [0.65, 0.7], [0.85, 0.78], [1, 0.85], [1, 1], [0, 1]],
  rail: [[0, 0], [0.5, 0.05], [0.9, 0.3], [1, 0.5], [0.9, 0.7], [0.5, 0.95], [0, 1]],
  channel: [[0, 0], [1, 0], [1, 0.25], [0.5, 0.3], [0.5, 0.7], [1, 0.75], [1, 1], [0, 1]],
  tech: [[0, 0], [0.6, 0], [1, 0.2], [1, 0.4], [0.8, 0.45], [0.8, 0.55], [1, 0.6], [1, 0.8], [0.6, 1], [0, 1]],
};

const CRATES = [0x6a7078, 0x7a6e58, 0x56604e, 0x8a8e94, 0x8a5a30, 0x4a5668];
const WIRES = [0x1c1c1e, 0x2a2c30, 0x7a1c18, 0x1c3a6a, 0x8a7020, 0x3a3a3a];
const LAMPS = [0xff3020, 0xffb020, 0x40ff60, 0x40a0ff, 0xfff0d0];

export function install(Builder, { boxGeometry, cylGeometry, dress, toColor, tileOf, mat4, albedo }) {
  const shade = (t, k) => toColor(t).multiplyScalar(k);
  const glowC = (t, k = 1) => toColor(t).multiplyScalar(k);
  const cache = new Map();

  const M = {
    // ------------------------------------------------------------ plumbing
    get lod() { return this.q.dress ?? 1; },
    _n(n, min = 0) { return Math.max(min, Math.round(n * Math.min(1.2, this.lod || 0.25))); },
    _seg(n) { return this.q.detail ? n : Math.max(5, Math.round(n * 0.6)); },
    _w(x, y, z) { return V(x, y, z).applyMatrix4(this.stack); },
    _d(x, y, z) { return V(x, y, z).transformDirection(this.stack); },
    _yaw() { const e = this.stack.elements; return Math.atan2(e[8], e[10]); },
    // Run fn in a frame given by any of { yaw, rx, rz, s }.
    frame(x, y, z, o, fn) { const was = this.stack; this.stack = was.clone().multiply(mat4(x, y, z, o)); try { fn(this); } finally { this.stack = was; } return this; },
    _put(m, g, tint, o = {}, X) { if (!g.attributes.color || o.redress) dress(g, m, tint, { box: !g.attributes.uv, ...o }); return this.put(m, g, X || new THREE.Matrix4(), o); },
    // Many small parts: one shared shape per size, tinted per copy.
    _bit(m, w, h, d, x, y, z, tint, o = {}) {
      const q = v => Math.max(0.005, Math.round(v * 200) / 200), k = `${m}|${q(w)}|${q(h)}|${q(d)}|${settings.maps}`;
      let g = cache.get(k);
      if (!g) { if (cache.size > 600) cache.clear(); cache.set(k, (g = boxGeometry(m, q(w), q(h), q(d), [1, 1, 1], { bevel: Math.min(w, h, d) > 0.06 && this.q.detail ? undefined : 0 }))); }
      const md = { name: 'prim', parts: [{ name: m, geo: g, mat: null }] }, X = mat4(x, y, z, o).premultiply(this.stack);
      const off = o.shadow === false || (o.shadow === undefined && this.indoors && o.shell);
      (off ? this.shell : this.batch).add(md, X, toColor(tint ?? baseOf(m)));
      this.jobs.push(this.mat(m).then(mt => { md.parts[0].mat = mt; }));
      return this;
    },
    _occ(g, k = 1) { const o = g.userData.occ, c = g.attributes.color; if (o) for (let i = 0; i < c.count; i++) { const s = 1 + (o[i] - 1) * k; c.setXYZW(i, c.getX(i) * s, c.getY(i) * s, c.getZ(i) * s, Math.min(1, s)); } return g; },

    // ------------------------------------------------------------ shaped geometry
    // A cylinder or bar from a to b.
    beam(m, a, b, r = 0.05, tint, o = {}) {
      const A = S.vec(a), B = S.vec(b), d = B.clone().sub(A), len = d.length(); if (len < 1e-5) return this;
      const g = o.w ? boxGeometry(m, o.w, len, o.d || o.w, tint, o) : cylGeometry(m, r, len, tint, { n: o.n || this._seg(r > 0.2 ? 16 : 10), ...o });
      const X = new THREE.Matrix4().compose(A.lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1));
      return this.put(m, g, X, o);
    },
    // A smooth tube through points. o.bend rounds the corners of a hard path instead.
    tube(m, pts, r = 0.05, tint, o = {}) {
      const path = o.bend !== undefined ? S.fillet(pts, o.bend, this._seg(6)) : pts.length > 2 && !o.hard ? S.curve(pts, o.segs || this._seg(pts.length * 8)) : pts;
      return this._put(m, S.tube(path, r, { n: o.n || this._seg(10), tile: o.tile || tileOf(m), caps: o.caps ?? true, ribs: o.ribs }), tint, o);
    },
    torus(m, x, y, z, r, t, tint, o = {}) {
      const g = new THREE.TorusGeometry(r, t, o.nt || this._seg(10), o.n || this._seg(32), o.arc || PI * 2), uv = g.attributes.uv, tile = o.tile || tileOf(m), k = Math.max(1, Math.round(2 * PI * r / tile));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * Math.max(0.25, 2 * PI * t / tile));
      if (!o.upright) g.rotateX(PI / 2);
      return this._put(m, g, tint, o, mat4(x, y, z, o));
    },
    // Revolve [[radius, height], ...] about the vertical.
    lathe(m, x, y, z, prof, tint, o = {}) { return this._put(m, S.lathe(prof, { n: o.n || this._seg(24), tile: o.tile || tileOf(m), a0: o.a0, arc: o.arc }), tint, o, mat4(x, y, z, o)); },
    // Extrude an outline [[x, y], ...] through `depth` along local z.
    extrude(m, x, y, z, outline, depth, tint, o = {}) { return this._put(m, S.extrude(outline, depth, { bevel: this.q.detail ? o.bevel ?? 0.01 : 0, holes: o.holes }), tint, { ...o, box: true }, mat4(x, y, z, o)); },
    // A ramp or wedge: full height at -z, falling to nothing (or o.low) at +z.
    wedge(m, x, y, z, w, h, d, tint, o = {}) {
      const lo = o.low || 0, pts = lo > 0 ? [[-d / 2, 0], [d / 2, 0], [d / 2, lo], [-d / 2, h]] : [[-d / 2, 0], [d / 2, 0], [-d / 2, h]];
      const g = S.extrude(pts, w, { bevel: o.bevel ?? 0.005 }); g.rotateY(-PI / 2);
      return this._put(m, g, tint, { ...o, box: true }, mat4(x, y, z, o));
    },
    // Soft-edged box for cushions, seats and casings. Sits on y unless o.mid.
    cushion(m, x, y, z, w, h, d, tint, o = {}) { return this._put(m, S.roundBox(w, h, d, o.r ?? Math.min(w, h, d) * 0.3, this.q.detail ? 3 : 1, o.tile || tileOf(m)), tint, o, mat4(x, o.mid ? y : y + h / 2, z, o)); },
    // Any surface from f(u, v) -> [x, y, z].
    surface(m, nu, nv, f, tint, o = {}) { return this._put(m, S.grid(nu, nv, f, { tile: o.tile || tileOf(m), flip: o.flip, wrapU: o.wrap }), tint, o); },
    // Sweep a profile along a path.
    sweep(m, path, prof, tint, o = {}) { return this._put(m, S.sweep(path, prof, { up: o.up, tile: o.tile || tileOf(m), smooth: o.smooth, caps: o.caps ?? true }), tint, o); },
    // An arch standing in the local x-y plane, springing at y.
    arch(m, x, y, z, r, t, depth, tint, o = {}) {
      const n = this._seg(16), out = [];
      for (let i = 0; i <= n; i++) { const a = i / n * PI; out.push([Math.cos(a) * (r + t), Math.sin(a) * (r + t)]); }
      for (let i = n; i >= 0; i--) { const a = i / n * PI; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
      return this.extrude(m, x, y, z, out, depth, tint, o);
    },
    stairs(m, x, y, z, w, h, d, n, tint, o = {}) {
      return this.at(x, y, z, o.yaw || 0, () => { for (let i = 0; i < n; i++) { const s = d / n; this.box(m, 0, 0, -d / 2 + s * (i + 0.5), w, h * (n - i) / n, s, tint, o); } });
    },

    // ------------------------------------------------------------ trim and seams
    // A moulding along a path. The profile stands out to the right of the direction of travel (flip for the left).
    trim(m, path, { profile = 'bevel', h = 0.1, d = 0.04, tint, flip = false, up = [0, 1, 0], ...o } = {}) {
      const P = (PROFILES[profile] || profile).map(([a, b]) => [(flip ? -a : a) * d, b * h]);
      return this.sweep(m, path, P, tint, { up, shell: true, ...o });
    },
    // Moulding all round the inside of a room centred on (x, z).
    moulding(m, w, d, y, { x = 0, z = 0, profile = 'base', h = 0.15, depth = 0.03, tint, skip = [], ...o } = {}) {
      const c = { sw: [x - w / 2, y, z - d / 2], nw: [x - w / 2, y, z + d / 2], ne: [x + w / 2, y, z + d / 2], se: [x + w / 2, y, z - d / 2] };
      // walking so that the room stays on the right keeps the profile inside
      const sides = [['w', c.nw, c.sw], ['n', c.ne, c.nw], ['e', c.se, c.ne], ['s', c.sw, c.se]];
      for (const [k, a, b] of sides) if (!skip.includes(k)) this.trim(m, [a, b], { profile, h, d: depth, tint, ...o });
      return this;
    },
    // A rectangular frame on a wall, centred on (x, y, z) and facing yaw.
    border(m, x, y, z, yaw, w, h, t = 0.05, depth = 0.03, tint, o = {}) {
      return this.at(x, y, z, yaw, () => {
        const b = { mid: true, shell: true, ...o };
        this.box(m, 0, h / 2 - t / 2, depth / 2, w, t, depth, tint, b); this.box(m, 0, -h / 2 + t / 2, depth / 2, w, t, depth, tint, b);
        this.box(m, -w / 2 + t / 2, 0, depth / 2, t, h - t * 2, depth, tint, b); this.box(m, w / 2 - t / 2, 0, depth / 2, t, h - t * 2, depth, tint, b);
      });
    },
    // Clad a wall in separate raised panels with real gaps between them. (x, y, z) is the centre of the bottom edge.
    panels(m, x, y, z, yaw, w, h, { cols, rows = 1, gap = 0.02, depth = 0.03, tint, vary = 0.06, inset = 0, back = 0x101012, jitter = 0, ...o } = {}) {
      cols ||= Math.max(1, Math.round(w / 1.2)); const pw = w / cols, ph = h / rows, base = toColor(tint ?? baseOf(m));
      return this.at(x, y, z, yaw, () => {
        if (back !== null) this.box('matte', 0, 0, 0.004, w, h, 0.008, back, { shadow: false, bevel: 0 });
        if (!this.lod) { this.box(m, 0, 0, depth / 2, w, h, depth, base, { shell: true, ...o }); return; }
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const cx = -w / 2 + pw * (i + 0.5), cy = ph * j, dd = depth + (jitter ? this.rand() * jitter : 0), c = base.clone().multiplyScalar(1 + (this.rand() - 0.5) * 2 * vary);
          this.box(m, cx, cy + gap / 2, dd / 2, pw - gap, ph - gap, dd, c, { shell: true, ao: 0, ...o });
          if (inset) this.box(m, cx, cy + ph * inset, dd + 0.006, pw * (1 - inset * 2), ph * (1 - inset * 2), 0.012, c.clone().multiplyScalar(0.93), { shell: true, ao: 0 });
        }
      });
    },
    // A dark recessed line from a to b on a surface facing n.
    seam(a, b, { w = 0.012, n = [0, 1, 0], tint = 0x0c0c0e } = {}) {
      const A = S.vec(a), B = S.vec(b), N = S.vec(n).normalize(), d = B.clone().sub(A), len = d.length(); d.normalize();
      const X = V().crossVectors(d, N).normalize(), Mx = new THREE.Matrix4().makeBasis(X, d, N).setPosition(A.lerp(B, 0.5).addScaledVector(N, 0.002));
      return this.put('matte', boxGeometry('matte', w, len, 0.004, tint, { bevel: 0 }), Mx, { shadow: false });
    },
    // Seams dividing a wall rectangle into a grid.
    seams(x, y, z, yaw, w, h, cols = 4, rows = 2, o = {}) {
      return this.at(x, y, z, yaw, () => {
        for (let i = 1; i < cols; i++) { const u = -w / 2 + w * i / cols; this.seam([u, -h / 2, 0], [u, h / 2, 0], { n: [0, 0, 1], ...o }); }
        for (let j = 1; j < rows; j++) { const v = -h / 2 + h * j / rows; this.seam([-w / 2, v, 0], [w / 2, v, 0], { n: [0, 0, 1], ...o }); }
      });
    },
    // A row of bolt heads from a to b, standing out along n.
    bolts(a, b, count = 8, { n = [0, 0, 1], r = 0.015, m = 'steel', tint = 0x9a9ea4 } = {}) {
      if (!this.lod) return this;
      const A = S.vec(a), B = S.vec(b), N = S.vec(n).normalize();
      for (let i = 0; i < count; i++) { const p = A.clone().lerp(B, count > 1 ? i / (count - 1) : 0.5); this.beam(m, p, p.clone().addScaledVector(N, r * 0.7), r, tint, { n: 6, shadow: false }); }
      return this;
    },
    // Structural ribs across a room: up one wall, over the ceiling and down the other.
    ribs(m, w, h, d, { x = 0, z = 0, y = 0, every = 4, t = 0.4, depth = 0.3, knee = 0, tint, along = 'z' } = {}) {
      const L = along === 'z' ? d : w, W = along === 'z' ? w : d, n = Math.max(1, Math.round(L / every));
      return this.at(x, y, z, along === 'z' ? 0 : PI / 2, () => {
        for (let i = 0; i <= n; i++) {
          const zz = -L / 2 + L * i / n; if ((i === 0 || i === n) && n > 1) continue;
          const hw = W / 2, k = knee;
          const out = k ? [[-hw, 0], [-hw + depth, 0], [-hw + depth, h - depth - k], [-hw + depth + k, h - depth], [hw - depth - k, h - depth], [hw - depth, h - depth - k], [hw - depth, 0], [hw, 0], [hw, h], [-hw, h]]
            : [[-hw, 0], [-hw + depth, 0], [-hw + depth, h - depth], [hw - depth, h - depth], [hw - depth, 0], [hw, 0], [hw, h], [-hw, h]];
          this.extrude(m, 0, 0, zz, out, t, tint, { shell: true, bevel: 0.03 });
        }
      });
    },
    // Handrail from a to b (points on the floor).
    railing(a, b, { h = 1, every = 1.5, r = 0.025, m = 'steel', tint = 0xb0a060, bars = 2 } = {}) {
      const A = S.vec(a), B = S.vec(b), n = Math.max(1, Math.round(A.distanceTo(B) / every)), up = k => V(0, k, 0);
      for (let i = 0; i <= n; i++) { const p = A.clone().lerp(B, i / n); this.beam(m, p, p.clone().add(up(h)), r, tint); }
      for (let k = 0; k < bars; k++) { const y = h - k * h * 0.45; this.beam(m, A.clone().add(up(y)), B.clone().add(up(y)), k ? r * 0.7 : r, tint); }
      return this;
    },

    // ------------------------------------------------------------ pipes and cables
    // A pipe run with rounded elbows, flanges and, optionally, brackets and a valve.
    pipe(pts, r = 0.08, { m = 'paint', tint = 0x7a8088, every = 2.5, flange = true, valve = false, wall, band } = {}) {
      const P = pts.map(S.vec);
      this.tube(m, P, r, tint, { bend: r * 2.5, n: this._seg(r > 0.15 ? 16 : 12) });
      if (!this.lod) return this;
      const dark = shade(tint, 0.7);
      for (let i = 0; i < P.length - 1; i++) {
        const d = P[i + 1].clone().sub(P[i]), len = d.length(); d.normalize();
        const n = Math.max(1, Math.round(len / every));
        for (let k = 0; k <= n; k++) {
          const t = Math.min(len - r * 3, Math.max(r * 3, len * k / n)); if (len < r * 8) break;
          const p = P[i].clone().addScaledVector(d, t);
          if (flange) this.beam(m, p.clone().addScaledVector(d, -r * 0.3), p.clone().addScaledVector(d, r * 0.3), r * 1.35, dark, { n: this._seg(12) });
          if (wall && k < n) { const q = p.clone().addScaledVector(d, len / n / 2), W = S.vec(wall); this.beam('gunmetal', q.clone().addScaledVector(d, -0.03), q.clone().addScaledVector(d, 0.03), r * 1.15, undefined, { n: 10 }); this.beam('gunmetal', q, q.clone().add(W), 0, undefined, { w: 0.04 }); }
        }
        if (band && len > 1) { const p = P[i].clone().addScaledVector(d, len * 0.3); this.beam('paint', p, p.clone().addScaledVector(d, 0.15), r * 1.03, band); }
        if (valve && i === 0 && len > 1) {
          const p = P[i].clone().addScaledVector(d, len / 2), o = wall ? S.vec(wall).normalize().negate() : Math.abs(d.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0), c = p.clone().addScaledVector(o, r * 2.6);
          this.beam('brass', p.clone().addScaledVector(d, -r * 1.2), p.clone().addScaledVector(d, r * 1.2), r * 1.4);
          this.beam('steel', p, c, r * 0.25, 0x888888);
          const X = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), o), V(1, 1, 1));
          this._put('paint', new THREE.TorusGeometry(r * 1.5, r * 0.2, 6, 16), 0xb02018, {}, X);
          const s = V().crossVectors(o, d).normalize();
          this.beam('paint', c.clone().addScaledVector(s, -r * 1.5), c.clone().addScaledVector(s, r * 1.5), r * 0.12, 0xb02018, { n: 5 });
          this.beam('paint', c.clone().addScaledVector(d, -r * 1.5), c.clone().addScaledVector(d, r * 1.5), r * 0.12, 0xb02018, { n: 5 });
        }
      }
      return this;
    },
    // Several parallel pipes. `step` offsets each from the last.
    pipes(pts, n = 3, { step = [0, 0.25, 0], r = 0.07, tints = [0x7a8088, 0x8a6a40, 0x5a6470, 0x8a3a30], ...o } = {}) {
      const st = S.vec(step);
      for (let i = 0; i < n; i++) this.pipe(pts.map(p => S.vec(p).addScaledVector(st, i)), r * (0.6 + this.rand() * 0.7), { tint: tints[i % tints.length], every: 2 + this.rand() * 2, ...o, valve: o.valve && i === 0 });
      return this;
    },
    // A cable hanging between a and b, or lying along a list of points.
    cable(a, b, { sag, r = 0.015, tint = 0x1c1c1e, m = 'rubber', ribs = 0 } = {}) {
      const path = Array.isArray(a[0]) || a[0]?.isVector3 ? S.curve(a, this._seg(a.length * 6)) : S.sag(a, b, sag ?? S.vec(a).distanceTo(S.vec(b)) * 0.12, this._seg(ribs ? 60 : 16));
      return this._put(m, S.tube(path, r, { n: this._seg(6), caps: false, ribs: this.q.detail ? ribs : 0 }), tint, { shadow: r > 0.03 });
    },
    cables(a, b, n = 4, { spread = 0.08, sag, r = 0.014, tints = WIRES } = {}) {
      const A = S.vec(a), B = S.vec(b), len = A.distanceTo(B), k = this._n(n, 1);
      for (let i = 0; i < k; i++) { const j = () => V((this.rand() - 0.5) * spread * 2, (this.rand() - 0.5) * spread, (this.rand() - 0.5) * spread * 2); this.cable(A.clone().add(j()), B.clone().add(j()), { sag: (sag ?? len * 0.12) * (0.7 + this.rand() * 0.6), r: r * (0.6 + this.rand()), tint: this.rand.pick(tints) }); }
      return this;
    },
    // A cable snaking over the floor from [x, z] to [x, z].
    floorCable(a, b, { r = 0.015, tint = 0x1c1c1e, wander = 0.4, y } = {}) {
      const A = [a[0], a[a.length - 1]], B = [b[0], b[b.length - 1]], len = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(3, Math.round(len / 0.8)), nx = -(B[1] - A[1]) / len, nz = (B[0] - A[0]) / len, ph = this.rand() * 6;
      const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, o = Math.sin(t * PI) * Math.sin(t * 7 + ph) * wander, x = A[0] + (B[0] - A[0]) * t + nx * o, z = A[1] + (B[1] - A[1]) * t + nz * o; return [x, (y ?? this.ground(x, z)) + r, z]; });
      return this.cable(pts, null, { r, tint });
    },
    // Rectangular ducting with joints.
    duct(pts, w = 0.6, h = 0.4, { m = 'brushed', tint = 0x9a9ea4, every = 1.5 } = {}) {
      const P = pts.map(S.vec), prof = (a, b) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
      this.sweep(m, P, prof(w, h), tint, { shell: true });
      if (this.lod) for (let i = 0; i < P.length - 1; i++) { const d = P[i + 1].clone().sub(P[i]), len = d.length(); d.normalize(); for (let t = every / 2; t < len; t += every) { const p = P[i].clone().addScaledVector(d, t); this.sweep(m, [p, p.clone().addScaledVector(d, 0.05)], prof(w + 0.04, h + 0.04), shade(tint, 0.8), { shell: true }); } }
      return this;
    },

    // ------------------------------------------------------------ wall fittings
    // A louvred vent centred on (x, y, z), facing yaw. o.glow lights it from behind.
    vent(x, y, z, yaw, w = 0.8, h = 0.5, { tint = 0x70747a, m = 'paint', glow, slats } = {}) {
      return this.at(x, y, z, yaw, () => {
        const t = Math.min(0.06, Math.min(w, h) * 0.12), o = { mid: true, shell: true };
        this.border(m, 0, 0, 0, 0, w, h, t, 0.05, tint);
        if (glow !== undefined) this.box('light', 0, 0, 0.006, w - t * 2, h - t * 2, 0.01, glow, o); else this.box('matte', 0, 0, 0.006, w - t * 2, h - t * 2, 0.01, 0x080808, { ...o, bevel: 0 });
        const n = slats || Math.max(3, Math.round((h - t * 2) / 0.06));
        if (!this.lod) { this.box('vent', 0, 0, 0.02, w - t * 2, h - t * 2, 0.01, tint, o); return; }
        for (let i = 0; i < n; i++) this._bit(m, w - t * 2, 0.012, 0.06, 0, -h / 2 + t + (h - t * 2) * (i + 0.5) / n, 0.028, shade(tint, 0.85), { rx: 0.7, shadow: false });
      });
    },
    // An access hatch with hinges and a handle.
    hatch(x, y, z, yaw, w = 0.8, h = 1, { tint = 0x80848a, m = 'paint', label } = {}) {
      return this.at(x, y, z, yaw, () => {
        const o = { mid: true, shell: true };
        this.box('matte', 0, 0, 0.005, w + 0.03, h + 0.03, 0.01, 0x0a0a0a, o); this.box(m, 0, 0, 0.025, w, h, 0.04, tint, o);
        for (const s of [-1, 1]) this.cyl('steel', -w / 2, s * h * 0.3, 0.045, 0.018, 0.12, 0x888888, { ...o, n: 8 });
        this.box('steel', w / 2 - 0.1, 0, 0.06, 0.03, 0.16, 0.03, 0xaaaaaa, o);
        if (label) this.stencil(label, 0, h * 0.25, 0.046, 0, w * 0.6);
      });
    },
    // A junction box with conduit.
    junction(x, y, z, yaw, { w = 0.4, h = 0.5, tint = 0x6c7076, up = 1.5, down = 0 } = {}) {
      return this.at(x, y, z, yaw, () => {
        const o = { mid: true, shell: true };
        this.box('paint', 0, 0, 0.08, w, h, 0.16, tint, o); this.box('paint', 0, 0, 0.165, w * 0.86, h * 0.86, 0.02, shade(tint, 1.1), o);
        this.box('blink', w * 0.25, h * 0.28, 0.18, 0.03, 0.03, 0.02, this.rand.pick(LAMPS), o);
        if (this.lod) this.mark('voltage', -w * 0.1, -h * 0.05, 0.176, 0, Math.min(w, h) * 0.4);
        for (let i = 0; i < 3; i++) { const cx = (i - 1) * w * 0.25; if (up) this.cyl('steel', cx, h / 2, 0.06, 0.018, up, 0x8a8e94, { n: 6, shell: true }); if (down && i !== 1) this.cyl('rubber', cx, -h / 2 - down, 0.06, 0.015, down, undefined, { n: 6, shell: true }); }
      });
    },
    // Machinery grown over a wall rectangle centred on (x, y, z). For floors pass o.rx = -PI/2.
    greebles(x, y, z, yaw, w, h, { depth = 0.15, density = 1, m = 'paint', tint = 0x80848a, lights = 0.06, min = 0.08, max = 0.6, rx = 0, back = true, scale = 1 } = {}) {
      const base = toColor(tint);
      return this.frame(x, y, z, { yaw, rx }, () => {
        if (back) this.box('greeble', 0, 0, 0.01 * scale, w, h, 0.02 * scale, base.clone().multiplyScalar(0.8), { mid: true, shell: true, tile: 3 * scale });
        if (!this.lod) return;
        const R = this.rand, cells = [];
        const split = (cx, cy, cw, ch) => {
          const big = Math.max(cw, ch);
          if (big < min * 2 * scale || (big < max * scale && R() < 0.45)) { cells.push([cx, cy, cw, ch]); return; }
          const k = 0.3 + R() * 0.4;
          if (cw > ch) { split(cx - cw * (1 - k) / 2, cy, cw * k, ch); split(cx + cw * k / 2, cy, cw * (1 - k), ch); } else { split(cx, cy - ch * (1 - k) / 2, cw, ch * k); split(cx, cy + ch * k / 2, cw, ch * (1 - k)); }
        };
        split(0, 0, w, h);
        const keep = Math.min(1, density * this.lod);
        for (const [cx, cy, cw, ch] of cells) {
          if (R() > keep * 0.85) continue;
          const g = 0.9 - R() * 0.25, bw = cw * g, bh = ch * g, d = depth * (0.2 + R() * 0.8) * Math.min(1, Math.min(bw, bh) / (0.2 * scale) + 0.3), c = base.clone().multiplyScalar(0.75 + R() * 0.4), kind = R(), o = { shadow: d > 0.12 * scale && !this.indoors ? undefined : false };
          if (kind < 0.55) { this._bit(m, bw, bh, d, cx, cy, d / 2, c, o); if (R() < 0.4) this._bit(m, bw * 0.5, bh * 0.5, d * 0.4, cx + bw * (R() - 0.5) * 0.3, cy, d * 1.2, c.clone().multiplyScalar(1.1), o); }
          else if (kind < 0.72) { const horiz = bw > bh, n = 1 + ((R() * 3) | 0), rr = Math.min(d / 2, (horiz ? bh : bw) / n / 2.2); for (let i = 0; i < n; i++) { const f = ((i + 0.5) / n - 0.5) * (horiz ? bh : bw); this.beam('steel', horiz ? [cx - bw / 2, cy + f, rr] : [cx + f, cy - bh / 2, rr], horiz ? [cx + bw / 2, cy + f, rr] : [cx + f, cy + bh / 2, rr], rr, c, { n: 8, ...o }); } }
          else if (kind < 0.84) this.beam(m, [cx, cy, 0], [cx, cy, d], Math.min(bw, bh) / 2, c, { n: 12, ...o });
          else { const n = Math.max(2, Math.min(8, Math.round(bh / (0.05 * scale)))); for (let i = 0; i < n; i++) this._bit(m, bw, bh / n * 0.5, d * 0.7, cx, cy - bh / 2 + bh * (i + 0.5) / n, d * 0.35, c, o); }
          if (R() < lights) this._bit(R() < 0.5 ? 'blink' : 'glow', 0.03 * scale, 0.03 * scale, 0.02 * scale, cx + bw * 0.3, cy + bh * 0.3, d + 0.01 * scale, glowC(R.pick(LAMPS), 0.7));
        }
        this.stats.clutter += cells.length;
      });
    },

    // ------------------------------------------------------------ consoles
    // A control desk standing on (x, y, z); the operator stands on the +z side (yaw turns it).
    // kind: desk | stand | wall | bank
    console(x, y, z, yaw = 0, { w = 1.6, kind = 'desk', tint = 0x5a5e66, top = 0x2a2c30, screen = 0x50b0ff, screens, h = 0.78, light = false } = {}) {
      const R = this.rand, o = { mid: true };
      this.at(x, y, z, yaw, () => {
        const keys = (kw, kd, ky, kz, tilt) => this.frame(0, ky, kz, { rx: tilt }, () => {
          this.box('console', 0, 0, 0, kw, 0.03, kd, undefined, { ...o, off: [R(), R()] });
          if (this.lod) for (let i = 0; i < this._n(kw * 5); i++) { const big = R() < 0.2; this._bit(R() < 0.3 ? 'blink' : 'glow', big ? 0.06 : 0.03, 0.02, big ? 0.04 : 0.03, (R() - 0.5) * kw * 0.9, 0.02, (R() - 0.5) * kd * 0.8, glowC(R.pick(LAMPS), 0.6)); }
          if (this.lod && R() < 0.6) { const lx = (R() - 0.5) * kw * 0.7; this.beam('chrome', [lx, 0, 0], [lx, 0.12, 0.04], 0.008, 0xcccccc, { n: 6 }); this.ball('plastic', lx, 0.12, 0.04, 0.022, 0xc02020, { n: 8 }); }
        });
        const nS = screens ?? Math.max(1, Math.round(w / 0.8));
        const mons = (my, mz, mh, tilt = -0.15) => { for (let i = 0; i < nS; i++) { const sw = w / nS; this.frame(-w / 2 + sw * (i + 0.5), my, mz, { rx: tilt }, () => { this.box('plastic', 0, 0, 0, sw * 0.9, mh, 0.08, top, o); this.box('screen', 0, 0, 0.042, sw * 0.78, mh * 0.8, 0.01, glowC(i % 3 === 2 ? 0xffb040 : screen, 0.8), o); }); } };
        if (kind === 'wall') {
          this.box('paint', 0, 1.3, 0.1, w, 1.4, 0.2, tint, o); keys(w * 0.9, 0.5, 0.95, 0.21, PI / 2 - 0.25); mons(1.55, 0.22, 0.5, 0);
          this.box('console', 0, 1.9, 0.205, w * 0.9, 0.1, 0.02, undefined, o);
          return;
        }
        if (kind === 'stand') {
          this.box('paint', 0, 0, 0, w * 0.7, 0.95, 0.4, tint); this.box('gunmetal', 0, 0, 0, w * 0.8, 0.08, 0.5);
          this.frame(0, 1.02, 0, { rx: 0.45 }, () => this.box('paint', 0, 0, 0, w, 0.1, 0.6, tint, o)); keys(w * 0.88, 0.48, 1.07, 0.025, 0.45);
          if (screens) mons(1.45, -0.25, 0.4);
        } else if (kind === 'bank') {
          this.box('paint', 0, 0, 0, w, 2.1, 0.6, tint);
          for (const j of [0.55, 1.75]) this.box('console', 0, j, 0.305, w * 0.9, 0.45, 0.02, undefined, { ...o, off: [R(), R()] });
          mons(1.15, 0.32, 0.5, 0);
          this.vent(0, 0.14, 0.3, 0, w * 0.7, 0.18, { tint });
        } else {
          // pedestal, sloped key bed and a raised monitor hood
          this.box('paint', 0, 0, -0.08, w, h - 0.06, 0.55, tint); this.box('gunmetal', 0, 0, -0.06, w * 0.96, 0.1, 0.56);
          this.extrude('paint', 0, 0, 0, [[-0.36, h - 0.08], [0.36, h - 0.08], [0.36, h], [-0.1, h + 0.14], [-0.36, h + 0.14]], w, tint, { yaw: -PI / 2 });
          keys(w * 0.92, 0.42, h + 0.075, 0.13, Math.atan2(0.14, 0.46));
          if (nS) { this.box('paint', 0, h + 0.14, -0.26, w, 0.5, 0.18, tint); mons(h + 0.4, -0.16, 0.4); }
          for (const s of [-1, 1]) this.box('paint', s * (w / 2 + 0.02), 0, 0, 0.04, h + 0.02, 0.74, shade(tint, 0.8));
        }
        this._blob(0, 0, w * 0.6, 0.6, 0.45);
        if (light) this.light(0, 1.5, 0.7, screen, 2.5, 4);
        this.card('pool', 0, 0.01, 0.8, 0, w * 1.2, 1.4, screen, 0.12, { flat: true });
      });
      this.stats.clutter++;
      return this;
    },
    _blob(x, z, rx, rz, a = 0.5) { const p = this._w(x, 0, z); if (Math.abs(p.y - this.ground(p.x, p.z)) < 0.3) this.blob(p.x, p.z, rx, rz, a, this._yaw()); },

    // ------------------------------------------------------------ clutter
    // A cargo crate sitting on (x, y, z). kind: cargo | wood | case
    crate(x, y, z, s = 1, { yaw = 0, tint, kind = 'cargo', w = s, h = s, d = s } = {}) {
      const R = this.rand; tint ??= kind === 'wood' ? 0xc8a888 : R.pick(CRATES);
      this.at(x, y, z, yaw, () => {
        const t = Math.min(w, h, d) * 0.1;
        if (kind === 'case') {
          this.cushion('plastic', 0, 0, 0, w, h, d, tint, { r: t }); this.box('rubber', 0, h * 0.55, 0, w * 1.01, h * 0.05, d * 1.01, undefined, { bevel: 0 });
          for (const k of [-0.3, 0.3]) this._bit('steel', w * 0.08, h * 0.16, 0.03, k * w, h * 0.57, d / 2, 0xaaaaaa);
          this._bit('rubber', w * 0.25, 0.03, 0.04, 0, h + 0.015, 0);
          return;
        }
        const m = kind === 'wood' ? 'planks' : 'paint', dark = shade(tint, 0.72);
        this.box(m, 0, t * 0.3, 0, w - t * 0.6, h - t * 0.6, d - t * 0.6, tint, { ao: 0.7 });
        if (!this.lod) return;
        for (const i of [-1, 1]) for (const j of [-1, 1]) {
          this._bit(m, t, h, t, i * (w - t) / 2, h / 2, j * (d - t) / 2, dark);
          this._bit(m, w, t, t, 0, h / 2 + i * (h - t) / 2, j * (d - t) / 2, dark);
          this._bit(m, t, t, d, i * (w - t) / 2, h / 2 + j * (h - t) / 2, 0, dark);
        }
        if (kind === 'wood') { const a = Math.atan2(h - t * 2, w - t * 2), L = Math.hypot(w - t * 2, h - t * 2); for (const j of [-1, 1]) this._bit(m, L, t * 0.8, t * 0.4, 0, h / 2, j * (d / 2 - t * 0.25), dark, { rz: a }); }
        else {
          for (const j of [-1, 1]) { this._bit(m, w * 0.5, t * 0.5, t * 0.4, 0, h * 0.72, j * (d / 2 - t * 0.2), dark); this._bit('gunmetal', w * 0.2, h * 0.06, t * 0.5, 0, h * 0.6, j * (d / 2 - t * 0.2)); }
          if (s >= 0.6 && R() < 0.7) this.mark(R.pick(['fragile', 'thiswayup', 'number', 'barcode', 'caution']), 0, h * 0.36, d / 2 - t * 0.3, 0, w * 0.45, { tint: R() < 0.5 ? 0xe8e4dc : 0xe0b020 });
        }
      });
      this.at(x, y, z, yaw, () => this._blob(0, 0, w * 0.75, d * 0.75));
      this.stats.clutter++;
      return this;
    },
    // A loose stack of crates.
    crates(x, y, z, n = 4, { s = 0.9, yaw = 0, kind, tint, stack = 2 } = {}) {
      const R = this.rand, spots = [[0, 0], [1.08, 0.05], [0.1, 1.08], [1.1, 1.12], [-1.08, 0.1], [0.05, -1.1]], hgt = spots.map(() => 0);
      this.at(x, y, z, yaw, () => {
        for (let i = 0; i < n; i++) {
          let k = i < 2 ? i : (R() * Math.min(spots.length, 2 + i)) | 0; if (hgt[k] >= s * stack * 0.95) k = hgt.indexOf(Math.min(...hgt));
          const q = s * (hgt[k] ? 0.6 + R() * 0.25 : 0.85 + R() * 0.15);
          this.crate(spots[k][0] * s, hgt[k], spots[k][1] * s, q, { yaw: (R() - 0.5) * (hgt[k] ? 0.6 : 0.15), kind, tint });
          hgt[k] += q;
        }
      });
      return this;
    },
    barrel(x, y, z, { r = 0.3, h = 0.9, tint, m = 'paint', lying = false, yaw = 0 } = {}) {
      tint ??= this.rand.pick([0x8a2a20, 0x2a4a7a, 0x6a6e50, 0xb08a20, 0x70747a]);
      const prof = [[0, 0], [r * 0.95, 0], [r, 0.02], [r, h * 0.3], [r * 1.04, h * 0.32], [r * 1.04, h * 0.35], [r, h * 0.37], [r, h * 0.63], [r * 1.04, h * 0.65], [r * 1.04, h * 0.68], [r, h * 0.7], [r, h - 0.02], [r * 0.97, h], [r * 0.93, h], [r * 0.93, h - 0.02], [0, h - 0.02]];
      if (lying) this.frame(x, y + r, z, { yaw }, () => this.lathe(m, 0, 0, -h / 2, prof, tint, { rx: PI / 2, n: this._seg(18) }));
      else { this.lathe(m, x, y, z, prof, tint, { n: this._seg(18), yaw }); this.cyl('steel', x + r * 0.5, y + h - 0.02, z, r * 0.12, 0.03, 0x888888, { n: 8 }); }
      this.at(x, y, z, 0, () => this._blob(0, 0, r * 1.5, r * 1.5));
      this.stats.clutter++;
      return this;
    },
    canister(x, y, z, { r = 0.14, h = 1.2, tint = 0x3a6a8a } = {}) {
      this.lathe('enamel', x, y, z, [[0, 0], [r, 0], [r, h * 0.85], [r * 0.8, h * 0.93], [r * 0.3, h * 0.97], [r * 0.3, h], [0, h]], tint, { n: this._seg(14) });
      this.cyl('brass', x, y + h, z, r * 0.18, 0.08, undefined, { n: 8 }); this.cyl('paint', x, y + h * 0.6, z, r * 1.02, h * 0.08, 0xe0e0e0, { n: this._seg(14), open: true });
      this.stats.clutter++;
      return this;
    },
    // Odds and ends on a desk top, counter or shelf, spread over w x d at height y.
    // kind: office | galley | tech | royal | bar
    tabletop(x, y, z, w = 1, d = 0.5, { kind = 'office', n, yaw = 0 } = {}) {
      if (!this.lod) return this;
      const R = this.rand, count = this._n(n ?? Math.max(2, w * d * 10), 1), o = { shadow: false };
      const items = {
        mug: () => { const c = R.pick([0xe8e4dc, 0xa03020, 0x305080, 0xd0a040]); this.lathe('ceramic', 0, 0, 0, [[0, 0], [0.04, 0], [0.042, 0.1], [0.037, 0.1], [0.035, 0.01], [0, 0.01]], c, { n: 12, ...o }); this.torus('ceramic', 0.045, 0.05, 0, 0.025, 0.007, c, { upright: true, n: 10, nt: 5, ...o }); },
        papers: () => { for (let i = 0; i < 3; i++) this._bit('matte', 0.21, 0.004, 0.29, (R() - 0.5) * 0.03, 0.003 + i * 0.005, (R() - 0.5) * 0.03, 0xe8e6e0, { yaw: (R() - 0.5) * 0.5, ...o }); },
        books: () => { let h = 0; for (let i = 0; i < 2 + R() * 3; i++) { const t = 0.03 + R() * 0.03; this._bit('vinyl', 0.17, t, 0.24, 0, h + t / 2, 0, R.pick([0x702020, 0x204060, 0x305030, 0x806030]), { yaw: (R() - 0.5) * 0.4, ...o }); h += t; } },
        pad: () => { this._bit('plastic', 0.16, 0.015, 0.22, 0, 0.008, 0, 0x303236, o); this._bit('screen', 0.13, 0.004, 0.17, 0, 0.017, 0, 0x60b0ff, o); },
        bottle: () => { const c = R.pick([0x204020, 0x503010, 0x8090a0]); this.lathe('glass', 0, 0, 0, [[0, 0], [0.038, 0], [0.038, 0.18], [0.014, 0.24], [0.014, 0.3], [0, 0.3]], c, { n: 10, ...o }); this.cyl('matte', 0, 0.06, 0, 0.039, 0.08, 0xd8d0b8, { n: 10, open: true, ...o }); },
        can: () => this.cyl('enamel', 0, 0, 0, 0.033, 0.12, R.pick([0xc02020, 0x2060c0, 0xd0d0d0, 0x30a050]), { n: 10, ...o }),
        plate: () => this.lathe('ceramic', 0, 0, 0, [[0, 0], [0.07, 0], [0.12, 0.018], [0.118, 0.022], [0.07, 0.008], [0, 0.008]], 0xf0ece4, { n: 16, ...o }),
        jar: () => { this.cyl('ceramic', 0, 0, 0, 0.05, 0.13, R.pick([0xc08040, 0xd8c8a0, 0x708040]), { n: 12, ...o }); this.cyl('veneer', 0, 0.13, 0, 0.052, 0.02, undefined, { n: 12, ...o }); },
        tool: () => { this._bit('steel', 0.22, 0.012, 0.025, 0, 0.006, 0, 0xaaaaaa, o); this._bit('plastic', 0.09, 0.025, 0.03, -0.08, 0.013, 0, R.pick([0xc02020, 0xd0a020]), o); },
        gadget: () => { this._bit('gunmetal', 0.14, 0.06, 0.1, 0, 0.03, 0, undefined, o); this._bit('blink', 0.02, 0.01, 0.02, 0.03, 0.062, 0, R.pick(LAMPS), o); },
        goblet: () => this.lathe('gold', 0, 0, 0, [[0, 0], [0.04, 0], [0.04, 0.008], [0.008, 0.02], [0.008, 0.09], [0.04, 0.12], [0.045, 0.18], [0.04, 0.18], [0, 0.12]], undefined, { n: 12, ...o }),
        candle: () => { this.lathe('gold', 0, 0, 0, [[0, 0], [0.05, 0], [0.015, 0.04], [0.012, 0.14], [0.03, 0.16], [0, 0.16]], undefined, { n: 10, ...o }); this.cyl('wax', 0, 0.16, 0, 0.012, 0.14, undefined, { n: 8, ...o }); this.ball('glow', 0, 0.32, 0, 0.01, [1, 0.6, 0.25], { n: 6, sy: 1.8 }); },
        vase: () => { this.lathe('ceramic', 0, 0, 0, [[0, 0], [0.05, 0], [0.08, 0.1], [0.04, 0.22], [0.05, 0.26], [0, 0.25]], R.pick([0xe8e4dc, 0x3050a0]), { n: 14, ...o }); for (let i = 0; i < 6; i++) this.ball('scrub', (R() - 0.5) * 0.14, 0.32 + R() * 0.08, (R() - 0.5) * 0.14, 0.035, R.pick([0xe8e0e8, 0xd04060, 0xe0a0b0]), { n: 8, ...o }); },
        glass: () => this.lathe('glassClear', 0, 0, 0, [[0, 0], [0.03, 0], [0.038, 0.11], [0.035, 0.11], [0.027, 0.01], [0, 0.01]], 0xffffff, { n: 12, ...o }),
      };
      const sets = { office: ['mug', 'papers', 'papers', 'books', 'pad'], galley: ['mug', 'can', 'plate', 'jar', 'bottle'], tech: ['tool', 'gadget', 'pad', 'gadget', 'can'], royal: ['goblet', 'candle', 'vase', 'plate', 'books'], bar: ['bottle', 'glass', 'bottle', 'can', 'mug'] };
      const pick = sets[kind] || sets.office, used = [];
      this.at(x, y, z, yaw, () => {
        for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
          const px = (R() - 0.5) * w, pz = (R() - 0.5) * d; if (used.some(u => Math.hypot(u[0] - px, u[1] - pz) < 0.2)) continue;
          used.push([px, pz]); i++; this.at(px, 0, pz, R() * 6.28, items[R.pick(pick)]);
        }
      });
      this.stats.clutter += used.length;
      return this;
    },
    // Shelving stocked with boxes and tins.
    shelf(x, y, z, yaw = 0, { w = 1.8, h = 2, d = 0.5, rows = 4, m = 'steel', tint = 0x70747a, fill = 0.8 } = {}) {
      const R = this.rand;
      this.at(x, y, z, yaw, () => {
        for (const i of [-1, 1]) for (const j of [-1, 1]) this.box(m, i * w / 2, 0, j * d / 2, 0.04, h, 0.04, tint);
        for (let r = 0; r < rows; r++) {
          const sy = 0.12 + r * (h - 0.2) / rows, room = (h - 0.2) / rows - 0.08; this.box(m, 0, sy - 0.03, 0, w, 0.03, d, tint);
          for (let px = -w / 2 + 0.06; px < w / 2 - 0.2;) {
            const bw = Math.min(0.18 + R() * 0.3, w / 2 - 0.05 - px), bh = room * (0.4 + R() * 0.55);
            if (bw < 0.1) break;
            if (R() < fill * Math.max(0.4, Math.min(1, this.lod + 0.2))) {
              if (R() < 0.25) this.cyl('enamel', px + bw / 2, sy, 0, Math.min(bw, d) * 0.4, bh, R.pick(CRATES), { n: 10 });
              else this._bit(R() < 0.5 ? 'matte' : 'plastic', bw, bh, d * 0.8, px + bw / 2, sy + bh / 2, 0, R() < 0.5 ? 0x9a7a58 : R.pick(CRATES), { yaw: (R() - 0.5) * 0.1 });
            }
            px += bw + 0.03;
          }
        }
        this._blob(0, 0, w * 0.6, d * 0.8);
      });
      this.stats.clutter++;
      return this;
    },

    // ------------------------------------------------------------ nature
    // A rock of radius r sitting on (x, y, z). kind: boulder | slab | spire | shard | asteroid
    rock(x, y, z, r = 1, { kind = 'boulder', m = 'rock', tint, yaw, seed, sy = 1, sink = 0.1 } = {}) {
      const v = (seed ?? ((this.rand() * 6) | 0)) % 6, det = r < 0.4 || !this.q.detail ? (r < 0.4 ? 1 : 2) : r > 6 ? 6 : 3;
      // keep the texture near its true size whatever the rock's scale
      const cls = r < 0.6 ? 0.4 : r < 3 ? 1.5 : r < 12 ? 6 : 24, tile = Math.min(4, Math.max(0.4, tileOf(m) * 0.6 / cls));
      const md = this._shared(`rock|${kind}|${v}|${det}|${m}|${cls}`, m, () => { const g = S.rock(v + 1, { kind, detail: det, tile }); dress(g, m, baseOf(m) ?? [1, 1, 1]);
        // lumpy facets measure as sharp bends, and relief would punch holes through them: use the gentle bend of the whole rock
        const sf = g.attributes.aSurf?.array, ed = g.attributes.aEdge?.array, bend = 0.6;
        if (sf) { ed.fill(1000); for (let i = 0; i < sf.length; i += 4) { sf[i] = bend; sf[i + 1] = kind === 'spire' ? 0 : bend; sf[i + 2] = 0.06; sf[i + 3] = 0; } }
        return this._occ(g); });
      const X = mat4(x, y - (kind === 'asteroid' ? 0 : r * sink), z, { yaw: yaw ?? this.rand() * 6.28, s: [r, r * sy, r], rx: kind === 'asteroid' ? this.rand() * 3 : 0 }).premultiply(this.stack);
      this.batch.many(md, X, tint !== undefined ? toColor(tint) : null, r > 0.25);
      this.stats.clutter++;
      return this;
    },
    _shared(key, m, make) {
      this._kinds ||= new Map();
      let md = this._kinds.get(key);
      if (!md) { md = { name: key, parts: [{ name: m, geo: make(), mat: null }] }; this._kinds.set(key, md); this.jobs.push(this.mat(m).then(mt => { md.parts[0].mat = mt; })); }
      return md;
    },
    // Rocks strewn over [x0, z0, x1, z1], many small and few large.
    rocks(n, area, { min = 0.15, max = 1.5, clear = 2, ...o } = {}) {
      return this.scatter(n, area, (x, y, z, R) => { if (o.avoid?.(x, z)) return false; const r = min + (max - min) * R() ** 3; this.rock(x, y, z, r, { kind: o.kind || (r > max * 0.6 && R() < 0.4 ? 'slab' : 'boulder'), ...o }); });
    },
    // One clump of dry brush. kind: bush | dry | tuft
    bush(x, y, z, s = 1, { kind = 'bush', tint } = {}) {
      const v = (this.rand() * 4) | 0, base = { bush: 0x6e6a44, dry: 0x7a6448, tuft: 0xa89868 }[kind] || 0x6e6a44;
      const md = this._shared(`scrub|${kind}|${v}`, 'scrub', () => { const g = S.scrub(v + 1, { kind, twigs: this.q.detail ? 26 : 14 }); dress(g, 'scrub', base); return this._occ(g); });
      const k = 0.8 + this.rand() * 0.4, c = tint !== undefined ? toColor(tint) : new THREE.Color(k, k * (0.95 + this.rand() * 0.1), k);
      this.batch.many(md, mat4(x, y - 0.03, z, { yaw: this.rand() * 6.28, s }).premultiply(this.stack), c, s > 0.8 && !!this.q.detail);
      this.stats.clutter++;
      return this;
    },
    scrub(n, area, { min = 0.6, max = 1.6, clear = 2, kinds = ['bush', 'dry', 'tuft', 'tuft'], ...o } = {}) {
      return this.scatter(n, area, (x, y, z, R) => { if (o.avoid?.(x, z)) return false; this.bush(x, y, z, min + (max - min) * R(), { kind: o.kind || R.pick(kinds), tint: o.tint }); });
    },
    // Fill an area with a themed mix of clutter. theme: hangar | cargo | workshop | desert | rubble | camp
    clutter(theme, area, n = 12, o = {}) {
      const { clear = 1.5, y, avoid } = o;
      const T = {
        hangar: [(x, g, z, R) => this.crates(x, g, z, 2 + ((R() * 3) | 0), { yaw: R() * 3 }), (x, g, z, R) => { for (let i = 0; i < 3; i++) this.barrel(x + i * 0.65 * (i < 2), g, z + (i === 2 ? 0.6 : 0)); }, (x, g, z) => { for (let i = 0; i < 3; i++) this.canister(x + i * 0.32, g, z); }, (x, g, z, R) => this.crate(x, g, z, 0.6, { kind: 'case', w: 0.9, h: 0.4, d: 0.5, yaw: R() * 3 }), (x, g, z, R) => this.floorCable([x - 2, z], [x + 2, z + R() * 2 - 1], { y: g })],
        cargo: [(x, g, z, R) => this.crates(x, g, z, 3 + ((R() * 4) | 0), { s: 1.1, yaw: R() * 3, stack: 3 }), (x, g, z, R) => this.crate(x, g, z, 1.2, { yaw: R() * 3 })],
        workshop: [(x, g, z, R) => this.crate(x, g, z, 0.6, { kind: 'case', w: 0.7, h: 0.35, d: 0.4, yaw: R() * 3, tint: 0xa02a20 }), (x, g, z) => this.barrel(x, g, z), (x, g, z, R) => this.floorCable([x - 1.5, z - 1], [x + 1.5, z + 1], { y: g, tint: R.pick(WIRES) }), (x, g, z) => this.canister(x, g, z, { tint: 0x8a3020 })],
        camp: [(x, g, z, R) => this.crates(x, g, z, 3, { kind: 'wood', s: 0.7, yaw: R() * 3 }), (x, g, z, R) => this.barrel(x, g, z, { lying: R() < 0.4, yaw: R() * 3 })],
        desert: [(x, g, z, R) => this.rock(x, g, z, 0.2 + R() ** 2 * 1.4, o), (x, g, z, R) => this.bush(x, g, z, 0.7 + R(), { kind: R.pick(['bush', 'dry', 'tuft']) }), (x, g, z, R) => this.bush(x, g, z, 0.6 + R() * 0.6, { kind: 'tuft' })],
        rubble: [(x, g, z, R) => { for (let i = 0; i < 5; i++) this.rock(x + (R() - 0.5) * 1.5, g, z + (R() - 0.5) * 1.5, 0.08 + R() * 0.3, { kind: 'shard', m: o.m || 'concrete', tint: o.tint }); }],
      }[theme] || [];
      if (!T.length) return this;
      return this.scatter(n, area, (x, g, z, R) => { if (avoid?.(x, z)) return false; R.pick(T)(x, y ?? g, z, R); }, clear);
    },
    // Grime, scuffs and markings strewn over a floor.
    grime(area, n = 16, { kinds = ['grime', 'scuff', 'stain', 'oil', 'smear'], min = 0.8, max = 2.5, a = 0.6, y } = {}) {
      // kept floors show wear, not spills
      const soft = this.indoors ? 0.6 : 1;
      return this.scatter(n, area, (x, g, z, R) => { let k = R.pick(kinds); if (this.indoors && k === 'oil') k = 'stain'; this.decal(k, x, z, min + R() * (max - min), { a: a * soft * (0.6 + R() * 0.6), y }); }, 0);
    },

    // ------------------------------------------------------------ soft things
    // A hanging curtain from its top centre, facing yaw.
    curtain(x, y, z, yaw, w, h, { tint = 0x701828, folds, depth = 0.08, m = 'drape', gather = 0 } = {}) {
      folds ||= Math.max(3, Math.round(w / 0.25)); const ph = this.rand() * 6;
      const g = S.grid(this._seg(folds * 6), this._seg(8), (u, v) => {
        const pinch = gather ? 1 - gather * Math.exp(-(((v - 0.62) / 0.18) ** 2)) : 1, sway = 1 + v * 0.3;
        return [(u - 0.5) * w * pinch - (gather ? (1 - pinch) * w * 0.5 * Math.sign(gather) : 0), -v * h, Math.sin(u * folds * PI * 2 + ph + v * 0.8) * depth * sway / Math.max(0.5, pinch)];
      }, { tile: tileOf(m), flip: true });
      return this._put(m, g, tint, {}, mat4(x, y, z, { yaw }));
    },
    // A rug lying on the floor.
    rug(x, z, w, d, { y, yaw = 0, m = 'rug', tint, edge = 0xc8a050 } = {}) {
      const g = y ?? this.ground(x, z);
      return this.at(x, g, z, yaw, () => {
        this.box(m, 0, 0, 0, w, 0.015, d, tint, { shadow: false, bevel: 0.005 });
        if (edge !== null && this.lod) for (const s of [-1, 1]) { this.box('fabric', 0, 0.015, s * (d / 2 - 0.08), w - 0.1, 0.003, 0.05, edge, { shadow: false, bevel: 0 }); this.box('fabric', s * (w / 2 - 0.08), 0.015, 0, 0.05, 0.003, d - 0.1, edge, { shadow: false, bevel: 0 }); }
      });
    },

    // ------------------------------------------------------------ markings
    _plane(x, y, z, yaw, o = {}) {
      // basis of a mark: on a wall facing yaw, or flat on the floor
      let ax, ay;
      if (o.n) { const n = S.vec(o.n).normalize(); ax = V().crossVectors(Math.abs(n.y) > 0.95 ? V(0, 0, -1) : V(0, 1, 0), n).normalize(); ay = V().crossVectors(n, ax); }
      else if (o.flat) { const c = Math.cos(yaw), s = Math.sin(yaw); ax = V(c, 0, -s); ay = V(-s, 0, -c); }
      else { ax = V(Math.cos(yaw), 0, -Math.sin(yaw)); ay = V(0, 1, 0); }
      if (o.rot) { const n = V().crossVectors(ax, ay); ax.applyAxisAngle(n, o.rot); ay.applyAxisAngle(n, o.rot); }
      const c = this._w(x, y, z), X = this._d(ax.x, ax.y, ax.z), Y = this._d(ay.x, ay.y, ay.z);
      return { c: arr(c), ax: arr(X), ay: arr(Y), n: arr(V().crossVectors(X, Y)) };
    },
    // A marking on any surface. o: { h, a, tint, rot, glow, flat, n }
    mark(k, x, y, z, yaw = 0, size = 1, o = {}) {
      const name = markName(k); if (!name) return this;
      const D = MARKS[name], h = o.h || size * (D.ar || 1);
      (this.marks ||= []).push({ k: name, ...this._plane(x, y, z, yaw, o), w: size, h, a: o.a ?? 0.9, tint: o.tint, glow: o.glow, far: o.far, ground: o.ground });
      return this;
    },
    // Lettering painted or plated onto a surface, batched with every other label of the set.
    // style: stencil | paint | hull | label | warning | danger | plate | brass | tape | readout | lit
    stencil(text, x, y, z, yaw = 0, w = 1, o = {}) {
      const lines = [].concat(text).flatMap(t => String(t).split('\n')), style = o.style || 'stencil', st = STYLES[style] || STYLES.stencil;
      const long = Math.max(...lines.map(l => l.length), 1), h = o.h || Math.min(w, w * lines.length * 1.25 / (long * (st.face === 'tech' || o.font === 'tech' ? 0.95 : 0.62) + 0.6) * (st.bg ? 1.35 : 1.05));
      (this.labels ||= []).push({ text: lines, style, face: o.font, bg: o.bg, fg: o.fg, wear: o.wear, ...this._plane(x, y, z, yaw, o), w, h, a: o.a ?? 1, tint: o.tint ?? o.color, glow: o.glow, far: o.far });
      return this;
    },
    label(text, x, y, z, yaw = 0, w = 0.4, o = {}) { return this.stencil(text, x, y, z, yaw, w, { style: 'label', ...o }); },
    // A strip of hazard paint from a to b, on the floor or on a wall facing o.n.
    hazard(a, b, w = 0.3, o = {}) {
      const A = S.vec(a), B = S.vec(b), d = B.clone().sub(A), len = d.length(); if (len < 1e-3) return this; d.normalize();
      const n = S.vec(o.n || [0, 1, 0]).normalize(), ay = V().crossVectors(n, d).normalize(), k = Math.max(1, Math.round(len / w)), seg = len / k;
      for (let i = 0; i < k; i++) {
        const c = this._w(...arr(A.clone().addScaledVector(d, seg * (i + 0.5)))), X = this._d(d.x, d.y, d.z), Y = this._d(ay.x, ay.y, ay.z);
        (this.marks ||= []).push({ k: markName(o.kind) || 'stripes', c: arr(c), ax: arr(X), ay: arr(Y), n: arr(V().crossVectors(X, Y)), w: seg, h: w, a: o.a ?? 0.95, tint: o.tint });
      }
      return this;
    },

    // ------------------------------------------------------------ light without lights
    // kind: pool | rect | wash | halo | cone. Lies on a wall facing yaw, or on the floor with o.flat (o.down faces downward).
    card(kind, x, y, z, yaw, w, h, color = 0xffe0b0, k = 0.3, o = {}) {
      const P = this._plane(x, y, z, yaw, o), id = CARD[kind] ?? 0;
      const off = id === 3 ? 0 : 0.015;
      (this.cards ||= []).push({ kind: id, c: P.c.map((v, i) => v + P.n[i] * off), ax: P.ax.map(v => v * w / 2), ay: P.ay.map(v => v * h / 2), col: glowC(color, k), flicker: o.flicker === true ? 1 : o.flicker === 'pulse' ? 2 : o.flicker === 'faulty' ? 3 : o.flicker || 0 });
      return this;
    },
    halo(x, y, z, r = 0.5, color = 0xffe0b0, k = 0.4, o = {}) { return this.card('halo', x, y, z, 0, r * 2, r * 2, color, k, o); },
    pool(x, z, r = 2, color = 0xffe0b0, k = 0.25, o = {}) { return this.card('pool', x, o.y ?? this.ground(x, z), z, 0, r * 2, (o.rz || r) * 2, color, k, { flat: true, ...o }); },

    // ------------------------------------------------------------ practical fixtures
    // A lamp you can see, with its glow and (unless o.light === false) a real light.
    //   ceiling kinds hang from y:  panel | strip | pendant | dome | cage | chandelier
    //   wall kinds face yaw:        sconce | bulkhead | tube | beacon
    //   floor kinds stand on y:     floor | post | brazier | bollard
    //   desk kind:                  desk
    fixture(kind, x, y, z, o = {}) {
      const warm = { pendant: 0xffc890, sconce: 0xffc890, chandelier: 0xffd0a0, floor: 0xffc080, desk: 0xffd0a0, brazier: 0xff8030, beacon: 0xff2010, post: 0xffd8a0, cage: 0xffd8a8 }[kind];
      const C = o.color ?? warm ?? 0xe8f0ff, { yaw = 0, i, range, k = 1 } = o, lamp = glowC(C, (o.bright ?? 1)), metal = o.m || 'gunmetal', mt = o.tint;
      const mid = { mid: true, shadow: false }, sh = { shadow: false };
      let L = null, at = [0, -0.4, 0], I = 10, Rg = 10;
      const fl = o.flicker ?? (kind === 'brazier');
      this.at(x, y, z, yaw, () => {
        switch (kind) {
          case 'panel': case 'strip': {
            const w = o.w ?? (kind === 'strip' ? 2.4 : 1.2), d = o.d ?? (kind === 'strip' ? 0.18 : 0.6);
            this.box(metal, 0, -0.04, 0, w + 0.08, 0.08, d + 0.08, mt, mid); this.box('light', 0, -0.085, 0, w, 0.02, d, lamp, mid);
            if (kind === 'panel' && this.lod) for (let s = 1; s < 4; s++) this._bit(metal, 0.015, 0.02, d, -w / 2 + w * s / 4, -0.1, 0, mt, sh);
            this.card('rect', 0, -0.1, 0, 0, w * 1.8 + 0.6, d * 1.8 + 0.8, C, 0.18 * k, { n: [0, -1, 0] });
            at = [0, -0.6, 0]; I = 9; Rg = 12; break;
          }
          case 'dome': { const r = o.r ?? 0.25; this.cyl(metal, 0, -0.04, 0, r * 1.1, 0.04, mt, sh); this.ball('light', 0, -0.04, 0, r, glowC(C, 0.7 * (o.bright ?? 1)), { sy: 0.45, n: 16 }); this.halo(0, -0.15, 0, r * 3, C, 0.25 * k); I = 3.5; Rg = 7; break; }
          case 'pendant': case 'cage': {
            const drop = o.drop ?? 0.8, r = o.r ?? 0.28;
            this.cyl('rubber', 0, -drop, 0, 0.008, drop, undefined, { n: 5, ...sh });
            if (kind === 'pendant') { this.lathe(o.m || 'enamel', 0, -drop - r * 0.7, 0, [[r, 0], [r * 0.95, r * 0.15], [r * 0.5, r * 0.55], [r * 0.15, r * 0.7], [0, r * 0.72]], mt ?? 0x2a4a3a, sh); this.lathe(o.m || 'enamel', 0, -drop - r * 0.7, 0, [[0, r * 0.7], [r * 0.48, r * 0.53], [r * 0.97, 0.01]], 0xe8e0d0, sh); }
            else { this.cyl(metal, 0, -drop - 0.06, 0, 0.08, 0.06, mt, sh); for (let s = 0; s < 6; s++) { const a = s / 6 * PI * 2; this.cyl(metal, Math.cos(a) * 0.08, -drop - 0.3, Math.sin(a) * 0.08, 0.006, 0.25, mt, { n: 4, ...sh }); } this.torus(metal, 0, -drop - 0.3, 0, 0.08, 0.008, mt, { n: 12, nt: 4, ...sh }); }
            const by = -drop - (kind === 'pendant' ? r * 0.6 : 0.17);
            this.ball('glow', 0, by, 0, 0.055, glowC(C, 1.2), { n: 10 }); this.halo(0, by - 0.03, 0, 0.6, C, 0.35 * k, { flicker: fl });
            at = [0, by - 0.25, 0]; I = 5; Rg = 9; break;
          }
          case 'chandelier': {
            const r = o.r ?? 0.8, drop = o.drop ?? 1.2, n = o.arms ?? 8;
            this.cyl('gold', 0, -drop, 0, 0.02, drop, undefined, { n: 6, ...sh });
            this.lathe('gold', 0, -drop - 0.5, 0, [[0, 0], [0.06, 0.1], [0.12, 0.25], [0.05, 0.4], [0.08, 0.5], [0.03, 0.7], [0, 0.72]], undefined, sh);
            this.torus('gold', 0, -drop - 0.2, 0, r, 0.025, undefined, sh); this.torus('gold', 0, -drop + 0.1, 0, r * 0.55, 0.02, undefined, sh);
            for (let s = 0; s < n; s++) {
              const a = s / n * PI * 2, px = Math.cos(a) * r, pz = Math.sin(a) * r;
              this.tube('gold', [[0, -drop - 0.3, 0], [px * 0.5, -drop - 0.42, pz * 0.5], [px, -drop - 0.2, pz]], 0.015, undefined, { n: 5, segs: 8, ...sh });
              this.cyl('wax', px, -drop - 0.2, pz, 0.02, 0.16, undefined, { n: 6, ...sh }); this.ball('glow', px, -drop, pz, 0.03, glowC(C, 1.3), { n: 6, sy: 1.5 });
              if (this.lod) this.ball('crystal', px * 0.8, -drop - 0.42, pz * 0.8, 0.03, 0xc0c8d0, { n: 6, sy: 2 });
            }
            this.halo(0, -drop - 0.1, 0, r * 2.2, C, 0.3 * k); at = [0, -drop - 0.6, 0]; I = 16; Rg = 18; break;
          }
          case 'sconce': {
            this.box(o.m || 'brass', 0, 0, 0.015, 0.1, 0.22, 0.03, mt, mid); this.beam(o.m || 'brass', [0, -0.05, 0], [0, -0.05, 0.16], 0.012, mt, sh);
            this.cyl('light', 0, -0.06, 0.17, 0.11, 0.18, glowC(C, 0.8), { r2: 0.07, n: 14 });
            this.card('cone', 0, 0.75, 0, 0, 1.1, 1.4, C, 0.22 * k, { rot: PI }); this.card('cone', 0, -0.75, 0, 0, 1.1, 1.4, C, 0.22 * k);
            this.halo(0, 0.03, 0.17, 0.4, C, 0.3 * k); at = [0, 0.1, 0.5]; I = 3; Rg = 6; break;
          }
          case 'bulkhead': {
            const w = o.w ?? 0.36, h = o.h ?? 0.2;
            this.cushion(metal, 0, 0, 0.04, w + 0.08, h + 0.08, 0.08, mt, { ...mid, r: 0.03 }); this.cushion('light', 0, 0, 0.08, w, h, 0.06, lamp, { ...mid, r: 0.025 });
            if (this.lod) for (let s = -1; s <= 1; s++) this._bit(metal, 0.015, h + 0.04, 0.02, s * w * 0.3, 0, 0.115, mt, sh);
            this.card('pool', 0, 0, 0, 0, w * 6, w * 6, C, 0.25 * k, { flicker: fl }); this.halo(0, 0, 0.12, w * 1.6, C, 0.3 * k, { flicker: fl });
            at = [0, 0, 0.6]; I = 5; Rg = 8; break;
          }
          case 'tube': {
            const len = o.len ?? 1.2, vert = o.vertical, a = vert ? [0, -len / 2, 0.06] : [-len / 2, 0, 0.06], b = vert ? [0, len / 2, 0.06] : [len / 2, 0, 0.06];
            this.beam(o.neon ? 'neon' : 'light', a, b, o.r ?? 0.025, lamp, sh);
            for (const p of [a, b]) this.box(metal, p[0], p[1], 0.035, 0.07, 0.07, 0.07, mt, mid);
            this.card('rect', 0, 0, 0, 0, vert ? 1 : len + 0.8, vert ? len + 0.8 : 1, C, 0.25 * k, { flicker: fl });
            at = [0, 0, 0.5]; I = 4; Rg = 7; break;
          }
          case 'beacon': {
            this.beam(metal, [0, 0, 0], [0, 0, 0.08], 0.1, mt, sh); this.ball('glow', 0, 0, 0.1, 0.08, lamp, { n: 12 });
            this.halo(0, 0, 0.15, 0.7, C, 0.5 * k, { flicker: 'pulse' }); this.card('pool', 0, 0, 0, 0, 3, 3, C, 0.3 * k, { flicker: 'pulse' });
            at = [0, 0, 0.6]; I = 8; Rg = 9; break;
          }
          case 'floor': case 'desk': {
            const h = o.h ?? (kind === 'floor' ? 1.5 : 0.42), r = kind === 'floor' ? 0.22 : 0.14, m2 = o.m || 'brass';
            this.lathe(m2, 0, 0, 0, [[0, 0], [r * 0.7, 0], [r * 0.7, 0.02], [0.02, 0.05], [0.012, h - 0.1], [0, h - 0.1]], mt, { n: 12 });
            this.cyl('light', 0, h - r * 0.9, 0, r, r * 1.2, glowC(C, 0.55), { r2: r * 0.65, n: 16 });
            this.halo(0, h - r * 0.3, 0, r * 3.5, C, 0.3 * k); this.card('pool', 0, 0.005, 0, 0, h * 2.4, h * 2.4, C, 0.15 * k, { flat: true });
            at = [0, h + 0.1, 0]; I = kind === 'floor' ? 6 : 2.5; Rg = kind === 'floor' ? 7 : 4; break;
          }
          case 'post': {
            const h = o.h ?? 4;
            this.lathe(metal, 0, 0, 0, [[0, 0], [0.16, 0], [0.14, 0.4], [0.07, 0.6], [0.05, h], [0, h]], mt, { n: 10 });
            this.tube(metal, [[0, h - 0.1, 0], [0, h + 0.25, 0.3], [0, h + 0.2, 0.9]], 0.04, mt, { n: 6, segs: 8 });
            this.cushion(metal, 0, h + 0.18, 1, 0.3, 0.12, 0.6, mt, { mid: true, r: 0.04 }); this.box('glow', 0, h + 0.11, 1, 0.22, 0.02, 0.45, lamp, mid);
            this.halo(0, h + 0.05, 1, 1.4, C, 0.4 * k); this.card('pool', 0, 0.02, 1, 0, 8, 8, C, 0.25 * k, { flat: true });
            at = [0, h - 0.4, 1]; I = 30; Rg = 16; break;
          }
          case 'bollard': {
            const h = o.h ?? 0.8; this.cyl(metal, 0, 0, 0, 0.09, h, mt, { n: 12 }); this.cyl('light', 0, h - 0.2, 0, 0.095, 0.1, lamp, { n: 12, open: true });
            this.halo(0, h - 0.15, 0, 0.5, C, 0.3 * k); this.card('pool', 0, 0.01, 0, 0, 3, 3, C, 0.25 * k, { flat: true });
            at = [0, h, 0]; I = 3; Rg = 5; break;
          }
          case 'brazier': {
            const h = o.h ?? 1.1, m2 = o.m || 'iron';
            for (let s = 0; s < 3; s++) { const a = s / 3 * PI * 2; this.beam(m2, [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [Math.cos(a) * 0.15, h - 0.15, Math.sin(a) * 0.15], 0.025, mt ?? 0x504840, { n: 6 }); }
            this.lathe(m2, 0, h - 0.25, 0, [[0, 0], [0.15, 0.02], [0.35, 0.15], [0.42, 0.28], [0.39, 0.28], [0.3, 0.16], [0, 0.1]], mt ?? 0x504840, { n: 16 });
            this.ball('glow', 0, h - 0.1, 0, 0.3, [1, 0.3, 0.06], { sy: 0.3, n: 10 });
            this.halo(0, h + 0.2, 0, 1.3, C, 0.35 * k, { flicker: 1 });
            (this.flames ||= []).push({ fx: 'fire', at: arr(this._w(0, h - 0.05, 0)), scale: o.scale ?? 0.55 });
            at = [0, h + 0.6, 0]; I = 10; Rg = 12; break;
          }
          default: console.warn(`fixture: unknown kind ${kind}`); return;
        }
        if (o.floor !== undefined && kind !== 'post') { const r = (o.poolR ?? 2.5) * 2; this.card('pool', at[0], o.floor - y, at[2], 0, r, r, C, 0.2 * k, { flat: true, flicker: fl }); }
        if (o.light !== false) { L = this.light(at[0], at[1], at[2], C, (i ?? I) * k, range ?? Rg, fl === true); if (kind === 'beacon' || fl === 'pulse') L.pulse = 3; if (o.pri) L.pri = o.pri; }
      });
      return L;
    },
    // A glowing strip set into a surface, with a wash of light beside it. From a to b on a surface facing n.
    lightStrip(a, b, { n = [0, 0, 1], w = 0.05, color = 0xd8e8ff, k = 1, wash = 0.8, m = 'light' } = {}) {
      const A = S.vec(a), B = S.vec(b), N = S.vec(n).normalize(), d = B.clone().sub(A), len = d.length(); d.normalize();
      const X = V().crossVectors(d, N).normalize(), c = A.clone().lerp(B, 0.5);
      this.put(m, boxGeometry(m, w, len, 0.02, glowC(color, k)), new THREE.Matrix4().makeBasis(X, d, N).setPosition(c.clone().addScaledVector(N, 0.01)), { shadow: false });
      if (wash) { const cw = this._w(...arr(c.addScaledVector(N, 0.012))); (this.cards ||= []).push({ kind: 1, c: arr(cw), ax: arr(this._d(d.x, d.y, d.z).multiplyScalar(len / 2 + wash * 0.3)), ay: arr(this._d(X.x, X.y, X.z).multiplyScalar(wash)), col: glowC(color, 0.22 * k) }); }
      return this;
    },

    // ------------------------------------------------------------ rooms and their light
    // Tell the renderer about this interior. All optional:
    //   box [x0,y0,z0,x1,y1,z1] | false, key, amb, exp, counter (multipliers), corners, fall, pools, gap, haze, vol, shadowR, ground
    lighting(o = {}) { this.lit = { ...(this.lit || {}), ...o }; return this; },
    // A polished floor that mirrors the room on high quality. One height per set.
    mirror(m, x, y, z, w, d, tint, { k = 0.85, blur = 0.5, t = 0.2, yaw = 0, ...o } = {}) {
      const g = boxGeometry(m, w, t, d, tint, { bevel: 0, ...o }); g.applyMatrix4(mat4(x, y - t / 2, z, { yaw }).premultiply(this.stack));
      const top = this._w(x, y, z).y;
      this.floorC ||= albedo(m, tint);
      const job = (settings.mirror ? mirrored(m) : this.mat(m)).then(mt => {
        const me = new THREE.Mesh(g, mt); me.receiveShadow = true; me.userData.own = true; me.userData.ownMat = !!me.material.userData.mirrored; me.userData.surf = m; me.matrixAutoUpdate = false; this.add(me);
        if (settings.mirror) { this.refl ||= { y: top, k, blur, hide: [] }; this.refl.hide.push(me); }
        return me;
      });
      this.jobs.push(job);
      return this;
    },

    async _finishDressing() {
      const jobs = [];
      if (this.marks?.length && this.lod) jobs.push(markMeshes(this.marks));
      if (this.labels?.length) jobs.push(labelMeshes(this.labels));
      for (const l of await Promise.all(jobs)) for (const m of l) { this.add(m); this.refl?.hide.push(m); }
      this.stats.decals += (this.lod ? this.marks?.length || 0 : 0) + (this.labels?.length || 0);
      if (this.cards?.length) { this.cardMesh = this.add(cardMesh(this.cards)); if (!this.q.lights) this.cardMesh.material.uniforms.uK.value = 1.3; }
      this.marks = this.labels = this.cards = null;
    },
    // What the renderer needs to know about the finished set.
    stageInfo() {
      const L = this.lit || {}, def = this.def;
      let room = L.box !== undefined ? L.box : this.roomBox || (def.room && [def.room[0], def.floor || 0, def.room[2], def.room[3], def.room[4], def.room[5]]);
      if (room && (room[3] - room[0] > 200 || room[5] - room[2] > 200)) room = null;
      return { room: room || null, ground: L.ground !== undefined ? toColor(L.ground) : this.floorC || null, mirror: this.refl || null, light: L };
    },
  };
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(M))) if (!(k in Builder.prototype)) Object.defineProperty(Builder.prototype, k, d);
}
