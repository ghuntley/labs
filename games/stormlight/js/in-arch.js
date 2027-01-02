// The fabric of an interior: shells with real openings, windows, doors, arcades, vaults, columns and floors.
import * as THREE from './three.js';
import { Kit, Batch, Glass, PROF, RUN, archPts, archY, opening, rect, shade, mix, col, matOf, ART } from './in-kit.js';

const FLIP = [-1, 1, -1, 1];

/** One interior under construction. Walls are drawn last, around the openings cut into them. */
export class Room {
  constructor(W, L, B, K, R, o) {
    Object.assign(this, { W, L, B, K, R, o });
    const X = (this.X = L.hx + 1.5 + (o.grow || 0)), Z = (this.Z = L.hz + 1.5 + (o.grow || 0)), h = (this.h = o.h);
    W.shell = new Batch(); W.shell.shell = true;
    W.room = { X, Z, h, open: !!o.open, vault: !!o.vault, inner: this };
    W.box = { x: X - 0.4, z: Z - 0.4, h: h - 0.4 };
    W.groundTex = o.ground || 'marble'; W.bays ||= []; W.rugs ||= []; W.blocks ||= [];
    this.k = new Kit(B); this.k.q = W.q.detail; this.k.swap = { gold: matOf('gilt'), ...(o.swap || {}) };
    this.s = this.k.into(W.shell); // casts no shadow
    this.glass = new Glass(W); this.holes = [[], [], [], []]; this.taken = [[], [], [], []]; this.wins = [];
    this.sides = o.open ? [0, 1, 2] : [0, 1, 2, 3];
    this.view = o.view ?? 1;
  }
  /** Frame on a wall: x runs right as seen from inside, z into the room. */
  wall(side, shell) {
    const { X, Z } = this, k = shell ? this.s : this.k;
    const f = [() => k.at(-X, 0, 0, Math.PI / 2), () => k.at(X, 0, 0, -Math.PI / 2), () => k.at(0, 0, Z, Math.PI), () => k.at(0, 0, -Z, 0)][side]();
    f.len = side < 2 ? Z : X; f.side = side; return f;
  }
  /** Converts between wallRun's `a` and local x. */
  lx(side, a) { return a * FLIP[side]; }
  take(side, x, half) { this.taken[side].push([x - half, x + half]); }
  free(side, x, half) { const len = side < 2 ? this.Z : this.X; return Math.abs(x) + half <= len - 0.3 && !this.taken[side].some(t => x + half > t[0] && x - half < t[1]); }
  /** Free stretches of a wall at least `min` wide. */
  gaps(side, min = 1.5, pad = 0.6) {
    const len = (side < 2 ? this.Z : this.X) - pad, out = []; let a = -len;
    for (const [p, q] of [...this.taken[side]].sort((m, n) => m[0] - n[0])) { if (p - a >= min) out.push([a, Math.min(p, len)]); a = Math.max(a, q); }
    if (len - a >= min) out.push([a, len]); return out.filter(g => g[1] - g[0] >= min);
  }
  /** Nearest free place to x on a wall, or null. */
  near(side, x, half, reach = 8) { for (let d = 0; d <= reach; d += 0.25) for (const s of [1, -1]) if (this.free(side, x + s * d, half)) return x + s * d; return null; }
  /** Which wall a solid stands against, and where along it. */
  sideOf(s) { const side = Math.abs(s.ry) < 0.1 ? 3 : Math.abs(Math.abs(s.ry) - Math.PI) < 0.1 ? 2 : s.x < 0 ? 0 : 1; return [side, this.lx(side, side < 2 ? s.z : s.x)]; }

  /** Opens a window through A.windowBay. x is local. */
  window(A, side, x, y, w, h, color, o = {}) {
    const a = this.lx(side, x); A.windowBay(this.B, this.W.room, side, a, y, w, h, color, o);
    if (side < 2) this.W.bays.push([side ? 1 : -1, a, w]);
    if (o.beam !== false) { const f = this.wall(side), p = f.w(x, y + h / 2, 0.3), q = f.w(x + 1, 0, 0.3 + (y + h / 2) * 1.25); this.K.beamOf(this.W, p, q, Math.min(w, h) * 0.6, Math.max(w, h) * 0.75, color, o.k ?? 0.05); }
  }
  lamp(f, x, y, z, ...a) { this.K.lamp(this.W, ...f.w(x, y, z), ...a); }

