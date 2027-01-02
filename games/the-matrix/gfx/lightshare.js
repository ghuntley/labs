// Relief for sets whose lights the plain trim would cut severely. The grid is split into layers
// so that floors far above one another stop competing, spots claim only the cells their cone
// reaches, and only the lights crowding one place give up range, each in proportion to its own.
import { TUNE } from './tuning.js';

export const MAX_LAYERS = 12;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// How far to move from the plain trim (0) to the shared one (1), given the share of range the
// median light would keep.
export function severity(kept) {
  const t = clamp((TUNE.trimMild - kept) / (TUNE.trimMild - TUNE.trimSevere), 0, 1);
  return t * t * (3 - 2 * t);
}
export function medianKept(items) {
  const k = []; for (const it of items) if (it.l) k.push(it.r / it.r0);
  if (!k.length) return 1;
  k.sort((a, b) => a - b);
  return k[k.length >> 1];
}

// Layers over the heights the lights occupy. The first and last reach on without end.
// `most` bounds their number. Returns null when the lights sit on one level.
export function layersFor(items, most = MAX_LAYERS) {
  let lo = Infinity, hi = -Infinity;
  for (const it of items) if (it.l) { if (it.y < lo) lo = it.y; if (it.y > hi) hi = it.y; }
  const span = hi - lo;
  if (!(span > TUNE.trimLayerSpanM) || most < 2) return null;
  // whole half metres, anchored in the world, so that a moving lamp rarely shifts the layers
  const h = Math.max(TUNE.trimLayerM, Math.ceil((span / Math.max(1, most - 2)) * 2) / 2);
  const y0 = Math.floor((lo - h * 0.5) / h) * h;
  const n = Math.min(most, Math.floor((hi + h * 0.5 - y0) / h) + 1);
  return n < 2 ? null : { y0, h, n };
}

// Whether a cone can reach into an axis-aligned box. Errs on the side of yes.
function coneTouches(it, r, sn, x0, y0, z0, x1, y1, z1) {
  const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
  const vx = x0 + hx - it.x, vy = y0 + hy - it.y, vz = z0 + hz - it.z;
  const along = vx * it.dx + vy * it.dy + vz * it.dz;
  const ext = Math.abs(it.dx) * hx + Math.abs(it.dy) * hy + Math.abs(it.dz) * hz;
  if (along + ext < 0 || along - ext > r) return false;
  const rad = Math.sqrt(hx * hx + hy * hy + hz * hz);
  const perp = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - along * along));
  if (it.co * perp - along * sn > rad) return false;
  if (it.co <= 0) return true;
  // The whole cone lies behind the plane that touches it on the side facing the box.
  const qx = vx - it.dx * along, qy = vy - it.dy * along, qz = vz - it.dz * along, ql = Math.sqrt(qx * qx + qy * qy + qz * qz);
  if (ql < 1e-6) return true;
  const nx = (qx / ql) * it.co - it.dx * sn, ny = (qy / ql) * it.co - it.dy * sn, nz = (qz / ql) * it.co - it.dz * sn;
  return vx * nx + vy * ny + vz * nz - (Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz) <= 0;
}

