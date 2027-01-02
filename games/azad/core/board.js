// Hex geometry and the making of boards. The same seed grows the same land.
import { PLAIN, FOREST, MARSH, WATER, WALL, GRID, BLOOM } from './data.js';

export function rng(seed) {
  let s = seed >>> 0 || 0x9e3779b9;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = n => Math.floor(f() * n);
  f.pick = a => a[Math.floor(f() * a.length)];
  f.get = () => s; f.set = v => { s = v >>> 0; };
  return f;
}
export function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = r.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Direction 0 is east; directions turn anticlockwise seen from above (north is -z).
export const DQ = [1, 1, 0, -1, -1, 0], DR = [0, -1, -1, 0, 1, 1];
export const hexDist = (q1, r1, q2, r2) => { const dq = q1 - q2, dr = r1 - r2; return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) >> 1; };

const cache = new Map();
// A rounded field of cells. `rad` is the half-width in cells.
export function geometry(rad) {
  const key = rad;
  if (cache.has(key)) return cache.get(key);
  const Q = [], R = [], idx = new Map();
  const lim = rad * rad * 4 + rad * 2;
  for (let r = -rad; r <= rad; r++) for (let q = -rad - rad; q <= rad + rad; q++) {
    // x2 = 2q + r in half cells; 3 r² keeps the field round
    const x2 = 2 * q + r, d = x2 * x2 + 3 * r * r;
    const hd = hexDist(q, r, 0, 0);
    if (d > lim || hd > rad + 1) continue;
    idx.set(q * 1000 + r, Q.length); Q.push(q); R.push(r);
  }
  const n = Q.length, nb = new Int16Array(n * 6).fill(-1);
  for (let i = 0; i < n; i++) for (let d = 0; d < 6; d++) { const j = idx.get((Q[i] + DQ[d]) * 1000 + R[i] + DR[d]); if (j !== undefined) nb[i * 6 + d] = j; }
  const dist = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) dist[i * n + j] = hexDist(Q[i], R[i], Q[j], R[j]);
  const g = { n, rad, q: Int8Array.from(Q), r: Int8Array.from(R), nb, dist, at: (q, r) => idx.get(q * 1000 + r) ?? -1,
    x: i => Q[i] + R[i] / 2, y: i => R[i] * 0.8660254 };
  g.within = (i, k) => {
    const out = [];
    for (let dr = -k; dr <= k; dr++) for (let dq = Math.max(-k, -dr - k); dq <= Math.min(k, -dr + k); dq++) { const j = idx.get((Q[i] + dq) * 1000 + R[i] + dr); if (j !== undefined) out.push(j); }
    return out;
  };
  g.d = (a, b) => dist[a * n + b];
  // nearest of the six directions from a to b
  g.dir = (a, b) => {
    const dq = Q[b] - Q[a], dr = R[b] - R[a]; let best = 0, bv = -1e9;
    for (let d = 0; d < 6; d++) { const v = 2 * dq * DQ[d] + 2 * dr * DR[d] + dq * DR[d] + dr * DQ[d]; if (v > bv) { bv = v; best = d; } }
    return best;
  };
  g.edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) for (let d = 0; d < 6; d++) if (nb[i * 6 + d] < 0) g.edge[i] = 1;
  cache.set(key, g);
  return g;
}

export const sizeFor = players => (players <= 2 ? 6 : players <= 4 ? 7 : players <= 6 ? 8 : players <= 8 ? 9 : 10);

