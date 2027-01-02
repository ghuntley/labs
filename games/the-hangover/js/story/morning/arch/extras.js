// Stand-in background people, drawn only when `people.crowd` has nothing to show.
// Every figure of a crowd is merged into one mesh.
import * as THREE from '../../../../vendor/three.js';
import { random } from '../../../core/math.js';
import { geo } from './kit.js';

const PI = Math.PI, TAU = PI * 2;
const SKIN = ['#e8b898', '#d09a78', '#b07a58', '#8a5a3c', '#5e3c28', '#f0c8a8'];
const HAIR = ['#1c1410', '#3a2616', '#6a4a2a', '#b08a50', '#8a8a88', '#141414'];
const DRESS = {
  tourist: { top: ['#e8e4d8', '#d8604a', '#3a8ab0', '#e8b840', '#58a878', '#e88aa0', '#f0f0f0', '#2a4a7a', '#e88a3a'], low: ['#c8b898', '#3a4a6a', '#e8e4d8', '#5a6a48', '#2a2a30'], shorts: 0.7, hats: 0.35 },
  pool: { top: ['#f0ece0', '#e8604a', '#30a0b8', '#f0c040', '#e070a0', '#70b060', '#ffffff', '#f08a40'], low: ['#2a5a8a', '#e8e0d0', '#d04a3a', '#3a3a48', '#c8b088', '#40a0a0'], shorts: 0.9, hats: 0.4 },
  street: { top: ['#8a3a3a', '#3a5a8a', '#d8d8d0', '#4a6a4a', '#2a2a30', '#c8a060', '#7a5a8a'], low: ['#2e3a50', '#3a3a3a', '#6a5e4a', '#1e1e24'], shorts: 0.15, hats: 0.15 },
  school: { top: ['#a83a3a', '#3a6aa8', '#e0e0d8', '#4a8a5a', '#d8a030', '#6a4a8a', '#3a3a44'], low: ['#34466a', '#2a2e38', '#8a7a60'], shorts: 0.1, hats: 0.1, scale: 0.92, packs: 0.6 },
  casino: { top: ['#2a2a34', '#7a2a3a', '#3a4a6a', '#c8b8a0', '#5a3a5a', '#e0dcd4'], low: ['#22222a', '#3a3a40', '#5a5048'], shorts: 0, hats: 0 },
  wedding: { top: ['#2a3040', '#c8a0b0', '#8aa0b8', '#e0d8c8', '#5a6a58', '#b8a0c8'], low: ['#2a3040', '#4a4a50'], shorts: 0, hats: 0.1, dress: 0.8 },
  staff: { top: ['#f0f0ec', '#e8e8e4', '#f4f4f0'], low: ['#1e1e22', '#2a2a30'], shorts: 0, hats: 0, apron: '#2a2a2e' },
  valet: { top: ['#7a1a20', '#8a2028', '#1e2230'], low: ['#1e1e22'], shorts: 0, hats: 0.3 },
  medic: { top: ['#3a7a8a', '#4a6aa0', '#e8ecec', '#5a8a7a'], low: ['#3a7a8a', '#4a6aa0', '#3a4a5a'], shorts: 0, hats: 0 },
};

const cache = new Map();
const memo = (k, f) => cache.get(k) || (cache.set(k, f()), cache.get(k));
// A limb of unit length along +Y with rounded ends.
const limb = (taper, seg) => memo(`l${taper}${seg}`, () => geo.latheG(seg < 5 ? [[1, 0], [taper, 1]] : [[0.5, -0.04], [1.05, 0.15], [taper, 0.95], [0, 1.04]], seg, 0, TAU, -1));
const ball = seg => memo('b' + seg, () => geo.sphereG(1, seg, Math.max(3, seg * 0.6 | 0)));
const cap = seg => memo('c' + seg, () => { const p = []; for (let i = 0; i <= 3; i++) { const t = -0.25 + (PI / 2 + 0.25) * i / 3; p.push([Math.cos(t), Math.sin(t)]); } return geo.latheG(p, seg, 0, TAU, -1); });
const torso = seg => memo('t' + seg, () => geo.latheG([[0, 0], [0.95, 0.1], [0.85, 0.4], [1.02, 0.74], [1.0, 0.88], [0, 1.02]], seg, 0, TAU, -1));
const skirt = seg => memo('s' + seg, () => geo.latheG([[0, 0.02], [1.5, 0], [1.2, 0.5], [0.9, 1]], seg, 0, TAU, 0.3));
const brim = seg => memo('h' + seg, () => geo.latheG([[0, 0], [1, 0], [1, 0.06], [0.55, 0.12], [0.5, 0.55], [0, 0.6]], seg));
const cube = () => memo('q', () => geo.boxG(1, 1, 1, 0));

