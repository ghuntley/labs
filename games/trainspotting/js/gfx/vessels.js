// Finds the glasses, pints and bottles modelled into a set or a prop, so that they can be drawn as real glassware.
// Pure geometry: takes decoded groups and returns what each vessel is and which triangles made it up.

const BODY = new Set(['gloss', 'shine', 'clear']), TOP = new Set(['matte']);
const pale = (r, g, b) => { const hi = Math.max(r, g, b), lo = Math.min(r, g, b); return hi > 0.2 && lo / hi > 0.42 && r >= b * 0.95; };

// Connected pieces of one group, small enough to be part of a vessel.
function pieces(g, gi, out) {
  const P = g.pos, I = g.idx, C = g.col, n = P.length / 3;
  const up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i;
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[b] = a; };
  const split = g.m === 'shine' || g.m === 'gloss';
  const cls = new Uint8Array(n);
  if (split) for (let i = 0; i < n; i++) cls[i] = pale(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]) ? 1 : 0;
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const a = Math.round(P[i * 3] * 1500), b = Math.round(P[i * 3 + 1] * 1500), c = Math.round(P[i * 3 + 2] * 1500);
    const key = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ cls[i], j = seen.get(key);
    if (j === undefined) seen.set(key, i);
    else if (cls[j] === cls[i] && Math.abs(P[j * 3] - P[i * 3]) < 0.001 && Math.abs(P[j * 3 + 1] - P[i * 3 + 1]) < 0.001 && Math.abs(P[j * 3 + 2] - P[i * 3 + 2]) < 0.001) join(j, i);
  }
  for (let t = 0; t < I.length; t += 3) { join(I[t], I[t + 1]); join(I[t], I[t + 2]); }
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i); let b = box.get(r);
    if (!b) box.set(r, b = { x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9, v: [], t: [] });
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z;
    if (b.v.length < 1500) b.v.push(i);
  }
  const keep = new Map();
  for (const [r, b] of box) {
    const w = b.x1 - b.x0, l = b.z1 - b.z0, h = b.y1 - b.y0;
    if (b.v.length < 12 || b.v.length >= 1500 || w > 0.16 || l > 0.16 || w < 0.015 || h > 0.42 || Math.abs(w - l) > 0.2 * Math.max(w, l)) continue;
    const p = round(g, b); if (!p) continue;
    p.g = gi; p.m = g.m; keep.set(r, p); out.push(p);
  }
  if (keep.size) for (let t = 0; t < I.length; t += 3) { const p = keep.get(find(I[t])); if (p) p.t.push(t); }
}

// Whether a piece is turned about an upright axis, and its outline if so.
function round(g, b) {
  const P = g.pos, C = g.col, B = g.bake, N = g.nor;
  const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, R = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2;
  const rings = new Map(); let inward = 0, outward = 0, cr = 0, cg = 0, cb = 0, ao = 0, e0 = 0, e1 = 0, n = 0;
  let lo = null, hi = null, loY = 1e9, hiY = -1e9;
  for (const i of b.v) {
    const dx = P[i * 3] - x, y = P[i * 3 + 1], dz = P[i * 3 + 2] - z, r = Math.hypot(dx, dz), k = Math.round((y - b.y0) * 1000);
    let q = rings.get(k); if (!q) rings.set(k, q = { y, r: 0, rs: [], a: 0 });
    if (r > q.r) q.r = r;
    if (r > 0.004) { q.rs.push(r); q.a |= 1 << (Math.floor((Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2) * 12) % 12); }
    const d = N[i * 3] * dx + N[i * 3 + 2] * dz;
    if (Math.abs(N[i * 3 + 1]) < 0.7 && r > 0.004) {
      const s = d / r; if (s < -0.5) inward++; else if (s > 0.5) outward++;
      cr += C[i * 3]; cg += C[i * 3 + 1]; cb += C[i * 3 + 2]; ao += B[i * 4]; e0 += B[i * 4 + 1]; e1 += B[i * 4 + 2]; n++;
      if (y < loY) { loY = y; lo = i; } if (y > hiY) { hiY = y; hi = i; }
    }
  }
  const prof = [...rings.values()].sort((a, c) => a.y - c.y);
  let widest = prof[0]; for (const q of prof) if (q.r > widest.r) widest = q;
  // every point of the widest ring lies on one circle, all the way round
  let on = 0; for (const r of widest.rs) if (r > widest.r * 0.9) on++;
  let sectors = 0; for (let s = 0; s < 12; s++) if (widest.a & (1 << s)) sectors++;
  if (sectors < 6 || on < widest.rs.length * 0.6) return null;
  // how far the flats of a coarse outline cut inside its circle
  const angs = new Set(); for (const i of b.v) { const dx = P[i * 3] - x, dz = P[i * 3 + 2] - z; if (Math.abs(P[i * 3 + 1] - widest.y) < 0.001 && Math.hypot(dx, dz) > widest.r * 0.9) angs.add(Math.round(Math.atan2(dz, dx) * 20)); }
  if (!n) { for (const i of b.v) { cr += C[i * 3]; cg += C[i * 3 + 1]; cb += C[i * 3 + 2]; ao += B[i * 4]; e0 += B[i * 4 + 1]; e1 += B[i * 4 + 2]; n++; } lo = hi = b.v[0]; }
  const c3 = i => [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]];
  return { sides: Math.max(6, angs.size), x, z, y0: b.y0, y1: b.y1, h: b.y1 - b.y0, r: R, prof: prof.map(q => [q.r, q.y]), hollow: inward > 4 && outward > 4,
    c: [cr / n, cg / n, cb / n], c0: c3(lo), c1: c3(hi), bake: [ao / n, e0 / n, e1 / n], t: [] };
}

