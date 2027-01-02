// Cuts decal geometry out of the real triangles inside a projection box. Pure.
import { F } from './soup.js';
import { cross, dot, norm, madd, sub, clamp } from './util.js';
import { TUNE } from './tuning.js';

// Frame of a decal: t to the right, b up the image, n out of the surface.
// On walls the image stands upright. On floors `up` (or yaw) says where the top of the image points.
export function frame(n, o = {}) {
  n = norm(n);
  let up = o.up;
  if (!up) {
    if (Math.abs(n[1]) > 0.7) { const y = o.yaw || 0; up = [Math.sin(y), 0, Math.cos(y)]; }
    else up = [0, 1, 0];
  }
  let b = sub(up, [n[0] * dot(up, n), n[1] * dot(up, n), n[2] * dot(up, n)]);
  if (dot(b, b) < 1e-6) b = Math.abs(n[1]) > 0.7 ? [0, 0, -1] : [0, 1, 0];
  b = norm(b);
  let t = norm(cross(b, n));
  b = cross(n, t);
  if (o.rot) {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), T = t, B = b;
    t = [T[0] * c + B[0] * s, T[1] * c + B[1] * s, T[2] * c + B[2] * s];
    b = [B[0] * c - T[0] * s, B[1] * c - T[1] * s, B[2] * c - T[2] * s];
  }
  return { t, b, n };
}

function clip(poly, ax, lim, sign) {
  const out = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], da = (a[ax] - lim) * sign, db = (b[ax] - lim) * sign;
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
  }
  return out;
}

