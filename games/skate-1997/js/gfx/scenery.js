import * as THREE from 'three';
import { M, sign, rgb, mulc, mixc, FACE } from './kit.js';
import { FOL } from './textures.js';
import { label, mural, billboard, FONT, fitText, nineDots } from './signs.js';
import { rng, lerp, clamp } from '../util.js';
import { terrain, KERB, WATER_Y } from '../city.js';

const LOOKS = {
  concrete: ['#bdb7ae', 'concrete'], sandstone: ['#d2b48a', 'sandstone'], granite: ['#8a8790', 'granite'], brick: ['#b0604a', 'brick'], wood: ['#c8a070', 'wood'],
  paving: ['#c8b09a', 'paving'], kerb: ['#d8d0c0', 'concrete'], jersey: ['#c9c4ba', 'concrete'], seawall: ['#d8ccb4', 'concrete'],
};
const EDGE = '#e8e2d6';

// ---------- skate furniture ----------
function ledge(K, o) {
  const g = K.at((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2), [col, layer] = LOOKS[o.look] || LOOKS.concrete;
  g.shade = 0.7;
  if (o.look === 'jersey') {
    const alongX = o.x1 - o.x0 > o.z1 - o.z0, L = alongX ? o.x1 - o.x0 : o.z1 - o.z0, w = (alongX ? o.z1 - o.z0 : o.x1 - o.x0) / 2, h = o.top - o.y0;
    g.push((o.x0 + o.x1) / 2, o.y0, (o.z0 + o.z1) / 2, alongX ? 0 : Math.PI / 2);
    M(g, col, layer); g.extrudeX([[-w, 0], [w, 0], [w, h * 0.55], [w * 0.45, h], [-w * 0.45, h], [-w, h * 0.55]], -L / 2, L / 2);
    M(g, '#d8a020'); for (let x = -L / 2 + 0.5; x < L / 2 - 0.5; x += 2) g.boxMM(x, h, -w * 0.45, x + 1, h + 0.01, w * 0.45);
    g.pop(); g.shade = 0; return;
  }
  M(g, col, layer); g.boxMM(o.x0, o.y0, o.z0, o.x1, o.top - 0.06, o.z1, 'tb');
  g.shade = 0;
  // bright capped edge marks every grindable ledge
  M(g, o.look === 'granite' ? '#c8c4cc' : o.look === 'kerb' ? '#e0b030' : EDGE, 'concrete', { gloss: 0.2 });
  g.boxMM(o.x0 - 0.02, o.top - 0.07, o.z0 - 0.02, o.x1 + 0.02, o.top, o.z1 + 0.02, '');
  if (o.look === 'brick' && Math.min(o.x1 - o.x0, o.z1 - o.z0) > 1.5) { M(g, '#4a3a2a', 'gravel'); g.boxMM(o.x0 + 0.2, o.top, o.z0 + 0.2, o.x1 - 0.2, o.top + 0.01, o.z1 - 0.2); bush(K, (o.x0 + o.x1) / 2, o.top, (o.z0 + o.z1) / 2, 0.9); }
}
function slab(K, o) {
  const g = K.at((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2), [col, layer] = LOOKS[o.look] || LOOKS.concrete;
  const side = o.look === 'paving' ? ['#b0a898', 'concrete'] : [mulc(col, 0.92), layer];
  g.shade = 0.65; M(g, side[0], side[1]); g.boxMM(o.x0, o.y0, o.z0, o.x1, o.top, o.z1, 'tb'); g.shade = 0;
  M(g, col, layer); g.boxMM(o.x0, o.top - 0.1, o.z0, o.x1, o.top, o.z1, 'xXzZb');
  if (o.look !== 'wood') { M(g, EDGE, 'concrete'); const e = 0.25, y = o.top + 0.004; for (const [a, b, c, d] of [[o.x0, o.z0, o.x1, o.z0 + e], [o.x0, o.z1 - e, o.x1, o.z1], [o.x0, o.z0 + e, o.x0 + e, o.z1 - e], [o.x1 - e, o.z0 + e, o.x1, o.z1 - e]]) g.boxMM(a, y - 0.01, b, c, y, d, 'xXzZb'); }
}
// Work in the solid's local frame: +z uphill.
function local(g, s, y = 0) { g.push(s.x, y, s.z, s.rot); }
function rampMesh(K, o, W) {
  const s = o.solid, g = K.at(s.x, s.z), [col, layer] = LOOKS[o.look] || LOOKS.concrete;
  const n = s.shape === 'ramp' ? 1 : s.shape === 'quarter' ? 10 : 6, hx = s.hx, hz = s.hz;
  const prof = []; for (let i = 0; i <= n; i++) { const z = -hz + (2 * hz * i) / n; prof.push([z, W.topLocal(s, 0, z)]); }
  const base = Math.min(o.base, o.lo) - 0.3;
  local(g, s);
  const wood = o.look === 'wood';
  M(g, col, layer); const u = 1 / g.uvs;
  let acc = 0; const i0 = g.count;
  for (let i = 0; i <= n; i++) {
    const [z, y] = prof[i], a = prof[Math.max(0, i - 1)], b = prof[Math.min(n, i + 1)];
    if (i) acc += Math.hypot(z - prof[i - 1][0], y - prof[i - 1][1]);
    const dz = b[0] - a[0], dy = b[1] - a[1];
    const c = mulc(col, 0.8 + 0.2 * (i / n));
    g.vert(-hx, y, z, 0, dz, -dy, -hx * u, acc * u, c); g.vert(hx, y, z, 0, dz, -dy, hx * u, acc * u, c);
  }
  for (let i = 0; i < n; i++) { const k = i0 + i * 2; g.quadI(k, k + 2, k + 3, k + 1); }
  M(g, wood ? '#8a6a48' : mulc(col, 0.85), wood ? 'wood' : layer === 'paving' ? 'concrete' : layer);
  for (let i = 0; i < n; i++) {
    const [za, ya] = prof[i], [zb, yb] = prof[i + 1];
    g.quad([hx, base, zb], [hx, base, za], [hx, ya, za], [hx, yb, zb]);
    g.quad([-hx, base, za], [-hx, base, zb], [-hx, yb, zb], [-hx, ya, za]);
  }
  g.quad([-hx, base, hz], [hx, base, hz], [hx, o.hi, hz], [-hx, o.hi, hz]);
  if (wood && s.shape === 'kicker') {
    // hazard-striped lip and side stringers so kickers read from afar
    M(g, '#e8452a'); const [za, ya] = prof[n - 1];
    g.quad([-hx, ya + 0.012, za], [-hx, o.hi + 0.012, hz], [hx, o.hi + 0.012, hz], [hx, ya + 0.012, za]);
    M(g, '#f2c230'); for (let x = -hx; x < hx - 0.2; x += 0.6) g.quad([x, o.lo, hz + 0.01], [x + 0.3, o.lo, hz + 0.01], [x + 0.3, o.hi, hz + 0.01], [x, o.hi, hz + 0.01]);
    M(g, '#3a3a40', 'metal'); for (const sx of [-1, 1]) for (let i = 0; i < n; i++) g.rod([sx * hx, prof[i][1], prof[i][0]], [sx * hx, prof[i + 1][1], prof[i + 1][0]], 0.03, 0.03, 4);
  }
  if (wood && s.shape === 'quarter') { M(g, '#5a4632', 'wood'); for (let x = -hx; x <= hx + 0.01; x += (2 * hx) / Math.ceil(hx)) g.box(x, o.lo, hz + 0.05, 0.1, o.hi - o.lo, 0.1); }
  g.pop();
}
function stairs(K, o) {
  const g = K.at((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2), [col, layer] = LOOKS[o.look] || LOOKS.concrete;
  const alongX = o.dir === 'e' || o.dir === 'w', cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2;
  const hx = (alongX ? o.z1 - o.z0 : o.x1 - o.x0) / 2, hz = (alongX ? o.x1 - o.x0 : o.z1 - o.z0) / 2;
  g.push(cx, 0, cz, FACE[o.dir]);
  const run = (2 * hz) / o.n, rise = (o.hi - o.lo) / o.n;
  for (let i = 0; i < o.n; i++) {
    const z = -hz + i * run, y = o.lo + (i + 1) * rise - rise * 0.5 + (i === o.n - 1 ? rise * 0.5 : 0);
    g.shade = 0.6; M(g, col, layer === 'sandstone' ? 'concrete' : layer); g.boxMM(-hx, o.lo - 0.5, z, hx, y, z + run + 0.001, 'Zb'); g.shade = 0;
    M(g, mulc(col, 1.12)); g.boxMM(-hx, y, z, hx, y + 0.004, z + 0.06, 'xXzZb');
  }
  g.pop();
}
function funbox(K, o) {
  const g = K.at(o.x, o.z), [col, layer] = LOOKS[o.look] || LOOKS.concrete, { hx, hz, h, inset } = o;
  g.push(o.x, o.y, o.z, o.rot);
  M(g, col, layer);
  const a = hz - inset;
  g.extrudeX([[-hz, -0.3], [hz, -0.3], [hz, 0], [a, h], [-a, h], [-hz, 0]], -hx, hx);
  M(g, o.look === 'wood' ? '#3a3a40' : '#d8d4cc', 'metal', { gloss: 0.4 });
  for (const s of [-1, 1]) g.boxMM(s * hx - 0.04, h - 0.06, -a, s * hx + 0.04, h + 0.01, a, '');
  g.pop();
}
function hip(K, o) {
  const g = K.at(o.x, o.z), [col, layer] = LOOKS[o.look] || LOOKS.concrete, { x, y, z, hx, hz, h, inset: i } = o;
  M(g, col, layer);
  const lo = mulc(col, 0.82), hi = rgb(col), cs = [lo, lo, hi, hi];
  const A = [x - hx, y, z + hz], B = [x + hx, y, z + hz], C = [x + hx, y, z - hz], D = [x - hx, y, z - hz];
  const a = [x - hx + i, y + h, z + hz - i], b = [x + hx - i, y + h, z + hz - i], c = [x + hx - i, y + h, z - hz + i], d = [x - hx + i, y + h, z - hz + i];
  g.quad(A, B, b, a, null, cs); g.quad(B, C, c, b, null, cs); g.quad(C, D, d, c, null, cs); g.quad(D, A, a, d, null, cs); g.quad(a, b, c, d);
}
function hubba(K, o) {
  const g = K.at(o.x, o.z0); M(g, '#c8b090', 'concrete');
  g.extrudeX([[o.z0, o.lo - 0.2], [o.z2, o.lo - 0.2], [o.z2, o.hi + o.h], [o.z1, o.hi + o.h], [o.z0, o.lo + o.h]], o.x - 0.4, o.x + 0.4);
}
function railMesh(K, o, W) {
  const p = o.pts, g = K.at(p[0][0], p[0][2]);
  const col = { pipe: '#d8dde2', flat: '#e04a2a', hand: '#f0c030', wharf: '#c8ccd0', track: '#9a8f88' }[o.kind] || '#ccc';
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    M(g, col, 'metal', { gloss: 0.6 });
    if (o.kind === 'flat' || o.kind === 'track') { const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); g.push((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, yaw, -Math.atan2(b[1] - a[1], len)); g.cbox(0, -0.04, 0, 0.09, 0.08, len); g.pop(); }
    else { g.rod([a[0], a[1] - 0.035, a[2]], [b[0], b[1] - 0.035, b[2]], 0.04, 0.04, 8, 'tb'); }
    if (o.kind === 'wharf' || o.kind === 'hand') { M(g, mulc(col, 0.8), 'metal'); g.rod([a[0], a[1] - 0.45, a[2]], [b[0], b[1] - 0.45, b[2]], 0.025, 0.025, 5); }
    const n = Math.max(1, Math.round(len / (o.kind === 'track' ? 1.5 : 2.6)));
    for (let k = 0; k <= n; k++) {
      if (k === 0 && i > 0) continue;
      const t = k / n, m = Math.min(0.3, 0.3 / len);
      const tt = p.length === 2 ? clamp(t, m, 1 - m) : t, X = lerp(a[0], b[0], tt), Y = lerp(a[1], b[1], tt), Z = lerp(a[2], b[2], tt);
      const gy = W.height(X, Z, Y - 0.1);
      if (o.kind === 'track') { M(g, '#5a4a3e', 'wood'); g.push(X, gy, Z, Math.atan2(b[0] - a[0], b[2] - a[2])); g.box(0, 0, 0, 1.0, Math.max(0.1, Y - gy - 0.08), 0.25); g.pop(); }
      else { M(g, mulc(col, 0.75), 'metal', { gloss: 0.3 }); g.cyl(X, gy - 0.1, Z, 0.035, 0.035, Y - gy + 0.06, 6, ''); }
    }
  }
}

// ---------- vegetation ----------
function card(g, c, right, up, size, idx, col, n, sway = 1, aspect = 1) {
  const [u0, v0, u1, v1] = FOL(idx), hw = size / 2, hh = (size * aspect) / 2, i = g.count;
  const P = (a, b) => [c[0] + right[0] * a * hw + up[0] * b * hh, c[1] + right[1] * a * hw + up[1] * b * hh, c[2] + right[2] * a * hw + up[2] * b * hh];
  const lo = mulc(col, 0.8);
  [[-1, -1, u0, v0, lo], [1, -1, u1, v0, lo], [1, 1, u1, v1, col], [-1, 1, u0, v1, col]].forEach(([a, b, u, v, cc]) => { const p = P(a, b); g.vert(p[0], p[1], p[2], n[0] + a * right[0] * 0.3, n[1] + b * 0.3, n[2] + a * right[2] * 0.3, u, v, cc, sway * (b > 0 ? 1 : 0.6)); });
  g.quadI(i, i + 1, i + 2, i + 3);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function blobCards(f, r, cx, cy, cz, rx, ry, rz, count, size, idx, tint, dark = 0.45) {
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), d = 0.55 + r() * 0.45;
    const nx = s * Math.cos(th), ny = u * 0.85 + 0.15, nz = s * Math.sin(th);
    const c = [cx + nx * rx * d, cy + ny * ry * d, cz + nz * rz * d];
    _a.set(nx + (r() - 0.5) * 1.2, ny * 0.6 + (r() - 0.5) * 1.2, nz + (r() - 0.5) * 1.2).normalize();
    _b.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(_a).normalize(); _c.crossVectors(_a, _b);
    const l = lerp(dark, 1.15, clamp((ny * 0.5 + 0.5) * 0.7 + (d - 0.55) * 0.8, 0, 1)) * (0.9 + r() * 0.2);
    card(f, c, [_b.x, _b.y, _b.z], [_c.x, _c.y, _c.z], size * (0.8 + r() * 0.4), idx, mulc(tint, l), [nx, ny + 0.3, nz]);
  }
}
export function bush(K, x, y, z, s = 1) {
  const f = K.at(x, z, 'f'), r = rng((x * 31 + z * 17) | 0);
  blobCards(f, r, x, y + 0.4 * s, z, 0.8 * s, 0.5 * s, 0.8 * s, 9, 1.1 * s, 1, [0.8, 0.9, 0.7]);
}
function limb(g, a, b, r0, r1, seg = 6) { g.rod(a, b, r0, r1, seg); }

export function tree(K, o) {
  const { x, y, z, s, kind } = o, r = rng(o.seed), g = K.at(x, z), f = K.at(x, z, 'f'), D = K.density;
  const cnt = n => Math.max(4, Math.round(n * D * 0.75));
  const grow = 1.12 + (1 - D) * 0.6;
  if (kind === 'palm') {
    const h = 7 * s, lean = [(r() - 0.5) * 1.5, (r() - 0.5) * 1.5]; let p = [x, y - 0.2, z];
    for (let i = 1; i <= 6; i++) { const t = i / 6, q = [x + lean[0] * t * t, y + h * t, z + lean[1] * t * t]; M(g, i % 2 ? '#8a7a66' : '#7a6a58', 'render'); limb(g, p, q, 0.26 - t * 0.08 + 0.02, 0.24 - t * 0.08, 7); p = q; }
    M(g, '#5a4a30'); g.ball(p[0], p[1], p[2], 0.4, 0.5, 0.4, 7, 5);
    f.set([1, 1, 1]);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + r() * 0.3, dx = Math.cos(a), dz = Math.sin(a), up = i % 2 ? 0.9 : 0.4, len = 3.6 * s;
      const [u0, v0, u1, v1] = FOL(3), i0 = f.count, seg = 4;
      for (let k = 0; k <= seg; k++) {
        const t = k / seg, px = p[0] + dx * len * t, pz = p[2] + dz * len * t, py = p[1] + len * (up * t - 0.9 * t * t) ;
        const w = 0.9 * s, c = mulc([0.95, 1, 0.8], 0.6 + 0.5 * t);
        f.vert(px - dz * w, py - 0.25 * t - 0.1, pz + dx * w, dx * 0.3, 1, dz * 0.3, u0, lerp(v0, v1, t), c, t * 1.5);
        f.vert(px, py + 0.1, pz, dx * 0.3, 1, dz * 0.3, (u0 + u1) / 2, lerp(v0, v1, t), c, t * 1.5);
        f.vert(px + dz * w, py - 0.25 * t - 0.1, pz - dx * w, dx * 0.3, 1, dz * 0.3, u1, lerp(v0, v1, t), c, t * 1.5);
      }
      for (let k = 0; k < seg; k++) { const q = i0 + k * 3; f.quadI(q, q + 1, q + 4, q + 3); f.quadI(q + 1, q + 2, q + 5, q + 4); }
    }
    return;
  }
  if (kind === 'pine') { // Norfolk Island pine
    const h = 15 * s; M(g, '#6a5444', 'render'); g.cyl(x, y - 0.3, z, 0.38 * s, 0.08, h, 7);
    f.set([1, 1, 1], 0, { gloss: 0.3 });
    const tiers = 9;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, ty = y + h * (0.3 + t * 0.68), len = (3.6 - t * 2.9) * s, nb = 6;
      for (let k = 0; k < nb; k++) {
        const a = (k / nb) * Math.PI * 2 + i * 0.7, dx = Math.cos(a), dz = Math.sin(a);
        if (D < 0.7 && (k + i) % 2) continue;
        const c = [x + dx * len * 0.5, ty + 0.2, z + dz * len * 0.5], col = mulc([0.55, 0.75, 0.55], 0.7 + t * 0.4);
        card(f, c, [-dz, 0.25, dx], [dx, 0.18, dz], 1.7 * s * grow, 3, col, [dx, 0.6, dz], 0.5, (len * 1.15) / (1.7 * s));
        card(f, c, [0, 1, 0], [dx, 0.18, dz], 0.9 * s, 3, mulc(col, 0.8), [dx, 0.6, dz], 0.5, (len * 1.1) / (0.9 * s));
      }
    }
    return;
  }
  const spec = {
    plane: { h: 3.2, tr: 0.22, rx: 3.6, ry: 3.0, n: 60, size: 2.8, idx: 0, bark: '#8d8272', tint: [0.68, 0.72, 0.5], limbs: 4 },
    camphor: { h: 3.0, tr: 0.4, rx: 5.2, ry: 3.6, n: 70, size: 3.8, idx: 0, bark: '#5e5046', tint: [0.7, 0.78, 0.55], limbs: 5 },
    fig: { h: 3.2, tr: 0.85, rx: 7.5, ry: 4.4, n: 120, size: 4.6, idx: 1, bark: '#6e665c', tint: [0.5, 0.55, 0.42], limbs: 7 },
    gum: { h: 5.5, tr: 0.3, rx: 3.8, ry: 3.4, n: 34, size: 3.6, idx: 2, bark: '#cfc6b8', tint: [0.95, 1.05, 1.0], limbs: 4 },
  }[kind];
  const h = spec.h * s * (0.9 + r() * 0.25), rx = spec.rx * s, ry = spec.ry * s, cy = y + h + ry * 0.75;
  M(g, spec.bark, 'render'); g.shade = 0.6;
  const top = [x + (r() - 0.5) * 0.5, y + h, z + (r() - 0.5) * 0.5];
  limb(g, [x, y - 0.4, z], top, spec.tr * s * 1.25, spec.tr * s * 0.8, kind === 'fig' ? 10 : 7);
  g.shade = 0;
  if (kind === 'fig') for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + r(); limb(g, [x + Math.cos(a) * 0.5 * s, y + 1.8 * s, z + Math.sin(a) * 0.5 * s], [x + Math.cos(a) * 2.1 * s, y - 0.2, z + Math.sin(a) * 2.1 * s], 0.3 * s, 0.12 * s, 5); }
  const tips = [];
  for (let i = 0; i < spec.limbs; i++) {
    const a = (i / spec.limbs) * 6.283 + r() * 0.8, d = rx * (0.45 + r() * 0.25);
    const tip = [x + Math.cos(a) * d, cy + (r() - 0.3) * ry * 0.7, z + Math.sin(a) * d];
    const mid = [lerp(top[0], tip[0], 0.5), lerp(top[1], tip[1], 0.65), lerp(top[2], tip[2], 0.5)];
    limb(g, [top[0], top[1] - 0.3, top[2]], mid, spec.tr * s * 0.6, spec.tr * s * 0.4, 5); limb(g, mid, tip, spec.tr * s * 0.4, 0.06, 5);
    tips.push(tip);
    if (kind === 'fig' && i % 2) limb(g, mid, [mid[0], y, mid[2]], 0.05, 0.09, 4);
  }
  // opaque core so the canopy has mass
  M(g, mulc(kind === 'fig' ? '#1e2a16' : '#34421f', 1), 'plain');
  if (kind !== 'gum') g.ball(x, cy, z, rx * 0.5, ry * 0.48, rx * 0.5, 8, 6, (a, b, c) => ({ k: 0.85 + 0.3 * Math.sin(a * 5 + b * 3 + c * 4 + o.seed) }));
  f.set([1, 1, 1], 0, { gloss: 0.5 });
  const tint = mixc(spec.tint, [0.95, 0.85, 0.5], r() * 0.25);
  blobCards(f, r, x, cy, z, rx * 0.85, ry * 0.85, rx * 0.85, cnt(spec.n * 0.6), spec.size * s * grow, spec.idx, tint);
  for (const t of tips) blobCards(f, r, t[0], t[1], t[2], rx * 0.42, ry * 0.5, rx * 0.42, cnt((spec.n * 0.5) / spec.limbs), spec.size * s * 0.85 * grow, spec.idx, tint);
}