  /** Draws the floor and the four walls around their openings. */
  close() {
    const { X, Z, h, o, s } = this;
    if (o.floor) s.floor(o.floor, 0, 0, 0, X * 2 + 2, Z * 2 + 2, o.fc || '#ffffff', { n: 1 });
    for (const side of this.sides) {
      const f = this.wall(side, true), top = o.wallTop || h, m = o.wall, c = o.wc || '#ffffff', holes = this.holes[side].slice().sort((a, b) => a.x0 - b.x0);
      const panel = (x0, x1, y0, y1) => { if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return; f.grid(m, 1, 1, (i, j) => { const x = i ? x1 : x0, y = j ? y1 : y0; return [x, y, 0, x + side * 7.3, -y, 1]; }, c, { lim: -10 }); };
      let x = -f.len - 0.5;
      for (const q of holes) { panel(x, q.x0, 0, top); panel(q.x0, q.x1, 0, q.y0); panel(q.x0, q.x1, q.y1, top); x = q.x1; }
      panel(x, f.len + 0.5, 0, top);
    }
    this.glass.build(); delete this.W.room.inner;
  }
}

/** Cuts a shaped opening into a wall and lines its reveal. Returns the outline. */
export function cut(room, side, x, y, w, h, rise, kind, depth, m, c, { splay = 0, n } = {}) {
  n ||= room.k.seg(14); const f = room.wall(side, true), top = y + h + rise, head = archPts(w, rise, kind, n);
  room.holes[side].push({ x0: x - w / 2 - splay, x1: x + w / 2 + splay, y0: y - splay * 0.5, y1: top + splay });
  const outer = opening(x, y, w + splay * 2, h, rise + splay, kind, n), inner = opening(x, y, w, h, rise, kind, n);
  if (splay) { outer[0][1] = outer[outer.length - 1][1] = y - splay * 0.5; if (kind === 'flat') outer[1][1] = outer[2][1] = top + splay; }
  // fill the corners of the rectangular hole
  const oh = archPts(w + splay * 2, rise + splay, kind, n);
  if (kind !== 'flat') f.grid(room.o.wall, n, 1, (i, j) => { const px = x + oh[i][0], py = j ? top + splay : y + h + oh[i][1]; return [px, py, 0, px + side * 7.3, -py, 1]; }, room.o.wc || '#ffffff', { lim: -10 });
  const O = [...outer, outer[0]], I = [...inner, inner[0]]; let acc = [0]; for (let i = 1; i < O.length; i++) acc.push(acc[i - 1] + Math.hypot(O[i][0] - O[i - 1][0], O[i][1] - O[i - 1][1]));
  f.grid(m, O.length - 1, 1, (i, j) => { const p = j ? I[i] : O[i]; return [p[0], p[1], j ? -depth : 0, acc[i], j * depth, j ? 0.85 : 1]; }, c, { flip: true, lim: -0.02 });
  return { inner, head };
}

/**
 * A window in a deep reveal, with a moulded surround, sill, mullions, tracery and leaded glass.
 * o: mat, col, bars, arch, kind, depth, view, lead, lights, sill, frame, hood, shutters
 */
