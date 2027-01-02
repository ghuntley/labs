// The house on Ash Tree Lane from outside, and the windows of every room.
import { PROPS } from './props.js';
import { rng } from '../util.js';

const PI = Math.PI;
const TRIM = '#e4e0d6', SHUTTER = '#26352f', SIDING = '#b4b0a8';

// ---------------------------------------------------------------- windows from inside
export function windowSize(kind, r) {
  if (kind === 'tall') return { w: 1.0, y0: 3, y1: Math.min(9, r.h - 1.5) };
  if (r.style === 'loft' || r.style === 'diner' || r.style === 'office') return { w: 1.0, y0: 0.8, y1: Math.min(r.h - 0.4, 2.7) };
  return { w: 0.62, y0: 0.95, y1: 2.35 };
}
const TOWN = new Set(['loft', 'diner', 'office', 'tattoo', 'records', 'hospital', 'motel', 'flat', 'studio', 'school']);
const DRAPES = { home: '#8a7a68', living: '#7d6a58', bedroom: '#6d7484', kids: '#a08a60', foyer: '#a08060', motel: '#7a5a3a', ward: '#8a8a78', command: '#7d6a58' };

export function innerWindow(m, r, w, S, env, out) {
  const yaw = Math.atan2(-w.nx, -w.nz), tall = w.kind === 'tall', { w: ww, y0, y1 } = windowSize(w.kind, r), h = y1 - y0;
  const day = env.daylight ?? 0;
  m.at(w.x, r.y, w.z, yaw);
  if (tall) {
    m.pane(1, 1); m.paneQuad(-ww, y0, ww, y1, 0.02);
    // pointed head
    const a = m.v(-ww, y1, 0.02, 0, 0, 1, 0, 1), b = m.v(ww, y1, 0.02, 0, 0, 1, 1, 1), c = m.v(0, y1 + 1.3, 0.02, 0, 0, 1, 0.5, 1.2); m.tri(a, b, c);
    m.set('rock', '#8a8274');
    for (const s of [-1, 1]) { m.box(s * (ww + 0.12) - 0.14, y0 - 0.2, 0, s * (ww + 0.12) + 0.14, y1, 0.25, 16); m.tube([[s * (ww + 0.12), y1, 0.12], [s * ww * 0.75, y1 + 0.8, 0.12], [0, y1 + 1.5, 0.12]], 0.15, 6); }
    m.box(-ww - 0.3, y0 - 0.3, 0, ww + 0.3, y0, 0.32, 16); m.box(-0.05, y0, 0, 0.05, y1 + 1.2, 0.08, 16);
  } else {
    const trim = S.trim || (r.style === 'loft' || r.style === 'office' ? '#2c2e30' : '#b8b2a4');
    m.pane(w.kind === 'boarded' ? 0.8 : 1, TOWN.has(r.style) ? 0.3 : 0); m.paneQuad(-ww, y0, ww, y1, 0.015);
    m.set(null, trim, { rough: 0.45 });
    // casing, stool and apron
    m.box(-ww - 0.11, y0, 0, -ww, y1 + 0.11, 0.09, 16); m.box(ww, y0, 0, ww + 0.11, y1 + 0.11, 0.09, 16);
    m.box(-ww - 0.14, y1, 0, ww + 0.14, y1 + 0.13, 0.1, 16); m.box(-ww - 0.16, y1 + 0.13, 0, ww + 0.16, y1 + 0.16, 0.12, 16);
    m.box(-ww - 0.16, y0 - 0.04, 0, ww + 0.16, y0, 0.16, 16); m.box(-ww - 0.1, y0 - 0.14, 0, ww + 0.1, y0 - 0.04, 0.05, 16);
    // sash and glazing bars
    const mid = y0 + h / 2, cols = ww > 0.8 ? 3 : 2, rows = ww > 0.8 ? 2 : 3;
    m.box(-ww, mid - 0.03, 0.01, ww, mid + 0.03, 0.07, 16);
    for (const s of [-1, 1]) m.box(s * ww - (s > 0 ? 0.04 : 0), y0, 0.01, s * ww + (s < 0 ? 0.04 : 0), y1, 0.06, 16);
    m.box(-ww, y0, 0.01, ww, y0 + 0.05, 0.06, 16); m.box(-ww, y1 - 0.04, 0.01, ww, y1, 0.06, 16);
    for (let i = 1; i < cols; i++) { const x = -ww + 2 * ww * i / cols; m.box(x - 0.012, y0, 0.015, x + 0.012, y1, 0.045, 16); }
    for (let k = 0; k < 2; k++) for (let i = 1; i < rows; i++) { const y = y0 + (k + i / rows) * h / 2; m.box(-ww, y - 0.012, 0.015, ww, y + 0.012, 0.045, 16); }
    if (w.kind === 'boarded') { m.set('planks'); for (let k = 0; k < 4; k++) { m.at(0, y0 + 0.2 + k * 0.36, 0.12, 0, 1, 0, (k % 2 ? 0.12 : -0.09)); m.box(-ww - 0.2, -0.11, 0, ww + 0.2, 0.11, 0.03, 0); m.pop(); } }
    if (w.kind === 'barred') { m.set(null, '#222222', { metal: 0.8, rough: 0.5 }); for (let k = -2; k <= 2; k++) m.box(k * 0.24 - 0.015, y0, 0.1, k * 0.24 + 0.015, y1, 0.13, 0); m.box(-ww, mid - 0.015, 0.1, ww, mid + 0.015, 0.13, 0); }
    if (r.style === 'office' || r.style === 'hospital') { m.set(null, '#c8c4b8'); for (let y = y1 - 0.08; y > y1 - h * 0.35; y -= 0.06) m.box(-ww, y, 0.08, ww, y + 0.035, 0.1, 16); }
    if (DRAPES[r.style] && PROPS.curtain && w.kind === true) m.add(PROPS.curtain, DRAPES[r.style]);
  }
  m.pop();
  if (w.kind !== 'boarded' && (day > 0.15 || tall)) out.push({ x: w.x, y: r.y, z: w.z, nx: -w.nx, nz: -w.nz, w: ww, y0, y1, tall, depth: Math.min(w.nx ? r.w : r.d, 8) });
}