// ---------- street furniture ----------
function lampPost(K, o) {
  const g = K.at(o.x, o.z); g.push(o.x, o.y, o.z, o.rot);
  M(g, '#7c8086', 'metal', { gloss: 0.3 }); g.cyl(0, 0, 0, 0.13, 0.07, 8, 7); g.cyl(0, 0, 0, 0.18, 0.16, 0.8, 7);
  g.rod([0, 7.9, 0], [0, 8.4, 1.0], 0.06, 0.05, 5); g.rod([0, 8.4, 1.0], [0, 8.45, 2.2], 0.05, 0.05, 5);
  M(g, '#55585e', 'metal'); g.cbox(0, 8.45, 2.4, 0.35, 0.14, 0.8);
  M(g, '#fff0d0', 'plain', { emit: -4 }); g.cbox(0, 8.36, 2.4, 0.26, 0.05, 0.6);
  g.pop();
  o.lx = o.x + Math.sin(o.rot) * 2.4; o.lz = o.z + Math.cos(o.rot) * 2.4; o.ly = o.y + 8.2;
}
function signal(K, o) {
  const g = K.at(o.x, o.z); g.push(o.x, o.y, o.z);
  M(g, '#c8a020', 'metal'); g.cyl(0, 0, 0, 0.08, 0.07, 4.2, 6);
  // heads face traffic arriving from each direction
  o.heads = [];
  for (const axis of ['x', 'z']) {
    // Traffic keeps left: eastbound runs on the north side, southbound on the east side.
    const fy = axis === 'x' ? (o.sz < 0 ? -Math.PI / 2 : Math.PI / 2) : (o.sx > 0 ? Math.PI : 0);
    g.push(0, 3.3, 0, fy);
    M(g, '#1c1c1e'); g.cbox(0, 0, 0.2, 0.36, 1.0, 0.26); M(g, '#e8e8e8'); g.cbox(0, 0, 0.08, 0.56, 1.2, 0.03); M(g, '#151515'); g.cbox(0, 0, 0.1, 0.5, 1.14, 0.03);
    g.pop();
    o.heads.push({ x: o.x + Math.sin(fy) * 0.35, y: o.y + 3.3, z: o.z + Math.cos(fy) * 0.35, axis, yaw: fy });
  }
  g.pop();
}