// Cells of grid G ({ox, oz, cell, n, lay}) that light `it` reaches with range r.
// G.lay is null for a flat grid. Fills `out` and returns it.
export function cellsOf(G, it, r, out = []) {
  out.length = 0;
  const { ox, oz, cell, n, lay } = G;
  const spot = it.co > -1.5, sn = spot ? Math.sqrt(Math.max(0, 1 - it.co * it.co)) : 0;
  let cx = it.x, cy = it.y, cz = it.z, cr = r;
  if (it.co > 0.7071) { cr = r / (2 * it.co); cx += it.dx * cr; cy += it.dy * cr; cz += it.dz * cr; }
  const x0 = Math.max(0, Math.floor((cx - cr - ox) / cell)), x1 = Math.min(n - 1, Math.floor((cx + cr - ox) / cell));
  const z0 = Math.max(0, Math.floor((cz - cr - oz) / cell)), z1 = Math.min(n - 1, Math.floor((cz + cr - oz) / cell));
  const nn = n * n, last = lay ? lay.n - 1 : 0;
  for (let z = z0; z <= z1; z++) {
    const bz = oz + z * cell, nz = Math.max(bz, Math.min(cz, bz + cell)) - cz;
    for (let x = x0; x <= x1; x++) {
      const bx = ox + x * cell, nx = Math.max(bx, Math.min(cx, bx + cell)) - cx, d2 = nx * nx + nz * nz;
      if (d2 > cr * cr) continue;
      const h = Math.sqrt(cr * cr - d2), c = z * n + x;
      if (!lay) { if (!spot || coneTouches(it, r, sn, bx, cy - h, bz, bx + cell, cy + h, bz + cell)) out.push(c); continue; }
      const a = clamp(Math.floor((cy - h - lay.y0) / lay.h), 0, last), b = clamp(Math.floor((cy + h - lay.y0) / lay.h), 0, last);
      for (let k = a; k <= b; k++) {
        if (spot) {
          const y0 = Math.max(cy - h, k > 0 ? lay.y0 + k * lay.h : -Infinity), y1 = Math.min(cy + h, k < last ? lay.y0 + (k + 1) * lay.h : Infinity);
          if (!coneTouches(it, r, sn, bx, y0, bz, bx + cell, Math.max(y0, y1), bz + cell)) continue;
        }
        out.push(k * nn + c);
      }
    }
  }
  return out;
}

// How stubbornly each light holds its range. Stronger lights, lights aimed at characters and
// lights given priority hold on longer, within limits.
function weights(L) {
  const e = L.map(it => Math.max(it.power, 1e-4) / Math.pow(Math.max(1, it.r0 / 3), Math.max(it.decay ?? 2, 0.5)));
  const ref = [...e].sort((a, b) => a - b)[e.length >> 1] || 1;
  return L.map((it, i) => {
    let w = Math.pow(clamp(e[i] / ref, 1 / 16, 16), TUNE.trimBias);
    if (it.flags & 4) w *= TUNE.trimCharsHold;
    if (it.flags >= 16) w *= 1.25;
    const p = it.l.priority ?? 1; if (p > 0 && p !== 1) w *= Math.sqrt(clamp(p, 0.5, 4));
    return w;
  });
}

// A grid fitted around the lights themselves. Centred on a distant camera, cells grow so coarse
// that a whole room falls into one.
export function fitGrid(G, items) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const it of items) { if (!it.l) continue; const r = Math.min(it.r0 ?? it.r, 40); x0 = Math.min(x0, it.x - r); x1 = Math.max(x1, it.x + r); z0 = Math.min(z0, it.z - r); z1 = Math.max(z1, it.z + r); }
  if (!(x1 >= x0)) return G;
  const cell = Math.max(1.5, Math.ceil((Math.max(x1 - x0, z1 - z0) / (G.n - 2)) * 2) / 2);
  if (cell > G.cell * 0.75) return G;
  const half = (cell * G.n) / 2;
  return { ...G, cell, ox: Math.floor(((x0 + x1) / 2) / cell) * cell - half, oz: Math.floor(((z0 + z1) / 2) / cell) * cell - half, fitted: true };
}

