// Baked indirect light: reads a probe grid traced offline (tests/shrek-2/gfx/bake) and relights it for the
// current look. The format and the relighting are pure; `probes.js` hands the result to the shaders.
import { GFX_TUNE as K } from './tiers.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const SOURCES = ['sky', 'sun', 'lamp'];
export const STRIDE = 79; // floats per probe from the tracer: vis 6, sky 18, sun 18, lamp bounce 18, valid, lamp direct 18

// ---------------------------------------------------------------- format
// Mean colours are stored on a square-root scale up to `top`; directions relative to the brightest axis.
const enc = (v, top) => Math.round(255 * Math.sqrt(clamp(v / top)));
const dec = (b, top) => (b / 255) ** 2 * top;

export async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }

// Fills probes that sat inside geometry from their neighbours and smooths away tracing noise.
export function clean(raw, [nx, ny, nz], passes = 1) {
  const n = nx * ny * nz, at = (x, y, z) => x + nx * (y + ny * z);
  const nb = i => { const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0, o = [];
    if (x > 0) o.push(i - 1); if (x < nx - 1) o.push(i + 1); if (y > 0) o.push(i - nx); if (y < ny - 1) o.push(i + nx); if (z > 0) o.push(i - nx * ny); if (z < nz - 1) o.push(i + nx * ny); return o; };
  let d = Float32Array.from(raw);
  const ok = new Uint8Array(n); for (let i = 0; i < n; i++) ok[i] = d[i * STRIDE + 60] > 0.5 ? 1 : 0;
  const valid = ok.slice();
  for (let p = 0; p < passes; p++) {
    const o = Float32Array.from(d);
    for (let i = 0; i < n; i++) {
      if (!ok[i]) continue;
      const N = nb(i).filter(j => ok[j]); if (!N.length) continue;
      for (let c = 0; c < STRIDE; c++) { if (c === 60) continue; const w = c < 6 ? 0.25 : c > 60 ? 0.2 : 0.6; let s = 0; for (const j of N) s += d[j * STRIDE + c]; o[i * STRIDE + c] = d[i * STRIDE + c] * (1 - w) + w * s / N.length; }
    }
    d = o;
  }
  for (let it = 0; it < 64; it++) {
    const fill = [];
    for (let i = 0; i < n; i++) if (!ok[i]) { const N = nb(i).filter(j => ok[j]); if (N.length) fill.push([i, N]); }
    if (!fill.length) break;
    for (const [i, N] of fill) { for (let c = 0; c < STRIDE; c++) { let s = 0; for (const j of N) s += d[j * STRIDE + c]; d[i * STRIDE + c] = s / N.length; } ok[i] = 1; }
  }
  return { data: d, valid };
}

// Bounce varies slowly, so it is kept on a grid half as fine.
export const coarse = n => n.map(v => Math.max(2, Math.ceil((v + 1) / 2)));
// Differences along x compress better.
const delta = (p, nx) => { for (let i = p.length - 1; i > 0; i--) if (i % nx) p[i] = (p[i] - p[i - 1]) & 255; return p; };
const undelta = (p, nx) => { for (let i = 1; i < p.length; i++) if (i % nx) p[i] = (p[i] + p[i - 1]) & 255; return p; };