// Project onto the soup. Returns {pos, nor, uv, alpha, cover, surf, spread, blocked} or null.
// o: {depth, facing, flip, lift, accept(surf), mask}
export function project(soup, c, fr, w, h, o = {}) {
  const { t, b, n } = fr, hw = w / 2, hh = h / 2, hd = o.depth ?? TUNE.decalDepthM;
  const facing = o.facing ?? TUNE.decalMinFacing, lift = o.lift ?? TUNE.decalLiftM;
  const ex = Math.abs(t[0]) * hw + Math.abs(b[0]) * hh + Math.abs(n[0]) * hd, ey = Math.abs(t[1]) * hw + Math.abs(b[1]) * hh + Math.abs(n[1]) * hd, ez = Math.abs(t[2]) * hw + Math.abs(b[2]) * hh + Math.abs(n[2]) * hd;
  const P = soup.P, N = soup.N;
  const pieces = []; let blocked = 0, marked = 0;
  soup.each(c[0] - ex, c[1] - ey, c[2] - ez, c[0] + ex, c[1] + ey, c[2] + ez, tri => {
    const fl = soup.flags[tri];
    let nx = N[tri * 3], ny = N[tri * 3 + 1], nz = N[tri * 3 + 2], f = nx * n[0] + ny * n[1] + nz * n[2], rev = false;
    if (f < 0 && (fl & (F.DOUBLE | F.MARK) || o.twoSided)) { f = -f; nx = -nx; ny = -ny; nz = -nz; rev = true; }
    if (f < facing) return;
    let poly = [];
    for (let q = 0; q < 9; q += 3) {
      const x = P[tri * 9 + q] - c[0], y = P[tri * 9 + q + 1] - c[1], z = P[tri * 9 + q + 2] - c[2];
      poly.push([x * t[0] + y * t[1] + z * t[2], x * b[0] + y * b[1] + z * b[2], x * n[0] + y * n[1] + z * n[2]]);
    }
    if ((poly[0][0] > hw && poly[1][0] > hw && poly[2][0] > hw) || (poly[0][0] < -hw && poly[1][0] < -hw && poly[2][0] < -hw)) return;
    if ((poly[0][1] > hh && poly[1][1] > hh && poly[2][1] > hh) || (poly[0][1] < -hh && poly[1][1] < -hh && poly[2][1] < -hh)) return;
    if ((poly[0][2] > hd && poly[1][2] > hd && poly[2][2] > hd) || (poly[0][2] < -hd && poly[1][2] < -hd && poly[2][2] < -hd)) return;
    poly = clip(poly, 0, -hw, 1); if (poly.length < 3) return;
    poly = clip(poly, 0, hw, -1); if (poly.length < 3) return;
    poly = clip(poly, 1, -hh, 1); if (poly.length < 3) return;
    poly = clip(poly, 1, hh, -1); if (poly.length < 3) return;
    poly = clip(poly, 2, -hd, 1); if (poly.length < 3) return;
    poly = clip(poly, 2, hd, -1); if (poly.length < 3) return;
    let area = 0, zc = 0;
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; zc += p[2]; }
    area = Math.abs(area) / 2; zc /= poly.length;
    if (area < 1e-7) return;
    if (fl & F.MARK) { marked += area; return; }
    const s = soup.surf(tri);
    if (!(fl & F.DECAL) || (o.accept && !o.accept(s))) { if (zc > -0.01) blocked += area; return; }
    if (rev) poly.reverse();
    pieces.push({ poly, area, zc, f, n: [nx, ny, nz], s, tri });
  });
  const full = w * h;
  if (!pieces.length) return o.report ? { cover: 0, blocked: blocked / full, marked: marked / full } : null;
  // Layered geometry: keep the sheet nearest the requested plane and whatever lies just in front.
  let ref = pieces[0];
  for (const p of pieces) if (Math.abs(p.zc) - p.area * 0.02 < Math.abs(ref.zc) - ref.area * 0.02) ref = p;
  const keep = [], byS = new Map(); let cover = 0, lo = Infinity, hi = -Infinity;
  for (const p of pieces) {
    if (p.zc < ref.zc - (o.behind ?? 0.04) && p.f > 0.95 && ref.f > 0.95) continue;
    keep.push(p); cover += p.area; byS.set(p.s, (byS.get(p.s) || 0) + p.area);
    lo = Math.min(lo, p.zc); hi = Math.max(hi, p.zc);
  }
  let surf = ref.s, best = 0; for (const [s, a] of byS) if (a > best) { best = a; surf = s; }
  const pos = [], nor = [], uv = [], alpha = [];
  const fade = o.soft !== false;
  for (const p of keep) {
    const fa = fade ? clamp((p.f - facing) / 0.25) : 1;
    for (let i = 1; i + 1 < p.poly.length; i++) for (const q of [p.poly[0], p.poly[i], p.poly[i + 1]]) {
      for (let k = 0; k < 3; k++) { pos.push(c[k] + t[k] * q[0] + b[k] * q[1] + n[k] * q[2] + p.n[k] * lift); nor.push(p.n[k]); }
      const u = q[0] / w + 0.5; uv.push(o.flip ? 1 - u : u, q[1] / h + 0.5);
      alpha.push(fade ? fa * clamp((hd - Math.abs(q[2] - ref.zc)) / (hd * 0.35)) : 1);
    }
  }
  return { pos, nor, uv, alpha, cover: Math.min(1, cover / full), blocked: blocked / full, marked: marked / full, spread: hi - lo, surf, share: best / cover, offset: ref.zc };
}

// A plain quad, for marks with nothing to conform to.
export function quad(c, fr, w, h, o = {}) {
  const { t, b, n } = fr, lift = o.lift ?? TUNE.decalLiftM, pos = [], nor = [], uv = [];
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
    const p = madd(madd(madd(c, t, x * w / 2), b, y * h / 2), n, lift);
    pos.push(...p); nor.push(...n); uv.push(o.flip ? 0.5 - x / 2 : 0.5 + x / 2, 0.5 + y / 2);
  }
  return { pos, nor, uv, alpha: null, cover: 1, blocked: 0, marked: 0, spread: 0, surf: null, share: 1, offset: 0 };
}

// Find the surface near a point. With a normal, look along it; without, try the likely directions.
export function snap(soup, p, n, reach = 0.6, mask = F.SOLID | F.DECAL) {
  const tryDir = (d, back, fwd) => soup.cast(madd(p, d, back), d, back + fwd, mask);
  if (n) { const d = norm(n); return tryDir([-d[0], -d[1], -d[2]], reach, reach); }
  let best = null;
  for (const d of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
    const h = tryDir(d, 0.15, reach);
    if (h && (!best || Math.abs(h.d - 0.15) < Math.abs(best.d - 0.15) - 0.05)) best = h;
  }
  return best;
}