const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), _n = new THREE.Matrix3();

class Soup {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.F = new THREE.Matrix4(); }
  add(g, M, col) {
    _w.multiplyMatrices(this.F, M); const e = _w.elements, N = _n.getNormalMatrix(_w).elements, o = this.p.length / 3; _c.set(col);
    for (let i = 0; i < g.p.length; i += 3) {
      const x = g.p[i], y = g.p[i + 1], z = g.p[i + 2], a = g.n[i], b = g.n[i + 1], c = g.n[i + 2];
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const X = N[0] * a + N[3] * b + N[6] * c, Y = N[1] * a + N[4] * b + N[7] * c, Z = N[2] * a + N[5] * b + N[8] * c, l = Math.hypot(X, Y, Z) || 1;
      this.n.push(X / l, Y / l, Z / l); this.c.push(_c.r, _c.g, _c.b);
    }
    for (let i = 0; i < g.i.length; i++) this.i.push(g.i[i] + o);
  }
  // Stretch a unit shape from a to b.
  seg(g, a, b, r, col, flat = 1) { _a.set(...a); _b.set(...b).sub(_a); const l = _b.length() || 0.01; _q.setFromUnitVectors(UP, _b.normalize()); this.add(g, _m.compose(_a, _q, _s.set(r, l, r * flat)), col); }
  at(g, p, s, col, rx = 0) { _q.setFromAxisAngle(_b.set(1, 0, 0), rx); this.add(g, _m.compose(_a.set(...p), _q, _s.set(...s)), col); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3 * 2), 2));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// Joints for a pose: hip, chest, head, and [elbow, hand, knee, foot] per side.
function pose(clip, r, seat = 0.45) {
  const j = () => (r() - 0.5) * 0.08;
  if (/^lie/.test(clip)) {
    const y = seat + 0.1;
    return { hip: [0, y, 0], neck: [0, y + 0.36, -0.42], head: [0, y + 0.52, -0.56], up: -0.85,
      sides: [-1, 1].map(s => ({ el: [s * 0.26, y + 0.08, -0.25], ha: [s * 0.2, y + 0.06, 0.02], kn: [s * 0.11, y + (s > 0 && r() < 0.5 ? 0.22 : 0.02), 0.42], ft: [s * 0.12, y - 0.02, 0.82] })) };
  }
  if (/^sit/.test(clip)) {
    const y = seat + 0.08, lean = clip === 'sit_slump' ? -0.14 : clip === 'sit_eat' ? 0.1 : 0.03 + j();
    const table = /table|eat|talk/.test(clip);
    return { hip: [0, y, -0.04], neck: [0, y + 0.54, lean], head: [0, y + 0.72, lean + 0.03], up: 0,
      sides: [-1, 1].map(s => {
        const raise = (clip === 'sit_eat' || clip === 'sit_talk') && s < 0;
        return { el: [s * 0.25, y + 0.3, lean + (table ? 0.14 : 0.04)], ha: raise ? [s * 0.12, y + 0.52, lean + 0.3] : table ? [s * 0.16, y + 0.34, 0.42] : [s * 0.14, y + 0.1, 0.28], kn: [s * 0.12, y + 0.02, 0.4], ft: [s * 0.13, 0.08, 0.44 + j()] };
      }) };
  }
  const walk = /walk|jog|run/.test(clip), st = walk ? 0.24 : 0.04 + r() * 0.05, sway = j() * 0.5;
  return { hip: [sway, 0.92, 0], neck: [0, 1.47, walk ? 0.04 : 0], head: [0, 1.65, walk ? 0.06 : 0.01], up: 0,
    sides: [-1, 1].map(s => {
      let el = [s * 0.24, 1.14, -s * st * 0.5], ha = [s * 0.25, 0.88, -s * st + 0.05];
      if (/talk|write|read|carry|count/.test(clip) && (s < 0 || r() < 0.5)) { el = [s * 0.26, 1.16, 0.1]; ha = [s * 0.14, 1.2 + r() * 0.15, 0.36]; }
      if (clip === 'phone' && s < 0) { el = [s * 0.3, 1.25, 0.12]; ha = [s * 0.12, 1.6, 0.06]; }
      if (clip === 'arms_crossed') { el = [s * 0.22, 1.18, 0.14]; ha = [-s * 0.1, 1.22, 0.2]; }
      if (clip === 'hands_hips') { el = [s * 0.38, 1.18, -0.02]; ha = [s * 0.2, 1.0, 0.02]; }
      if (/cheer|dance/.test(clip)) { el = [s * 0.36, 1.55, 0.05]; ha = [s * 0.4, 1.85, 0.1]; }
      return { el, ha, kn: [s * 0.1 + sway * 0.5, 0.5, s * st * 0.55 + 0.03], ft: [s * 0.11, 0.08, s * st] };
    }) };
}