// ---------------------------------------------------------------- doorways
const LEAVES = { home: '#cfc9bb', bedroom: '#cfc9bb', kids: '#cfc9bb', study: '#cfc9bb', motel: '#6a4a34', flat: '#5e4e3e', studio: '#5e4e3e', hallway: '#4a3a2c', office: '#8a7a64', hospital: '#9aa8a4', asylum: '#5a6058', ward: '#8a8a7c' };
// A cased opening through a thick wall: architraves on both faces, a panelled reveal, a threshold.
export function doorway(m, L, d, r, S, STYLES) {
  const alongZ = d.axis === 'z', w = (alongZ ? r.w : r.d) / 2, dep = (alongZ ? r.d : r.w) / 2, h = r.h;
  const trim = S.trim || '#6e665a', A = L.rooms[d.a], B = L.rooms[d.b];
  m.at(r.cx, r.y, r.cz, alongZ ? 0 : PI / 2);
  // local x across the opening, local z through it
  const side = s => { const o = L.roomAt(r.cx + (alongZ ? 0 : s * (dep + 0.5)), r.cz + (alongZ ? s * (dep + 0.5) : 0)); return o || (s > 0 ? B : A); };
  const Z = (s, a, b) => (s > 0 ? [a, b] : [-b, -a]);
  const box = (x0, y0, x1, y1, s, a, b, skip = 0) => { const [z0, z1] = Z(s, a, b); m.box(x0, y0, z0, x1, y1, z1, skip); };
  m.set(null, trim, { rough: 0.55, gain: 0.62, ao: 0.8 });
  m.box(-w, 0, -dep, -w + 0.025, h, dep, 4 | 8 | 1); m.box(w - 0.025, 0, -dep, w, h, dep, 4 | 8 | 2); m.box(-w, h - 0.025, -dep, w, h, dep, 8);
  if (dep > 0.3) { // sunk panels in the reveal
    m.set(null, trim, { rough: 0.6, gain: 0.5, ao: 0.7 });
    const n = Math.max(1, Math.round(dep * 2)), seg = dep * 2 / n;
    for (let i = 0; i < n; i++) { const z0 = -dep + i * seg + 0.16, z1 = z0 + seg - 0.32;
      for (const [y0, y1] of [[0.3, 0.95], [1.15, h - 0.25]]) { m.box(-w + 0.025, y0, z0, -w + 0.032, y1, z1, 1); m.box(w - 0.032, y0, z0, w - 0.025, y1, z1, 2); }
      m.box(-w + 0.2, h - 0.032, z0, w - 0.2, h - 0.025, z1, 8); }
  }
  m.set('wood', '#6a5040', { gain: 1.2 }); m.box(-w, 0, -0.12, w, 0.012, 0.12, 4);
  for (const s of [-1, 1]) {
    const o = side(s); if (o.out) continue;
    const T2 = STYLES[o.style]?.trim || trim, c = 0.13, back = s > 0 ? 16 : 32;
    m.set(null, T2, { rough: 0.55, gain: 0.68 });
    for (const e of [-1, 1]) {
      const x0 = e < 0 ? -w - c : w - 0.025, x1 = e < 0 ? -w + 0.025 : w + c;
      box(x0, 0, x1, h, s, dep, dep + 0.035, back | 4);
      box(x0 - 0.01, 0, x1 + 0.01, 0.22, s, dep, dep + 0.05, back | 4); // plinth block
      const b0 = e < 0 ? x0 : x1 - 0.03; box(b0, 0.22, b0 + 0.03, h, s, dep + 0.035, dep + 0.05, back);
    }
    if (o.h > h + 0.25) { box(-w - c, h - 0.025, w + c, h + 0.16, s, dep, dep + 0.04, back); box(-w - c - 0.04, h + 0.16, w + c + 0.04, h + 0.21, s, dep, dep + 0.07, back); }
    else box(-w - c, h - 0.025, w + c, h + 0.1, s, dep, dep + 0.04, back);
  }
  if (d.shut) { // closed doors, seen from inside
    const s = side(1).out ? -1 : 1;
    m.at(0, 0, s * (dep - 0.12), s > 0 ? 0 : PI);
    m.set(null, '#1a1816'); m.box(-w, 0, -0.08, w, h, -0.05, 16);
    for (const e of [-1, 1]) {
      const a = e < 0 ? -w : 0.008, b = e < 0 ? -0.008 : w;
      m.set(null, d.front ? '#5a1f1c' : '#cfc9bb', { rough: 0.45, gain: 0.75 }); m.box(a, 0, -0.05, b, h, 0, 20);
      m.set(null, d.front ? '#4a1916' : '#c2bcad', { rough: 0.45, gain: 0.75 }); for (const [p, q] of [[0.25, 1.0], [1.2, h - 0.25]]) m.box(a + 0.16, p, 0, b - 0.16, q, 0.02, 16);
      m.set(null, '#a8843e', { metal: 1, rough: 0.35 }); m.sphere(e * 0.08, 1.0, 0.04, 0.035, 6);
    }
    m.pop();
  }
  // a pair of leaves folded back into the reveal
  const leaf = LEAVES[A.style] || LEAVES[B.style];
  if (leaf && !A.out && !B.out && w <= 1.1 && dep >= 0.45 && !d.window) {
    const lw = Math.min(w - 0.05, dep * 2 - 0.08);
    for (const e of [-1, 1]) {
      const x = e * (w - 0.06), z0 = -dep + 0.04, z1 = z0 + lw, top = h - 0.05;
      m.set(null, leaf, { rough: 0.5, gain: 0.7, ao: 0.85 }); m.box(x - 0.022, 0.015, z0, x + 0.022, top, z1, 0);
      m.set(null, leaf, { rough: 0.5, gain: 0.6, ao: 0.8 });
      const f = x - e * 0.022, g = f - e * 0.01;
      for (const [y0, y1] of [[0.22, 0.95], [1.15, top - 0.18]]) m.box(Math.min(f, g), y0, z0 + 0.13, Math.max(f, g), y1, z1 - 0.13, 0);
      m.set(null, '#a8843e', { metal: 1, rough: 0.35 }); m.sphere(f - e * 0.05, 1.0, z1 - 0.08, 0.03, 6);
    }
  }
  m.pop();
}