const lum = c => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
const sat = c => { const hi = Math.max(...c), lo = Math.min(...c); return hi > 1e-4 ? 1 - lo / hi : 0; };
const warm = c => c[0] >= c[1] * 0.95 && c[1] >= c[2] * 0.9;
const rAt = (p, y) => { const Q = p.prof; if (y <= Q[0][1]) return Q[0][0]; for (let i = 1; i < Q.length; i++) if (y <= Q[i][1]) { const a = Q[i - 1], b = Q[i]; return a[0] + (b[0] - a[0]) * (y - a[1]) / Math.max(1e-6, b[1] - a[1]); } return Q[Q.length - 1][0]; };
const near = (a, b, e = 0.006) => Math.abs(a - b) < e;

// groups: [{ m, pos, nor, col, bake, idx }]. Returns [{ kind, x, y, z, h, r, prof, fill, foam, c, foamC, base, bake, parts }].
export function findVessels(groups) {
  const all = [];
  groups.forEach((g, i) => { if (BODY.has(g.m) || TOP.has(g.m)) pieces(g, i, all); });
  if (!all.some(p => p.m !== 'matte')) return [];
  // gather pieces standing on one axis
  const cell = new Map(), key = (i, j) => i * 100003 + j;
  for (const p of all) { const k = key(Math.floor(p.x * 10), Math.floor(p.z * 10)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); }
  const around = (p, reach = 0.4) => {
    const o = [], i = Math.floor(p.x * 10), j = Math.floor(p.z * 10);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cell.get(key(i + a, j + b)) || [])
      if (q !== p && !q.used && Math.hypot(q.x - p.x, q.z - p.z) < 0.008 && q.y1 > p.y0 - reach && q.y0 < p.y1 + reach) o.push(q);
    return o;
  };
  const out = [];
  const take = (v, parts) => { for (const p of parts) p.used = true; v.parts = parts; out.push(v); return v; };
  const isFoam = p => p.m !== 'clear' && p.h < 0.03 && p.r > 0.025 && p.r < 0.05 && lum(p.c) > 0.12 && sat(p.c) < 0.65;
  const drink = p => (p.m === 'gloss' || p.m === 'shine') && !p.hollow && p.r > 0.022 && p.r < 0.075;

  // pints: a drink with a head of foam on it
  for (const f of all) {
    if (f.used || !isFoam(f)) continue;
    const A = around(f, 0.2);
    const d = A.filter(q => drink(q) && near(q.y1, f.y0, 0.008) && Math.abs(rAt(q, q.y1 - 0.002) - f.r) < 0.008 && q.h > 0.001 && (warm(q.c) || q.m === 'shine') && lum(f.c) > lum(q.c) * 0.8).sort((a, b) => b.h - a.h)[0];
    if (!d) continue;
    const shell = A.find(q => q.m === 'clear' && q.y0 < f.y1 && q.y1 > f.y0 && q.r < 0.06);
    if (sat(d.c) < 0.5 && lum(d.c) > 0.05) { // the head of a drained glass sits on its foot
      if (shell) take({ kind: 'glass', x: d.x, y: Math.min(d.y0, shell.y0), z: d.z, h: shell.y1 - Math.min(d.y0, shell.y0), r: shell.r, fill: 0, foam: 0, c: null, beer: true, bake: d.bake, prof: outline([shell], Math.min(d.y0, shell.y0)) }, [f, d, shell, ...A.filter(q => q !== d && q !== shell && q.m !== 'matte' && q.h < 0.01 && q.y0 > shell.y0 && q.y1 < shell.y1 + 0.01)]);
      continue;
    }
    const foot = A.find(q => q !== d && q.m !== 'clear' && q.m !== 'matte' && q.h < 0.02 && near(q.y1, d.y0, 0.006) && q.r < 0.05);
    const parts = [f, d, shell, foot].filter(Boolean);
    const y0 = Math.min(...parts.map(p => p.y0)); let y1 = Math.max(...parts.map(p => p.y1));
    for (const q of A) if (!parts.includes(q) && q.m !== 'matte' && q.h < 0.006 && near(q.y0, y1, 0.006)) { parts.push(q); y1 = Math.max(y1, q.y1); }
    const fill = d.y1 - y0, foam = f.h;
    // a part-drunk pint with nothing above it still stands in a whole glass
    if (!shell && y1 - y0 < 0.142 && d.r < 0.047) y1 = y0 + 0.15;
    const R = Math.max(...parts.map(p => p.r), shell ? 0 : 0.042);
    take({ kind: 'glass', x: d.x, y: y0, z: d.z, h: y1 - y0, r: R, fill, foam, c: d.c, c1: d.c1, foamC: f.c, beer: true, bake: d.bake, prof: outline(parts, y0) }, parts);
  }
  // other clear glasses, with or without a drink in them
  for (const s of all) {
    if (s.used || s.m !== 'clear' || s.h < 0.05 || s.r < 0.02 || s.r > 0.075) continue;
    if (rAt(s, s.y0 + s.h * 0.08) < s.r * 0.45 || rAt(s, s.y1 - s.h * 0.08) < s.r * 0.4) continue; // a bulb or a drop
    const A = around(s, 0.15).filter(q => q.y1 > s.y0 - 0.02 && q.y0 < s.y1 + 0.01 && q.r < s.r * 1.25);
    if (A.some(q => q.m === 'matte' || (q.h > 0.03 && (q.y1 > s.y1 + 0.01 || (q.y0 < s.y0 - 0.02 && !near(q.y1, s.y0, 0.01)))))) continue; // part of something else
    const d = A.filter(q => drink(q) && q.h > 0.0015 && (sat(q.c) > 0.5 || q.h > 0.02)).sort((a, b) => b.h - a.h)[0];
    const parts = [s, ...A.filter(q => q === d || q.m === 'clear' || q.h < 0.02)];
    const y0 = Math.min(...parts.map(p => p.y0)), y1 = Math.max(...parts.map(p => p.y1));
    const prof = outline(parts, y0);
    take({ kind: 'glass', x: s.x, y: y0, z: s.z, h: y1 - y0, r: s.r, fill: d ? d.y1 - y0 : 0, foam: 0, c: d ? d.c : null, c1: d?.c1, beer: !!d && warm(d.c) && sat(d.c) > 0.7 && y1 - y0 > 0.13, bake: (d || parts[1] || s).bake, prof }, parts);
  }
  for (const p of all) {
    if (p.used || !BODY.has(p.m) || p.m === 'clear') continue;
    // an empty glass modelled solid
    if (p.hollow && p.h > 0.13 && p.h < 0.17 && p.r > 0.038 && p.r < 0.046 && sat(p.c) < 0.5 && rAt(p, p.y1 - 0.003) > rAt(p, p.y0 + 0.005) * 1.2) {
      take({ kind: 'glass', x: p.x, y: p.y0, z: p.z, h: p.h, r: p.r, fill: 0, foam: 0, c: null, beer: true, bake: p.bake, prof: outline([p], p.y0) }, [p]); continue;
    }
    // bottles: a body narrowing to a neck, either way up
    if (p.hollow || p.h < 0.17 || p.h > 0.4 || p.r < 0.024 || p.r > 0.06 || p.h < p.r * 4.5) continue;
    const a = rAt(p, p.y0 + 0.02), b = rAt(p, p.y1 - 0.02), mid = rAt(p, p.y0 + p.h * 0.4), mid2 = rAt(p, p.y0 + p.h * 0.6);
    const down = a < p.r * 0.6 && b > p.r * 0.8 && mid2 > p.r * 0.85;
    if (!down && !(b < p.r * 0.6 && a > p.r * 0.8 && mid > p.r * 0.85)) continue;
    // bright sauces and milk are not seen through
    const [cr, cg, cb] = p.c, hi = Math.max(cr, cg, cb);
    if (p.r > 0.052 || (hi > 0.6 && sat(p.c) < 0.2) || (cr > 0.45 && (cg < cr * 0.12 || cg > cr * 0.6 || cb > cr * 0.3)) || (cb > cr && hi > 0.5)) continue;
    take({ kind: 'bottle', x: p.x, y: p.y0, z: p.z, h: p.h, r: p.r, fill: p.h * 0.75, foam: 0, c: p.c, c1: p.c1, down, sides: p.sides, bake: p.bake, prof: outline([p], p.y0) }, [p]);
  }
  return out;
}