export function windowBay(room, side, a, y, w, h, color, o = {}) {
  const st = { ...(room.o.win || {}), ...o }, x = room.lx(side, a), f = room.wall(side), s = room.wall(side, true);
  if (st.inset) { // a slit in the back wall of a cell
    const g = f.at(0, 0, -st.inset), out = opening(x, y, w, h - w / 2, w / 2, 'round', 8);
    room.glass.add(g, out, 0.02, st.view ?? room.view, mix('#ffffff', color, 0.5), { lead: 0 }); g.sweep(st.mat, out, PROF.plain(0.15, 0.12), st.col);
    for (let i = 1; i < 4; i++) g.box('iron', 0.035, h - 0.1, 0.035, x - w / 2 + (i * w) / 4, y, 0.08, '#ffffff', { bevel: 0 });
    return;
  }
  const kind = st.kind || (o.arch ? 'round' : 'flat'), m = st.mat || 'marble', c = st.col || '#d8d0c0', depth = st.depth ?? 0.45, splay = st.splay ?? 0.12;
  const rise = kind === 'flat' ? 0 : Math.min(h * 0.45, st.rise ?? (kind === 'point' ? w * 0.75 : w / 2)), hs = h - rise, n = f.seg(w > 3 ? 20 : 14);
  const { inner, head } = cut(room, side, x, y, w, hs, rise, kind, depth, st.reveal || m, st.rc || c, { splay, n });
  const tint = mix('#ffffff', color, 0.35);
  room.glass.add(s, inner, -depth, st.view ?? room.view, tint, { shift: ((x * 0.37) % 0.3), lead: st.lead ?? 3.2 });
  room.wins.push({ side, x, y, w, h }); room.take(side, x, w / 2 + splay + (st.pad ?? 0.45));
  const fw = st.fw ?? Math.min(0.4, 0.12 + w * 0.06), fd = st.fd ?? fw * 0.6, ow = w + splay * 2, oy = y - splay * 0.5;
  const outer = opening(x, oy, ow, hs + splay * 0.5, rise + (rise ? splay : 0), kind, n);
  if (kind === 'flat' && splay) { outer[1][1] = outer[2][1] = y + h + splay; }
  if (fw > 0) f.sweep(m, outer, (PROF[st.prof || 'frame'])(fw, fd), c);
  // sill and apron
  if (st.sill !== false && y > 0.3) {
    const sw = ow + fw * 2 + 0.2; f.run(m, x - sw / 2, x + sw / 2, oy - 0.14, RUN.rail(0.16, fd + 0.14), c);
    for (const k of [-1, 1]) f.box(m, 0.04, 0.14, fd + 0.1, x + k * (sw / 2 - 0.02), oy - 0.13, (fd + 0.1) / 2, c, { bevel: 0 });
    if (st.apron !== false) { f.box(m, ow, 0.22, 0.06, x, oy - 0.36, 0.03, shade(c, 0.92)); for (const k of [-1, 1]) corbel(f, m, x + k * (ow / 2 - 0.1), oy - 0.14, 0.16, 0.3, fd + 0.08, c); }
  }
  // hood and keystone
  if (kind === 'flat' && st.hood !== false) { const hw = ow + fw * 2 + 0.3, ty = y + h + splay + fw; f.box(m, hw - 0.2, 0.12, fd + 0.02, x, ty, (fd + 0.02) / 2, shade(c, 0.95)); f.run(m, x - hw / 2, x + hw / 2, ty + 0.12, RUN.cornice(0.22, fd + 0.16), c); for (const k of [-1, 1]) f.box(m, 0.03, 0.2, fd + 0.05, x + k * (hw / 2 - 0.015), ty + 0.13, (fd + 0.05) / 2, c, { bevel: 0 }); }
  if (kind !== 'flat' && st.key !== false) { const ky = y + h + splay; f.slab(m, [[x - fw * 0.4, ky - 0.06], [x + fw * 0.4, ky - 0.06], [x + fw * 0.6, ky + fw * 1.25], [x - fw * 0.6, ky + fw * 1.25]], 0, fd + 0.06, shade(c, 1.05)); }
  // joinery
  const bm = st.bars === 'gold' ? 'gilt' : st.bars || 'timber', bc = st.bc || (bm === 'timber' ? '#6a5040' : '#ffffff'), bz = -depth + 0.06, t = st.t ?? Math.max(0.05, Math.min(0.14, w * 0.035));
  f.sweep(bm, inner, [[0, 0], [0, 0.08], [t, 0.08], [t, 0]].map(p => [-p[0] + 0, p[1]]).reverse(), bc, { z: bz - 0.04 });
  const nl = st.lights || Math.max(1, Math.round(w / (st.pitch || 0.9))), lw = w / nl;
  for (let i = 1; i < nl; i++) { const px = -w / 2 + i * lw, top = hs + (rise && !st.tracery ? archY(head, px) : 0); f.box(bm, t, top, 0.1, x + px, y, bz, bc, { bevel: 0.012 }); }
  const nt = st.transoms ?? Math.max(0, Math.round(hs / 1.3) - 1), rec = room.B.openings?.at(-1); if (rec) { rec.nv = nl - 1; rec.nh = nt; }
  for (let i = 1; i <= nt; i++) f.box(bm, w, t * 0.8, 0.08, x, y + (i * hs) / (nt + 1), bz, bc, { bevel: 0.01 });
  if (rise && nl > 1) {
    f.box(bm, w, t, 0.1, x, y + hs - t / 2, bz, bc, { bevel: 0.01 });
    if (st.tracery) {
      for (let i = 0; i < nl; i++) { const px = x - w / 2 + (i + 0.5) * lw; f.sweep(bm, archPts(lw, Math.min(lw * 0.6, rise * 0.5), 'point', 8).map(p => [px + p[0], y + hs + p[1]]), PROF.plain(t * 0.8, 0.08), bc, { z: bz - 0.04 }); }
      const rr = Math.min(w * 0.2, rise * 0.28), cy = y + hs + rise * 0.62; f.sweep(bm, circle(x, cy, rr, 16), PROF.plain(t * 0.8, 0.08), bc, { z: bz - 0.04, closed: true });
    } else if (st.fan !== false) { for (let i = 1; i < 4; i++) { const p = head[Math.round((i / 4) * n)]; f.tube(bm, [[x + p[0] * 0.4, y + hs + p[1] * 0.4, bz], [x + p[0], y + hs + p[1], bz]], t * 0.35, bc, { n: 4 }); } f.sweep(bm, head.map(p => [x + p[0] * 0.4, y + hs + p[1] * 0.4]), PROF.plain(t * 0.7, 0.07), bc, { z: bz - 0.035 }); }
  }
  if (st.shutters) for (const k of [-1, 1]) { const sw = w / 2, g = f.at(x + k * (ow / 2 + fw + sw / 2 + 0.05), y, 0.06); g.box('timber', sw, hs, 0.05, 0, 0, 0, st.shutters); for (let i = 0; i < 3; i++) g.box('timber', sw - 0.16, hs / 3 - 0.14, 0.03, 0, 0.07 + (i * hs) / 3, 0.03, shade(st.shutters, 0.85)); }
  if (st.grille) for (let i = 1; i < 5; i++) f.box('iron', 0.035, h, 0.035, x - w / 2 + (i * w) / 5, y, -depth * 0.5, '#ffffff', { bevel: 0 });
}
export const circle = (x, y, r, n = 24) => Array.from({ length: n }, (_, i) => { const a = (-i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });

/** A round window. */
export function porthole(room, side, a, y, r, color, o = {}) {
  const x = room.lx(side, a), f = room.wall(side), s = room.wall(side, true), n = o.n || (f.fine ? 24 : 16), ring = circle(x, y, r, n), d = o.depth ?? 0.25;
  if (y - r < room.h) { room.holes[side].push({ x0: x - r, x1: x + r, y0: y - r, y1: y + r });
  // corners between the circle and its square
  f.grid(room.o.wall, n, 1, (i, j) => { const an = (i / n) * Math.PI * 2 + 1e-4, cx = Math.cos(an), cy = Math.sin(an), k = j ? r / Math.max(Math.abs(cx), Math.abs(cy)) : r; return [x + cx * k, y + cy * k, 0, x + cx * k + side * 7.3, -(y + cy * k), 1]; }, room.o.wc || '#ffffff', { flip: true, lim: -10 }); }
  f.sweep(o.mat || 'bronze', ring, [[0, -d], [0, 0]], o.col || '#ffffff');
  f.sweep(o.mat || 'bronze', ring, PROF.bead(o.fw || r * 0.28, o.fd || r * 0.2), o.col || '#ffffff', { closed: true });
  if (o.glass) s.disc(o.glass, x, y, -d, r, o.gc || '#ffffff', { cell: ART.rose, n, k: 0.97 });
  else { room.glass.add(s, ring, -d, o.view ?? room.view, mix('#ffffff', color, 0.3), { lead: 0 }); for (let i = 0; i < 8; i++) { const an = (i / 8) * 6.283; f.box('bronze', 0.04, 0.04, 0.04, x + Math.cos(an) * r * 1.14, y + Math.sin(an) * r * 1.14 - 0.02, r * 0.2, '#ffffff'); } f.box('bronze', 0.03, r * 2, 0.03, x, y - r, -d + 0.04, '#ffffff', { bevel: 0 }); f.box('bronze', r * 2, 0.03, 0.03, x, y, -d + 0.04, '#ffffff', { bevel: 0 }); }
  if (o.spokes) for (let i = 0; i < o.spokes; i++) { const an = (i / o.spokes) * 6.283; f.tube(o.mat || 'marble', [[x + Math.cos(an) * r * 0.25, y + Math.sin(an) * r * 0.25, -d + 0.05], [x + Math.cos(an) * r, y + Math.sin(an) * r, -d + 0.05]], r * 0.025, o.col || '#ffffff', { n: 5 }); }
  if (y - r < 3) room.take(side, x, r + 0.3);
}

/** A scrolled bracket under a ledge at height y. */
export function corbel(f, m, x, y, w, h, d, c) {
  const g = f.at(x, y, 0, -Math.PI / 2); // local x runs out from the wall
  g.slab(m, [[0, -h], [d * 0.25, -h], [d * 0.3, -h * 0.7], [d * 0.5, -h * 0.45], [d * 0.8, -h * 0.3], [d, -h * 0.22], [d, 0], [0, 0]], -w / 2, w / 2, c, { back: true });
}

/** Skirting, dado rail and cornice around the room, broken at openings that reach the floor. */
export function trim(room, m, c, { skirt = [0.3, 0.08], cornice = [0.5, 0.4], rail, sides = room.sides, top = room.h, cove } = {}) {
  for (const side of sides) {
    const f = room.wall(side), L = f.len;
    const spans = (y0, y1) => { const out = []; let a = -L; for (const q of room.holes[side].filter(q => q.y0 < y1 && q.y1 > y0).sort((p, q) => p.x0 - q.x0)) { if (q.x0 > a) out.push([a, q.x0]); a = q.x1; } if (a < L) out.push([a, L]); return out; };
    if (skirt) for (const [a, b] of spans(0, skirt[0])) f.run(m, a, b, 0, RUN.skirt(...skirt), c);
    if (rail) for (const [a, b] of spans(rail[0], rail[0] + rail[1])) f.run(rail[3] || m, a, b, rail[0], RUN.rail(rail[1], rail[2]), rail[4] || c);
    if (cornice) f.run(m, -L, L, top - cornice[0], (cove ? RUN.cove : RUN.cornice)(...cornice), c, { across: true });
  }
}

/** Raised and fielded panelling. */
export function panels(room, m, c, { h = 1.2, y = 0, pitch = 1.2, sides = room.sides, inset, ic, rows = 1, d = 0.05 } = {}) {
  for (const side of sides) {
    const f = room.wall(side), L = f.len, spans = []; let a = -L;
    for (const q of room.holes[side].filter(q => q.y0 < y + h && q.y1 > y).sort((p, q) => p.x0 - q.x0)) { if (q.x0 - a > 0.4) spans.push([a, q.x0]); a = q.x1; }
    if (L - a > 0.4) spans.push([a, L]);
    for (const [p, q] of spans) {
      const n = Math.max(1, Math.round((q - p) / pitch)), w = (q - p) / n, rh = h / rows;
      f.face(m, (p + q) / 2, y, 0.02, q - p, h, shade(c, 0.8), { ao: 0.8 });
      f.box(m, q - p, 0.1, d + 0.03, (p + q) / 2, y + h - 0.1, (d + 0.03) / 2, c, { bevel: 0.01 });
      if (y > 0) f.box(m, q - p, 0.1, d + 0.03, (p + q) / 2, y, (d + 0.03) / 2, c, { bevel: 0.01 });
      for (let i = 0; i <= n; i++) f.box(m, 0.1, h - 0.1, d + 0.02, Math.min(q - 0.05, Math.max(p + 0.05, p + i * w)), y, (d + 0.02) / 2, c, { bevel: 0.01 });
      for (let r = 0; r < rows; r++) {
        if (r) f.box(m, q - p, 0.1, d + 0.02, (p + q) / 2, y + r * rh - 0.05, (d + 0.02) / 2, c, { bevel: 0.01 });
        for (let i = 0; i < n; i++) {
          const cx = p + (i + 0.5) * w, y0 = y + r * rh + (r || y ? 0.14 : 0.36), ph = (y + (r + 1) * rh - 0.18) - y0, pw = w - 0.26; if (ph < 0.15) continue;
          if (inset?.m) f.pic(inset, cx, y0, 0.03, pw, ph, ic || '#ffffff'); else f.box(inset || m, pw, ph, 0.03, cx, y0, 0.035, ic || shade(c, 1.08), { bevel: 0.014 });
          if (f.fine) f.sweep(m, rect(cx, y0, pw, ph), PROF.bead(0.04, 0.035), c, { closed: true, z: 0.03 });
        }
      }
    }
  }
}

/** A pilaster with moulded base and capital. */
export function pier(f, x, m, c, { w = 0.7, d = 0.3, h = 4, cap = m, cc = c, flutes = true, y = 0 } = {}) {
  const k = Math.min(1.6, w / 0.7);
  f.box(m, w + 0.2 * k, 0.4 * k, d + 0.1 * k, x, y, (d + 0.1 * k) / 2, shade(c, 0.9));
  f.box(m, w + 0.1 * k, 0.12 * k, d + 0.05 * k, x, y + 0.4 * k, (d + 0.05 * k) / 2, c, { bevel: 0.03 });
  const y0 = y + 0.52 * k, y1 = y + h - 0.6 * k;
  if (flutes && f.fine) {
    const n = Math.max(3, Math.round(w / 0.16)), N = n * 4;
    f.grid(m, N, 1, (i, j) => { const u = i / N, g = Math.sin(((u * n) % 1) * Math.PI) * (i % 4 ? 1 : 0); return [x - w / 2 + u * w, j ? y1 : y0, d - g * 0.03, u * w, -(j ? y1 : y0), 1 - g * 0.3]; }, c);
    for (const s of [-1, 1]) f.quad(m, [x + (s * w) / 2, y0, s > 0 ? d : 0], [0, 0, -s * d], [0, y1 - y0, 0], c);
  } else f.box(m, w, y1 - y0, d, x, y0, d / 2, c);
  f.box(cap, w + 0.06 * k, 0.08 * k, d + 0.03 * k, x, y1, (d + 0.03 * k) / 2, cc);
  f.box(cap, w + 0.14 * k, 0.22 * k, d + 0.08 * k, x, y1 + 0.08 * k, (d + 0.08 * k) / 2, shade(cc, 0.95), { bevel: 0.04 });
  f.box(cap, w + 0.26 * k, 0.12 * k, d + 0.14 * k, x, y1 + 0.3 * k, (d + 0.14 * k) / 2, cc, { bevel: 0.03 });
  f.box(m, w + 0.34 * k, 0.18 * k, d + 0.18 * k, x, y1 + 0.42 * k, (d + 0.18 * k) / 2, c);
}

/** A classical column from the floor to h. */
export function column(k, x, z, r, h, m, c, { cap = m, cc = c, band = 'gilt', y = 0, flutes = 16 } = {}) {
  const b = r * 1.45;
  k.box(m, b * 2, r * 0.7, b * 2, x, y, z, shade(c, 0.92), { bevel: 0.03 });
  k.lathe(m, [[b * 0.98, 0], [b, r * 0.12], [b * 0.92, r * 0.25], [r * 1.12, r * 0.32], [r * 1.2, r * 0.45], [r * 1.15, r * 0.58], [r * 1.02, r * 0.7]], x, y + r * 0.7, z, c, { n: k.seg(24) });
  const y0 = y + r * 1.4, ch = r * 1.5, y1 = y + h - ch, H = y1 - y0;
  const prof = [[r, 0, 1, 0], [r, H * 0.03, 1, 0], [r, H * 0.04], [r * 1.01, H * 0.35], [r * 0.95, H * 0.7], [r * 0.88, H * 0.96], [r * 0.88, H * 0.97, 1, 0], [r * 0.88, H, 1, 0]];
  k.lathe(m, prof, x, y0, z, c, flutes && k.fine ? { flute: [flutes, r * 0.07], n: flutes * 4 } : { n: k.seg(20) });
  const t = r * 0.88;
  if (band) k.lathe(band, [[t, 0], [t * 1.1, r * 0.06], [t * 1.1, r * 0.14], [t, r * 0.2]], x, y1 - r * 0.1, z, '#ffffff', { n: k.seg(20) });
  k.lathe(cap, [[t, 0], [t * 1.02, ch * 0.3], [t * 1.15, ch * 0.5], [t * 1.45, ch * 0.68], [t * 1.5, ch * 0.75]], x, y1, z, cc, { n: k.seg(24), twist: k.fine ? [8, 0.05, 0] : null });
  k.box(m, b * 2, ch * 0.25, b * 2, x, y + h - ch * 0.25, z, c, { bevel: 0.03 });
}

/** A column grown out of the living rock of Urithiru, flaring into floor and roof. */
export function grown(k, x, z, r, h, m, c, { flare = 2.2, lobes = 6, twist = 0.25, y = 0 } = {}) {
  const prof = [], N = k.seg(18);
  for (let i = 0; i <= N; i++) { const t = i / N, lo = Math.exp(-t * h / (r * 1.1)), hi = Math.exp(-(1 - t) * h / (r * 2.2)); prof.push([r * (1 + 0.45 * lo + (flare - 1) * hi * hi * 1.0 + 0.06 * Math.sin(t * 3.1)), t * h, 0.75 + 0.25 * Math.min(1, Math.min(t, 1 - t) * 8)]); }
  k.lathe(m, prof, x, y, z, c, { n: k.seg(lobes * 6), twist: [lobes, 0.07, twist], world: true });
}

/** A transverse arch spanning between two supports in frame f, springing at y and filling up to `top(x)`. */
export function rib(f, m, x, y, w, rise, d, c, { kind = 'round', top, t = 0.4, prof = 'step', mould = c, mm = m } = {}) {
  const n = f.seg(24), head = archPts(w, rise, kind, n), T = typeof top === 'function' ? top : () => top ?? y + rise + t;
  for (const [z, fl] of [[d / 2, false], [-d / 2, true]]) f.grid(m, n, 1, (i, j) => { const px = x + head[i][0], py = j ? Math.max(T(px), y + head[i][1]) : y + head[i][1]; return [px, py, z, px, -py, j ? 0.8 : 1]; }, c, { flip: fl, lim: -0.03 });
  f.grid(m, n, 1, (i, j) => [x + head[i][0], y + head[i][1], j ? -d / 2 : d / 2, head[i][0] * 1.3, j * d, 0.85], c, { lim: -0.02 });
  const path = head.map(p => [x + p[0], y + p[1]]);
  if (t > 0) { f.sweep(mm, path, PROF[prof](t, t * 0.35), mould, { z: d / 2 }); const g = f.at(x, 0, 0, Math.PI); g.sweep(mm, head.map(p => [p[0], y + p[1]]), PROF[prof](t, t * 0.35), mould, { z: d / 2 }); }
  return head;
}

/** A barrel vault over the room along z. Returns its height at x. */
export function vault(room, m, c, rise, { kind = 'round', n = 28, z0 = -room.Z, z1 = room.Z, ends = [2, 3] } = {}) {
  const { X, h, s } = room, head = archPts(X * 2, rise, kind, n), acc = [0];
  for (let i = 1; i <= n; i++) acc.push(acc[i - 1] + Math.hypot(head[i][0] - head[i - 1][0], head[i][1] - head[i - 1][1]));
  s.grid(m, n, 1, (i, j) => [head[i][0], h + head[i][1], j ? z0 : z1, j ? z0 : z1, m === 'strata' ? acc[i] * 0.6 : acc[i], 0.8 + 0.2 * Math.sin((i / n) * Math.PI)], c, { flip: true, lim: -10 });
  for (const side of ends) { if (side === 3 && room.o.open) continue; room.wall(side, true).slab(room.o.wall, head.map(p => [p[0], h + p[1]]), 0, 0, room.o.wc || '#ffffff', { flat: true, lim: -10, ou: side * 7.3 }); }
  return x => h + archY(head, Math.max(-X, Math.min(X, x)));
}

/** A flat ceiling, optionally coffered. */
export function ceiling(room, m, c, { y = room.h, coffer, bm = 'timber', bc = '#8a6a50', bw = 0.3, bd = 0.3, along } = {}) {
  const { X, Z, s } = room;
  s.grid(m, 1, 1, (i, j) => [i ? X + 0.5 : -X - 0.5, y, j ? Z + 0.5 : -Z - 0.5, i ? X : -X, j ? Z : -Z, 1], c, { lim: -10 });
  if (!coffer) return;
  const [px, pz] = coffer, nx = px ? Math.max(1, Math.round((X * 2) / px)) : 0, nz = pz ? Math.max(1, Math.round((Z * 2) / pz)) : 0;
  for (let i = 1; i < nz; i++) { const z = -Z + (i * 2 * Z) / nz; s.box(bm, X * 2, bd, bw, 0, y - bd, z, bc, { shell: false, bevel: 0.03 }); if (s.fine) s.box(bm, X * 2, 0.05, bw + 0.12, 0, y - 0.05, z, shade(bc, 0.9), { shell: false, bevel: 0.01 }); }
  for (let i = 1; i < nx; i++) { const x = -X + (i * 2 * X) / nx; s.box(bm, bw * 0.8, bd * 0.8, Z * 2, x, y - bd * 0.8, 0, shade(bc, 0.95), { shell: false, bevel: 0.03 }); }
  if (along && s.fine) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const cx = -X + ((i + 0.5) * 2 * X) / nx, cz = -Z + ((j + 0.5) * 2 * Z) / nz; s.lathe(along[0], [[0.3, 0], [0.2, -0.06], [0.08, -0.1], [0.001, -0.16]].reverse(), cx, y, cz, along[1], { n: 10 }); }
}