// ---------------------------------------------------------------- the outside
function outerWindow(m, x, y, z, yaw, lit, o = {}) {
  const w = o.w || 0.55, h = o.h || 1.5;
  m.at(x, y, z, yaw);
  m.pane(1, lit ? 0.7 : 0.8); m.paneQuad(-w, 0, w, h, 0.02);
  m.set(null, TRIM, { rough: 0.5 });
  m.box(-w - 0.12, -0.02, 0, -w, h + 0.12, 0.1, 16); m.box(w, -0.02, 0, w + 0.12, h + 0.12, 0.1, 16);
  m.box(-w - 0.15, h, 0, w + 0.15, h + 0.16, 0.12, 16); m.box(-w - 0.18, h + 0.16, 0, w + 0.18, h + 0.2, 0.15, 16);
  m.box(-w - 0.17, -0.08, 0, w + 0.17, 0, 0.16, 16);
  m.box(-w, h / 2 - 0.03, 0.02, w, h / 2 + 0.03, 0.07, 16);
  for (const s of [-1, 1]) m.box(s * w - (s > 0 ? 0.04 : 0), 0, 0.02, s * w + (s < 0 ? 0.04 : 0), h, 0.06, 16);
  m.box(-w, 0, 0.02, w, 0.05, 0.06, 16);
  for (let i = 1; i < 3; i++) { const u = -w + 2 * w * i / 3; m.box(u - 0.012, 0, 0.02, u + 0.012, h, 0.05, 16); }
  for (const f of [0.25, 0.75]) m.box(-w, h * f - 0.012, 0.02, w, h * f + 0.012, 0.05, 16);
  if (o.shutters !== false) {
    m.set(null, SHUTTER, { rough: 0.6 });
    for (const s of [-1, 1]) {
      const a = s * (w + 0.14), b = s * (w + 0.62), x0 = Math.min(a, b), x1 = Math.max(a, b);
      m.box(x0, 0, 0.01, x1, h, 0.04, 16);
      m.box(x0, 0, 0.04, x0 + 0.06, h, 0.065, 16); m.box(x1 - 0.06, 0, 0.04, x1, h, 0.065, 16);
      for (const f of [0, 0.5, 1]) m.box(x0, f * (h - 0.08), 0.04, x1, f * (h - 0.08) + 0.08, 0.065, 16);
      for (let v = 0.12; v < h - 0.1; v += 0.09) if (Math.abs(v - h / 2) > 0.08) m.quad([x0 + 0.06, v, 0.06], [x1 - x0 - 0.12, 0, 0], [0, 0.07, -0.02]);
    }
  }
  m.pop();
}

// A sloping slab of roof from eave edge (a->b) up to ridge edge (d->c).
function slope(m, a, b, c, d, t = 0.16) {
  const ux = b[0] - a[0], uz = b[2] - a[2], len = Math.hypot(ux, uz), run = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
  const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1); nx /= l; ny /= l; nz /= l;
  m.set('roof', '#8a8c90', { scale: 2.2 });
  const s = 1 / 2.2, along = p => ((p[0] - a[0]) * ux + (p[2] - a[2]) * uz) / len;
  const V = (p, v) => m.v(p[0], p[1], p[2], nx, ny, nz, along(p) * s, -v * s);
  const i = V(a, 0), j = V(b, 0), k = V(c, run), q = V(d, run);
  const flip = ((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])) * nx + ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) * ny + ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * nz < 0;
  flip ? m.quadI(i, q, k, j) : m.quadI(i, j, k, q);
  const dn = p => [p[0], p[1] - t, p[2]], mid = [(a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2], away = (p, r) => [(p[0] + r[0]) / 2 - mid[0], 0, (p[2] + r[2]) / 2 - mid[2]];
  m.set(null, TRIM, { rough: 0.6 });
  m.face(dn(a), dn(b), dn(c), dn(d), [0, -1, 0]);
  m.face(a, b, dn(b), dn(a), away(a, b)); m.face(a, d, dn(d), dn(a), away(a, d)); m.face(b, c, dn(c), dn(b), away(b, c));
}

function column(m, x, z, y0, y1) {
  m.set(null, TRIM, { rough: 0.5 });
  m.box(x - 0.17, y0, z - 0.17, x + 0.17, y0 + 0.5, z + 0.17); m.box(x - 0.2, y0 + 0.5, z - 0.2, x + 0.2, y0 + 0.56, z + 0.2, 0);
  m.cyl(x, y0 + 0.56, z, 0.13, 0.11, y1 - y0 - 0.76, 12, 0);
  m.cyl(x, y1 - 0.2, z, 0.12, 0.17, 0.1, 12, 0); m.box(x - 0.19, y1 - 0.1, z - 0.19, x + 0.19, y1, z + 0.19, 0);
}
function railing(m, x0, z0, x1, z1, y) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 0.16); if (n < 2) return;
  m.set(null, TRIM, { rough: 0.55 });
  m.at(x0, y, z0, Math.atan2(-(z1 - z0), x1 - x0));
  m.box(0, 0.85, -0.05, len, 0.92, 0.05, 0); m.box(0, 0.1, -0.03, len, 0.16, 0.03, 0);
  for (let i = 1; i < n; i++) { const u = i * len / n; m.box(u - 0.02, 0.16, -0.02, u + 0.02, 0.85, 0.02, 12); }
  m.pop();
}

