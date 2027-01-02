// Reads a baked light grid and combines its sky, sun and lamp parts for the light in use. Pure; runs in Node.

export const TUNE = {
  level: 0.95,          // mean light where the story plays, relative to the live light it replaces
  trim: 0,              // share of live bounce given up indoors
  sky: 0.75,            // share of a room's light carried by daylight through the windows
  skyGamma: 0.75,       // below 1 carries daylight deeper into the room
  skyMax: 5,
  bounce: 0.7,          // most of a room's light that bounced lamp and sun light may carry
  bounceMax: 4,         // most that physical bounce may be amplified
  contrast: 1.8,        // how deeply enclosed corners darken
  adapt: 0.6,           // how far the balance between rooms follows the live light
  spread: 0.4,          // wanted contrast across a room, as the deviation of log brightness
  floor: 0.3,           // darkest a corner may get, relative to the mean
  top: 2.5,              // brightest a spot may get
  out: 1.0,             // outdoor light relative to the live light it replaces
  outFloor: 0.35,       // least sky light left under cover outdoors
  outBounce: 1.2,
  shadow: 0.8,          // depth of baked lamp shadows
  charShadow: 0.65,     // the same on characters
  lamps: 1.0,           // strength of baked lamps' direct light
  dirK: 1.3,
  sat: 0.7,             // saturation of bounced colour
  hue: 0.7,             // how far the overall colour follows the live light
};

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export async function gunzip(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// -> { head, N, sky, skyD, sun, sunD, lamp, lampD, open, openD, vis, agg, sunVis, cover }
export function parse(bytes) {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'HGB1') throw new Error('not a light grid');
  const hl = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
  const N = head.n[0] * head.n[1] * head.n[2]; let at = 8 + hl;
  const nx = head.n[0];
  const slabs = head.layout.map(c => {
    const s = bytes.slice(at, at + c * N); at += c * N;
    for (let i = 0; i < s.length; i++) if (i % nx) s[i] = (s[i] + s[i - 1]) & 255;
    return s;
  });
  const dec = (s, c, f, from = 0) => { const o = new Float32Array(N * c); for (let k = 0; k < c; k++) for (let i = 0; i < N; i++) o[i * c + k] = f(s[(from + k) * N + i] / 255); return o; };
  const sq = r => v => v * v * r, dir = v => (v - 0.5) * 4, one = v => v;
  return {
    head, N,
    sky: dec(slabs[0], 3, sq(head.range.sky)), skyD: dec(slabs[1], 3, dir),
    sun: dec(slabs[2], 3, sq(head.range.sun)), sunD: dec(slabs[3], 3, dir),
    lamp: dec(slabs[4], 3, sq(head.range.lamp)), lampD: dec(slabs[5], 3, dir),
    open: dec(slabs[6], 1, one), openD: dec(slabs[6], 3, dir, 1),
    vis: dec(slabs[7], 4, one), agg: dec(slabs[8], 1, one), sunVis: dec(slabs[8], 1, one, 1), cover: dec(slabs[8], 1, one, 2),
    weight: dec(slabs[8], 1, one, 3), direct: dec(slabs[8], 1, sq(head.range.direct), 4),
  };
}

// Pairs live lamps with baked ones. -> { tags: Map(index -> channel 1..4, plus shadow depth / 2), gain, kept }
export function matchLamps(head, lamps) {
  const tags = new Map(); let was = 0, now = 0, hit = 0;
  for (const b of head.lamps) was += b[4];
  lamps.forEach((l, i) => {
    if (!l.fixed || !l.bake) return;
    let best = null, bd = 0.6;
    for (const b of head.lamps) { const d = Math.hypot(b[0] - l.p[0], b[1] - l.p[1], b[2] - l.p[2]); if (d < bd) { bd = d; best = b; } }
    if (!best) return;
    hit++;
    const keep = best[5] ?? 1;
    if (keep > 0.05) tags.set(i, best[3] + 1 + keep * 0.4);
    if (l.on) now += l.k * lum(...l.c);
  });
  return { tags, gain: was > 0 ? clamp(now / was, 0, 2) : 1, kept: head.lamps.length ? Math.min(1, hit / head.lamps.length) : 1 };
}

export const centre = (H, i) => {
  const [nx, ny, nz] = H.n;
  return [H.lo[0] + ((i % nx) + 0.5) / nx * H.size[0], H.lo[1] + ((Math.floor(i / nx) % ny) + 0.5) / ny * H.size[1], H.lo[2] + (Math.floor(i / (nx * ny)) + 0.5) / nz * H.size[2]];
};