/** A doorway with moulded architrave and panelled leaves. */
export function door(room, side, x, { w = 1.8, h = 2.8, kind = 'round', m = 'marble', c = '#d8d0c0', leaf = 'timber', lc = '#7a5a44', fit = 'gilt', depth = 0.3, open = false, beyond } = {}) {
  const f = room.wall(side), s = room.wall(side, true), rise = kind === 'flat' ? 0 : kind === 'point' ? w * 0.7 : w / 2, hs = h - rise, n = f.seg(14);
  const { inner } = cut(room, side, x, 0, w, hs, rise, kind, depth, m, c, { n });
  const fw = Math.min(0.6, 0.18 + w * 0.08);
  f.sweep(m, inner, PROF.step(fw, fw * 0.55), c);
  for (const k of [-1, 1]) f.box(m, fw + 0.08, 0.4, fw * 0.55 + 0.05, x + k * (w / 2 + fw / 2), 0, (fw * 0.55 + 0.05) / 2, shade(c, 0.9));
  if (kind === 'flat') { const hw = w + fw * 2 + 0.3; f.box(m, hw - 0.2, 0.2, fw * 0.55, x, h + fw, fw * 0.27, c); f.run(m, x - hw / 2, x + hw / 2, h + fw + 0.2, RUN.cornice(0.3, fw * 0.55 + 0.2), c); for (const k of [-1, 1]) f.box(m, 0.04, 0.28, fw * 0.55 + 0.1, x + k * (hw / 2 - 0.02), h + fw + 0.2, (fw * 0.55 + 0.1) / 2, c, { bevel: 0 }); }
  else f.slab(m, [[x - fw * 0.4, h - 0.05], [x + fw * 0.4, h - 0.05], [x + fw * 0.6, h + fw * 1.2], [x - fw * 0.6, h + fw * 1.2]], 0, fw * 0.55 + 0.08, c);
  room.take(side, x, w / 2 + fw + 0.3);
  if (open) { passage(s, x, w, hs, rise, kind, depth, beyond || {}); return; }
  s.slab(leaf, inner, -depth, -depth, shade(lc, 0.8), { flat: true });
  const two = w > 1.3, lw = two ? w / 2 : w;
  for (let i = 0; i < (two ? 2 : 1); i++) {
    const cx = x - w / 2 + (i + 0.5) * lw, z = -depth;
    for (const [y0, ph] of [[0.25, hs * 0.36], [0.4 + hs * 0.36, hs * 0.64 - 0.6]]) { if (ph < 0.2) continue; f.box(leaf, lw - 0.3, ph, 0.04, cx, y0, z + 0.02, lc, { bevel: 0.015 }); f.sweep(leaf, rect(cx, y0, lw - 0.3, ph), PROF.bead(0.06, 0.05), shade(lc, 1.1), { closed: true, z }); }
    const hx = two ? x + (i ? 0.14 : -0.14) : x + w / 2 - 0.18; f.box(fit, 0.06, 0.3, 0.03, hx, 1.0, z + 0.03, '#ffffff'); f.sweep(fit, circle(hx, 1.08, 0.07, 10), PROF.bead(0.025, 0.025), '#ffffff', { closed: true, z: z + 0.05 });
  }
  if (two) f.box(leaf, 0.06, h - 0.02, 0.06, x, 0, -depth + 0.03, shade(lc, 1.1));
  if (rise) f.box(leaf, w, 0.1, 0.07, x, hs - 0.05, -depth + 0.035, shade(lc, 1.1));
}