// Shorten ranges in `R` (one per light in L, in place) until no cell holds more than `per`.
// Only lights that reach a crowded cell shrink. Returns the worst count left.
export function share(G, L, R, per, counts) {
  const size = G.n * G.n * (G.lay ? G.lay.n : 1);
  if (!counts || counts.length < size) counts = new Uint8Array(size); else counts.fill(0, 0, size);
  const cells = L.map((it, i) => cellsOf(G, it, R[i]));
  let worst = 0;
  for (const c of cells) for (let j = 0; j < c.length; j++) { const v = ++counts[c[j]]; if (v > worst) worst = v; }
  if (worst <= per) return worst;
  const W = weights(L), floor = L.map((it, i) => Math.min(R[i], Math.min(it.r0, 1.5)));
  // a spot is meant to reach what it points at
  const need = L.map(it => (it.reach > 0 ? Math.min(it.r0, it.reach * TUNE.trimReach) : 0));
  // Cells are only ever left, so those crowded now are all that need watching.
  const hot = cells.map(c => c.filter(k => counts[k] > per));
  // Some cells stay crowded at the shortest ranges and shrinking cannot cure them. Lights in
  // such a cell take what the plain trim gave, and the excess is tolerated: the weakest miss out.
  let extra = null;
  {
    const least = new Map(), core = L.map((it, i) => (hot[i].length ? cellsOf(G, it, floor[i]).filter(k => counts[k] > per) : []));
    for (const c of core) for (const k of c) { const v = (least.get(k) || 0) + 1; least.set(k, v); if (v > per) (extra ||= new Map()).set(k, v - per); }
    if (extra) core.forEach((c, i) => {
      if (!c.some(k => extra.has(k))) return;
      floor[i] = Math.max(floor[i], Math.min(R[i], L[i].r));
      if (R[i] > floor[i]) { for (const k of cells[i]) counts[k]--; R[i] = floor[i]; cellsOf(G, L[i], R[i], cells[i]); for (const k of cells[i]) counts[k]++; }
    });
    if (extra) for (let i = 0; i < L.length; i++) hot[i] = cells[i].filter(k => counts[k] > per);
  }
  const over = new Int16Array(L.length);
  for (let pass = 0; pass < 50; pass++) {
    worst = 0;
    for (let i = 0; i < L.length; i++) {
      const c = hot[i]; let m = 0;
      for (let j = 0; j < c.length; j++) { const v = extra ? counts[c[j]] - (extra.get(c[j]) || 0) : counts[c[j]]; if (v > m) m = v; }
      over[i] = m - per; if (m > worst) worst = m;
    }
    if (worst <= per) break;
    let moved = false;
    for (let i = 0; i < L.length; i++) {
      if (over[i] <= 0 || R[i] <= floor[i]) continue;
      let w = W[i]; if (R[i] <= need[i]) w *= TUNE.trimReachHold;
      if (R[i] <= L[i].r * TUNE.trimKeepPlain) w *= TUNE.trimKeepHold;
      const step = Math.min(0.25, 0.05 + 0.02 * over[i] + pass * 0.005) / w;
      const next = Math.max(floor[i], R[i] * Math.exp(-Math.min(step, 0.4)));
      const c = cells[i]; for (let j = 0; j < c.length; j++) counts[c[j]]--;
      R[i] = next; cellsOf(G, L[i], next, c);
      const h = hot[i]; h.length = 0;
      for (let j = 0; j < c.length; j++) if (++counts[c[j]] > per) h.push(c[j]);
      moved = true;
    }
    if (!moved) break;
  }
  return worst;
}

// Ranges for the lights in `items`, whose `r` holds the plain trim. `amount` blends from that
// trim to the shared one. Writes nothing to the items. Returns {R, L}, or null when sharing
// would leave less light overall than the plain trim.
export function plan(G, items, per, amount, counts) {
  const L = items.filter(it => it.l);
  const R = L.map(it => it.r0);
  share(G, L, R, per, counts);
  let gain = 0; L.forEach((it, i) => { gain += Math.log(R[i] / it.r); });
  if (gain < 0) return null;
  if (amount < 1) {
    for (let i = 0; i < L.length; i++) R[i] = L[i].r * Math.pow(R[i] / L[i].r, amount);
    share(G, L, R, per, counts);
  }
  // a little slack, so that small movements before the next solve do not overflow a cell
  for (let i = 0; i < L.length; i++) if (R[i] < L[i].r0) R[i] = Math.max(Math.min(R[i], 1.5), R[i] * (1 - 0.02 * amount));
  return { L, R };
}