// near: points people stand at; what counts as open is judged around them.
export function pack(head, data, valid, near = []) {
  const [nx, ny, nz] = head.n, n = valid.length, planes = [], H = { ...head, v: 1, src: {} };
  const vis = new Uint8Array(n * 6);
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) vis[k * n + i] = Math.round(clamp(data[i * STRIDE + k]) * 63);
  planes.push(delta(vis, nx));

  const [cx, cy, cz] = H.c = coarse(head.n), m = cx * cy * cz;
  const C = new Float32Array(m * 54), W = new Float32Array(m);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = x + nx * (y + ny * z), w = valid[i] ? 1 : 0.02;
    const fx = x / (nx - 1) * (cx - 1), fy = y / (ny - 1) * (cy - 1), fz = z / (nz - 1) * (cz - 1);
    for (let k = 0; k < 8; k++) {
      const a = Math.min(cx - 1, Math.floor(fx) + (k & 1)), b = Math.min(cy - 1, Math.floor(fy) + ((k >> 1) & 1)), c = Math.min(cz - 1, Math.floor(fz) + (k >> 2));
      const ww = w * (1 - Math.min(1, Math.abs(a - fx))) * (1 - Math.min(1, Math.abs(b - fy))) * (1 - Math.min(1, Math.abs(c - fz)));
      if (ww <= 0 || ((k & 1) && a === Math.floor(fx)) || ((k & 2) && b === Math.floor(fy)) || ((k & 4) && c === Math.floor(fz))) continue;
      const j = a + cx * (b + cy * c); W[j] += ww;
      for (let q = 0; q < 54; q++) C[j * 54 + q] += data[i * STRIDE + 6 + q] * ww;
    }
  }
  for (let j = 0; j < m; j++) if (W[j] > 0) for (let q = 0; q < 54; q++) C[j * 54 + q] /= W[j];

  SOURCES.forEach((s, si) => {
    const o = si * 18, mean = new Float32Array(m * 3), peaks = [];
    for (let i = 0; i < m; i++) { for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) mean[i * 3 + c] += C[i * 54 + o + k * 3 + c] / 6; peaks.push(Math.max(mean[i * 3], mean[i * 3 + 1], mean[i * 3 + 2])); }
    peaks.sort((a, b) => a - b);
    const top = peaks[Math.floor(peaks.length * 0.995)] || 0;
    if (top < 1e-4) return;
    H.src[s] = +top.toPrecision(4);
    const P = new Uint8Array(m * 9);
    for (let i = 0; i < m; i++) {
      for (let c = 0; c < 3; c++) P[c * m + i] = Math.round(enc(mean[i * 3 + c], H.src[s]) / 2);
      const l = lum(mean[i * 3], mean[i * 3 + 1], mean[i * 3 + 2]);
      for (let k = 0; k < 6; k++) { const b = i * 54 + o + k * 3; P[(3 + k) * m + i] = l > top * 0.004 ? Math.round(clamp(lum(C[b], C[b + 1], C[b + 2]) / l / 3) * 30) : 10; }
    }
    planes.push(delta(P, cx));
  });

  // direct lamp light keeps the full grid
  {
    const mean = new Float32Array(n * 3), peaks = [];
    for (let i = 0; i < n; i++) { for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) mean[i * 3 + c] += data[i * STRIDE + 61 + k * 3 + c] / 6; if (valid[i]) peaks.push(Math.max(mean[i * 3], mean[i * 3 + 1], mean[i * 3 + 2])); }
    peaks.sort((a, b) => a - b);
    const top = peaks[Math.floor(peaks.length * 0.995)] || 0;
    if (top > 1e-3) {
      H.direct = +top.toPrecision(4);
      const P = new Uint8Array(n * 9);
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) P[c * n + i] = Math.round(enc(mean[i * 3 + c], H.direct) / 4);
        const l = lum(mean[i * 3], mean[i * 3 + 1], mean[i * 3 + 2]);
        for (let k = 0; k < 6; k++) { const b = i * STRIDE + 61 + k * 3; P[(3 + k) * n + i] = l > top * 0.003 ? Math.round(clamp(lum(data[b], data[b + 1], data[b + 2]) / l / 4) * 24) : 6; }
      }
      planes.push(delta(P, nx));
    }
  }

  let pick = [];
  const R = Math.max(4, head.cell[0] * 2.5);
  for (let i = 0; i < n; i++) {
    if (!valid[i]) continue;
    const x = head.o[0] + (i % nx) * head.cell[0], y = head.o[1] + (((i / nx) | 0) % ny) * head.cell[1], z = head.o[2] + ((i / (nx * ny)) | 0) * head.cell[2];
    if (!near.length || near.some(p => Math.abs(p[0] - x) < R && Math.abs(p[2] - z) < R && y > p[1] - 0.5 && y < p[1] + Math.max(3, head.cell[1] * 1.5))) pick.push(i);
  }
  if (pick.length < 20) pick = [...valid.keys()].filter(i => valid[i]);
  const pct = (f, q) => { const v = pick.map(i => f(i * STRIDE)).sort((a, b) => a - b); return +(v[Math.floor(v.length * q)] || 1).toFixed(3); };
  const hi = head.indoor ? 0.1 : 0;
  H.open = pct(b => data[b + 2], 0.85 + hi * 0.7);
  H.side = pct(b => (data[b] + data[b + 1] + data[b + 4] + data[b + 5]) / 4, 0.75 + hi * 1.5);
  H.down = pct(b => data[b + 3], 0.75);
  // average light around where people stand, for balancing at runtime
  const avg = f => +(pick.reduce((s, i) => s + f(i * STRIDE), 0) / Math.max(1, pick.length)).toPrecision(3);
  const six = (b, o) => { let s = 0; for (const k of [0, 1, 2, 4, 5]) s += lum(data[b + o + k * 3], data[b + o + k * 3 + 1], data[b + o + k * 3 + 2]); return s / 5; };
  H.avg = { vis: avg(b => (data[b] + data[b + 1] + data[b + 2] + data[b + 4] + data[b + 5]) / 5), sky: avg(b => six(b, 6)), sun: avg(b => six(b, 24)), lamp: avg(b => six(b, 42)), direct: avg(b => six(b, 61)) };
  const js = new TextEncoder().encode(JSON.stringify(H)), out = new Uint8Array(4 + js.length + planes.reduce((a, p) => a + p.length, 0));
  new DataView(out.buffer).setUint32(0, js.length, true); out.set(js, 4);
  let o = 4 + js.length; for (const p of planes) { out.set(p, o); o += p.length; }
  return out;
}