/** A corridor running away behind an open door, dimming with distance. */
export function passage(s, x, w, hs, rise, kind, d0, { len = 8, m = 'strata', c = '#a89888', floor = 'flags', glow = '#40301c', bend = 0 } = {}) {
  const N = 6, head = opening(x, 0, w, hs, rise, kind, 10);
  for (let i = 0; i < N; i++) {
    const za = -d0 - (i * len) / N, zb = -d0 - ((i + 1) * len) / N, ka = 1 - (i / N) * 0.85, kb = 1 - ((i + 1) / N) * 0.85, oa = bend * (i / N) ** 2, ob = bend * ((i + 1) / N) ** 2;
    s.grid(m, head.length - 1, 1, (p, j) => [head[p][0] + (j ? ob : oa), head[p][1], j ? zb : za, (j ? zb : za), -head[p][1] - (head[p][0] - x) * 0.5, j ? kb : ka, j ? kb : ka], c, { flip: true, lim: -10 });
    s.grid(floor, 1, 1, (p, j) => [x + (p ? w / 2 : -w / 2) + (j ? ob : oa), 0, j ? zb : za, p * w, j ? zb : za, j ? kb : ka, j ? kb : ka], c);
  }
  s.slab(m, head.map(p => [p[0] + bend, p[1]]), -d0 - len, -d0 - len, mix(glow, '#000000', 0.3), { flat: true, ao: 0.5 });
}