function nearest(g, x, y) { // x, y in 1/1024 cells
  let best = 0, bd = Infinity;
  for (let i = 0; i < g.n; i++) { const dx = (2 * g.q[i] + g.r[i]) * 512 - x, dy = g.r[i] * 887 - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
  return best;
}

// Smooth integer noise over the cell graph.
function noise(g, r, passes) {
  let a = new Int32Array(g.n); for (let i = 0; i < g.n; i++) a[i] = r.int(1000);
  for (let p = 0; p < passes; p++) {
    const b = new Int32Array(g.n);
    for (let i = 0; i < g.n; i++) { let s = a[i] * 2, c = 2; for (let d = 0; d < 6; d++) { const j = g.nb[i * 6 + d]; if (j >= 0) { s += a[j]; c++; } } b[i] = (s / c) | 0; }
    a = b;
  }
  return a;
}
function rank(a) { const o = [...a.keys()].sort((i, j) => a[i] - a[j] || i - j), out = new Int32Array(a.length); o.forEach((i, k) => { out[i] = ((k * 1000) / a.length) | 0; }); return out; }

// Builds terrain, heights, homes and crux-points. For two players the field is
// mirrored through its centre so neither side is favoured.
export function makeBoard({ seed = 1, board = 0, players = 2, rad = sizeFor(players), style = '' } = {}) {
  const g = geometry(rad), r = rng(seed * 7919 + board * 104729 + players);
  const n = g.n, ter = new Uint8Array(n), hgt = new Int8Array(n), crux = new Uint8Array(n);
  const H = rank(noise(g, r, 3)), F = rank(noise(g, r, 2)), W = rank(noise(g, r, 2));
  const mirror = players === 2;
  const twin = i => g.at(-g.q[i], -g.r[i]);

  const homes = [], spin = mirror ? 0 : r.int(6) * (Math.PI / 3);
  const vec = (i, off = 0) => { const a = Math.PI / 2 + spin + ((i + off) / players) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; };
  const spot = (v, k) => nearest(g, Math.round(v[0] * k * 1024), Math.round(v[1] * k * 1024));
  for (let i = 0; i < players; i++) homes.push(spot(vec(i), rad - 1.5));
  if (mirror) homes[1] = twin(homes[0]);
  const D = (a, b) => g.dist[a * n + b];
  const homeD = i => Math.min(...homes.map(h => D(h, i)));

  const hi = board === 1 ? [560, 800, 930] : board === 2 ? [640, 860, 960] : [620, 850, 965];
  // Lay out one half for duels and mirror it, so shares hold on every seed.
  const half = [...Array(n).keys()].filter(i => !mirror || twin(i) >= i);
  const share = (cells, key, frac, fn) => { cells.sort((i, j) => key[j] - key[i] || i - j); cells.slice(0, Math.round(half.length * frac)).forEach(fn); };
  const Hr = rank(half.map(i => H[i]));
  half.forEach((i, k) => { const h = Hr[k]; hgt[i] = h > hi[2] ? 3 : h > hi[1] ? 2 : h > hi[0] ? 1 : h < 200 ? -1 : 0; });
  const open = f => half.filter(i => ter[i] === PLAIN && homeD(i) > 2 && f(i));
  share(open(i => hgt[i] === -1), W, board === 1 ? 0.05 : 0.08, i => { ter[i] = WATER; });
  share(open(i => hgt[i] === -1), W, 0.07, i => { ter[i] = MARSH; });
  share(open(i => hgt[i] >= 0 && hgt[i] <= 1), F, board === 1 ? 0.12 : 0.18, i => { ter[i] = FOREST; });
  if (board === 2) share(open(i => hgt[i] <= 0), W.map(v => -v), 0.1, i => { ter[i] = BLOOM; });
  // a river across the middle of some boards
  if (board !== 1 && r() < 0.7) {
    let c = nearest(g, -rad * 1024, (r.int(3) - 1) * 900);
    for (let s = 0; s < rad * 3 && c >= 0; s++) {
      if (homeD(c) > 2) { ter[c] = s % 4 === 2 ? MARSH : WATER; hgt[c] = -1; }
      const opts = [0, 0, 1, 5].map(d => g.nb[c * 6 + d]).filter(j => j >= 0);
      c = opts.length ? r.pick(opts) : -1;
      if (mirror && c >= 0 && g.x(c) > 0) break;
    }
  }
  if (mirror) for (let i = 0; i < n; i++) { const j = twin(i); if (j > i) { ter[j] = ter[i]; hgt[j] = hgt[i]; } }

  // crux-points: the centre, one before each home, one between neighbours
  const cruxes = [];
  const addCrux = (c, v) => { if (c < 0 || cruxes.some(o => D(o, c) < 2) || homeD(c) < 2) return false; crux[c] = v; cruxes.push(c); return true; };
  const centre = g.at(0, 0);
  addCrux(centre, 2);
  if (mirror) {
    for (const [off, k] of [[0.5, 0.62], [0.24, 0.5]]) { const c = spot(vec(0, off), rad * k); if (addCrux(c, 1)) addCrux(twin(c), 1); }
  } else {
    // one crux on each border, and for small tables one before each home, all at equal walking distance
    const ring = (off, want) => {
      for (let i = 0; i < players; i++) {
        const v = vec(i, off), j = (i + 1) % players; let best = -1, bv = 1e9;
        for (let c = 0; c < n; c++) {
          if (homeD(c) < want || cruxes.some(o => D(o, c) < 2)) continue;
          const dx = g.x(c) - v[0] * (rad - 1.5 - want * 0.8), dy = g.y(c) - v[1] * (rad - 1.5 - want * 0.8);
          const cost = (off ? Math.abs(D(c, homes[i]) - D(c, homes[j])) * 4 + (D(c, homes[i]) - want) * 2 : (D(c, homes[i]) - want) * 4) + Math.hypot(dx, dy);
          if (cost < bv) { bv = cost; best = c; }
        }
        addCrux(best, 1);
      }
    };
    if (players <= 4) { ring(0, 3); ring(0.5, 4); } else ring(0.5, 3);
  }

  // clear the homes and cruxes
  for (let i = 0; i < n; i++) {
    const hd = homeD(i);
    if (hd <= 1) { ter[i] = PLAIN; hgt[i] = board === 1 ? 1 : 0; }
    else if (hd === 2 && (ter[i] === WATER || ter[i] === MARSH)) { ter[i] = PLAIN; hgt[i] = Math.max(0, hgt[i]); }
  }
  for (const c of cruxes) { ter[c] = PLAIN; if (hgt[c] < 0) hgt[c] = 0; if (c === centre) hgt[c] = Math.max(hgt[c], board === 1 ? 2 : 1); }

  // grid-ways from each home toward the centre
  if (board !== 2) for (const h of homes) {
    let c = h;
    for (let s = 0; s < rad && c !== centre; s++) {
      let best = -1;
      for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && (best < 0 || D(j, centre) < D(best, centre) || (mirror && h === homes[1] && D(j, centre) === D(best, centre)))) best = j; }
      c = best;
      if (!crux[c] && D(c, h) > 1 && (board === 1 || s % 2 === 0)) { ter[c] = GRID; if (hgt[c] < 0) hgt[c] = 0; }
    }
  }
  // ramparts ring each home on the Board of Form, with a gate on the grid-way
  if (board === 1 || style === 'enclave') for (const h of homes) {
    const face = g.dir(h, centre);
    for (let i = 0; i < n; i++) if (D(i, h) === 2 && !crux[i]) {
      const d = g.dir(h, i);
      if (d !== face && ter[i] !== GRID && (d + 6 - face) % 6 !== 3) { ter[i] = WALL; hgt[i] = Math.max(hgt[i], 0); }
    }
    for (const c of cruxes) if (c !== centre && D(c, h) <= rad) { const j = g.nb[c * 6 + g.dir(c, centre)]; if (j >= 0 && !crux[j] && ter[j] === PLAIN) ter[j] = WALL; }
  }
  if (mirror) for (let i = 0; i < n; i++) { const j = twin(i); if (j > i) { ter[j] = ter[i]; hgt[j] = hgt[i]; } }
  // no cliff higher than one step between neighbours where it would wall off a crux
  for (const c of cruxes) for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && ter[j] === WATER) ter[j] = MARSH; }
  connect(g, ter, homes.concat(cruxes));
  return { g, rad, ter, hgt, crux, homes, cruxes };
}

// Make sure every home and crux can be walked to.
function connect(g, ter, must) {
  for (let tries = 0; tries < 20; tries++) {
    const seen = new Uint8Array(g.n), st = [must[0]]; seen[must[0]] = 1;
    while (st.length) { const c = st.pop(); for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && !seen[j] && ter[j] !== WATER) { seen[j] = 1; st.push(j); } } }
    const lost = must.find(c => !seen[c]);
    if (lost === undefined) return;
    let c = lost;
    while (!seen[c]) { if (ter[c] === WATER) ter[c] = MARSH; let best = c; for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && g.dist[j * g.n + must[0]] < g.dist[best * g.n + must[0]]) best = j; } if (best === c) break; c = best; }
  }
}