export function unpack(bytes) {
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len)));
  if (H.v !== 1) return null;
  const n = H.n[0] * H.n[1] * H.n[2], m = H.c[0] * H.c[1] * H.c[2]; let o = 4 + len;
  const take = (k, nx) => { const p = undelta(bytes.slice(o, o + k), nx); o += k; return p; };
  const G = { ...H, count: n, vis: take(n * 6, H.n[0]), light: {} };
  for (const s of SOURCES) if (H.src[s]) {
    const P = take(m * 9, H.c[0]), L = new Float32Array(m * 18);
    for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) { const v = dec(P[c * m + i] * 2, H.src[s]); for (let k = 0; k < 6; k++) L[(k * m + i) * 3 + c] = v * P[(3 + k) * m + i] / 10; }
    G.light[s] = L;
  }
  if (H.direct) {
    const P = take(n * 9, H.n[0]), D = new Float32Array(n * 18);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const v = dec(P[c * n + i] * 4, H.direct); for (let k = 0; k < 6; k++) D[(k * n + i) * 3 + c] = v * P[(3 + k) * n + i] / 6; }
    G.lamps = D;
  }
  return G;
}

// ---------------------------------------------------------------- relighting
// How strongly each traced term shows under look L. `live` is the share of lamp light left to real lights.
// `unseen` is the average lamp light the same lamps would give with nothing in their way.
// `own` marks a set that shapes its light by hand: the bake then only adds gentle occlusion and bounce.
export function gains(G, L, lampNow = G.power || 0, unseen = 0, own = false, directK = 1) {
  const inside = G.indoor, A = G.avg || {};
  const t = { ...(own ? { direct: 0, lamp: 0.5, amb: 0.9, occ: inside ? 1 : 0.8, sky: 0.3, sun: 0.8, key: 0.4, pool: 0, even: 0 } : null), ...G.mix, ...L.bake };
  const d = G.dir[0] * L.dir[0] + G.dir[1] * L.dir[1] + G.dir[2] * L.dir[2];
  // bounce traced for another sun direction fades into a softer, even share
  const match = clamp((d - 0.5) / 0.4);
  const ratio = G.power > 0 ? lampNow / G.power : 1, lamp = clamp(ratio, 0, 2);
  const k = (v, def) => (v === undefined ? def : +v);
  // lamps switched far from how they were baked go back to being lit live
  const trust = G.lamps ? clamp(1 - Math.abs(Math.log2(Math.max(ratio, 1e-3))) * 1.2) : 0;
  // a coarse grid would smear the pools of light
  const fine = inside ? clamp(1.7 - G.cell[0], 0.45, 1) : 1;
  const share = clamp(k(t.direct, (inside ? K.bakeDirectIn : K.bakeDirect) * fine * directK)) * trust;
  // shadows take light away that the set was dressed with; give part of it back
  const back = unseen > 0 && A.direct > 0 ? clamp((unseen / A.direct) ** 0.5, 1, 1.6) : 1;
  const amb = lum(...L.amb), sunL = lum(...L.sun);
  let sky = k(t.sky, inside ? K.bakeSkyIn : K.bakeSky), sun = k(t.sun, inside ? K.bakeSunIn : K.bakeSun) * (0.5 + 0.5 * match), lp = k(t.lamp, K.bakeLamp) * lamp * L.lamps;
  const base = k(t.amb, inside ? K.bakeAmbIn : K.bakeAmb);
  if (A.sky !== undefined && !own) {
    // what leaves the flat fill returns as bounce, keeping the balance between sources
    const want = amb * (1 - base) * (inside ? K.bakeReturn : K.bakeReturnOut);
    if (inside) {
      const have = (A.sky * amb * sky) + (A.sun * sunL * sun) + (A.lamp * lp);
      const s = have > 1e-5 ? clamp(want / have, 0.15, 6) : 1;
      sky *= s; sun *= s; lp *= s;
    } else {
      // outdoors sunlight thrown back stays near its true strength, or shade would fill up
      const sb = A.sun * sunL * sun, most = amb * K.bakeSunMost;
      if (sb > most) sun *= most / sb;
      const rest = Math.max(want - Math.min(sb, most) - A.lamp * lp, want * 0.3), have = A.sky * amb * sky;
      if (have > 1e-5) sky *= clamp(rest / have, 0.5, 3);
    }
  }
  const room = inside && L.indoors > 0.5;
  return {
    occ: k(t.occ, inside ? K.bakeOccIn : K.bakeOcc), amb: base, match,
    sky: L.amb.map(v => v * sky), sun: L.sun.map(v => v * sun), lamp: [lp, lp, lp],
    direct: share * lamp * L.lamps * back, live: 1 - share,
    // the cheated indoor key gathers where the room's own light falls and is held back in corners
    key: room ? k(t.key, K.bakeKeyOcc) : 0, pool: room ? k(t.pool, K.bakePool) : 0,
    even: k(t.even, inside ? K.bakeEvenIn : K.bakeEven), level: amb,
    tint: k(t.tint, inside ? K.bakeTintIn : K.bakeTint),
    cap: amb * 3 + 0.3,
  };
}

