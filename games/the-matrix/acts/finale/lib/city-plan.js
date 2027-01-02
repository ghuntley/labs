// Procedural downtown shared by the simulation (colliders) and the view (meshes).
import { rng } from '../../../core/util.js';

export const PITCH = 90, ROAD = 9, WALK = 6, N = 8;   // street spacing, half road width, sidewalk, blocks each way
export const HERO = 1;                                 // blocks within this ring are modelled in Blender
// Direction toward the sun. It runs down the western avenue so the plaza by the booth stays lit.
export const SUN = [-0.8, 0.78, -0.3];
export const SUN_ROOF = [0.5, 0.62, -0.6];

// Avenues the flight course follows keep their full width; the rest narrow into side streets.
const WIDE_X = new Set([0, 3]), WIDE_Z = new Set([0, 4]);
export const halfGap = (k, axis) => ((axis === 'x' ? WIDE_X : WIDE_Z).has(k) ? 12 : 7);

// Diagonal avenues: a point on the centre line, a direction and a half width.
const diag = (x, z, a, w) => ({ x, z, dx: Math.cos(a), dz: Math.sin(a), w });
export const DIAGONALS = [diag(-135, -225, 0.42, 10), diag(225, -40, 1.95, 9), diag(-300, 260, -0.6, 9), diag(-160, 150, 0.75, 7), diag(60, -330, -0.35, 8)];

// The modelled masses around the origin, as [x0, y0, z0, x1, y1, z1]: three podiums and the rooftop block.
export const HERO_BOXES = [[23, 0, 23, 81, 14, 81], [-81, 0, 15, -15, 14, 81], [15, 0, -81, 81, 14, -15], [-46, 0, -46, -15, 43, -15], [-81, 0, -81, -15, 14, -15]];

// ------------------------------------------------------------ polygons (counter-clockwise seen from above is not required; we normalise)
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const centre = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
const bbox = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
// Keep the part of a convex polygon where nx*x + nz*z >= k.
function clip(p, nx, nz, k) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], da = nx * a[0] + nz * a[1] - k, db = nx * b[0] + nz * b[1] - k;
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
// Inset a convex polygon by m metres (negative m grows it).
export function inset(p, m) {
  let out = p;
  if (m < 0) { const [x0, z0, x1, z1] = bbox(p), e = 1 - m * 4; out = rect(x0 - e, z0 - e, x1 + e, z1 + e); }
  for (let i = 0; i < p.length && out.length > 2; i++) {
    const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez); if (l < 1e-6) continue;
    const nx = -ez / l, nz = ex / l; out = clip(out, nx, nz, nx * a[0] + nz * a[1] + m);
  }
  return out.length > 2 ? out : null;
}
function chamfer(x0, z0, x1, z1, c) { return [[x0 + c, z0], [x1 - c, z0], [x1, z0 + c], [x1, z1 - c], [x1 - c, z1], [x0 + c, z1], [x0, z1 - c], [x0, z0 + c]]; }
function circle(cx, cz, r, n = 18) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return p; }
function turned(cx, cz, w, d, a) { const c = Math.cos(a), s = Math.sin(a); return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [cx + (x * c - z * s) / 2, cz + (x * s + z * c) / 2]); }
const inside = (p, x, z) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; } return true; };

// Remove the diagonal avenues from a footprint.
function carve(p) {
  let parts = [p];
  for (const D of DIAGONALS) {
    const nx = -D.dz, nz = D.dx, k = nx * D.x + nz * D.z, next = [];
    for (const q of parts) {
      let lo = 1e9, hi = -1e9; for (const [x, z] of q) { const s = nx * x + nz * z - k; lo = Math.min(lo, s); hi = Math.max(hi, s); }
      if (lo >= D.w || hi <= -D.w) { next.push(q); continue; }
      for (const c of [clip(q, nx, nz, k + D.w), clip(q, -nx, -nz, -(k - D.w))]) if (c.length > 2 && area(c) > 70) next.push(c);
    }
    parts = next;
  }
  return parts;
}