function figure(S, r, D, clip, seat, seg) {
  const f = r() < 0.5, skin = r.pick(SKIN), hair = r.pick(HAIR), top = r.pick(D.top), low = r.pick(D.low);
  const shorts = r() < D.shorts, dress = f && r() < (D.dress ?? (D.shorts > 0.5 ? 0.4 : 0.15)), hat = r() < D.hats;
  const P = pose(clip, r, seat), w = (f ? 0.165 : 0.19) * (0.92 + r() * 0.2);
  const L = limb(0.8, seg > 6 ? 5 : 4), L2 = limb(0.7, seg > 6 ? 5 : 4), B = ball(seg);
  const [hx, hy, hz] = P.hip, [nx, ny, nz] = P.neck, ax = [nx - hx, ny - hy, nz - hz];
  const along = (t, dx = 0) => [hx + ax[0] * t + dx, hy + ax[1] * t, hz + ax[2] * t];
  // torso: width across x, so build it upright in its own frame
  _a.set(...along(-0.08)); _b.set(...ax).normalize(); const len = Math.hypot(...ax) * 1.1;
  _q.setFromUnitVectors(UP, _b); S.add(torso(seg), _m.compose(_a, _q, _s.set(w, len, w * 0.62)), top);
  S.seg(L, along(0.95), P.head, 0.05, skin);
  S.at(B, P.head, [0.088, 0.112, 0.1], skin, P.up);
  const hd = (y, z) => P.up ? [P.head[0], P.head[1] + y * 0.66 - z * 0.75, P.head[2] + z * 0.66 + y * 0.75] : [P.head[0], P.head[1] + y, P.head[2] + z];
  S.at(cap(seg), hd(0.025, -0.018), [0.098, 0.105, 0.11], hair, P.up - 0.35);
  if (f && !hat) S.at(ball(5), hd(-0.08, -0.07), [0.095, 0.13, 0.05], hair, P.up);
  if (hat) S.at(brim(seg), hd(0.06, 0), [0.2, 0.2, 0.2], r.pick(['#e0cc98', '#f0ece0', '#c8a870', '#3a4a6a']), P.up);
  else if (D.shorts > 0.5 && r() < 0.5) S.at(cube(), hd(0.0, 0.095), [0.14, 0.035, 0.02], '#141414', P.up);
  if (D.apron && !P.up) S.at(cube(), along(-0.5).map((v, i) => v + (i === 2 ? w * 0.6 : 0)), [w * 1.5, 0.6, 0.02], D.apron);
  if (D.packs && r() < D.packs && !/^sit|lie/.test(clip)) S.at(cube(), [0, 1.05, -0.17], [0.3, 0.4, 0.14], r.pick(D.top));
  const legs = dress ? skin : low;
  if (dress && !/^sit|lie/.test(clip)) S.at(skirt(seg), [hx, hy - 0.42, hz], [w, 0.55, w * 0.75], top);
  else if (seg > 6) S.at(ball(6), along(0.02), [w * 0.98, 0.13, w * 0.68], dress ? top : low);
  P.sides.forEach((q, i) => {
    const s = i ? 1 : -1, sh = along(0.88, s * w * 0.95), hp = along(0, s * w * 0.5);
    S.seg(L, sh, q.el, 0.052, top); S.seg(L2, q.el, q.ha, 0.04, skin);
    S.seg(L, hp, q.kn, 0.085, dress ? top : low);
    S.seg(L2, q.kn, q.ft, 0.062, shorts ? skin : legs);
    if (!P.up) S.at(cube(), [q.ft[0], q.ft[1] - 0.08, q.ft[2] + 0.05], [0.1, 0.08, 0.24], shorts ? '#6a5040' : '#22201e');
  });
}