// Cells where the story happens, drawn in proportion to how much happens there. Levels are judged on them.
export function focus(G) {
  if (G.focus) return G.focus;
  let tot = 0; for (let i = 0; i < G.N; i++) tot += G.weight[i];
  const f = [], n = 400;
  if (tot > 0) { let acc = 0, next = tot / n / 2; for (let i = 0; i < G.N; i++) { acc += G.weight[i]; while (acc >= next && f.length < n) { f.push(i); next += tot / n; } } }
  else for (let i = 0; i < n; i++) f.push(Math.floor((i + 0.5) * G.N / n));
  return (G.focus = f);
}

// Mean light the live solver gives over the focus cells. live: see live.js.
export function reference(G, live, amb, up = [0, 0, 0]) {
  const F = focus(G), o = [0, 0, 0], b = [0, 0, 0], seen = new Map();
  const get = i => { let s = seen.get(i); if (!s) seen.set(i, s = live.at(centre(G.head, i))); return s; };
  for (const i of F) {
    const s = get(i);
    for (let k = 0; k < 3; k++) { const bo = s[k + 1] + up[k] * live.up * 0.5; o[k] += amb[k] * s[0] + bo; b[k] += bo; }
  }
  return { E: o.map(v => v / F.length), bounce: b.map(v => v / F.length), at: i => { const s = get(i), e = [0, 1, 2].map(k => amb[k] * s[0] + s[k + 1] + up[k] * live.up * 0.5); return lum(...e); } };
}