let cached = null;
// Blocks are indexed (i, j); block (0, 0) spans x 0..90, z 0..90.
// Each mass: { b: bounds, poly, mat, tone, roof, top, far, deco, round }.
export function cityPlan() {
  if (cached) return cached;
  const r = rng(7760), out = []; out.blocks = [];
  const ROOFS = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15];
  const mass = (poly, y0, y1, o) => {
    if (area(poly) < 0) poly = poly.slice().reverse();
    const [x0, z0, x1, z1] = bbox(poly);
    const m = { b: [x0, y0, z0, x1, y1, z1], poly, roof: r.pick(ROOFS), rt: r() < 0.12 ? r.range(1.4, 1.8) : r.range(0.6, 1.2), ...o }; out.push(m); return m;
  };
  const clutter = (m, n) => {
    const [x0, , z0, x1, h, z1] = m.b, w = x1 - x0, d = z1 - z0;
    for (let i = 0; i < n; i++) {
      const s = r.range(2, Math.max(2.5, Math.min(9, w * 0.4))), t = r.range(2, Math.max(2.5, Math.min(7, d * 0.4)));
      const cx = r.range(x0 + s / 2 + 1.5, x1 - s / 2 - 1.5), cz = r.range(z0 + t / 2 + 1.5, z1 - t / 2 - 1.5), q = rect(cx - s / 2, cz - t / 2, cx + s / 2, cz + t / 2);
      if (!q.every(([x, z]) => inside(m.poly, x, z))) continue;
      const tank = r() < 0.12;
      if (tank) mass(circle(cx, cz, 2.2, 10), h, h + 5, { mat: 'tank', tone: r.range(0.7, 1.1), top: true, deco: true, round: [cx, cz, 2.2] });
      else mass(q, h, h + r.range(1.2, i === 0 ? 5 : 3), { mat: 'plant', tone: r.range(0.55, 1.35), top: true, deco: true });
    }
  };
  const tower = (poly, y0, h, far, o = {}) => {
    const mat = o.mat || r.pick(['fac2', 'fac3', 'fac1', 'fac3', 'fac2', 'fac1']), tone = r.range(0.75, 1.15);
    const m = mass(poly, y0, h, { mat, tone, far, top: y0 > 0, round: o.round, tall: true });
    if (r() < 0.18 && !o.round) m.roof = r.pick([3, 11]);
    const [x0, , z0, x1, , z1] = m.b, k = Math.min(x1 - x0, z1 - z0);
    let top = m;
    if (r() < 0.7) {
      const q = o.round ? circle(o.round[0], o.round[1], o.round[2] * 0.75) : inset(poly, k * r.range(0.08, 0.2));
      if (q) top = mass(q, h, h + r.range(6, 26), { mat, tone, top: true, far, tall: true, round: o.round && [o.round[0], o.round[1], o.round[2] * 0.75] });
    }
    if (!far) {
      const [cx, cz] = centre(top.poly), s = k * 0.3;
      if (o.round) mass(circle(cx, cz, s * 0.6, 12), top.b[4], top.b[4] + r.range(3, 6), { mat: 'plant', tone: 0.8, top: true, deco: true, round: [cx, cz, s * 0.6] });
      else clutter(top, 2);
      if (r() < 0.2) mass(rect(cx - 0.5, cz - 0.5, cx + 0.5, cz + 0.5), top.b[4], top.b[4] + r.range(12, 25), { mat: 'plant', tone: 0.6, top: true, deco: true });
    }
    return m;
  };
  const low = (poly, y0, h, far) => {
    const m = mass(poly, y0, h, { mat: r.pick(['fac1', 'fac3', 'fac4', 'fac1', 'fac4', 'fac1', 'fac3']), tone: r.range(0.65, 1.2), far, top: y0 > 0 });
    let top = m;
    if (r() < 0.3) { const q = inset(poly, r.range(2.5, 5)); if (q && area(q) > 50) top = mass(q, h, h + r.range(3.5, 10), { mat: m.mat, tone: m.tone, top: true, far }); }
    if (!far) clutter(top, r.int(1, 4));
    return m;
  };
  // One parcel of land.
  const parcel = (x0, z0, x1, z1, H, far, y0 = 0, tallP = 0) => {
    // uneven setbacks keep street walls from lining up
    if (!y0 && r() < 0.5 && x1 - x0 > 16 && z1 - z0 > 16) { const s = r.range(1.5, 5), e = r.int(0, 3); if (e === 0) x0 += s; else if (e === 1) x1 -= s; else if (e === 2) z0 += s; else z1 -= s; }
    const w = x1 - x0, d = z1 - z0, parts = carve(rect(x0, z0, x1, z1));
    for (const p of parts) {
      const whole = parts.length === 1 && Math.abs(area(p) - w * d) < 1;
      if (whole && w > 18 && d > 18 && r() < tallP) {
        const h = y0 + H(true), s = r(), k = Math.min(w, d);
        if (s < 0.2) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rad = k * 0.46; tower(circle(cx, cz, rad), y0, h, far, { round: [cx, cz, rad] }); }
        else if (s < 0.5) tower(chamfer(x0 + 1, z0 + 1, x1 - 1, z1 - 1, k * r.range(0.15, 0.3)), y0, h, far);
        else if (s < 0.62) tower(turned((x0 + x1) / 2, (z0 + z1) / 2, k * 0.72, k * 0.62, r.range(0.3, 0.8)), y0, h, far);
        else tower(rect(x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - 0.5), y0, h, far);
      } else if (area(p) > 350 && r() < tallP * 0.6) tower(p, y0, y0 + H(true), far);
      else if (whole && w > 16 && d > 16 && r() < 0.25) low(chamfer(x0, z0, x1, z1, r.range(2, 5)), y0, y0 + H(false), far);
      else low(p, y0, y0 + H(false), far);
    }
  };
  // Recursive subdivision with the odd lane between parcels.
  const split = (x0, z0, x1, z1, lim, fn, lane = 0.35) => {
    const w = x1 - x0, d = z1 - z0;
    if (Math.max(w, d) < lim * r.range(0.8, 1.5) || Math.max(w, d) < 22) return fn(x0, z0, x1, z1);
    const long = Math.max(w, d) > 70, gap = long ? r.range(7, 11) : r() < lane ? r.range(4, 7) : 0.6, u = r.range(0.3, 0.7);
    if (w > d) { const c = x0 + w * u; split(x0, z0, c - gap / 2, z1, lim, fn, lane); split(c + gap / 2, z0, x1, z1, lim, fn, lane); }
    else { const c = z0 + d * u; split(x0, z0, x1, c - gap / 2, lim, fn, lane); split(x0, c + gap / 2, x1, z1, lim, fn, lane); }
  };

  // masses above the modelled podiums
  const P = 13.8;
  tower(chamfer(27, 27, 55, 55, 6), P, 74, false, { mat: 'fac1' });
  low(rect(58, 24, 80, 50), P, 34, false); low(rect(58, 52, 80, 80), P, 46, false); low(rect(24, 58, 55, 80), P, 26, false);
  tower(rect(-52, 40, -20, 76), P, 66, false, { mat: 'fac3' });
  low(rect(-40, 16, -16, 37), P, 22, false); low(rect(-80, 16, -55, 44), P, 30, false); low(rect(-80, 47, -55, 80), P, 48, false); low(rect(-54, 16, -42, 37), P, 18, false);
  tower(circle(58, -58, 17), P, 112, false, { mat: 'fac2', round: [58, -58, 17] });
  tower(rect(18, -44, 44, -18), P, 58, false, { mat: 'fac1' });
  low(rect(47, -38, 80, -16), P, 30, false); low(rect(16, -80, 38, -47), P, 38, false);
  low(rect(-80, -80, -50, -50), P, 36, false); low(rect(-80, -47, -50, -16), P, 24, false); low(rect(-47, -80, -16, -50), P, 30, false);

  const taken = new Set(), free = (i, j) => i < N && j < N && !taken.has(i + ',' + j) && !(i >= -HERO - 1 && i < HERO + 1 && j >= -HERO - 1 && j < HERO + 1);
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    if (i >= -HERO && i < HERO && j >= -HERO && j < HERO) continue;
    if (taken.has(i + ',' + j)) continue;
    // some blocks swallow the side street beside them, which breaks up the grid
    let i1 = i + 1, j1 = j + 1; const join = r();
    if (free(i, j)) {
      if (join < 0.3 && !WIDE_X.has(i1) && free(i1, j)) { taken.add(i1 + ',' + j); i1++; }
      else if (join < 0.6 && !WIDE_Z.has(j1) && free(i, j1)) { taken.add(i + ',' + j1); j1++; }
    }
    const x0 = i * PITCH + halfGap(i, 'x'), x1 = i1 * PITCH - halfGap(i1, 'x'), z0 = j * PITCH + halfGap(j, 'z'), z1 = j1 * PITCH - halfGap(j1, 'z');
    out.blocks.push([x0, z0, x1, z1]);
    const d = Math.hypot(i + 0.5, j + 0.5), core = Math.max(0, 1 - d / 7.5), far = d > 5.2;
    const clear = i >= -4 && i <= 3 && j >= -4 && j <= 1;   // the rooftop leg of the course stays over mid-rise
    const kind = r();
    const H = tall => (tall ? r.range(65, 110 + core * 100) : r.range(14, 36 + core * 26));
    const tallP = clear ? 0 : 0.1 + core * 0.35;
    if (kind < 0.08 + core * 0.22 && !clear) {
      // one broad tower on a podium
      const parts = carve(rect(x0, z0, x1, z1));
      if (parts.length === 1 && area(parts[0]) > (x1 - x0) * (z1 - z0) - 1) {
        const ph = r.range(12, 22); mass(parts[0], 0, ph, { mat: r.pick(['fac1', 'fac3']), tone: r.range(0.7, 1.05), far });
        const m = r.range(8, 14), cx = (x0 + x1) / 2 + r.range(-4, 4), cz = (z0 + z1) / 2 + r.range(-4, 4), h = r.range(90, 130 + core * 90), s = r();
        if (s < 0.2) tower(circle(cx, cz, 20), ph, h, far, { round: [cx, cz, 20] });
        else if (s < 0.55) tower(chamfer(x0 + m, z0 + m, x1 - m, z1 - m, r.range(6, 12)), ph, h, far);
        else tower(rect(x0 + m, z0 + m + r.range(0, 8), x1 - m, z1 - m - r.range(0, 8)), ph, h, far);
        continue;
      }
    }
    split(x0, z0, x1, z1, far ? 52 : 34, (a, b, c, e) => parcel(a, b, c, e, H, far, 0, tallP));
  }
  return (cached = out);
}