// Small knots of people inside o.area, clear of solids and of o.avoid [[x, z, r]].
export function gather(k, n, o, r) {
  const list = [], [x0, z0, x1, z1] = o.area, y = o.y || 0; let tries = 0;
  while (list.length < n && tries++ < n * 20) {
    const cx = r.range(x0, x1), cz = r.range(z0, z1), g = Math.min(n - list.length, r.int(1, 3));
    if (o.avoid?.some(([ax, az, ar]) => Math.hypot(cx - ax, cz - az) < ar)) continue;
    if ((k.def.solids || []).some(s => inside(s, cx, cz))) continue;
    for (let i = 0; i < g; i++) {
      const a = i / g * TAU + r(), d = g > 1 ? 0.5 : 0, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      list.push([x, y, z, g > 1 ? a + PI : r() * TAU, g > 1 ? r.pick(['talk', 'listen', 'arms_crossed', 'talk']) : r.pick(['idle', 'walk', 'phone', 'hands_hips'])]);
    }
  }
  return list;
}

let mat = null;
// groups: [{ n, o, spots: [[x, y, z, heading, clip, seat]] }]. Without spots, people gather in small knots inside o.area.
export function standIns(k, groups) {
  const S = new Soup();
  for (const { n, o, spots } of groups) {
    const r = random((o.seed || 1) * 7919), D = DRESS[o.dress || o.kind] || DRESS.tourist, seg = k.lo || o.far ? 6 : 8;
    for (const [x, y, z, h, clip, seat] of spots ? spots.slice(0, n) : o.area ? gather(k, n, o, r) : []) {
      const s = (D.scale || 1) * (0.93 + r() * 0.12);
      S.F.makeRotationY(h || 0).scale(_s.set(s, s, s)).setPosition(x, y, z);
      figure(S, r, D, clip || 'idle', (seat ?? 0.45) / s, seg);
    }
  }
  if (!S.i.length) return null;
  if (!mat) { mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }); mat.name = 'arch_extras'; mat.userData.shared = true; k.R.treat(mat, { kind: 'character', rim: 0.5, wear: 0, dirt: 0 }); }
  const m = new THREE.Mesh(S.geometry(), mat); m.name = 'extras'; m.castShadow = !k.lo; m.receiveShadow = true; m.userData.hgIgnore = true;
  k.owned.push(m.geometry); return m;
}
function inside(s, x, z) {
  if (s.box) { const [cx, cy, cz, w, h, d] = s.box; return cy + h / 2 > 0.3 && Math.abs(x - cx) < w / 2 + 0.5 && Math.abs(z - cz) < d / 2 + 0.5; }
  if (s.post) return Math.hypot(x - s.post[0], z - s.post[2]) < s.post[3] + 0.5;
  return false;
}