// Things about a grid that do not depend on the look.
function prepare(G) {
  if (G.prep) return G.prep;
  const n = G.count, [nx, ny, nz] = G.n, [cx, cy, cz] = G.c, inside = G.indoor;
  const around = new Float32Array(n), lamps = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, e = 0;
    for (let a = 0; a < 6; a++) {
      if (a !== 3) s += G.vis[a * n + i];
      if (G.lamps) { const b = (a * n + i) * 3; e += lum(G.lamps[b], G.lamps[b + 1], G.lamps[b + 2]); }
    }
    around[i] = s / 5; lamps[i] = e / 6;
  }
  const axis = (N, C, st) => { const I = new Int32Array(N), F = new Float32Array(N); for (let i = 0; i < N; i++) { const f = i / (N - 1) * (C - 1), a = Math.min(Math.floor(f), C - 2); I[i] = a * st; F[i] = f - a; } return { I, F }; };
  // probes in the band where people are, used to judge the overall level
  const cand = [], lo = inside ? 0 : Math.min(ny - 1, Math.floor(1 / G.cell[1])), hi = Math.min(ny, lo + Math.max(1, Math.ceil(2.6 / G.cell[1])));
  const step = Math.max(1, Math.floor(nx * nz * (hi - lo) / 2500));
  for (let j = 0, z = 0; z < nz; z++) for (let y = lo; y < hi; y++) for (let x = 0; x < nx; x++, j++) if (j % step === 0) cand.push(x + nx * (y + ny * z));
  // leave out what lies outside the walls or deep inside things
  const typical = (G.avg?.vis || 0.5) * 63, cut = Math.min(typical * 0.45, pctOf(cand.map(i => around[i]), 0.3));
  let band = cand.filter(i => around[i] >= cut && (!inside || around[i] <= Math.max(typical * 1.6, G.open * 63 * 1.05)));
  // best of all, around the places people stand
  if (G.near?.length) {
    const R = Math.max(inside ? 3 : 6, G.cell[0] * 2), seen = new Set(), r = [0, 1, 2].map(a => Math.ceil((a === 1 ? 2.5 : R) / G.cell[a]));
    const marks = G.near.filter((p, i) => i % Math.ceil(G.near.length / 40) === 0);
    for (const p of marks) {
      const c = [0, 1, 2].map(a => Math.round((p[a] - G.o[a]) / G.cell[a]));
      for (let z = Math.max(0, c[2] - r[2]); z <= Math.min(nz - 1, c[2] + r[2]); z++) for (let y = Math.max(0, c[1]); y <= Math.min(ny - 1, c[1] + r[1]); y++) for (let x = Math.max(0, c[0] - r[0]); x <= Math.min(nx - 1, c[0] + r[0]); x++) {
        const i = x + nx * (y + ny * z); if (around[i] >= cut) seen.add(i);
      }
    }
    if (seen.size >= 20) { const all = [...seen], st = Math.max(1, Math.floor(all.length / 2000)); band = all.filter((_, i) => i % st === 0); }
  }
  if (band.length < 8) band = cand;
  // openness is judged against what is usual there
  const q = inside ? K.bakeRefIn : K.bakeRef, at = f => Math.max(pctOf(band.map(f), q), 4);
  // walls rise above head height, where it is more open
  const tall = inside ? band.flatMap(i => { const y = ((i / nx) | 0) % ny, o = [i]; for (let k = 2; y + k < ny && k * G.cell[1] < 6; k += 2) o.push(i + k * nx); return o; }) : band;
  const atT = f => Math.max(pctOf(tall.map(f), q), 4);
  const side = atT(i => (G.vis[i] + G.vis[n + i] + G.vis[4 * n + i] + G.vis[5 * n + i]) / 4), up = at(i => G.vis[2 * n + i]), down = at(i => G.vis[3 * n + i]), all = atT(i => around[i]);
  const ref = [side, side, up, inside ? down : side, side, side].map(r => 1 / r);
  for (let i = 0; i < n; i++) around[i] /= all;
  return G.prep = { ref, around, lamps, band, X: axis(nx, cx, 3), Y: axis(ny, cy, cx * 3), Z: axis(nz, cz, cx * cy * 3) };
}
const pctOf = (arr, q) => { const v = Float32Array.from(arr).sort(); return v[Math.min(v.length - 1, Math.floor(v.length * q))] || 0; };