// Collision shapes for one mass.
export function collidersOf(m) {
  const [x0, y0, z0, x1, y1, z1] = m.b, mat = 'concrete';
  if (m.round) return [{ cyl: [m.round[0], y0, m.round[1], m.round[2], y1 - y0], mat }];
  const A = area(m.poly);
  if (A > (x1 - x0) * (z1 - z0) * 0.9) return [{ min: [x0, y0, z0], max: [x1, y1, z1], mat }];
  // slice irregular footprints into strips that stay inside them
  const out = [], n = 4, alongX = x1 - x0 > z1 - z0;
  for (let k = 0; k < n; k++) {
    const a = (alongX ? x0 : z0) + ((alongX ? x1 - x0 : z1 - z0) * k) / n, b = a + (alongX ? x1 - x0 : z1 - z0) / n;
    let q = alongX ? clip(clip(m.poly, 1, 0, a), -1, 0, -b) : clip(clip(m.poly, 0, 1, a), 0, -1, -b);
    if (q.length < 3 || area(q) < 10) continue;
    let [u0, v0, u1, v1] = bbox(q); const f = Math.min(1, area(q) / ((u1 - u0) * (v1 - v0))), [cx, cz] = centre(q);
    if (alongX) { const c = (v0 + v1) / 2 * 0.5 + cz * 0.5, h = (v1 - v0) * f / 2; v0 = c - h; v1 = c + h; } else { const c = (u0 + u1) / 2 * 0.5 + cx * 0.5, h = (u1 - u0) * f / 2; u0 = c - h; u1 = c + h; }
    out.push({ min: [u0, y0, v0], max: [u1, y1, v1], mat });
  }
  return out;
}