/** A shallow blind niche on a wall, built forward of it. */
export function niche(f, x, y, w, h, m, c, { kind = 'round', d = 0.25, back, bc, fw = 0.16, cell } = {}) {
  const rise = kind === 'flat' ? 0 : kind === 'point' ? w * 0.7 : w / 2, path = opening(x, y, w, h - rise, rise, kind, f.seg(12));
  if (cell) f.slab(cell.m, path, 0.02, 0.02, bc || '#ffffff', { flat: true, cell }); else if (back) f.slab(back, path, 0.015, 0.015, bc || '#ffffff', { flat: true, ao: 0.85 });
  f.sweep(m, path, [[0, 0], ...PROF.frame(fw, d).slice(1)], c);
  f.run(m, x - w / 2 - fw - 0.06, x + w / 2 + fw + 0.06, y - 0.12, RUN.rail(0.12, d + 0.06), c);
}

/** An inlaid border let into the floor. */
export function border(k, m, x, z, w, d, t, c, y = 0.006) {
  k.floor(m, x, y, z - d / 2 + t / 2, w, t, c); k.floor(m, x, y, z + d / 2 - t / 2, w, t, c);
  k.floor(m, x - w / 2 + t / 2, y, z, t, d - 2 * t, c); k.floor(m, x + w / 2 - t / 2, y, z, t, d - 2 * t, c);
}