// The outer outline of a stack of pieces, as [radius, height above y0].
function outline(parts, y0) {
  const pts = [];
  for (const p of parts) for (const [r, y] of p.prof) if (r > 0.002) pts.push([r, y - y0]);
  pts.sort((a, b) => a[1] - b[1] || b[0] - a[0]);
  const o = [];
  for (const q of pts) { const l = o[o.length - 1]; if (l && q[1] - l[1] < 0.003) l[0] = Math.max(l[0], q[0]); else o.push([q[0], q[1]]); }
  // drop points lying inside the hull of their neighbours
  for (let i = o.length - 2; i > 0; i--) { const a = o[i - 1], b = o[i], c = o[i + 1], t = (b[1] - a[1]) / (c[1] - a[1]); if (b[0] < a[0] + (c[0] - a[0]) * t - 0.0012 && c[1] - a[1] < 0.08) o.splice(i, 1); }
  return o;
}

const NONIC = [[0.70, 0], [0.735, 0.012], [0.75, 0.04], [0.765, 0.08], [0.83, 0.37], [0.9, 0.66], [0.95, 0.72], [0.99, 0.765], [1, 0.8], [0.985, 0.835], [0.962, 0.88], [0.958, 0.93], [0.962, 0.985], [0.95, 1]];

// Rounds the corners of an outline.
function soften(P, n = 2) {
  let o = P;
  for (let k = 0; k < n; k++) {
    const q = [o[0]];
    for (let i = 0; i < o.length - 1; i++) { const a = o[i], b = o[i + 1]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    q.push(o[o.length - 1]); o = q;
  }
  return o;
}
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

// What a drink lets through across the width of its glass, and how cloudy it is.
export function drinkOf(v) {
  const c = v.c1 && v.c ? v.c.map((x, i) => x * 0.5 + v.c1[i] * 0.5) : v.c;
  if (!c) return { t: [1, 1, 1], kind: v.beer ? 1 : 0 };
  const hi = Math.max(...c, 1e-4), s = sat(c), n = c.map(x => x / hi);
  if (v.kind === 'bottle') {
    if (s < 0.45) return { t: n.map(x => 0.7 + 0.25 * x), kind: 2 }; // clear spirits
    const k = Math.min(0.6, 0.2 + hi * 1.0);
    return { t: n.map(x => Math.max(0.008, (0.1 + 0.9 * Math.pow(x, 1.2)) * k)), kind: 2 };
  }
  if (s < 0.5 && hi > 0.08) return { t: [0.96, 0.98, 0.98], kind: 0 }; // water
  if (!warm(c) || (s < 0.75 && hi > 0.4 && !v.beer)) return { t: c, kind: 3 };
  if (hi < 0.08) return { t: [0.035, 0.006, 0.002], kind: v.beer ? 1 : 0 }; // stout
  // the modelled colour is how the drink looks lit; what passes through is richer and brighter
  const k = 0.62 + 0.3 * Math.min(1, hi * 1.5);
  return { t: [k, k * Math.min(0.55, Math.pow(n[1], 1.05)), k * Math.pow(Math.max(n[2], 0.01), 1.3)], kind: v.beer ? 1 : 0 };
}

// Builds smooth shells for a list of vessels. `seg` is the number of sides.
export function buildVessels(list, seg = 24, fine = true) {
  const pos = [], nor = [], col = [], bake = [], ves = [], lvl = [], knd = [], idx = [];
  for (const v of list) {
    const { t, kind } = drinkOf(v), seed = hash(v.x + v.y, v.z), bottle = v.kind === 'bottle';
    let P, base, fill, top, H = v.h, lace = 0;
    if (bottle) {
      P = v.prof.map(([r, y]) => [r, v.down ? H - y : y]); if (v.down) P.reverse();
      P[0] = [P[0][0], 0]; P[P.length - 1] = [P[P.length - 1][0], H];
      const inset = Math.cos(Math.PI / Math.min(v.sides || 8, 24)) * 0.99; P = P.map(([r, y]) => [r * inset, y]);
      if (fine) P = soften(P, v.near ? 2 : 1);
      // filled to the shoulder
      let sh = H * 0.6; for (const [r, y] of P) if (r > v.r * 0.7) sh = y;
      base = 0.006; fill = v.down ? H : Math.min(H * 0.85, sh + 0.01); top = fill;
    } else if (v.beer && H > 0.13 && H < 0.17 && v.r > 0.038 && v.r < 0.048) {
      const Q = fine ? NONIC : NONIC.filter((_, i) => [0, 2, 5, 8, 10, 13].includes(i));
      P = Q.map(([r, y]) => [r * v.r, y * H]); base = 0.011;
      fill = v.fill > 0.02 ? Math.max(v.fill, base + 0.008) : 0;
      const foam = fill ? (fill > H * 0.75 ? 0.02 : Math.min(0.012, Math.max(0.006, v.foam))) : 0;
      if (fill + foam > H - 0.004) fill = H - 0.004 - foam;
      top = fill + foam; lace = fill > H * 0.75 ? 0.1 : 0.4 + seed * 0.4;
    } else {
      P = v.prof.map(q => q.slice()); P[0][1] = 0; P[P.length - 1][1] = H;
      const flip = P[0][0] > P[P.length - 1][0] * 1.15 && !v.fill;
      if (fine && P.length > 3) P = soften(P, 1);
      base = flip ? -0.01 : Math.min(0.012, H * 0.1);
      fill = v.fill > 0.015 ? Math.min(H - 0.004, Math.max(v.fill, base + 0.006)) : 0;
      top = fill ? Math.min(H, fill + v.foam) : 0;
      if (v.beer && fill < H * 0.7) lace = 0.5;
    }
    const R = Math.max(...P.map(q => q[0]));
    const sg = bottle && !v.near ? Math.max(10, seg >> 1) : seg;
    const put = (r, y, nr, ny, a, rr = r) => {
      const ca = Math.cos(a), sa = Math.sin(a), f = v.down ? -1 : 1;
      pos.push(v.x + r * ca, v.y + (v.down ? H - y : y), v.z + r * sa * f); nor.push(nr * ca, ny * f, nr * sa * f);
      col.push(t[0], t[1], t[2]); bake.push(Math.max(v.bake[0], 0.6), v.bake[1], v.bake[2], 0);
      ves.push(r * ca, y, r * sa, rr); lvl.push(base, fill, top, H); knd.push(kind + (v.down ? 4 : 0), seed, lace, R);
    };
    const ring = (rows) => {
      const o = pos.length / 3;
      for (const [r, y, nr, ny, rr] of rows) for (let i = 0; i <= sg; i++) put(r, y, nr, ny, i / sg * Math.PI * 2, rr);
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sg; i++) { const a = o + j * (sg + 1) + i, b = a + 1, c = a + sg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    };
    const rows = P.map(([r, y], i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
      return [r, y, dy / l, -dr / l];
    });
    ring(rows);
    const e = P[P.length - 1], s = P[0];
    ring([[e[0], e[1], 0, 1], [0, e[1], 0, 1, e[0]]]);
    ring([[0, s[1], 0, -1, s[0]], [s[0], s[1], 0, -1]]);
  }
  const F = a => new Float32Array(a);
  return { m: 'glassware', pos: F(pos), nor: F(nor), col: F(col), bake: F(bake), ves: F(ves), lvl: F(lvl), knd: F(knd), idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
}

// Takes the vessels out of a list of groups. Returns { groups, vessels }.
export function liftVessels(groups) {
  const vessels = findVessels(groups);
  if (!vessels.length) return { groups, vessels };
  const cut = new Map();
  for (const v of vessels) for (const p of v.parts) { if (!cut.has(p.g)) cut.set(p.g, new Uint8Array(groups[p.g].idx.length / 3)); const m = cut.get(p.g); for (const t of p.t) m[t / 3] = 1; }
  const out = [];
  groups.forEach((g, i) => {
    const m = cut.get(i); if (!m) { out.push(g); return; }
    let n = 0; for (let t = 0; t < m.length; t++) if (!m[t]) n++;
    if (!n) return;
    const idx = new g.idx.constructor(n * 3); let k = 0;
    for (let t = 0; t < m.length; t++) if (!m[t]) { idx[k++] = g.idx[t * 3]; idx[k++] = g.idx[t * 3 + 1]; idx[k++] = g.idx[t * 3 + 2]; }
    out.push({ ...g, idx });
  });
  return { groups: out, vessels };
}