// Highest roof within r of a point.
export function roofAt(boxes, x, z, r = 0) {
  let h = 0; for (const b of boxes) if (x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r && b[4] > h) h = b[4]; return h;
}
// Highest roof along a segment.
export function roofAlong(boxes, a, b, r = 10) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 6)); let h = 0;
  for (let i = 0; i <= n; i++) h = Math.max(h, roofAt(boxes, a[0] + (b[0] - a[0]) * i / n, a[2] + (b[2] - a[2]) * i / n, r));
  return h;
}
// A flight course: down the avenues between the towers, then out over the rooftops.
// Waypoints are [street i, street j, height]; a height of 0 means "clear of whatever is below".
export function course(plan) {
  const boxes = [...HERO_BOXES, ...plan.filter(p => !p.deco).map(p => p.b)];
  const way = [[0, 1, 40], [0, 2.5, 32], [0, 4, 45], [1.5, 4, 55], [3, 4, 70], [3, 2.5, 60], [3, 1, 80], [3, -1, 100], [2, -2.5, 0], [0, -3, 0], [-2, -2, 0], [-2.5, 0, 0], [-1.5, 1.5, 0]];
  const out = []; let prev = [0, 60, 0];
  for (const [i, j, h] of way) {
    const p = [i * PITCH, h, j * PITCH];
    if (!h) p[1] = Math.max(prev[1] + 4, roofAlong(boxes, prev, p, 25) + 22);
    out.push(p.map(Math.round)); prev = p;
  }
  return out;
}