export function buildHouse(m, L, env, patch = m, detail = 0) {
  const H = L.house, R = rng(11), top = 6.4, W = H.x1 - H.x0, D = H.z1 - H.z0, zm = (H.z0 + H.z1) / 2;
  const night = env.night && !env.dark && !L.spec.dark, dusk = env.dusk;
  const lit = () => (night ? R() < 0.6 : dusk ? R() < 0.3 : false);
  const P = H.porch;
  // openings through the shell
  const gaps = L.links.filter(d => d.room !== undefined && (L.rooms[d.a].out || L.rooms[d.b].out)).map(d => ({ ...L.rooms[d.room], link: d }));

  const side = (x0, z0, ux, uz, len, nx, nz) => {
    const yaw = Math.atan2(nx, nz);
    const at = s => [x0 + ux * s, z0 + uz * s];
    m.at(x0, 0, z0, Math.atan2(-uz, ux));
    // local +x runs along the wall; local z may point either way, so work with signed depth
    const o = (Math.sin(Math.atan2(-uz, ux)) * nx + Math.cos(Math.atan2(-uz, ux)) * nz) > 0 ? 1 : -1;
    const B = (s0, y0, s1, y1, d0, d1, skip = 0) => m.box(s0, y0, Math.min(o * d0, o * d1), s1, y1, Math.max(o * d0, o * d1), skip);
    const holes = [];
    for (const g of gaps) {
      const cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2, off = (cx - x0) * nx + (cz - z0) * nz; if (off > 0 || off < -1.2) continue;
      const s = (cx - x0) * ux + (cz - z0) * uz, hw = (ux ? g.w : g.d) / 2; holes.push({ s0: s - hw, s1: s + hw, h: g.h, g });
    }
    // the hallway that is not there from outside: its patch of wall is drawn only from the yard
    const hall = L.named.hall;
    if (hall && nz < 0) { const a = (hall.cx - x0) * ux; holes.push({ s0: a - hall.w / 2, s1: a + hall.w / 2, h: 0, secret: hall.h }); }
    holes.sort((a, b) => a.s0 - b.s0);
    let s = 0;
    const wall = (a, b, y0, y1) => { if (b - a < 0.01) return; m.set('siding', SIDING, { gain: 1.25 }); const n = [0, 0, o]; m.face([a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0], n); };
    for (const h of [...holes, { s0: len, s1: len, h: 0 }]) {
      wall(s, h.s0, 0, top);
      if (h.secret) {
        wall(h.s0, h.s1, h.secret, top);
        const z0p = Math.min(0, o * 0.06), z1p = Math.max(0, o * 0.06), z0q = Math.min(0, o * 0.09), z1q = Math.max(0, o * 0.09);
        patch.at(x0, 0, z0, Math.atan2(-uz, ux));
        patch.set('siding', SIDING, { gain: 1.25 }); patch.face([h.s0, 0, 0], [h.s1, 0, 0], [h.s1, h.secret, 0], [h.s0, h.secret, 0], [0, 0, o]);
        patch.set('brick', '#7a6a64'); patch.box(h.s0, -0.2, z0p, h.s1, 0.55, z1p, 4); patch.set(null, TRIM, { rough: 0.6 }); patch.box(h.s0, 0.55, z0q, h.s1, 0.68, z1q, 0);
        patch.pop();
      }
      if (h.s0 > s) { m.set('brick', '#7a6a64'); B(s, -0.2, h.s0, 0.55, 0, 0.06, 4); m.set(null, TRIM, { rough: 0.6 }); B(s, 0.55, h.s0, 0.68, 0, 0.09, 0); }
      if (h.h) {
        wall(h.s0, h.s1, h.h, top);
        m.set(null, TRIM, { rough: 0.5 });
        B(h.s0 - 0.16, 0, h.s0, h.h + 0.2, 0, 0.1); B(h.s1, 0, h.s1 + 0.16, h.h + 0.2, 0, 0.1); B(h.s0 - 0.22, h.h, h.s1 + 0.22, h.h + 0.24, 0, 0.13); B(h.s0 - 0.26, h.h + 0.24, h.s1 + 0.26, h.h + 0.3, 0, 0.17);
        if (h.g.link.glazed) { /* filled in by stage.js */ }
        else if (h.g.link.shut) { // a pair of doors, closed
          const c = h.g.link.front ? '#5a1f1c' : '#d8d2c4', c2 = h.g.link.front ? '#4a1916' : '#c8c2b4', mid = (h.s0 + h.s1) / 2, lw = (h.s1 - h.s0) / 2;
          m.set(null, '#1a1816'); B(h.s0, 0, h.s1, h.h, -0.2, -0.17);
          for (const e of [0, 1]) {
            const a = h.s0 + e * lw + 0.01, b = a + lw - 0.02;
            m.set(null, c, { rough: 0.4 }); B(a, 0.02, b, h.h, -0.17, -0.11, 0);
            m.set(null, c2, { rough: 0.4 }); for (const [p, q] of [[0.25, 1.0], [1.2, 2.3]]) B(a + 0.16, p, b - 0.16, q, -0.11, -0.09, 0);
            m.set(null, '#b08a40', { metal: 1, rough: 0.3 }); m.sphere(mid + (e ? 0.08 : -0.08), 1.0, -o * 0.07, 0.04, 6);
          }
        } else if (h.g.link.window) { // a tall casement standing open
          for (const e of [-1, 1]) { const hinge = e < 0 ? h.s0 : h.s1; m.at(hinge, 0, o * 0.1, (e < 0 ? -1 : 1) * o * 1.9); const sg = e < 0 ? 1 : -1, a = Math.min(0, sg), b = Math.max(0, sg);
            m.set(null, TRIM); m.box(a, 0.05, -0.03, b, 0.5, 0.03, 0); m.box(a, h.h - 0.1, -0.03, b, h.h, 0.03, 0); m.box(a, 0.5, -0.03, a + 0.07, h.h, 0.03); m.box(b - 0.07, 0.5, -0.03, b, h.h, 0.03); m.box((a + b) / 2 - 0.015, 0.5, -0.02, (a + b) / 2 + 0.015, h.h, 0.02);
            for (let y = 0.95; y < h.h - 0.2; y += 0.45) m.box(a, y, -0.02, b, y + 0.03, 0.02, 0);
            m.pop(); }
        } else { // panelled leaves folded back against the jambs
          for (const e of [-1, 1]) { const hinge = e < 0 ? h.s0 + 0.06 : h.s1 - 0.06; m.at(hinge, 0, -o * 0.02, (e < 0 ? 1 : -1) * o * 1.5708); const sg = e < 0 ? 1 : -1, a = Math.min(0, sg * 0.95), b = Math.max(0, sg * 0.95);
            m.set(null, h.g.link.front ? '#5a1f1c' : '#d8d2c4', { rough: 0.4 }); m.box(a, 0.02, -0.03, b, h.h - 0.05, 0.03, 0);
            m.set(null, h.g.link.front ? '#4a1916' : '#c8c2b4', { rough: 0.4 }); for (const [p, q] of [[0.25, 1.0], [1.2, 2.2]]) m.box(a + 0.15, p, -0.045, b - 0.15, q, 0.045, 0);
            m.set(null, '#b08a40', { metal: 1, rough: 0.3 }); m.sphere(sg * 0.85, 1.0, 0, 0.07, 6); m.pop(); }
        }
      }
      s = h.s1;
    }
    m.set(null, TRIM, { rough: 0.55 });
    B(-0.04, 0.68, 0.2, top, 0, 0.05); B(len - 0.2, 0.68, len + 0.04, top, 0, 0.05); // corner boards
    B(0, top - 0.35, len, top, 0, 0.08); B(0, 3.25, len, 3.4, 0, 0.04); // frieze and belt course
    m.pop();
    // upper windows in a steady rhythm, lower ones where the rooms have them
    const n = Math.round(len / 4.3);
    for (let i = 0; i < n; i++) { const u = (i + 0.5) * len / n, [x, z] = at(u); if (nx < 0 && Math.abs(z - H.chimney) < 1.8) continue; outerWindow(m, x, 4.0, z, yaw, lit()); }
    for (const r of L.rooms) for (const w of r.wins || []) {
      if (w.nx !== nx || w.nz !== nz) continue;
      const u = (w.x - x0) * ux + (w.z - z0) * uz; if (holes.some(h => u > h.s0 - 1.4 && u < h.s1 + 1.4)) continue;
      const [x, z] = at(u); outerWindow(m, x, 1.0, z, yaw, night && r.lit !== false, { w: 0.6, h: 1.4 });
    }
  };
  side(H.x0, H.z1, 1, 0, W, 0, 1); side(H.x1, H.z0, -1, 0, W, 0, -1); side(H.x0, H.z0, 0, 1, D, -1, 0); side(H.x1, H.z1, 0, -1, D, 1, 0);

  // main roof
  const rh = 5.2, o = 0.55, k = rh / (D / 2), ey = top - o * k + 0.12, ry = top + rh + 0.12;
  slope(m, [H.x0 - o, ey, H.z1 + o], [H.x1 + o, ey, H.z1 + o], [H.x1 + o, ry, zm], [H.x0 - o, ry, zm]);
  slope(m, [H.x1 + o, ey, H.z0 - o], [H.x0 - o, ey, H.z0 - o], [H.x0 - o, ry, zm], [H.x1 + o, ry, zm]);
  m.set('roof', '#5a5c60'); m.box(H.x0 - o, ry - 0.05, zm - 0.15, H.x1 + o, ry + 0.08, zm + 0.15, 4);
  for (const [x, s] of [[H.x0, -1], [H.x1, 1]]) {
    m.set('siding', SIDING, { gain: 1.25 }); m.face3([x, top, H.z0], [x, top, H.z1], [x, top + rh, zm], [s, 0, 0]);
    // attic vent
    m.at(x, top + 2.6, zm, s * PI / 2); m.set(null, TRIM); m.box(-0.5, -0.6, 0, 0.5, 0.6, 0.08, 16); m.set(null, '#1c1c1c'); m.box(-0.38, -0.48, 0.08, 0.38, 0.48, 0.09, 16);
    m.set(null, TRIM); for (let y = -0.42; y < 0.45; y += 0.12) m.quad([-0.38, y, 0.12], [0.76, 0, 0], [0, 0.08, -0.03]); m.pop();
  }
  // gutters and downpipes
  m.set(null, '#cfccc4', { rough: 0.4, metal: 0.3 });
  for (const z of [H.z1 + o + 0.06, H.z0 - o - 0.06]) m.box(H.x0 - o, ey - 0.2, z - 0.07, H.x1 + o, ey - 0.06, z + 0.07, 0);
  for (const x of [H.x0 + 0.35, H.x1 - 0.35]) for (const [z, s] of [[H.z1, 1], [H.z0, -1]]) m.tube([[x, ey - 0.15, z + s * (o + 0.06)], [x, ey - 0.6, z + s * 0.12], [x, 0.2, z + s * 0.12], [x, 0.05, z + s * 0.4]], 0.05, 6);

  // a cross gable over the front
  const gx = H.x0 + 9, gw = 4.2, gh = 3.6, gz = H.z1, back = gz - gh / k - 0.4;
  m.set('siding', SIDING, { gain: 1.25 }); m.face3([gx - gw, top, gz], [gx + gw, top, gz], [gx, top + gh, gz], [0, 0, 1]);
  for (const s of [-1, 1]) slope(m, [gx + s * (gw + 0.5), top - 0.3, gz + 0.5], [gx + s * (gw + 0.5), top - 0.3, gz - 1.5], [gx, top + gh + 0.15, back], [gx, top + gh + 0.15, gz + 0.5]);
  m.at(gx, top + 1.3, gz, 0); m.at(0, 0, 0.02, 0, 1, PI / 2); m.set(null, TRIM); m.cyl(0, -0.02, 0, 0.62, 0.62, 0.1, 20); m.pane(1, night ? 0.7 : 0.8); m.cyl(0, 0.08, 0, 0.5, 0.5, 0.01, 20); m.pop();
  m.set(null, TRIM); m.box(-0.02, -0.5, 0.1, 0.02, 0.5, 0.14, 16); m.box(-0.5, -0.02, 0.1, 0.5, 0.02, 0.14, 16); m.pop();
  // dormers
  const dormer = (x, s) => {
    const zf = (s > 0 ? H.z1 : H.z0) - s * 1.6, yb = top + 1.6 * k, w = 1.1, h = 1.9, dep = 5;
    m.at(x, yb, zf, s > 0 ? 0 : PI);
    m.set('siding', SIDING, { gain: 1.25 }); m.face([-w, -0.3, 0], [w, -0.3, 0], [w, h, 0], [-w, h, 0], [0, 0, 1]); m.face3([-w, h, 0], [w, h, 0], [0, h + 0.9, 0], [0, 0, 1]);
    for (const e of [-1, 1]) m.face3([e * w, -0.3, 0], [e * w, h, -dep], [e * w, h, 0], [e, 0, 0]);
    for (const e of [-1, 1]) slope(m, [e * (w + 0.3), h - 0.15, 0.3], [e * (w + 0.3), h - 0.15, -dep - 1], [0, h + 1.05, -dep - 2], [0, h + 1.05, 0.3], 0.12);
    outerWindow(m, 0, 0.35, 0, 0, lit(), { w: 0.5, h: 1.3, shutters: false });
    m.pop();
  };
  dormer(H.x0 + 17, 1); dormer(H.x0 + 22, 1); dormer(H.x0 + 7, -1); dormer(H.x0 + 18, -1);

  // chimney breast on the west gable
  const cz = H.chimney; m.set('brick', '#8a746c');
  m.box(H.x0 - 0.8, -0.2, cz - 1.1, H.x0, 3.6, cz + 1.1, 6);
  m.face([H.x0 - 0.8, 3.6, cz - 1.1], [H.x0 - 0.8, 3.6, cz + 1.1], [H.x0 - 0.8, 4.4, cz + 0.6], [H.x0 - 0.8, 4.4, cz - 0.6], [-1, 0, 0]);
  for (const s of [-1, 1]) m.face([H.x0 - 0.8, 3.6, cz + s * 1.1], [H.x0, 3.6, cz + s * 1.1], [H.x0, 4.4, cz + s * 0.6], [H.x0 - 0.8, 4.4, cz + s * 0.6], [0, 0.5, s]);
  m.box(H.x0 - 0.8, 4.4, cz - 0.6, H.x0 + 0.5, ry + 1.3, cz + 0.6); m.box(H.x0 - 0.9, ry + 1.0, cz - 0.7, H.x0 + 0.6, ry + 1.2, cz + 0.7, 0);
  m.set(null, '#7a4a38'); for (const s of [-0.25, 0.25]) m.cyl(H.x0 - 0.15, ry + 1.3, cz + s, 0.16, 0.13, 0.45, 10);

  // the porch
  const { x0, x1, z1, h } = P, door = P.door;
  m.set('planks', '#8a847c', { gain: 1.3 }); m.box(x0, -0.1, H.z1, x1, 0.04, z1);
  m.set(null, TRIM); m.box(x0 - 0.03, -0.1, z1, x1 + 0.03, 0.03, z1 + 0.04);
  const posts = [x0 + 0.2, (x0 + door - 1.6) / 2, door - 1.6, x1 - 0.2];
  for (const x of posts) column(m, x, z1 - 0.2, 0.04, h);
  for (let i = 0; i < posts.length - 1; i++) if (!(posts[i] < door && posts[i + 1] > door)) railing(m, posts[i] + 0.17, z1 - 0.2, posts[i + 1] - 0.17, z1 - 0.2, 0.04);
  railing(m, x0 + 0.2, H.z1 + 0.1, x0 + 0.2, z1 - 0.37, 0.04); railing(m, x1 - 0.2, H.z1 + 0.1, x1 - 0.2, z1 - 0.37, 0.04);
  m.set(null, TRIM, { rough: 0.55 });
  m.box(x0 - 0.05, h, z1 - 0.35, x1 + 0.05, h + 0.3, z1 - 0.05, 0); m.box(x0 + 0.05, h, H.z1, x0 + 0.35, h + 0.3, z1 - 0.3, 0); m.box(x1 - 0.35, h, H.z1, x1 - 0.05, h + 0.3, z1 - 0.3, 0);
  m.set(null, '#a9bcc0', { rough: 0.7 }); m.quad([x0, h + 0.28, H.z1], [x1 - x0, 0, 0], [0, 0, z1 - H.z1]);
  slope(m, [x0 - 0.4, h + 0.32, z1 + 0.4], [x1 + 0.4, h + 0.32, z1 + 0.4], [x1 + 0.4, h + 0.85, H.z1], [x0 - 0.4, h + 0.85, H.z1], 0.14);
  for (const [x, s] of [[x0 - 0.05, -1], [x1 + 0.05, 1]]) { m.set(null, TRIM); m.face3([x, h + 0.28, z1], [x, h + 0.28, H.z1], [x, h + 0.75, H.z1], [s, 0, 0]); }
  if (detail > 0) {
    // rafter tails under the eaves, brackets beneath the porch beam, a flue cap and an aerial on the ridge
    m.set(null, TRIM, { rough: 0.6 });
    if (detail > 0.6) for (let x = H.x0 + 0.3; x < H.x1 - 0.2; x += 0.6) for (const [z, s] of [[H.z1, 1], [H.z0, -1]]) { const zi = z, zo = z + s * 0.5; for (const e of [-0.03, 0.03]) m.face([x + e, top - 0.16, zi], [x + e, ey - 0.24, zo], [x + e, ey - 0.14, zo], [x + e, top - 0.02, zi], [e, 0, 0]); m.face([x - 0.03, top - 0.16, zi], [x + 0.03, top - 0.16, zi], [x + 0.03, ey - 0.24, zo], [x - 0.03, ey - 0.24, zo], [0, -1, 0]); m.face([x - 0.03, ey - 0.24, zo], [x + 0.03, ey - 0.24, zo], [x + 0.03, ey - 0.14, zo], [x - 0.03, ey - 0.14, zo], [0, 0, s]); }
    for (const x of posts) for (const s of [-1, 1]) { if ((s < 0 && x === posts[0]) || (s > 0 && x === posts[3])) continue; m.tube([[x + s * 0.1, h - 0.55, z1 - 0.2], [x + s * 0.22, h - 0.25, z1 - 0.2], [x + s * 0.5, h - 0.02, z1 - 0.2]], 0.035, 4); }
    m.box(x0 - 0.08, h + 0.24, z1 - 0.38, x1 + 0.08, h + 0.3, z1 - 0.02, 0);
    for (const x of posts) m.box(x - 0.15, 0.56, z1 - 0.35, x + 0.15, 0.62, z1 - 0.05, 4);
    m.set(null, '#3a3a3c', { rough: 0.5, metal: 0.6 });
    const ax = H.x1 - 5; m.cyl(ax, ry, zm, 0.025, 0.02, 2.6, 6); m.box(ax - 0.015, ry + 2.3, zm - 0.9, ax + 0.015, ry + 2.33, zm + 0.9, 0);
    for (let i = 0; i < 6; i++) { const w = 0.7 - i * 0.08, z = zm - 0.8 + i * 0.32; m.box(ax - w, ry + 2.33, z - 0.008, ax + w, ry + 2.345, z + 0.008, 0); }
    for (const s of [-1, 1]) m.tube([[ax, ry + 1.6, zm], [ax + s * 1.2, ry - 0.05, zm]], 0.006, 3);
    m.box(H.x0 - 0.45, ry + 1.95, cz - 0.5, H.x0 + 0.15, ry + 2.0, cz + 0.5, 0); for (const [a, b] of [[-0.4, -0.45], [0.1, -0.45], [-0.4, 0.45], [0.1, 0.45]]) m.box(H.x0 + a - 0.01, ry + 1.3, cz + b - 0.01, H.x0 + a + 0.01, ry + 1.95, cz + b + 0.01, 12);
    // a meter and its conduit on the east wall, a hose bib, foundation vents
    m.at(H.x1, 0, H.z0 + 3.2, PI / 2);
    m.set(null, '#7c8084', { rough: 0.5, metal: 0.5 }); m.box(-0.15, 1.3, 0, 0.15, 1.75, 0.12, 16); m.cyl(0, 1.75, 0.05, 0.02, 0.02, top - 2.1, 6, 0); m.cyl(0, 0, 0.05, 0.02, 0.02, 1.3, 6, 0);
    m.set(null, '#20262a', { rough: 0.1 }); m.at(0, 1.52, 0.12, 0, 1, PI / 2); m.cyl(0, 0, 0, 0.09, 0.09, 0.08, 12); m.pop();
    m.set(null, '#5e6266', { rough: 0.6, metal: 0.4 }); m.box(0.5, 0.9, 0, 0.8, 1.3, 0.1, 16);
    m.pop();
    m.set(null, '#1e1c1a', { rough: 0.9 });
    for (let x = H.x0 + 2; x < x0 - 1; x += 4.5) m.box(x - 0.2, 0.15, H.z1 + 0.06, x + 0.2, 0.38, H.z1 + 0.07, 16);
  }
  // a hood over the back door
  const bd = gaps.find(g => g.z0 <= H.z0 + 0.1);
  if (bd) { const c = (bd.x0 + bd.x1) / 2; slope(m, [c + 1.6, 3.0, H.z0 - 1.3], [c - 1.6, 3.0, H.z0 - 1.3], [c - 1.6, 3.5, H.z0], [c + 1.6, 3.5, H.z0], 0.12); m.set(null, TRIM); for (const s of [-1.3, 1.3]) m.tube([[c + s, 2.5, H.z0], [c + s, 3.05, H.z0 - 1.0]], 0.05, 4); }
}