// L: { amb, sun, sunDir, lampGain, bounce, night, spill, extra: [{p,c,r}], windows: [{p,c,r}], ref: {E, bounce}, over }
// -> { E: Float32Array rgb irradiance, D: Float32Array xyz, mean, level }
export function compose(G, L) {
  const T = { ...TUNE, ...(L.over || {}) }, H = G.head, N = G.N, M = H.mean, F = focus(G);
  const E = new Float32Array(N * 3), D = new Float32Array(N * 3);
  const A = L.amb, ambL = Math.max(1e-4, lum(...A));
  const ref = L.ref || { E: A.map(v => v * 1.2), bounce: A.map(v => v * 0.3) };
  const refL = Math.max(1e-4, lum(...ref.E)), refB = clamp(lum(...ref.bounce) / refL, 0, 1);
  const target = refL * (H.indoor ? T.level * (1 - T.trim * refB) : T.out);

  // Sun bounce only holds while the sun stands roughly where it was baked.
  let sunK = 0; const S = L.sun || [0, 0, 0];
  if (H.sun.on && L.sun) sunK = Math.PI * (L.bounce ?? 1) * clamp((H.sun.dir[0] * L.sunDir[0] + H.sun.dir[1] * L.sunDir[1] + H.sun.dir[2] * L.sunDir[2] - 0.8) / 0.15, 0, 1);
  const lampK = Math.PI * (L.lampGain ?? 1) * (L.bounce ?? 1), spill = (L.spill || 0) * (L.lampGain ?? 1);
  const avg = f => { let s = 0; for (const i of F) s += f(i); return s / F.length; };
  const at3 = (a, i) => lum(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  const sunAt = i => lum(G.sun[i * 3] * S[0], G.sun[i * 3 + 1] * S[1], G.sun[i * 3 + 2] * S[2]) * sunK;
  const phys = avg(i => at3(G.lamp, i) * lampK + sunAt(i) + G.direct[i] * spill);

  // Indoors the overall level is given. Share it between daylight, bounce and soft fill.
  const day = clamp((M.sky90 - 0.003) / 0.015, 0, 1) * (1 - 0.85 * clamp(L.night || 0, 0, 1));
  const want = clamp(refB + 0.15, 0.3, T.bounce) * (1 - 0.35 * day * T.sky);
  const bGain = phys > 1e-5 ? Math.min(T.bounceMax, (target * want) / phys) : 0;
  const bShare = (phys * bGain) / target, sShare = T.sky * day * (1 - bShare), fShare = Math.max(0.12, 1 - bShare - sShare);
  const skyRef = Math.max(M.sky, 1e-4), openRef = Math.max(0.3, M.open);
  const skyShape = v => Math.min(T.skyMax, (v / skyRef) ** T.skyGamma);
  const gNorm = H.indoor && sShare > 0 ? 1 / Math.max(0.2, avg(i => skyShape(at3(G.sky, i)))) : 1;
  const openShape = v => clamp(1 + (v / openRef - 1) * T.contrast, 0.2, 1.4);
  const oNorm = 1 / Math.max(0.3, avg(i => openShape(G.open[i])));
  const outRef = 0.62;
  // Windows the builder marked stand in where the traced daylight is missing.
  const extra = [...(L.extra || []), ...(H.indoor && day < 0.5 ? L.windows || [] : [])];

  for (let i = 0; i < N; i++) {
    const j = i * 3;
    let r = 0, g = 0, b = 0, dx = 0, dy = 0, dz = 0;
    const add = (cr, cg, cb, d, k = 1, sat = T.sat) => {
      const w = lum(cr, cg, cb); if (w <= 0) return;
      r += w + (cr - w) * sat; g += w + (cg - w) * sat; b += w + (cb - w) * sat;
      dx += d[j] * w * k; dy += d[j + 1] * w * k; dz += d[j + 2] * w * k;
    };
    const sr = G.sky[j], sg = G.sky[j + 1], sb = G.sky[j + 2], sl = lum(sr, sg, sb);
    let ks, kl;
    if (H.indoor) {
      if (sShare > 0 && sl > 1e-6) {
        const k = (Math.min(T.skyMax * 1.3, skyShape(sl) * gNorm) * sShare * target) / (sl * ambL);
        add(sr * k * A[0], sg * k * A[1], sb * k * A[2], G.skyD);
      }
      const o = (openShape(G.open[i]) * oNorm * fShare * target) / ambL;
      add(A[0] * o, A[1] * o, A[2] * o, G.openD, 1.3, 1);
      dy += ambL * o * 0.25;
      ks = sunK * bGain; kl = lampK * bGain;
    } else {
      const k = (1 - T.outFloor) / outRef;
      add(sr * k * A[0], sg * k * A[1], sb * k * A[2], G.skyD);
      const f = T.outFloor * clamp(0.4 + G.open[i], 0.4, 1.1);
      add(A[0] * f, A[1] * f, A[2] * f, G.openD, 0.8, 1);
      ks = sunK * T.outBounce; kl = lampK * T.outBounce;
    }
    add(G.sun[j] * S[0] * ks, G.sun[j + 1] * S[1] * ks, G.sun[j + 2] * S[2] * ks, G.sunD);
    add(G.lamp[j] * kl, G.lamp[j + 1] * kl, G.lamp[j + 2] * kl, G.lampD);
    if (spill > 0 && G.direct[i] > 0) {
      // Lamps beyond the live budget still light their surroundings softly.
      const ll = Math.max(1e-5, at3(G.lamp, i)), q = (G.direct[i] * spill * (H.indoor ? bGain : T.outBounce)) / ll;
      add(G.lamp[j] * q, G.lamp[j + 1] * q, G.lamp[j + 2] * q, G.lampD);
    }
    if (extra.length) {
      const [x, y, z] = centre(H, i);
      for (const e of extra) {
        const ex = e.p[0] - x, ey = e.p[1] - y, ez = e.p[2] - z, d = Math.hypot(ex, ey, ez); if (d >= e.r) continue;
        const k = (1 - d / e.r) ** 2 * 0.8, w = lum(e.c[0], e.c[1], e.c[2]) * k / Math.max(d, 0.1);
        r += e.c[0] * k; g += e.c[1] * k; b += e.c[2] * k; dx += ex * w; dy += ey * w; dz += ez * w;
      }
    }
    const t = Math.max(1e-5, lum(r, g, b));
    dx *= T.dirK / t; dy *= T.dirK / t; dz *= T.dirK / t;
    const dl = Math.hypot(dx, dy, dz); if (dl > 1.6) { dx *= 1.6 / dl; dy *= 1.6 / dl; dz *= 1.6 / dl; }
    E[j] = r; E[j + 1] = g; E[j + 2] = b; D[j] = dx; D[j + 1] = dy; D[j + 2] = dz;
  }

  // Hold the level the builder saw, and keep the extremes in hand.
  let raw = Math.max(1e-5, avg(i => at3(E, i)));
  if (H.indoor && T.adapt > 0) {
    // Across a sprawling interior, keep much of the balance between rooms that the builder tuned.
    const [nx, ny, nz] = H.n, col = new Float32Array(nx * nz), cnt = new Float32Array(nx * nz), lv = new Float32Array(nx * nz), ln = new Float32Array(nx * nz);
    const every = Math.max(1, Math.round(1.5 / (H.size[0] / nx))), ym = Math.min(ny - 1, Math.floor(1.3 / (H.size[1] / ny)));
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const c = z * nx + x;
      for (let y = 0; y < ny; y++) { const i = (z * ny + y) * nx + x; if (G.cover[i] > 0.5) { col[c] += at3(E, i); cnt[c]++; } }
      if (L.ref?.at && x % every === 0 && z % every === 0) { const i = (z * ny + ym) * nx + x; if (G.cover[i] > 0.5) { lv[c] = L.ref.at(i); ln[c] = 1; } }
    }
    const rx = Math.max(1, Math.round(3 / (H.size[0] / nx))), rz = Math.max(1, Math.round(3 / (H.size[2] / nz)));
    const box = (src, r, along) => {
      const o = new Float32Array(src.length), len = along ? nx : nz, rows = along ? nz : nx, st = along ? 1 : nx, rs = along ? nx : 1;
      for (let q = 0; q < rows; q++) for (let i = 0; i < len; i++) { let s = 0; for (let k = Math.max(0, i - r); k <= Math.min(len - 1, i + r); k++) s += src[q * rs + k * st]; o[q * rs + i] = s; }
      return o;
    };
    const bl = a => { for (let p = 0; p < 2; p++) a = box(box(a, rx, true), rz, false); return a; };
    const sc = bl(col), sn = bl(cnt), sl = bl(lv), sm = bl(ln);
    const gain = sc.map((v, i) => {
      if (!(sn[i] > 0)) return 1;
      const want = sm[i] > 0 ? sl[i] / sm[i] / refL : 1;
      return clamp((want / Math.max(0.02, v / sn[i] / raw)) ** T.adapt, 0.5, 2.5);
    });
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const j = ((z * ny + y) * nx + x) * 3, k = gain[z * nx + x]; E[j] *= k; E[j + 1] *= k; E[j + 2] *= k; }
    raw = Math.max(1e-5, avg(i => at3(E, i)));
  }
  let curve;
  if (H.indoor) {
    // Bring every room toward the same depth of contrast, within reason.
    const lg = v => Math.log(Math.max(v / raw, 0.03)), mu = avg(i => lg(at3(E, i))), sd = Math.sqrt(avg(i => (lg(at3(E, i)) - mu) ** 2));
    const g = clamp(T.spread / Math.max(sd, 0.05), 0.7, 1.5);
    const c0 = v => { const s = Math.exp((lg(v) - mu) * g); const q = Math.sqrt(s * s + T.floor * T.floor); return q > 1 ? 1 + (T.top - 1) * (1 - Math.exp(-(q - 1) / (T.top - 1))) : q; };
    const k = target / avg(i => c0(at3(E, i)));
    curve = v => c0(v) * k;
  } else {
    const k = clamp(target / raw, 0.5, 2);
    curve = v => v * k;
  }
  const tint = [0, 1, 2].map(c => avg(i => E[i * 3 + c]));
  const tl = Math.max(1e-6, lum(...tint)), rl = Math.max(1e-6, lum(...ref.E));
  const hue = tint.map((v, c) => 1 + (clamp((ref.E[c] / rl) / Math.max(1e-3, v / tl), 0.7, 1.4) - 1) * T.hue);
  let sum = 0; const keep = L.ambSat ?? 1;
  for (let i = 0; i < N; i++) {
    const j = i * 3, v = at3(E, i), w = curve(v);
    if (v > 1e-6) for (let c = 0; c < 3; c++) E[j + c] *= (w / v) * hue[c];
    else for (let c = 0; c < 3; c++) E[j + c] = (A[c] / ambL) * w;
    if (keep < 1) { const y = at3(E, i); for (let c = 0; c < 3; c++) E[j + c] = y + (E[j + c] - y) * keep; }
    sum += w;
  }
  return { E, D, mean: sum / N, level: avg(i => at3(E, i)) };
}