const PROPS = {
  bench(g) { M(g, '#8a5a3a', 'wood'); for (let i = 0; i < 3; i++) g.box(0, 0.42, -0.18 + i * 0.18, 2.2, 0.05, 0.14); M(g, '#2a2e30', 'metal'); for (const x of [-0.9, 0.9]) { g.box(x, 0, 0, 0.07, 0.42, 0.5); } },
  bin(g) { M(g, '#2f4a3a', 'metal'); g.cyl(0, 0, 0, 0.28, 0.32, 0.95, 10); M(g, '#c8a040', 'metal'); g.cyl(0, 0.7, 0, 0.325, 0.325, 0.08, 10, ''); M(g, '#222'); g.cyl(0, 0.95, 0, 0.33, 0.2, 0.12, 10); },
  phone(g, o, K) { M(g, '#d8d8d0', 'metal'); g.box(0, 0, 0, 1, 0.1, 1); for (const [x, z] of [[-0.47, -0.47], [0.47, -0.47], [0.47, 0.47], [-0.47, 0.47]]) g.box(x, 0, z, 0.07, 2.3, 0.07); g.box(0, 2.2, 0, 1.05, 0.3, 1.05, ''); M(g, '#e86a1c', 'plain', { emit: 0.3 }); g.box(0, 2.25, 0, 1.07, 0.2, 1.07, 'tb'); M(g, '#8aa0b0', 'plain', { gloss: 0.8 }); g.box(0, 0.3, -0.47, 0.9, 1.8, 0.02, ''); g.box(-0.47, 0.3, 0, 0.02, 1.8, 0.9, ''); g.box(0.47, 0.3, 0, 0.02, 1.8, 0.9, ''); M(g, '#555'); g.box(0, 1.1, -0.35, 0.4, 0.6, 0.2, ''); },
  postbox(g) { M(g, '#c8202c', 'plain', { gloss: 0.4 }); g.cyl(0, 0, 0, 0.3, 0.3, 1.25, 12); g.ball(0, 1.25, 0, 0.31, 0.18, 0.31, 12, 6); M(g, '#111'); g.box(0, 1.0, 0.29, 0.25, 0.05, 0.04); g.cyl(0, 0, 0, 0.33, 0.33, 0.12, 12); },
  newsbox(g) { M(g, '#2a5aa8', 'metal'); g.box(0, 0.4, 0, 0.5, 0.6, 0.45, ''); M(g, '#eee'); g.box(0, 0.6, 0.23, 0.4, 0.3, 0.01); M(g, '#333'); g.box(0, 0, 0, 0.08, 0.4, 0.08); },
  hydrant(g) { M(g, '#d8b020'); g.cyl(0, 0, 0, 0.12, 0.1, 0.7, 8); g.ball(0, 0.7, 0, 0.11, 0.08, 0.11, 8, 4); },
  meter(g) { M(g, '#555'); g.cyl(0, 0, 0, 0.03, 0.03, 1.1, 5); M(g, '#8a8f80', 'metal'); g.box(0, 1.1, 0, 0.18, 0.28, 0.14, ''); },
  bollard(g) { M(g, '#2a2a2e', 'metal'); g.cyl(0, 0, 0, 0.22, 0.18, 0.5, 8); g.cyl(0, 0.5, 0, 0.28, 0.26, 0.12, 8, 'tb'); },
  skip(g, o) { const c = ['#d8a020', '#2a6a4a', '#b0402a'][Math.abs(o.x | 0) % 3]; M(g, c, 'metal'); g.shade = 0.7; g.extrudeX([[-0.7, 0.1], [0.7, 0.1], [0.95, 1.3], [-0.95, 1.3]], -1.6, 1.6); g.shade = 0; M(g, '#5a4a3a', 'gravel'); g.ball(0, 1.25, 0, 1.4, 0.3, 0.8, 8, 4); M(g, '#333'); for (const x of [-1.2, 1.2]) g.box(x, 0, 0, 0.15, 0.12, 1.3); },
  crates(g) { M(g, '#b08a5a', 'wood'); g.box(0, 0, 0, 1.4, 1.4, 1.4); M(g, '#7a5a3a', 'wood'); for (const y of [0.05, 1.25]) g.box(0, y, 0, 1.46, 0.12, 1.46, 'tb'); },
  couch(g, o) { const c = o.col ? '#7a3a4a' : '#6a7a3a'; M(g, c, 'render'); g.box(0, 0.1, 0, 2, 0.35, 0.85, ''); g.box(0, 0.1, -0.35, 2, 0.85, 0.25, ''); for (const x of [-0.95, 0.95]) g.box(x, 0.1, 0, 0.25, 0.6, 0.9, ''); },
  boombox(g) { M(g, '#8a8a90', 'metal'); g.box(0, 0, 0, 0.7, 0.4, 0.2, ''); M(g, '#111'); for (const x of [-0.22, 0.22]) g.cbox(x, 0.18, 0.1, 0.2, 0.2, 0.02); },
  menu(g, o, K, S) { M(g, '#333'); g.box(0, 0, 0, 2.4, 2.2, 0.3); S(label(K.atlas, 'menu', 256, 192, '#1a1414', '#ffd21a', [['MENU', 40], ['BIG MACKA  $3.20', 26, '#fff'], ['CHICKEN BITS  $2.50', 26, '#fff'], ['THICK SHAKE  $1.90', 26, '#fff'], ['SUNDAE  90c', 26, '#ff8a6a']]), 0, 1.3, 0.17, 2.2, 1.65, 0, 0.6); },
  lowsign(g, o, K, S) { M(g, '#444'); for (const x of [-1.4, 1.4]) g.box(x, 0, 0, 0.15, 3, 0.15); M(g, '#c8202c'); g.box(0, 1.6, 0, 4.4, 1.5, 0.3, ''); const t = label(K.atlas, 'lowsign', 384, 128, '#f4ece4', '#d0202a', [["MACKA'S", 70], ['OPEN 24 HOURS', 30, '#d0202a']], { border: '#d0202a', bw: 10, ys: [48, 100] }); S(t, 0, 2.35, 0.17, 4.3, 1.42, 0, 0.5); S(t, 0, 2.35, -0.17, 4.3, 1.42, Math.PI, 0.5); },
  pump(g) { M(g, '#e8e8e8', 'plain', { gloss: 0.3 }); g.box(0, 0.2, 0, 0.6, 1.6, 1.2); M(g, '#1a7a4a'); g.box(0, 1.5, 0, 0.64, 0.35, 1.24, ''); M(g, '#111', 'plain', { gloss: 0.5 }); g.box(0, 1.0, 0, 0.63, 0.35, 0.8, 'tb'); },
  busstop(g, o, K, S) { M(g, '#3a5a7a', 'metal'); g.box(0, 2.5, 0, 4.6, 0.12, 1.8, ''); for (const x of [-2.1, 2.1]) for (const z of [-0.6, 0.6]) g.box(x, 0, z, 0.08, 2.5, 0.08); M(g, '#9ab0c0', 'plain', { gloss: 0.8 }); g.box(0, 0.3, -0.62, 4.2, 2, 0.03, ''); M(g, '#777', 'metal'); g.box(0, 0.45, -0.35, 3, 0.06, 0.4, ''); S(billboard(K.atlas, Math.abs(o.x | 0) % 6), 2.16, 1.3, 0, 1.5, 1.9, Math.PI / 2, 0.5); S(billboard(K.atlas, (Math.abs(o.x | 0) + 1) % 6), -2.16, 1.3, 0, 1.5, 1.9, -Math.PI / 2, 0.5); },
  obelisk(g, o) { const h = o.tall ? 14 : 8; M(g, '#cdbb9a', 'sandstone'); g.box(0, -0.5, 0, 3.2, 1.3, 3.2); g.box(0, 0.8, 0, 2.2, 1.6, 2.2); g.push(0, 2.4, 0, Math.PI / 4); g.cyl(0, 0, 0, 1.0, 0.6, h - 3.4, 4, ''); g.cyl(0, h - 3.4, 0, 0.6, 0, 1.2, 4, ''); g.pop(); },
  statue(g) { M(g, '#b8b0a4', 'granite'); g.box(0, 0, 0, 2.6, 0.6, 2.6); g.box(0, 0.6, 0, 1.7, 2, 1.7); g.box(0, 2.6, 0, 2, 0.25, 2); M(g, '#4f7a68', 'metal', { gloss: 0.3 }); const y = 2.85; g.cyl(-0.18, y, 0, 0.14, 0.16, 1, 7); g.cyl(0.18, y, 0, 0.14, 0.16, 1, 7); g.cyl(0, y + 0.9, 0, 0.36, 0.3, 0.9, 8); g.ball(0, y + 1.75, 0, 0.36, 0.15, 0.24); g.ball(0, y + 2.1, 0, 0.17, 0.21, 0.19); g.rod([0.35, y + 1.7, 0], [0.7, y + 2.5, 0.3], 0.1, 0.08); g.rod([-0.35, y + 1.7, 0], [-0.45, y + 1.0, 0.1], 0.1, 0.08); M(g, '#ff6a1a'); g.cyl(0, y + 2.25, 0, 0.16, 0.02, 0.4, 8); },
  planter(g, o, K) { M(g, '#b0a898', 'concrete'); g.box(0, 0, 0, 2.4, 0.7, 2.4); bush(K, o.x, o.y + 0.7, o.z, 1.5); },
  flag(g, o) { M(g, '#ddd', 'metal', { gloss: 0.5 }); g.cyl(0, 0, 0, 0.08, 0.05, 10, 6); const c = o.x < 70 ? ['#1d3f8a', '#c8202c'] : ['#1a7a4a', '#f2c230']; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { g.set(c[j], 0, { sway: i * 0.8 }); const x0 = i * 0.4, y0 = 8.4 + j * 0.7; g.quad([x0, y0, 0], [x0 + 0.4, y0, 0], [x0 + 0.4, y0 + 0.7, 0], [x0, y0 + 0.7, 0]); g.quad([x0 + 0.4, y0, 0], [x0, y0, 0], [x0, y0 + 0.7, 0], [x0 + 0.4, y0 + 0.7, 0]); } g.sway = 0; },
  anchor(g) { M(g, '#999', 'concrete'); g.box(0, 0, 0, 2.4, 0.5, 2.4); M(g, '#2a2a2e', 'metal', { gloss: 0.3 }); g.push(0, 0.5, 0, 0, 0, 0.25); g.rod([0, 0, 0], [0, 3, 0], 0.14); g.rod([-0.8, 2.5, 0], [0.8, 2.5, 0], 0.1); for (const s of [-1, 1]) { g.rod([0, 0.1, 0], [s * 0.9, 0.5, 0], 0.14); g.rod([s * 0.9, 0.5, 0], [s * 1.2, 1.2, 0], 0.14, 0.05); } g.ball(0, 3.15, 0, 0.25, 0.25, 0.08); g.pop(); },
  cannon(g) { M(g, '#6a4a30', 'wood'); g.box(0, 0.2, 0, 0.9, 0.5, 1.6); M(g, '#222'); for (const x of [-0.55, 0.55]) for (const z of [-0.5, 0.5]) g.rod([x - 0.05, 0.3, z], [x + 0.05, 0.3, z], 0.3, 0.3, 10, 'tb'); M(g, '#2a2c2e', 'metal', { gloss: 0.5 }); g.rod([0, 0.9, -1], [0, 1.15, 1.6], 0.3, 0.18, 10, 'tb'); },
  umbrella(g, o) { const c = ['#e8402a', '#2a8ad8', '#f2c230', '#2ab88a', '#ff7ab0'][o.col]; M(g, '#eee'); g.cyl(0, -0.3, 0, 0.03, 0.03, 2.5, 4); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283; M(g, i % 2 ? c : '#f8f4ea'); const p = [Math.cos(a) * 1.4, 1.8, Math.sin(a) * 1.4], q = [Math.cos(b) * 1.4, 1.8, Math.sin(b) * 1.4]; g.tri3(q, p, [0, 2.3, 0]); g.tri3(p, q, [0, 2.3, 0]); } M(g, c); g.box(0.9, 0, 0.3, 0.8, 0.06, 1.7); },
  buffer(g) { M(g, '#b02a2a', 'metal'); g.box(0, 0.8, 0, 2.4, 0.4, 0.4, ''); M(g, '#333'); for (const x of [-0.8, 0.8]) g.box(x, 0, 0, 0.2, 1, 0.3); },
};
function prop(K, o) {
  const fn = PROPS[o.kind]; if (!fn) return;
  const g = K.at(o.x, o.z), sg = K.at(o.x, o.z, 's');
  const rot = o.kind === 'crates' ? 0 : o.rot;
  g.push(o.x, o.y, o.z, rot); sg.push(o.x, o.y, o.z, rot);
  fn(g, o, K, (r, x, y, z, w, h, ry, emit) => sign(sg, r, x, y, z, w, h, ry, { emit }));
  g.pop(); sg.pop(); g.shade = 0;
}