// Writes rgb added light and a scale on the surroundings for every probe and axis.
// Layout: x fastest, then y, then z, then axis.
export function relight(G, L, out, lampNow, unseen, own, directK) {
  const n = G.count, g = gains(G, L, lampNow, unseen, own, directK), inside = G.indoor, [nx, ny, nz] = G.n, [cx, cy, cz] = G.c, m = cx * cy * cz;
  const { ref, around, lamps, band, X, Y, Z } = prepare(G);
  // sum the sources on the coarse grid
  const S = G.sum ||= new Float32Array(m * 18); S.fill(0);
  const E = G.field ||= new Float32Array(m); E.fill(0);
  for (const s of SOURCES) {
    const D = G.light[s]; if (!D) continue;
    const c = g[s], k = s === 'sun' ? g.match : 1;
    if (c[0] + c[1] + c[2] <= 0) continue;
    const w = s === 'sky' ? K.bakePoolSky : 1;
    for (let i = 0; i < m; i++) {
      let e = 0;
      for (let j = 0; j < 3; j++) {
        let avg = 0; if (k < 1) for (let a = 0; a < 6; a++) avg += D[(a * m + i) * 3 + j] / 6;
        const lw = j === 0 ? 0.2126 : j === 1 ? 0.7152 : 0.0722;
        for (let a = 0; a < 6; a++) { const q = (a * m + i) * 3 + j, v = (k < 1 ? avg + (D[q] - avg) * k : D[q]) * c[j]; S[q] += v; e += v * lw; }
      }
      E[i] += e / 6 * w;
    }
  }
  // bounce tints; it should not repaint the room
  const mid = g.level * (1 - g.amb) + 1e-5, con = inside ? K.bakeContrast : 0;
  for (let q = 0; q < S.length; q += 3) {
    let l = lum(S[q], S[q + 1], S[q + 2]);
    // indoors, faint bounce is held down so that light keeps to where it comes from
    const sh = con > 0 ? Math.min(1.6, (l / mid) ** con) : 1, l2 = l * sh;
    const r = sh * (l2 > g.cap ? (g.cap + (l2 - g.cap) * 0.25) / l2 : 1);
    for (let j = 0; j < 3; j++) S[q + j] = Math.max(0, l + (S[q + j] - l) * g.tint) * r;
  }
  const floor = inside ? K.bakeFloorIn : K.bakeFloor, top = 1 / Math.max(G.open, 0.15) / 63;
  const sx = 3, sy = cx * 3, sz = cx * cy * 3, P = G.prep;
  if (P.occK !== g.occ) {
    P.occK = g.occ; P.occ ||= new Float32Array(n * 6);
    for (let a = 0; a < 6; a++) for (let i = 0; i < n; i++) {
      let s;
      // outdoors the live surroundings guess the light off the ground; traced bounce takes part of its place
      if (!inside && a === 3) s = K.bakeGround * clamp(0.6 + G.vis[2 * n + i] * top * 0.4, 0.6, 1);
      else {
        // how enclosed the place is overall counts too
        const d = (G.vis[a * n + i] * ref[a] * 0.65 + 0.35 * around[i] - 1) * g.occ;
        s = d < 0 ? Math.max(floor, 1 + d) : 1 + 0.15 * d / (d + 0.2);
      }
      P.occ[a * n + i] = s;
    }
  }
  const occ = P.occ;

  // where the room's light gathers, broadly
  let pool = null;
  if (g.pool > 0 && g.key > 0) {
    pool = G.pool ||= new Float32Array(n);
    const lw = g.direct > 0 ? g.direct / Math.max(1 - g.live, 0.3 * (directK ?? 1)) : 0;
    if (!P.near) { P.near = new Int32Array(n); let i = 0; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { const b = (Y.I[y] + Z.I[z]) / 3 + (Y.F[y] > 0.5 ? cx : 0) + (Z.F[z] > 0.5 ? cx * cy : 0); for (let x = 0; x < nx; x++, i++) P.near[i] = b + X.I[x] / 3 + (X.F[x] > 0.5 ? 1 : 0); } }
    for (let i = 0; i < n; i++) pool[i] = E[P.near[i]] + lamps[i] * lw;
    blur(pool, G.n, Math.max(1, Math.round(K.bakePoolM / G.cell[0])));
    const mid = Math.max(pctOf(band.map(i => pool[i]), K.bakePoolRef), 1e-5), lo = 1 - K.bakePoolMin, hi = K.bakePoolMax - 1;
    // eases toward both ends, so the brightest places keep their shape
    for (let i = 0; i < n; i++) { const d = Math.log2(Math.max(pool[i] / mid, 1e-3)) * g.pool; pool[i] = d < 0 ? 1 - lo * (1 - Math.exp(d / lo)) : 1 + hi * (1 - Math.exp(-d / hi)); }
  }
  const ceil = K.bakePoolMax + 0.1, D = g.direct > 0 ? G.lamps : null, dk = g.direct;
  for (let a = 0; a < 6; a++) {
    const base = a * m * 3;
    let i = 0, p = a * n;
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) {
      const qyz = base + Y.I[y] + Z.I[z], ty = Y.F[y], tz = Z.F[z];
      for (let x = 0; x < nx; x++, i++, p++) {
        const o = p * 4, q = qyz + X.I[x], tx = X.F[x], hold = 1 - K.bakeHold * (1 - Math.min(occ[p], 1));
        for (let j = 0; j < 3; j++) {
          const b = q + j;
          const p0 = S[b] + (S[b + sx] - S[b]) * tx, p1 = S[b + sy] + (S[b + sy + sx] - S[b + sy]) * tx;
          const c = b + sz, p2 = S[c] + (S[c + sx] - S[c]) * tx, p3 = S[c + sy] + (S[c + sy + sx] - S[c + sy]) * tx;
          const u0 = p0 + (p1 - p0) * ty, u1 = p2 + (p3 - p2) * ty;
          out[o + j] = (u0 + (u1 - u0) * tz) * hold;
        }
        out[o + 3] = pool ? Math.min(ceil, Math.max(floor, occ[p] * pool[i])) : occ[p];
      }
    }
  }
  // hold the overall level near what live light gave, so contrast moves light about instead of dimming the set
  if (g.even > 0 && g.level > 1e-4) {
    let sum = 0, cnt = 0;
    for (const i of band) for (const a of [0, 1, 2, 4, 5]) { const o = (a * n + i) * 4; sum += out[o + 3] * g.amb + lum(out[o], out[o + 1], out[o + 2]) / g.level; cnt++; }
    const mean = sum / Math.max(cnt, 1);
    g.amb *= clamp(1 + (K.bakeLevel / Math.max(mean, 0.2) - 1) * g.even, 0.6, 1.8);
    if (g.key > 0) { let ks = 0; for (const i of band) ks += out[(2 * n + i) * 4 + 3] * 0.5 + (out[i * 4 + 3] + out[(n + i) * 4 + 3] + out[(4 * n + i) * 4 + 3] + out[(5 * n + i) * 4 + 3]) * 0.125; g.keyGain = clamp(K.bakeKeyLevel / Math.max(ks / band.length, 0.3), 0.8, 1.2); }
  }
  g.keyGain ??= 1;
  if (D) {
    // the faint tail of lamp light is trimmed, so pools stay pools
    const knee = (G.avg?.direct || 0) * K.bakeTail + 1e-6;
    for (let i = 0, N = n * 6; i < N; i++) { const b = i * 3, o = i * 4, l = lum(D[b], D[b + 1], D[b + 2]), k = dk * (l / (l + knee)) * (1 + K.bakeTail * 0.5); out[o] += D[b] * k; out[o + 1] += D[b + 1] * k; out[o + 2] += D[b + 2] * k; }
  }
  out.gains = g; return out;
}