/** A balustrade along x. */
export function balustrade(f, x0, x1, y, z, m, c, { h = 1, pitch = 0.32 } = {}) {
  const L = x1 - x0, cx = (x0 + x1) / 2; f.box(m, L, 0.14, 0.3, cx, y, z, c); f.box(m, L, 0.12, 0.34, cx, y + h - 0.12, z, c, { bevel: 0.03 });
  const n = Math.floor(L / (f.fine ? pitch : pitch * 1.8)), bh = h - 0.26, prof = [[0.07, 0], [0.07, 0.08], [0.045, 0.14], [0.085, 0.38], [0.07, 0.55], [0.035, 0.8], [0.06, 0.9], [0.06, 1]].map(p => [p[0] * h, p[1] * bh]);
  for (let i = 0; i < n; i++) f.lathe(m, prof, x0 + ((i + 0.5) * L) / n, y + 0.14, z, c, { n: f.fine ? 8 : 5 });
}

/** A flat wall of any outline with holes cut through it. */
export function pierced(f, m, poly, holes, c, z = 0) {
  const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(...p))); for (const q of holes) sh.holes.push(new THREE.Path(q.map(p => new THREE.Vector2(...p))));
  const g = new THREE.ShapeGeometry(sh), P = g.attributes.position, mat = matOf(m), b = f.B.get(mat), t = 1 / (mat.userData.tile || 2), C = col(c), base = b.n;
  for (let i = 0; i < P.count; i++) { b.pos.push(...f.w(P.getX(i), P.getY(i), z)); b.nor.push(f.f.s, 0, f.f.c); b.col.push(C.r, C.g, C.b, 1); b.uv.push(P.getX(i) * t, -P.getY(i) * t); b.edge.push(1000, 1000, 1000, 1000); b.form.push(0, 0, -10, 0); }
  for (const i of g.index.array) b.idx.push(base + i); b.n += P.count; g.dispose();
}