// ---------- landmarks ----------
function arches(g, x, y, z, w, h, d) {
  // Twin golden arches in the local x/y plane.
  M(g, '#ffc21a', 'plain', { emit: 0.55 });
  for (const s of [-1, 1]) {
    const cx = x + (s * w) / 4.3, R = w / 4.1; let prev = null;
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, a = Math.PI * (1 - t), px = cx + Math.cos(a) * R, py = y + Math.max(0, Math.sin(a)) ** 0.8 * h;
      const p = [px, py, z], th = (0.17 + 0.1 * Math.sin(a)) * w / 4.4;
      if (prev) for (const o of [-d / 2, d / 2]) g.rod([prev[0], prev[1], z + o * 0.5], [px, py, z + o * 0.5], th, th, 6, 't');
      prev = p;
    }
  }
}
const LAND = {
  pylon(K, o, g, sg) {
    const w = o.size, h = w * 0.62, y0 = o.cy - w * 0.42;
    g.push(o.x, 0, o.z, -Math.PI / 2 + 0.25); sg.push(o.x, 0, o.z, -Math.PI / 2 + 0.25);
    M(g, '#3c4a40', 'metal'); g.cyl(0, 0, 0, 0.32, 0.26, y0, 10);
    M(g, '#d0202a', 'plain', { emit: 0.5 }); g.box(0, y0 - 0.2, 0, w * 1.08, 1.25, 0.5, '');
    const t = label(K.atlas, 'pylonsign', 384, 96, '#d0202a', '#fff6e0', ["Macka's"]);
    sign(sg, t, 0, y0 + 0.42, 0.27, w * 1.04, 1.18, 0, { emit: 0.9 }); sign(sg, t, 0, y0 + 0.42, -0.27, w * 1.04, 1.18, Math.PI, { emit: 0.9 });
    arches(g, 0, y0 + 1.0, 0, w, h, 0.4);
    g.pop(); sg.pop();
  },
  canopy(K, o, g, sg) {
    const y = KERB + o.h;
    M(g, '#f0f0ec', 'plain'); g.boxMM(o.x0, y, o.z0, o.x1, y + 1, o.z1, '');
    M(g, '#1a7a4a', 'plain', { emit: 0.2 }); g.boxMM(o.x0 - 0.03, y + 0.55, o.z0 - 0.03, o.x1 + 0.03, y + 0.9, o.z1 + 0.03, 'tb');
    M(g, '#f2c230', 'plain', { emit: 0.2 }); g.boxMM(o.x0 - 0.03, y + 0.4, o.z0 - 0.03, o.x1 + 0.03, y + 0.55, o.z1 + 0.03, 'tb');
    M(g, '#ffffff', 'plain', { emit: 1.2 }); for (let x = o.x0 + 2; x < o.x1 - 1; x += 4) for (let z = o.z0 + 2; z < o.z1 - 1; z += 3) g.boxMM(x, y - 0.03, z, x + 1.5, y, z + 0.8, 't');
    M(g, '#ddd', 'metal'); for (const px of [5, 13]) for (const pz of [-80, -72]) g.box(px, 0, pz, 0.4, y, 0.4);
    const t = label(K.atlas, 'fuel', 512, 64, '#1a7a4a', '#fff', [o.name]);
    sign(sg, t, (o.x0 + o.x1) / 2, y + 0.5, o.z0 - 0.06, 8, 1, Math.PI, { emit: 0.6 }); sign(sg, t, o.x1 + 0.06, y + 0.5, (o.z0 + o.z1) / 2, 8, 1, Math.PI / 2, { emit: 0.6 });
    M(g, '#555'); g.box(21, 0, -83, 0.3, 4, 0.3);
    const pr = label(K.atlas, 'fuelp', 128, 192, '#1a7a4a', '#fff', [['FUEL', 34, '#f2c230'], ['72.9', 50, '#ff5030'], ['76.9', 50, '#ff5030']]);
    M(g, '#1a7a4a'); g.box(21, 3.5, -83, 0.4, 3, 2, ''); sign(sg, pr, 21.22, 5, -83, 1.9, 2.9, Math.PI / 2, { emit: 0.7 }); sign(sg, pr, 20.78, 5, -83, 1.9, 2.9, -Math.PI / 2, { emit: 0.7 });
  },
  fountain(K, o, g) {
    const { x, y, z, r } = o;
    M(g, '#d2c0a0', 'sandstone'); g.cyl(x, y, z, r + 0.3, r + 0.3, 0.55, 28, '');
    const ring = (r0, r1, h) => { for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.2832, b = ((i + 1) / 28) * 6.2832; g.quad([x + Math.cos(a) * r1, h, z + Math.sin(a) * r1], [x + Math.cos(a) * r0, h, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, h, z + Math.sin(b) * r0], [x + Math.cos(b) * r1, h, z + Math.sin(b) * r1]); } };
    M(g, EDGE, 'concrete'); ring(r - 0.2, r + 0.3, y + 0.55);
    M(g, '#4a90a8', 'plain', { gloss: 0.9 }); g.disc(x, y + 0.42, z, r - 0.1, 28);
    M(g, '#cdbb9a', 'sandstone'); g.cyl(x, y, z, 0.9, 0.5, 1.8, 12); g.cyl(x, y + 1.8, z, 0.5, 1.9, 0.5, 16); g.cyl(x, y + 2.3, z, 0.4, 0.3, 1.2, 10); g.cyl(x, y + 3.5, z, 0.3, 1.0, 0.35, 12); g.cyl(x, y + 3.85, z, 0.2, 0.12, 0.6, 8);
    M(g, '#6ab0c8', 'plain', { gloss: 0.9 }); g.disc(x, y + 2.31, z, 1.75, 16); g.disc(x, y + 3.86, z, 0.9, 12);
    K.fountains.push(o);
  },
  rotunda(K, o, g) {
    const { x, y, z, r } = o;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39, b = ((i + 1) / 8) * Math.PI * 2 + 0.39, px = x + Math.cos(a) * 3.7, pz = z + Math.sin(a) * 3.7, qx = x + Math.cos(b) * 3.7, qz = z + Math.sin(b) * 3.7; M(g, '#f4f0e6'); g.cyl(px, y, pz, 0.14, 0.11, 3.4, 8); M(g, '#2f5a4a'); g.rod([px, y + 3.3, pz], [qx, y + 3.3, qz], 0.12, 0.12, 4); g.rod([px, y + 2.9, pz], [qx, y + 2.9, qz], 0.04, 0.04, 4); }
    g.push(x, y + 3.4, z, -0.39);
    M(g, '#3f7a68', 'corr'); g.cyl(0, 0, 0, r + 0.9, r * 0.55, 1.3, 8, 'b'); g.cyl(0, 1.3, 0, r * 0.55, 0.2, 1.8, 8, ''); M(g, '#d8b040', 'metal', { gloss: 0.6 }); g.ball(0, 3.3, 0, 0.3); g.cyl(0, 3.3, 0, 0.05, 0.02, 1.2, 4);
    g.pop();
  },
  tower(K, o, g) { // broadcast mast
    const { x, y, z, h } = o, n = 12;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, w0 = lerp(3, 0.5, t0), w1 = lerp(3, 0.5, t1), y0 = y + h * t0, y1 = y + h * t1;
      M(g, i % 2 ? '#e8e8e8' : '#d0302a', 'metal');
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; g.rod([x + a[0] * w0, y0, z + a[1] * w0], [x + a[0] * w1, y1, z + a[1] * w1], 0.12, 0.1, 4); g.rod([x + a[0] * w0, y0, z + a[1] * w0], [x + b[0] * w1, y1, z + b[1] * w1], 0.05, 0.05, 3); g.rod([x + a[0] * w1, y1, z + a[1] * w1], [x + b[0] * w1, y1, z + b[1] * w1], 0.06, 0.06, 3); }
    }
    M(g, '#ccc', 'metal'); g.cyl(x, y + h, z, 0.3, 0.08, 12, 6);
    M(g, '#ff2010', 'plain', { emit: 5 }); g.ball(x, y + h + 12, z, 0.6); g.ball(x + 1.8, y + h / 2, z + 1.8, 0.4);
  },
  antenna(K, o, g) { M(g, '#bbb', 'metal'); g.cyl(o.x, o.y, o.z, 0.2, 0.06, o.h, 5); for (let i = 0; i < 4; i++) g.cbox(o.x, o.y + o.h - 2 - i * 1.5, o.z, 2.4 - i * 0.3, 0.08, 0.08); M(g, '#ff2010', 'plain', { emit: 4 }); g.ball(o.x, o.y + o.h, o.z, 0.3); },
  dish(K, o, g) { M(g, '#777', 'metal'); g.cyl(o.x, o.y, o.z, 0.4, 0.3, 2.5, 8); g.push(o.x, o.y + 3.5, o.z, 2.4, 0.9); M(g, '#e8e8e4', 'plain'); g.cyl(0, -0.8, 0, 0.4, 3.4, 1.4, 16, 'b'); M(g, '#c8c8c4'); g.cyl(0, -0.75, 0, -0.4, -3.4, 1.4, 16, ''); M(g, '#555'); g.rod([0, -0.6, 0], [0, 2.2, 0], 0.06); g.pop(); },
  clocktower(K, o, g, sg) {
    const { x, y, z, h } = o, col = '#d8bc8c', trim = '#ecd8b0';
    g.shade = 0.8; M(g, col, 'sandstone'); g.box(x, y, z, 8, h - 12, 8); g.shade = 0;
    M(g, trim, 'sandstone'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(x + sx * 3.9, y, z + sz * 3.9, 0.9, h - 12, 0.9);
    for (const yy of [13, 22, h - 12]) g.box(x, y + yy, z, 9.2, 0.7, 9.2, '');
    M(g, '#3a2a20'); g.box(x, y, z - 4.02, 3, 4.5, 0.1);
    M(g, col, 'sandstone'); g.box(x, y + h - 12, z, 7, 7, 7);
    const clock = K.atlas.get('clock', 256, 256, (c, w) => { c.fillStyle = '#fbf6e6'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.lineWidth = 10; c.strokeStyle = '#2a2420'; c.stroke(); c.fillStyle = '#2a2420'; for (let i = 0; i < 12; i++) { c.save(); c.translate(128, 128); c.rotate((i / 12) * 6.283); c.fillRect(-5, -108, 10, i % 3 ? 18 : 30); c.restore(); } c.lineCap = 'round'; c.lineWidth = 12; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 8, 128 + 62); c.stroke(); c.lineWidth = 8; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 22, 128 - 92); c.stroke(); });
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; sign(sg, clock, x + Math.sin(a) * 3.56, y + h - 8.3, z + Math.cos(a) * 3.56, 5.4, 5.4, a, { emit: 0.5 }); g.push(x, y, z, a); M(g, '#3a3430'); for (const u of [-1.6, 0, 1.6]) g.box(u, 15, 4.0, 0.8, 5, 0.06); g.pop(); }
    M(g, trim, 'sandstone'); g.box(x, y + h - 5, z, 8, 0.7, 8, '');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.cyl(x + Math.cos(a) * 2.8, y + h - 4.3, z + Math.sin(a) * 2.8, 0.3, 0.3, 3.5, 6); }
    M(g, '#5f9a84', 'metal', { gloss: 0.3 }); g.cyl(x, y + h - 0.8, z, 3.6, 3.4, 0.6, 12, 'b'); g.ball(x, y + h - 0.2, z, 3.3, 3.6, 3.3, 12, 8); g.cyl(x, y + h + 3, z, 0.5, 0.05, 5, 6);
    sign(sg, label(K.atlas, 'hallname', 384, 64, null, '#4a3a28', ['TOWN HALL']), x, y + 6, z - 4.08, 6.5, 1.1, Math.PI);
  },
  spire(K, o, g) {
    const { x, y, z, h } = o; g.shade = 0.75; M(g, '#a8604a', 'brick'); g.box(x, y, z, 8, h - 16, 8); g.shade = 0;
    M(g, '#d8c8a8', 'sandstone'); g.box(x, y + h - 16, z, 8.8, 0.8, 8.8, ''); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.box(x + sx * 4, y, z + sz * 4, 1.2, h - 14, 1.2); g.cyl(x + sx * 4, y + h - 14, z + sz * 4, 0.7, 0, 4, 4); }
    for (let i = 0; i < 4; i++) { g.push(x, y, z, (i * Math.PI) / 2); M(g, '#2a2020'); for (const u of [-1.3, 1.3]) g.box(u, h - 23, 4, 1.2, 5, 0.08); g.pop(); }
    M(g, '#4a2a1a'); g.box(x, y, z - 4.05, 2.6, 4, 0.1);
    g.push(x, y + h - 15.2, z, Math.PI / 8); M(g, '#5a6a66', 'corr'); g.cyl(0, 0, 0, 4, 0.1, 17, 8, ''); g.pop();
    M(g, '#d8b040', 'metal', { gloss: 0.7 }); g.cbox(x, y + h + 3, z, 0.2, 3, 0.2); g.cbox(x, y + h + 3.5, z, 1.6, 0.2, 0.2);
  },
  towerbldg(K, o, g) {
    g.shade = 0.8; M(g, '#b8a898', 'facade', { uvs: 13 }); g.boxMM(o.x0, o.y0, o.z0, o.x1, o.y0 + o.h, o.z1, 'tb'); g.shade = 0;
    M(g, '#8a8078', 'concrete'); g.boxMM(o.x0 - 0.3, o.y0 + o.h, o.z0 - 0.3, o.x1 + 0.3, o.y0 + o.h + 1, o.z1 + 0.3, ''); g.box((o.x0 + o.x1) / 2, o.y0 + o.h + 1, (o.z0 + o.z1) / 2, 6, 4, 6);
    for (let y = o.y0 + 6.5; y < o.y0 + o.h; y += 6.5) g.boxMM(o.x0 - 0.15, y, o.z0 - 0.15, o.x1 + 0.15, y + 0.4, o.z1 + 0.15, 'tb');
  },
  container(K, o, g) {
    const c = ['#b5402a', '#2a5a8a', '#3a7a5a', '#d08a2a', '#7a7f86', '#8a2a4a'][o.col % 6];
    g.push(o.x, o.y, o.z, o.alongX ? 0 : Math.PI / 2); g.shade = 0.75; M(g, c, 'container'); g.box(0, 0, 0, 12, 2.6, 2.5); g.shade = 0;
    M(g, mulc(c, 0.6), 'metal'); for (const y of [0, 2.48]) g.box(0, y, 0, 12.04, 0.13, 2.54, 'tb'); for (let i = -1; i <= 1; i++) g.box(6.02, 0.1, i * 0.6, 0.05, 2.4, 0.05);
    g.pop();
  },
  mural(K, o, g, sg) { sign(sg, mural(K.atlas, o.art), o.x + 0.25, o.y + o.h / 2, o.z, o.w, o.h, o.rot); },
  fence(K, o, g) { const len = Math.hypot(o.x1 - o.x0, o.z1 - o.z0); g.push(o.x0, KERB, o.z0, Math.atan2(o.x1 - o.x0, o.z1 - o.z0)); M(g, '#8a8f94', 'corr'); g.box(0, 0, len / 2, 0.08, 2.3, len); g.pop(); },
  coping(K, o, g) { M(g, '#d0d4d8', 'metal', { gloss: 0.8 }); g.rod(o.a, o.b, 0.05, 0.05, 6); },
  crane(K, o, g) {
    g.push(o.x, o.y, o.z); const c = o.x > 50 ? '#d8a020' : '#c8452a';
    M(g, c, 'metal');
    for (const sx of [-5, 5]) for (const sz of [-4, 4]) { g.box(sx, 0, sz, 0.9, 16, 0.9); g.rod([sx, 2, sz], [sx, 14, -sz], 0.2, 0.2, 4); }
    for (const sx of [-5, 5]) { g.box(sx, 15, -8, 1.2, 1.6, 44, ''); g.rod([sx, 16, 4], [sx * 0.6, 30, 0], 0.4, 0.3, 4); g.rod([sx, 16, -4], [sx * 0.6, 30, 0], 0.4, 0.3, 4); g.rod([sx * 0.6, 30, 0], [sx, 16.5, -28], 0.12, 0.12, 4); g.rod([sx * 0.6, 30, 0], [sx, 16.5, 13], 0.12, 0.12, 4); }
    for (const sz of [-4, 4, -16, -28, 12]) g.box(0, 15, sz, 11, 1.2, 1, '');
    g.box(0, 29.5, 0, 7, 1, 1, '');
    M(g, '#e8e8e4', 'metal'); g.box(0, 16.6, 8, 8, 4, 7, ''); g.box(0, 12.5, -10, 3, 2.5, 3, '');
    M(g, '#222'); g.rod([-1, 15, -18], [-1, 8, -18], 0.05, 0.05, 3); g.rod([1, 15, -18], [1, 8, -18], 0.05, 0.05, 3);
    M(g, '#2a5a8a', 'container'); g.box(0, 5.4, -18, 12, 2.6, 2.5, '');
    M(g, '#ff2010', 'plain', { emit: 4 }); g.ball(0, 31, 0, 0.4);
    g.pop();
  },
  ship(K, o, g) {
    g.push(o.x, o.y, o.z); const r = rng(4);
    const hull = (len, w, y0, y1, col) => { M(g, col, 'metal'); const P = [[-len, -w], [len * 0.7, -w], [len, 0], [len * 0.7, w], [-len, w]]; for (let i = 0; i < 5; i++) { const a = P[i], b = P[(i + 1) % 5]; g.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]); } };
    hull(60, 10, -3, 2, '#8a2a22'); hull(60, 10, 2, 9, '#27303c');
    M(g, '#6a3a30', 'metal'); g.box(-9, 8.9, 0, 102, 0.2, 20); g.tri3([42, 9.1, 10], [60, 9.1, 0], [42, 9.1, -10]);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const n = r.int(1, 3); for (let k = 0; k < n; k++) { M(g, r.pick(['#b5402a', '#2a5a8a', '#3a7a5a', '#d08a2a', '#8a8f96', '#c8c8c0']), 'container'); g.box(-36 + i * 9.4, 9 + k * 2.6, -7.2 + j * 3.6, 9, 2.6, 3.4); } }
    M(g, '#ece8e0', 'facade', { uvs: 10 }); g.box(-50, 9, 0, 9, 14, 18); M(g, '#ece8e0'); g.box(-49, 23, 0, 6, 3, 22, ''); M(g, '#222', 'plain', { gloss: 0.6 }); g.box(-45.9, 24, 0, 0.1, 1.4, 20);
    M(g, '#c8452a'); g.box(-56, 9, 0, 5, 19, 5); M(g, '#222'); g.box(-56, 28, 0, 5.1, 2, 5.1);
    g.pop();
  },
  ferry(K, o, g) {
    g.push(o.x, o.y, o.z);
    M(g, '#1f6a4a', 'plain', { gloss: 0.3 }); g.ball(0, 1.2, 0, 13, 2.2, 4, 16, 6); g.box(0, 0.5, 0, 20, 1.6, 7);
    M(g, '#f0e2b0'); g.box(0, 2.1, 0, 18, 2.6, 6.4); M(g, '#2a3440', 'plain', { gloss: 0.7, emit: -0.6 }); g.box(0, 3, 0, 18.1, 1.2, 6.5, 'tb');
    M(g, '#f0e2b0'); g.box(0, 4.7, 0, 12, 2.3, 5.4); M(g, '#2a3440', 'plain', { gloss: 0.7 }); g.box(0, 5.4, 0, 12.1, 1, 5.5, 'tb');
    M(g, '#8a5a3a'); g.box(0, 7, 0, 13, 0.3, 6, ''); M(g, '#1f6a4a'); g.cyl(0, 7, 0, 0.9, 0.8, 2.5, 10);
    g.pop();
  },
  baths(K, o, g) {
    const y = 0.2; M(g, '#e8e0d0', 'concrete');
    g.boxMM(o.x0, -5, o.z0, o.x1, y, o.z0 + 2); g.boxMM(o.x0, -5, o.z1 - 2, o.x1, y, o.z1); g.boxMM(o.x0, -5, o.z0, o.x0 + 2, y, o.z1); g.boxMM(o.x1 - 2, -5, o.z0, o.x1, y, o.z1); g.boxMM(196, -5, o.z1 - 8, o.x0, y, o.z1 - 4);
    M(g, '#3ab0c8', 'plain', { gloss: 1 }); g.boxMM(o.x0 + 2, -0.3, o.z0 + 2, o.x1 - 2, -0.2, o.z1 - 2);
    // striped deco pavilion
    for (let i = 0; i < 6; i++) { M(g, i % 2 ? '#f2c230' : '#2a6ab0', 'render'); g.box(o.x0 + 6 + i * 4, y, o.z0 + 1, 4, 4 + (i % 2) + (i === 2 || i === 3 ? 3 : 0), 2.5); }
    const r = rng(3); M(g, '#5a5048', 'gravel'); for (let i = 0; i < 30; i++) g.ball(r.range(o.x0, o.x1 + 6), -1.5, r() < 0.5 ? o.z0 - r.range(0, 4) : o.z1 + r.range(0, 3), r.range(1.5, 3.5), 1.6, r.range(1.5, 3), 6, 4);
  },
  lifeguard(K, o, g) {
    g.push(o.x, o.y, o.z); M(g, '#eee'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.rod([a * 1.3, -0.5, b * 1.3], [a, 2.5, b], 0.08);
    g.box(0, 2.5, 0, 3, 0.15, 3, ''); M(g, '#f2c230'); g.box(0, 2.65, 0, 2.4, 1, 2.4); M(g, '#d0202a'); g.push(0, 4.6, 0, Math.PI / 4); g.cyl(0, 0, 0, 2.3, 0.1, 1, 4, 'b'); g.pop();
    M(g, '#eee'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(a * 1.15, 3.6, b * 1.15, 0.1, 1, 0.1);
    for (const z of [-14, 14]) { M(g, '#eee'); g.cyl(4, -0.5, z, 0.04, 0.04, 3.5, 4); for (const [c, yy] of [['#d0202a', 2.5], ['#f2c230', 2.0]]) { g.set(c, 0, { sway: 2 }); g.quad([4, yy, z], [4, yy, z + 1.2], [4, yy + 0.5, z + 1.2], [4, yy + 0.5, z]); g.quad([4, yy, z + 1.2], [4, yy, z], [4, yy + 0.5, z], [4, yy + 0.5, z + 1.2]); } }
    g.pop();
  },
  headland(K, o, g) {
    const r = rng(9);
    M(g, '#8a7a66', 'sandstone', { uvs: 20 }); g.ball(o.x, -5, o.z, 90, 48, 60, 18, 10, (a, b, c) => ({ k: 1 + 0.08 * Math.sin(a * 9 + c * 7) + (b > 0.75 ? -0.05 : 0), col: b > 0.72 ? rgb('#5f7a40') : mulc('#a08a70', 0.8 + 0.2 * Math.sin(b * 30)) }));
    M(g, '#6a6058', 'gravel', { uvs: 10 }); g.push(o.x - 130, -2, o.z + 90, 0.9); g.box(0, 0, 0, 14, 5, 260); g.pop();
    const ly = 38; M(g, '#f4f4f0'); g.cyl(o.x, ly, o.z, 4, 3, 16, 12); g.box(o.x + 10, ly - 2, o.z + 4, 10, 7, 7); M(g, '#b03a2a'); g.box(o.x + 10, ly + 5, o.z + 4, 11, 1, 8);
    M(g, '#fff6c0', 'plain', { emit: 3 }); g.cyl(o.x, ly + 16, o.z, 2.4, 2.4, 3.5, 10); M(g, '#333'); g.cyl(o.x, ly + 19.5, o.z, 3, 0.3, 3, 10);
    // ships waiting offshore
    for (let i = 0; i < 6; i++) { const x = 700 + r() * 500, z = -300 + i * 130 + r() * 60; g.push(x, WATER_Y, z, r() * 3); M(g, '#3a3038'); g.box(0, -2, 0, 120, 12, 20); M(g, '#ddd'); g.box(-45, 10, 0, 12, 14, 16); M(g, '#ffcc88', 'plain', { emit: -3 }); g.box(0, 11, 0, 100, 1.5, 21); g.pop(); }
  },
  railwall(K, o, g) {
    for (let z = o.z0; z < o.z1; z += 10) { const gg = K.at(o.x, z), y = terrain(o.x, z + 5); M(gg, '#8a6a5a', 'brick'); gg.shade = 0.7; gg.boxMM(o.x - 1, y - 2, z, o.x, y + 4, z + 10); gg.shade = 0; M(gg, '#aaa', 'concrete'); gg.boxMM(o.x - 1.1, y + 4, z, o.x + 0.1, y + 4.3, z + 10, ''); }
    M(g, '#555', 'metal'); for (const x of [-191.7, -190.3]) g.box(x, KERB, -5, 0.1, 0.15, 190);
  },
  wagon(K, o, g) {
    g.push(o.x, o.y, o.z); const c = ['#7a3a2a', '#4a5a6a', '#6a6a3a', '#3a3a3e'][o.col];
    M(g, '#222'); g.box(0, 0.6, 0, 2.6, 0.5, 12.5, ''); for (const z of [-4.5, -3, 3, 4.5]) g.rod([-1, 0.5, z], [1, 0.5, z], 0.45, 0.45, 8, 'tb');
    g.shade = 0.7; M(g, c, o.col === 3 ? 'metal' : 'corr'); if (o.col === 3) g.rod([0, 2.5, -6], [0, 2.5, 6], 1.45, 1.45, 12, 'tb'); else g.box(0, 1.1, 0, 3, 2.9, 13, ''); g.shade = 0; g.pop();
  },
  pole(K, o, g) {
    M(g, '#5a4a3e', 'wood'); g.cyl(o.x, o.y, o.z, 0.17, 0.11, 10, 7); g.cbox(o.x, o.y + 9.2, o.z, 0.12, 0.12, 2.2); g.cbox(o.x, o.y + 8.5, o.z, 0.12, 0.12, 1.6);
    K.poles.push(o);
  },
  roadworks(K, o, g) {
    M(g, '#3a2e28', 'gravel'); g.boxMM(o.x0, 0, o.z0, o.x1, 0.03, o.z1);
    M(g, '#7a5a40', 'gravel'); g.ball((o.x0 + o.x1) / 2, 0, (o.z0 + o.z1) / 2, 2.6, 0.7, 1.4, 9, 5);
    for (const x of [o.x0, o.x1]) { for (let i = 0; i < 6; i++) { M(g, i % 2 ? '#f4f4f4' : '#e8501a'); g.boxMM(x - 0.04, 0.8, o.z0 + (i * 4) / 6, x + 0.04, 1.05, o.z0 + ((i + 1) * 4) / 6, ''); } M(g, '#444'); for (const z of [o.z0 + 0.3, o.z1 - 0.3]) g.box(x, 0, z, 0.06, 1, 0.06); }
  },
};

export function buildScenery(K, C) {
  K.fountains = []; K.poles = [];
  const W = C.world;
  for (const o of C.items) {
    switch (o.type) {
      case 'bldg': break;
      case 'ledge': ledge(K, o); break;
      case 'slab': slab(K, o); break;
      case 'ramp': rampMesh(K, o, W); break;
      case 'stairs': stairs(K, o); break;
      case 'funbox': funbox(K, o); break;
      case 'hip': hip(K, o); break;
      case 'hubba': hubba(K, o); break;
      case 'rail': railMesh(K, o, W); break;
      case 'tree': tree(K, o); break;
      case 'lamp': lampPost(K, o); break;
      case 'signal': signal(K, o); break;
      case 'prop': prop(K, o); break;
      default: {
        const x = o.x ?? o.x0 ?? o.a?.[0] ?? 0, z = o.z ?? o.z0 ?? o.a?.[2] ?? 0;
        if (LAND[o.type]) LAND[o.type](K, o, K.at(x, z), K.at(x, z, 's'));
        else console.warn('no art for', o.type);
      }
    }
  }
  // sagging wires between poles
  for (let i = 0; i < K.poles.length - 1; i++) {
    const a = K.poles[i], b = K.poles[i + 1]; if (b.x - a.x > 60) continue;
    const g = K.at(a.x, a.z); M(g, '#1a1a1a');
    for (const [dz, dy] of [[-1, 9.3], [1, 9.3], [0.7, 8.6]]) for (let k = 0; k < 8; k++) {
      const P = t => [lerp(a.x, b.x, t), a.y + dy - Math.sin(t * Math.PI) * 0.7, a.z + dz];
      g.rod(P(k / 8), P((k + 1) / 8), 0.018, 0.018, 3);
    }
  }
  backdrop(K);
}

// Distant city, far shore and hinterland.
function backdrop(K) {
  const r = rng(21);
  const out = (x, z) => terrain(x, z) + Math.max(0, -200 - x) * 0.1 + Math.max(0, z - 206) * 0.12;
  const n = Math.round(150 * Math.max(0.5, K.density));
  for (let i = 0; i < n; i++) {
    let x, z;
    if (i % 3 === 0) { x = r.range(-420, -215); z = r.range(-120, 200); } else if (i % 3 === 1) { x = r.range(-300, 170); z = r.range(225, 380); } else { x = r.range(-330, -210); z = r.range(-60, 60); }
    const w = r.range(12, 26), d = r.range(12, 26), tall = r() < 0.12, h = tall ? r.range(30, 60) : r.range(7, 20), y = out(x, z) - 3;
    const g = K.at(x, z, 'far'); g.shade = 0.7;
    M(g, r.pick(['#b8a898', '#a89888', '#c0b8b0', '#9a8a84', '#b0a090']), r.pick(['facade', 'facade2', 'deco', 'glasswall']), { uvs: 13 });
    g.box(x, y, z, w, h + 3, d, 'tb'); g.shade = 0; M(g, '#6a6460', 'roof'); g.box(x, y + h + 3, z, w, 0.1, d);
  }
  // tree masses between
  for (let i = 0; i < n * 0.8; i++) {
    const x = i % 2 ? r.range(-400, -205) : r.range(-260, 190), z = i % 2 ? r.range(-130, 300) : r.range(212, 330), s = r.range(5, 10);
    const g = K.at(x, z, 'far'); M(g, r.pick(['#3a4a2a', '#44552e', '#34442a']), 'plain'); g.ball(x, out(x, z) + s * 0.5, z, s, s * 0.8, s, 7, 5);
  }
  // far shore of the harbour with industry
  const g = K.at(0, -600, 'far');
  M(g, '#5a6450', 'grass', { uvs: 40 }); g.boxMM(-1500, -5, -1400, 500, 3, -520, 'b');
  for (let i = 0; i < 40; i++) { const x = r.range(-900, 300), z = r.range(-700, -540); M(g, r.pick(['#8a8480', '#a09a90', '#7a7070']), 'plain'); if (r() < 0.4) { const q = r.range(8, 16); g.cyl(x, 3, z, q, q, r.range(10, 18), 10); } else g.box(x, 3, z, r.range(20, 60), r.range(8, 25), r.range(20, 40)); }
  for (let i = 0; i < 5; i++) { const x = -500 + i * 90 + r() * 40; M(g, '#9a8a80'); g.cyl(x, 3, -640, 5, 3.5, r.range(60, 90), 8); }
  M(g, '#2a2a2e'); for (let i = 0; i < 6; i++) g.ball(-300 + i * 70, 0, -580, 40, 14, 20, 8, 5);
  // hills on the horizon
  M(g, '#56644e', 'plain');
  for (let i = 0; i < 16; i++) { const a = lerp(Math.PI * 0.55, Math.PI * 1.75, i / 15), d = 1300 + r() * 300; g.ball(Math.cos(a) * d - 100, -20, Math.sin(a) * d + 100, 380, r.range(70, 170), 300, 10, 6); }
}