// Box blur along each axis.
function blur(F, [nx, ny, nz], r) {
  const T = new Float32Array(Math.max(nx, ny, nz));
  const run = (start, len, st) => {
    for (let i = 0; i < len; i++) T[i] = F[start + i * st];
    let s = 0; for (let i = -r; i <= r; i++) s += T[Math.min(len - 1, Math.max(0, i))];
    for (let i = 0; i < len; i++) { F[start + i * st] = s / (2 * r + 1); s += T[Math.min(len - 1, i + r + 1)] - T[Math.max(0, i - r)]; }
  };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) run(nx * (y + ny * z), nx, 1);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) run(x + nx * ny * z, ny, nx);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) run(x + nx * y, nz, nx * ny);
}

// The relit volume at a point, averaged over directions: [r, g, b, scale].
export function sample(G, vol, p) {
  const [nx, ny, nz] = G.n, n = G.count, f = [0, 1, 2].map(a => clamp((p[a] - G.o[a]) / G.cell[a], 0, G.n[a] - 1));
  const i0 = f.map((v, a) => Math.min(Math.floor(v), G.n[a] - 2)), t = f.map((v, a) => v - i0[a]), o = [0, 0, 0, 0];
  for (let c = 0; c < 8; c++) {
    const x = c & 1, y = (c >> 1) & 1, z = c >> 2, w = (x ? t[0] : 1 - t[0]) * (y ? t[1] : 1 - t[1]) * (z ? t[2] : 1 - t[2]) / 6;
    const i = i0[0] + x + nx * (i0[1] + y + ny * (i0[2] + z));
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) o[j] += vol[(k * n + i) * 4 + j] * w;
  }
  return o;
}