// Bake the city's sunlight into a grid. For every cell: the height below which the sun is hidden
// by something upwind (shade), and two blurred copies of the roofline for sky occlusion.
// Returns { n, ext, data: Uint8Array RGBA }. R = shade / 320 m, G = wide mean / 160 m, B = near mean / 160 m.
export function bakeShade(plan, sun, n = 768, ext = 760) {
  const H = new Float32Array(n * n), cell = (2 * ext) / n;
  const fill = (poly, h) => {
    const [x0, z0, x1, z1] = bbox(poly);
    const i0 = Math.max(0, Math.floor((x0 + ext) / cell)), i1 = Math.min(n - 1, Math.floor((x1 + ext) / cell)), j0 = Math.max(0, Math.floor((z0 + ext) / cell)), j1 = Math.min(n - 1, Math.floor((z1 + ext) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i; if (H[k] >= h) continue;
      if (inside(poly, (i + 0.5) * cell - ext, (j + 0.5) * cell - ext)) H[k] = h;
    }
  };
  for (const b of HERO_BOXES) fill(rect(b[0], b[2], b[3], b[5]), b[4]);
  for (const m of plan) fill(m.poly, m.b[4]);

  const S = new Float32Array(n * n), hl = Math.hypot(sun[0], sun[2]), ux = sun[0] / hl, uz = sun[2] / hl, slope = sun[1] / hl;
  const major = Math.abs(ux) >= Math.abs(uz), um = major ? ux : uz, un = major ? uz : ux;
  const dir = um > 0 ? -1 : 1, off = un / Math.abs(um), drop = (slope * cell) / Math.abs(um);
  const at = (a, b) => (major ? b * n + a : a * n + b);
  for (let s = 1; s < n; s++) {
    const a = dir > 0 ? s : n - 1 - s, pa = a - dir;
    for (let b = 0; b < n; b++) {
      const fb = b + off, b0 = Math.floor(fb), t = fb - b0;
      if (b0 < 0 || b0 + 1 >= n) continue;
      const k0 = at(pa, b0), k1 = at(pa, b0 + 1);
      const v0 = Math.max(H[k0], S[k0]), v1 = Math.max(H[k1], S[k1]);
      S[at(a, b)] = Math.max(0, v0 + (v1 - v0) * t - drop);
    }
  }
  const blur = rad => {
    const A = Float32Array.from(H), B = new Float32Array(n * n), w = 2 * rad + 1;
    for (let pass = 0; pass < 2; pass++) for (const [src, dst, sa, sb] of [[A, B, n, 1], [B, A, 1, n]]) for (let l = 0; l < n; l++) {
      let acc = 0; const o = l * sa;
      for (let k = -rad; k <= rad; k++) acc += src[o + Math.min(n - 1, Math.max(0, k)) * sb];
      for (let k = 0; k < n; k++) { dst[o + k * sb] = acc / w; acc += src[o + Math.min(n - 1, k + rad + 1) * sb] - src[o + Math.max(0, k - rad) * sb]; }
    }
    return A;
  };
  const wide = blur(Math.max(1, Math.round(22 / cell))), near = blur(Math.max(1, Math.round(5 / cell)));
  const data = new Uint8Array(n * n * 4), q = v => (v > 255 ? 255 : v < 0 ? 0 : v);
  for (let k = 0; k < n * n; k++) { data[k * 4] = q((S[k] / 320) * 255); data[k * 4 + 1] = q((wide[k] / 160) * 255); data[k * 4 + 2] = q((near[k] / 160) * 255); data[k * 4 + 3] = 255; }
  return { n, ext, data, H, S };
}