// ---------------------------------------------------------------- the bones of a room
export const BEAMS = { cabin: ['timber', '#6a5040'], tavern: ['timber', '#5a4030'], attic: ['timber', '#5a4030'], loft: ['timber', '#6a5040'], bar: ['wood', '#3a2416'], library: ['wood', '#3a2416'], garage: ['planks'], study: ['wood', '#3a2416'] };
const PIERS = { church: ['rock', '#8a8274'], museum: ['plaster', '#b0a890'], library: ['panel', null, 2], pearl: ['marble', '#b0a0a0'], foyer: ['plaster', '#b0a898'], cinema: ['panel', null, 2], gym: ['concrete', '#6a6a68'], hull: ['rust', '#4a3830'], concrete: ['concrete', '#4a4e54'], market: ['plaster', '#8a8a84'] };

export const PIPED = new Set(['hull', 'club', 'store']);

export function dressRoom(m, L, r, S, taken = []) {
  if (r.isDoor || r.corr || r.open || r.round || r.own || r.w < 4 || r.d < 4) return;
  const top = r.y + r.h, alongX = r.w >= r.d;
  const mat = d => m.set(d[0], d[1] || undefined, { gain: d[2] || 1 });
  const beam = BEAMS[r.style];
  if (beam) {
    mat(beam); const len = alongX ? r.w : r.d, n = Math.floor(len / 2.2);
    for (let i = 1; i < n; i++) { const t = i * len / n; alongX ? m.box(r.x0 + t - 0.09, top - 0.22, r.z0, r.x0 + t + 0.09, top, r.z1, 8 | 16 | 32) : m.box(r.x0, top - 0.22, r.z0 + t - 0.09, r.x1, top, r.z0 + t + 0.09, 8 | 1 | 2); }
  } else if (S.trim && r.h < 7) { // a stepped cornice
    m.set(null, S.trim, { rough: 0.6 });
    for (const [o, h] of [[0.12, 0.05], [0.07, 0.12]]) { m.box(r.x0, top - h, r.z0, r.x1, top, r.z0 + o, 8); m.box(r.x0, top - h, r.z1 - o, r.x1, top, r.z1, 8); m.box(r.x0, top - h, r.z0, r.x0 + o, top, r.z1, 8); m.box(r.x1 - o, top - h, r.z0, r.x1, top, r.z1, 8); }
  }
  if (PIPED.has(r.style)) { // pipes under the ceiling
    m.set('steel', '#6a6460');
    for (const [o, rad] of [[0.3, 0.07], [0.55, 0.04]]) alongX ? m.tube([[r.x0, top - 0.25, r.z0 + o], [r.x1, top - 0.25, r.z0 + o]], rad, 8) : m.tube([[r.x0 + o, top - 0.25, r.z0], [r.x0 + o, top - 0.25, r.z1]], rad, 8);
  }
  const pier = PIERS[r.style];
  if (pier) {
    const sides = [[r.x0, r.z0, 1, 0, r.w, 0, 1], [r.x0, r.z1, 1, 0, r.w, 0, -1], [r.x0, r.z0, 0, 1, r.d, 1, 0], [r.x1, r.z0, 0, 1, r.d, -1, 0]];
    for (const [x, z, ax, az, len, nx, nz] of sides) {
      const n = Math.max(1, Math.floor(len / 4.5));
      for (let i = 0; i <= n; i++) {
        const t = Math.min(len - 0.3, Math.max(0.3, i * len / n)), px = x + ax * t, pz = z + az * t;
        if (L.at(px - nx * 0.5, pz - nz * 0.5) >= 0 || r.doors.some(d => Math.hypot(d.x - px, d.z - pz) < 2.6)) continue;
        if (L.props.some(p => p.y - r.y < 2.5 && Math.hypot(p.x - px, p.z - pz) < 0.9)) continue;
        const big = r.style === 'church' ? 1.6 : 1, w = 0.22 * big, o = 0.14 * big;
        taken.push({ x: px, z: pz, r: 0.4 * big });
        m.at(px, r.y, pz, Math.atan2(nx, nz)); mat(pier);
        m.box(-w, 0, 0, w, r.h, o, 20); m.box(-w - 0.06, 0, 0, w + 0.06, 0.35, o + 0.06, 20); m.box(-w - 0.08, r.h - 0.4, 0, w + 0.08, r.h, o + 0.08, 16);
        if (r.style === 'church') m.cyl(0, 0.35, o, 0.22, 0.22, r.h - 0.75, 10, 0);
        m.pop();
      }
    }
    if (r.style === 'church') { // transverse ribs
      mat(pier);
      const span = alongX ? r.d : r.w, len = alongX ? r.w : r.d, n = Math.max(1, Math.floor(len / 4.5));
      for (let i = 1; i < n; i++) { const t = i * len / n, pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10, a = (u - 0.5) * span, y = top - 3.2 * (1 - Math.sin(u * PI)) - 0.1; pts.push(alongX ? [r.x0 + t, y, r.cz + a] : [r.cx + a, y, r.z0 + t]); } m.tube(pts, 0.22, 6); }
    }
  }
  // wall lamps where the style calls for them
  if ((S.lamp === 'sconce' || S.lamp === 'lantern') && r.lit !== false && L.dim > 0.05) {
    const len = alongX ? r.w : r.d, n = Math.max(1, Math.round(len / 5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * len / n, s = i % 2;
      const x = alongX ? r.x0 + t : s ? r.x1 : r.x0, z = alongX ? (s ? r.z1 : r.z0) : r.z0 + t, nx = alongX ? 0 : s ? -1 : 1, nz = alongX ? (s ? -1 : 1) : 0;
      if (L.at(x - nx * 0.5, z - nz * 0.5) >= 0 || r.wins?.some(w => Math.hypot(w.x - x, w.z - z) < 1.3)) continue;
      taken.push({ x, z, r: 0.3 });
      m.at(x, r.y + 2.05, z, Math.atan2(nx, nz));
      if (S.lamp === 'sconce') m.add(PROPS.sconce);
      else { m.set(null, '#222222', { metal: 0.7 }); m.box(-0.02, 0.3, 0, 0.02, 0.34, 0.3, 0); m.at(0, -0.2, 0.25, 0, 0.8); m.add(PROPS.lantern); m.pop(); }
      m.pop();
    }
  }
}