// ---------------------------------------------------------------- fit
// A coarse map of where geometry stands, to tell whether a stage still resembles the one that was baked.
export const SIG = [12, 4, 12];
export function signature(root, box) {
  const [sx, sy, sz] = SIG, acc = new Float32Array(sx * sy * sz), inv = [0, 1, 2].map(a => SIG[a] / Math.max(box[a + 3] - box[a], 1e-3));
  const put = (e, x, y, z, w) => {
    const a = Math.floor((e[0] * x + e[4] * y + e[8] * z + e[12] - box[0]) * inv[0]), b = Math.floor((e[1] * x + e[5] * y + e[9] * z + e[13] - box[1]) * inv[1]), c = Math.floor((e[2] * x + e[6] * y + e[10] * z + e[14] - box[2]) * inv[2]);
    if (a >= 0 && b >= 0 && c >= 0 && a < sx && b < sy && c < sz) acc[a + sx * (b + sy * c)] += w;
  };
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    const g = o.userData?.gfx; if (g && g !== true) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material, P = o.geometry?.attributes?.position;
    if (!P || !mat || !mat.isMeshStandardMaterial || mat.transparent) return;
    const e = o.matrixWorld.elements, step = Math.max(1, Math.floor(P.count / 400));
    for (let i = 0; i < P.count; i += step) put(e, P.getX(i), P.getY(i), P.getZ(i), 1);
  });
  let s = ''; for (let i = 0; i < acc.length; i += 4) s += ((acc[i] > 1) | (acc[i + 1] > 1) << 1 | (acc[i + 2] > 1) << 2 | (acc[i + 3] > 1) << 3).toString(16);
  return s;
}
// 1 when the same cells are occupied, 0 when none are shared.
export function likeness(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let both = 0, any = 0;
  for (let i = 0; i < a.length; i++) { const x = parseInt(a[i], 16), y = parseInt(b[i], 16); for (let k = 1; k < 16; k <<= 1) { if ((x | y) & k) any++; if (x & y & k) both++; } }
  return any ? both / any : 1;
}