// Three RGBA slabs stacked along y: irradiance + aggregate lamp visibility, direction + cover, visibility per lamp channel.
export function packGrid(G, C) {
  const [nx, ny, nz] = G.head.n, N = G.N, out = new Uint8Array(N * 12);
  const vals = new Float32Array(N); for (let i = 0; i < N; i++) vals[i] = Math.max(C.E[i * 3], C.E[i * 3 + 1], C.E[i * 3 + 2]);
  const range = Math.max(0.02, vals.slice().sort()[Math.floor(N * 0.998)]);
  const q = v => Math.round(clamp(v, 0, 1) * 255);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = (z * ny + y) * nx + x, a = ((z * ny * 3 + y) * nx + x) * 4, b = a + ny * nx * 4, c = b + ny * nx * 4;
    for (let k = 0; k < 3; k++) { out[a + k] = q(Math.sqrt(C.E[i * 3 + k] / range)); out[b + k] = q(C.D[i * 3 + k] / 3.2 + 0.5); }
    out[a + 3] = q(G.agg[i]); out[b + 3] = q(G.cover[i]);
    for (let k = 0; k < 4; k++) out[c + k] = q(G.vis[i * 4 + k]);
  }
  return { bytes: out, range };
}

export function cellAt(head, p) {
  const c = [0, 1, 2].map(k => clamp(Math.floor(((p[k] - head.lo[k]) / head.size[k]) * head.n[k]), 0, head.n[k] - 1));
  return (c[2] * head.n[1] + c[1]) * head.n[0] + c[0];
}
