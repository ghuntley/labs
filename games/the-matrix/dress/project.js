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
  if (o.maxTris && keep.length > o.maxTris / 2) {
    let nt = 0; for (const p of keep) nt += p.poly.length - 2;
    if (nt > o.maxTris) {
      const info = { cover: Math.min(1, cover / full), blocked: blocked / full, marked: marked / full, spread: hi - lo, surf, share: best / cover, offset: ref.zc };
      // Dense tessellation of a nearly flat surface: one quad over it looks the same.
      let top = -Infinity, flat = 0;
      for (const p of keep) if (p.f > 0.97 && Math.abs(p.zc - ref.zc) < 0.012) { flat += p.area; for (const q of p.poly) top = Math.max(top, q[2]); }
      if (flat > full * 0.93 && hi - lo < 0.02) return { ...quad(madd(c, n, top), fr, w, h, { flip: o.flip, lift: lift + 0.0005 }), ...info };
      // Modelled relief: drape a coarse grid over the foremost surface.
      return { ...drape(keep, c, fr, w, h, hd, ref.zc, o, lift, fade), ...info };
    }
  }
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

function drape(keep, c, fr, w, h, hd, z0, o, lift, fade) {
  const { t, b, n } = fr;
  const cells = Math.max(4, Math.round((o.maxTris || 48) / 2)), asp = clamp(w / h, 0.33, 3);
  const nx = clamp(Math.round(Math.sqrt(cells * asp)), 2, 10), ny = clamp(Math.round(cells / nx), 2, 10);
  // sample at twice the grid density
  const sx = nx * 2, sy = ny * 2, D = new Float32Array(sx * sy).fill(-Infinity);
  for (const p of keep) for (let i = 1; i + 1 < p.poly.length; i++) {
    const A = p.poly[0], B = p.poly[i], C = p.poly[i + 1];
    const gx = v => (v / w + 0.5) * sx, gy = v => (v / h + 0.5) * sy;
    const ax = gx(A[0]), ay = gy(A[1]), bx = gx(B[0]), by = gy(B[1]), cx = gx(C[0]), cy = gy(C[1]);
    const i0 = clamp(Math.floor(Math.min(ax, bx, cx)), 0, sx - 1), i1 = clamp(Math.floor(Math.max(ax, bx, cx)), 0, sx - 1);
    const j0 = clamp(Math.floor(Math.min(ay, by, cy)), 0, sy - 1), j1 = clamp(Math.floor(Math.max(ay, by, cy)), 0, sy - 1);
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-9) continue;
    const zmax = Math.max(A[2], B[2], C[2]);
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
      const px = q + 0.5, py = j + 0.5, u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / det, v = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / det;
      const k = j * sx + q;
      let z;
      if (u >= -0.02 && v >= -0.02 && u + v <= 1.02) z = A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]);
      else if (i0 === i1 && j0 === j1) z = zmax; else continue;
      if (z > D[k]) D[k] = z;
    }
  }
  const Z = new Float32Array((nx + 1) * (ny + 1)), Al = new Float32Array(Z.length);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let z = -Infinity, hit = 0, tot = 0;
    for (let v = j * 2 - 1; v <= j * 2; v++) for (let u = i * 2 - 1; u <= i * 2; u++) {
      if (u < 0 || v < 0 || u >= sx || v >= sy) continue;
      tot++; const d = D[v * sx + u]; if (d > -Infinity) { hit++; if (d > z) z = d; }
    }
    const k = j * (nx + 1) + i;
    Z[k] = hit ? z : z0;
    Al[k] = hit ? (fade ? Math.min(1, hit / tot * 1.5) * clamp((hd - Math.abs(z - z0)) / (hd * 0.35)) : 1) : 0;
  }
  const pos = [], nor = [], uv = [], alpha = [];
  const put = (i, j) => {
    const k = j * (nx + 1) + i, u = i / nx, v = j / ny, x = (u - 0.5) * w, y = (v - 0.5) * h, z = Z[k] + lift + 0.001;
    for (let a = 0; a < 3; a++) { pos.push(c[a] + t[a] * x + b[a] * y + n[a] * z); nor.push(n[a]); }
    uv.push(o.flip ? 1 - u : u, v); alpha.push(Al[k]);
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let hit = 0; for (const k of [j * 2 * sx + i * 2, j * 2 * sx + i * 2 + 1, (j * 2 + 1) * sx + i * 2, (j * 2 + 1) * sx + i * 2 + 1]) if (D[k] > -Infinity) hit++;
    if (hit < 2) continue;
    put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1);
  }
  if (!pos.length) return quad(madd(c, n, z0), fr, w, h, { flip: o.flip, lift });
  return { pos, nor, uv, alpha };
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
  const tryDir = (d, back, fwd) => soup.cast(madd(p, d, -back), d, back + fwd, mask);
  if (n) { const d = norm(n); return tryDir([-d[0], -d[1], -d[2]], reach, reach); }
  let best = null;
  for (const d of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
    const h = tryDir(d, 0.15, reach);
    if (h && (!best || Math.abs(h.d - 0.15) < Math.abs(best.d - 0.15) - 0.05)) best = h;
  }
  return best;
}
