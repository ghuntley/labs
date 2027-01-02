// Architectural relief added to rooms once everything else is placed:
// mouldings, pilasters, shelving, services and clutter, kept clear of openings,
// signs and furniture. Purely visual.
import { rng, strHash } from '../util.js';
import { scalec, put, CARDS } from '../gfx/kit.js';

const tint = (s, k) => [s[0], scalec(s[1] || '#808080', k)];

export function dress(W) {
  if (!W.geo || !W.det) return;
  for (const R of W.rooms) if (R.dress) room(W, R);
}

function room(W, R) {
  const { x0, z0, x1, z1, y, h } = R, r = rng(strHash(W.id + R.name)), fine = W.det > 1;
  const m = W.m((x0 + x1) / 2, (z0 + z1) / 2), set = s => W.set(m, s);
  const wall = R.wall || ['plaster', '#a8a49c'], trim = R.trim || tint(wall, 0.8), dado = R.dadoH || 1.1;
  const hung = W.hung.filter(q => q[0] > x0 - 1 && q[0] < x1 + 1 && q[2] > z0 - 1 && q[2] < z1 + 1 && q[1] > y - 1 && q[1] < y + h + 1);
  const stood = W.stood.filter(q => q[0] > x0 - 0.5 && q[0] < x1 + 0.5 && q[2] > z0 - 0.5 && q[2] < z1 + 0.5 && q[1] > y - 0.5 && q[1] < y + 2);
  const solids = W.G.solids.filter(o => o.x1 > x0 + 0.05 && o.x0 < x1 - 0.05 && o.z1 > z0 + 0.05 && o.z0 < z1 - 0.05 && o.top > y + 0.3);
  const sides = { n: [x0, x1, z0, 1, 1, 0], s: [x0, x1, z1, 1, -1, Math.PI], w: [z0, z1, x0, 0, 1, Math.PI / 2], e: [z0, z1, x1, 0, -1, -Math.PI / 2] };
  const K = KINDS[R.dress]; if (!K) return;
  for (const [sd, [a0, a1, c, ax, dir, ry]] of Object.entries(sides)) {
    if (R.open?.includes(sd) || R.bare?.includes(sd)) continue;
    const flip = sd === 's' || sd === 'w';
    const holes = [...(R.doors?.[sd] || []).map(d => [d[0] - d[1] / 2, d[0] + d[1] / 2, 0, d[2] || 2.8]), ...(R.win?.[sd] || []).map(d => [d[0] - d[1] / 2 - (R.drape ? 0.5 : 0), d[0] + d[1] / 2 + (R.drape ? 0.5 : 0), d[3] ?? 1, (d[3] ?? 1) + (d[2] || 2)])].sort((p, q) => p[0] - q[0]);
    const busy = [];
    for (const [hx, hy, hz, hw, hh] of hung) { const u = ax ? hx : hz, d = ((ax ? hz : hx) - c) * dir; if (Math.abs(d) < 0.6) busy.push([u - hw / 2, u + hw / 2, hy - y - hh / 2, hy - y + hh / 2]); }
    const furn = [];
    for (const [px, py, pz, rad, ph] of stood) { const u = ax ? px : pz, d = ((ax ? pz : px) - c) * dir; if (d - rad < 0.5) furn.push([u - rad, u + rad, py - y, py - y + ph]); }
    for (const o of solids) {
      const d = ((ax ? (dir > 0 ? o.z0 : o.z1) : (dir > 0 ? o.x0 : o.x1)) - c) * dir;
      if (d < 0.4) furn.push([ax ? o.x0 : o.z0, ax ? o.x1 : o.z1, 0, Math.min(h, o.top - y)]);
    }
    const hit = (L, a, b, lo, hi, pad = 0.1) => L.some(q => a < q[1] + pad && b > q[0] - pad && lo < q[3] + pad && hi > q[2] - pad);
    const P = (u, d = 0) => (ax ? [u, c + dir * d] : [c + dir * d, u]);
    // a box on the wall in absolute wall coordinates
    const B = (a, b, lo, hi, d0, d1 = 0) => {
      if (d1 < d0) [d0, d1] = [d1, d0];
      if (b - a < 0.005 || hi - lo < 0.005) return;
      const [px, pz] = P((a + b) / 2); m.at(px, y, pz, ry); m.box(-(b - a) / 2, lo, d0, (b - a) / 2, hi, d1, d0 <= 0 ? 'b' : ''); m.pop();
    };
    const runs = []; let u = a0;
    for (const q of holes) { if (q[0] - u > 0.3) runs.push([u, q[0]]); u = Math.max(u, q[1]); }
    if (a1 - u > 0.3) runs.push([u, a1]);
    const S = {
      W, R, m, set, B, P, r, fine, h, y, wall, trim, dado, a0, a1, runs, holes, ry, sd, flip,
      free: (a, b, lo, hi, pad) => a >= a0 && b <= a1 && !hit(holes, a, b, lo, hi, pad) && !hit(busy, a, b, lo, hi, pad),
      clear: (a, b, lo, hi, pad) => !hit(furn, a, b, lo, hi, pad),
      take: (a, b, lo, hi) => busy.push([a, b, lo, hi]),
      // a horizontal moulding broken around whatever is in its way
      rail: (lo, hi, d, over = true) => {
        const cuts = [...holes, ...(over ? [] : busy)].filter(q => lo < q[3] + 0.05 && hi > q[2] - 0.05).map(q => [q[0] - 0.15, q[1] + 0.15]).sort((p, q) => p[0] - q[0]);
        let s = a0; for (const [a, b] of cuts) { if (a > s) B(s, a, lo, hi, 0, d); s = Math.max(s, b); } if (s < a1) B(s, a1, lo, hi, 0, d);
      },
      prop: (k, u, v, d = 0.02, o = {}) => { const [px, pz] = P(u, d); put(m, k, px, y + v, pz, { ry, lod: !fine, ...o }); },
      local: (u, fn) => { const [px, pz] = P(u); m.at(px, y, pz, ry); fn(m); m.pop(); },
      pipe: (v, rad, d, s) => { set(s); const [ax0, az0] = P(a0, d), [ax1, az1] = P(a1, d); m.tube([[ax0, y + v, az0], [ax1, y + v, az1]], rad, rad, fine ? 8 : 5); },
    };
    K.wall?.(S);
  }
  K.ceil?.({ W, R, m, set, r, fine, x0, z0, x1, z1, y, h, wall, trim, top: y + h });
}

// even divisions of a run
const bays = (a, b, w) => { const n = Math.max(1, Math.round((b - a) / w)), q = (b - a) / n; return Array.from({ length: n }, (_, i) => [a + i * q, a + (i + 1) * q]); };

function frame(S, a, b, lo, hi, t, d) { S.B(a, b, lo, lo + t, 0, d); S.B(a, b, hi - t, hi, 0, d); S.B(a, a + t, lo + t, hi - t, 0, d); S.B(b - t, b, lo + t, hi - t, 0, d); }

function coffers(C, gap, w, d, s) {
  const { m, set, x0, z0, x1, z1, top } = C; set(s);
  const nx = Math.max(1, Math.round((x1 - x0) / gap)), nz = Math.max(1, Math.round((z1 - z0) / gap));
  for (let i = 1; i < nx; i++) { const x = x0 + (x1 - x0) * i / nx; m.box(x - w / 2, top - d, z0, x + w / 2, top, z1, 't'); }
  for (let j = 1; j < nz; j++) { const z = z0 + (z1 - z0) * j / nz; m.box(x0, top - d, z - w / 2, x1, top, z + w / 2, 't'); }
}

function shelving(S, top) {
  const wood = S.trim, pitch = 0.4;
  for (const [a, b] of S.runs) {
    S.set(wood);
    S.B(a, b, 0, 0.22, 0, 0.1); S.B(a - 0.05, b + 0.05, top - 0.05, top + 0.18, 0, 0.16); S.B(a, b, top + 0.18, top + 0.28, 0, 0.24);
    for (const [p, q] of bays(a, b, 2.4)) { S.B(p - 0.06, p + 0.06, 0, top, 0, 0.12); S.B(q - 0.06, q + 0.06, 0, top, 0, 0.12); }
    if (S.fine) for (let v = Math.ceil((S.y + 0.3) / pitch) * pitch - S.y; v < top - 0.1; v += pitch) S.B(a, b, v, v + 0.035, 0, 0.07);
  }
}

const GALLERY = ['face0', 'art0', 'face1', 'face2', 'art1', 'face3', 'face4', 'art2', 'face5', 'face6', 'art3', 'face7'];

const KINDS = {
  manor: {
    wall(S) {
      const { set, B, h, R } = S, cor = R.cornice || ['trim', '#c8bca4'];
      set(cor); S.rail(h - 0.34, h - 0.22, 0.06); S.rail(h - 0.1, h, 0.22);
      if (S.fine && h > 3.8) S.rail(h - 0.75, h - 0.7, 0.025, false);
      set(tint(S.trim, 1.3)); S.rail(0.18, 0.22, 0.02);
      // hang something on the long bare stretches
      if (R.gallery !== false) for (const [a, b] of S.runs) for (const [p, q] of bays(a, b, 4.2)) {
        const u = (p + q) / 2, k = S.r.pick(GALLERY), ph = Math.min(h > 6 ? 1.8 : 1.05, (q - p - 1.4) / CARDS[k][4]), pw = ph * CARDS[k][4], v = h > 6 ? 2.8 : Math.min(2.2, h - 0.95 - ph / 2);
        if (ph < 0.7 || !S.free(u - pw / 2, u + pw / 2, v - ph / 2, v + ph / 2, 0.9) || !S.clear(u - pw / 2, u + pw / 2, v - ph / 2 - 0.2, v + ph / 2, 0.2)) continue;
        const [x, z] = S.P(u); S.W.pic(k, x, S.y + v, z, ph, S.ry); S.take(u - pw / 2, u + pw / 2, v - ph / 2, v + ph / 2);
      }
      // panel mouldings on the stretches of wall left bare
      if (S.fine && S.wall[0] !== 'damask') for (const [a, b] of S.runs) {
        if (b - a < 1.4) continue;
        for (const [p, q] of bays(a + 0.2, b - 0.2, 2.6)) {
          const lo = S.dado + 0.3, hi = h - 1.0;
          if (hi - lo < 1 || !S.free(p + 0.15, q - 0.15, lo, hi, 0.05)) continue;
          set(tint(S.wall, 1.35)); frame(S, p + 0.2, q - 0.2, lo, hi, 0.035, 0.015);
        }
      }
      // pelmets over the curtains
      if (R.drape) for (const q of S.holes) if (q[2] > 0) { const v = Math.min(h - 0.25, q[3] + 0.5); set(['velvet', R.drape]); B(q[0] - 0.05, q[1] + 0.05, v - 0.3, v + 0.05, 0, 0.3); set(['brass', '#a8843c']); B(q[0] - 0.05, q[1] + 0.05, v - 0.32, v - 0.29, 0.28, 0.31); }
    },
    ceil(C) {
      const cor = C.R.cornice || ['trim', '#c8bca4'];
      if (C.h > 6) coffers(C, 4, 0.35, 0.3, cor);
      else if (C.fine) { C.set(cor); const i = 0.9, { x0, z0, x1, z1, top, m } = C; m.box(x0 + i, top - 0.05, z0 + i, x1 - i, top, z0 + i + 0.08, 't'); m.box(x0 + i, top - 0.05, z1 - i - 0.08, x1 - i, top, z1 - i, 't'); m.box(x0 + i, top - 0.05, z0 + i, x0 + i + 0.08, top, z1 - i, 't'); m.box(x1 - i - 0.08, top - 0.05, z0 + i, x1 - i, top, z1 - i, 't'); }
      if (C.R.lamp === 'chandelier') {
        const gap = C.R.gapL || 6, nx = Math.max(1, Math.round((C.x1 - C.x0) / gap)), nz = Math.max(1, Math.round((C.z1 - C.z0) / gap));
        C.set(cor);
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) C.m.lathe(C.x0 + (C.x1 - C.x0) * (i + 0.5) / nx, C.top - 0.12, C.z0 + (C.z1 - C.z0) * (j + 0.5) / nz, [[0.05, 0], [0.3, 0.03], [0.5, 0.08], [0.7, 0.12]], 16);
      }
    },
  },
  service: {
    wall(S) {
      const { set, B, r, h } = S;
      S.pipe(h - 0.3, 0.05, 0.12, ['metal', '#8a6a50']); S.pipe(h - 0.45, 0.03, 0.1, ['iron', '#555']);
      for (const [a, b] of S.runs) for (const [p, q] of bays(a, b, 3)) {
        const u = (p + q) / 2, k = r();
        if (q - p < 1.6 || !S.free(u - 0.7, u + 0.7, 1.6, 2.6) || !S.clear(u - 0.7, u + 0.7, 0, 2.4)) continue;
        if (k < 0.45) { // shelves of crockery
          for (const v of [1.75, 2.2]) {
            set(['wood', '#6a4a30']); B(u - 0.7, u + 0.7, v, v + 0.04, 0, 0.3);
            set(['iron', '#333']); B(u - 0.55, u - 0.52, v - 0.2, v, 0, 0.22); B(u + 0.52, u + 0.55, v - 0.2, v, 0, 0.22);
            if (S.fine) for (let i = 0; i < 5; i++) { const t = u - 0.55 + i * 0.27; if (r() < 0.2) continue; S.prop(r.pick(['bowl', 'tin', 'bottle', 'bowl', 'teacup']), t, v + 0.04, 0.16, { s: 1.2, ry: r() * 6 }); }
          }
          S.take(u - 0.7, u + 0.7, 1.6, 2.6);
        } else if (k < 0.7) { // hanging pans
          set(['iron', '#333']); B(u - 0.7, u + 0.7, 2.3, 2.33, 0.08, 0.11);
          for (let i = 0; i < 5; i++) { const t = u - 0.55 + i * 0.27, rad = r.range(0.09, 0.14); set(['iron', '#333']); B(t - 0.01, t + 0.01, 2.05, 2.3, 0.09, 0.11); S.local(t, m => { set(['brass', r() < 0.6 ? '#b06a40' : '#555']); m.at(0, 2.05 - rad, 0.06, 0, 1, 0, Math.PI / 2); m.cyl(0, 0, 0, rad, rad * 1.05, 0.08, 12); m.pop(); }); }
          S.take(u - 0.7, u + 0.7, 1.6, 2.4);
        }
      }
    },
  },
  office: {
    wall(S) {
      const { set, B, r, h } = S;
      set(tint(S.wall, 0.85)); S.rail(h - 0.12, h, 0.04);
      for (const [a, b] of S.runs) for (const [p, q] of bays(a, b, 4)) {
        const u = (p + q) / 2, k = r();
        if (q - p > 2.5 && S.free(p - 0.1, p + 0.1, 0, h) && p > a + 0.1) { set(tint(S.wall, 0.9)); B(p - 0.12, p + 0.12, 0, h, 0, 0.05); }
        if (q - p < 1.5) continue;
        if (h > 3 && k < 0.35 && S.free(u - 0.5, u + 0.5, h - 1, h - 0.3)) S.prop('vent', u, h - 0.65, 0.03);
        else if (k < 0.55 && S.free(u - 0.6, u + 0.6, 1.3, 2.2) && S.clear(u - 0.6, u + 0.6, 1, 2.2)) { // notice board
          set(['wood', '#5a4030']); B(u - 0.62, u + 0.62, 1.33, 2.17, 0, 0.03); set(['cloth', '#8a6a48']); B(u - 0.58, u + 0.58, 1.37, 2.13, 0, 0.04);
          for (let i = 0; i < 7; i++) { const s = u - 0.5 + (i % 4) * 0.26 + r() * 0.05, v = 1.45 + (i >> 2) * 0.33 + r() * 0.05; set(['matte', r.pick(['#d8d4c8', '#d8d0a0', '#b8c8d0', '#d0b0a8'])]); B(s, s + 0.2, v, v + 0.27, 0.04, 0.045); }
          S.take(u - 0.6, u + 0.6, 1.3, 2.2);
        } else if (k < 0.7 && S.free(u - 0.2, u + 0.2, 0.6, 1.6) && S.clear(u - 0.3, u + 0.3, 0, 1.6)) { // extinguisher
          const [x, z] = S.P(u, 0.12); set(['paint', '#a01c18']); S.m.cyl(x, S.y + 0.7, z, 0.08, 0.08, 0.45, 10); set(['iron', '#222']); S.m.cyl(x, S.y + 1.15, z, 0.03, 0.03, 0.1, 6); set(['paint', '#a01c18']); B(u - 0.12, u + 0.12, 1.4, 1.6, 0, 0.01);
          S.take(u - 0.2, u + 0.2, 0.6, 1.6);
        } else if (k < 0.85 && S.fine && S.free(u - 0.6, u + 0.6, 0.2, 0.9) && S.clear(u - 0.6, u + 0.6, 0, 1)) { // radiator
          set(['paint', '#b8b8b0']); for (let i = 0; i < 14; i++) B(u - 0.56 + i * 0.08, u - 0.5 + i * 0.08, 0.25, 0.85, 0.05, 0.13); B(u - 0.58, u + 0.56, 0.3, 0.34, 0.07, 0.11);
        }
      }
    },
    ceil(C) {
      if (!C.fine || C.R.ceil === null) return;
      coffers(C, 1.2, 0.03, 0.012, ['paint', '#8a8a84']);
      C.set(['matte', '#3a3c3c']);
      for (let i = 0; i < Math.min(8, (C.x1 - C.x0) * (C.z1 - C.z0) / 40); i++) { const x = C.r.range(C.x0 + 1, C.x1 - 1), z = C.r.range(C.z0 + 1, C.z1 - 1); C.m.box(x - 0.3, C.top - 0.02, z - 0.3, x + 0.3, C.top, z + 0.3, 't'); }
    },
  },
  works: {
    wall(S) {
      const { set, B, r, h } = S, st = ['iron', '#3e4246'];
      for (const [a, b] of S.runs) {
        if (b - a < 3) continue;
        for (const [p, q] of bays(a, b, 6)) {
          if (S.free(p - 0.25, p + 0.25, 0, h, 0.2)) { set(st); B(p - 0.2, p + 0.2, 0, h, 0.18, 0.24); B(p - 0.04, p + 0.04, 0, h, 0, 0.2); set(['concrete', '#5a5854']); B(p - 0.35, p + 0.35, 0, 0.5, 0, 0.4); }
          const u = (p + q) / 2;
          if (h > 8 && q - p > 4 && S.free(u - 1.8, u + 1.8, h - 3.2, h - 1)) { // clerestory glazing
            set(['glow', '#8a98a8', 0.35]); B(u - 1.8, u + 1.8, h - 3, h - 1.2, 0, 0.02); set(st);
            for (let i = 0; i <= 4; i++) B(u - 1.84 + i * 0.9, u - 1.76 + i * 0.9, h - 3.05, h - 1.15, 0, 0.08); B(u - 1.85, u + 1.85, h - 2.14, h - 2.06, 0, 0.08); B(u - 1.9, u + 1.9, h - 3.1, h - 3, 0, 0.12);
          }
          if (r() < 0.4 && S.free(u - 0.6, u + 0.6, 1, 2.4) && S.clear(u - 0.7, u + 0.7, 0, 2.4)) { S.prop('panel', u, 0.2, 0.1); set(['iron', '#555']); B(u - 0.03, u + 0.03, 1.9, Math.max(3.2, h * 0.45), 0.02, 0.08); S.take(u - 0.6, u + 0.6, 1, 2.4); }
        }
      }
      const v = Math.max(3.2, h * 0.45);
      if (S.free(S.a0, S.a1, v - 0.2, v + 0.5, 0)) { S.pipe(v, 0.14, 0.4, ['rust', '#8a7464']); S.pipe(v + 0.4, 0.07, 0.35, ['paint', '#8a6a2a']); }
      set(st); S.rail(h * 0.5 + 1.2, h * 0.5 + 1.45, 0.15, false);
    },
    ceil(C) {
      const { m, set, x0, z0, x1, z1, top } = C, alongX = x1 - x0 > z1 - z0;
      if (C.R.ceil === null || !C.R.beams) return;
      set(['iron', '#3a3c40']);
      const span = alongX ? z1 - z0 : x1 - x0, n = Math.max(4, Math.round(span / 3)), D = 1.4;
      for (let t = (alongX ? x0 : z0) + C.R.beams; t < (alongX ? x1 : z1) - 0.5; t += C.R.beams) {
        const P = (k, v) => (alongX ? [t, top - v, z0 + span * k] : [x0 + span * k, top - v, t]);
        m.beam(P(0, D), P(1, D), 0.18);
        if (C.fine) for (let i = 0; i < n; i++) m.beam(P(i / n, i % 2 ? D : 0.3), P((i + 1) / n, i % 2 ? 0.3 : D), 0.1);
      }
      set(['metal', '#6a6c6e']);
      if (alongX) m.box(x0, top - 2.4, z0 + 2, x1, top - 1.7, z0 + 3); else m.box(x0 + 2, top - 2.4, z0, x0 + 3, top - 1.7, z1);
    },
  },
  hall: {
    wall(S) {
      const { set, B, h, R } = S, books = R.dado?.[0] === 'books', stone = R.cornice || tint(S.wall, 1.1), lo = R.dado ? S.dado : 0;
      if (books) shelving(S, lo);
      else if (R.dado) { set(tint(S.trim, 1.2)); S.rail(lo, lo + 0.12, 0.1); }
      set(stone); S.rail(h - 0.6, h - 0.22, 0.25); S.rail(h - 0.8, h - 0.6, 0.12);
      for (const [a, b] of S.runs) {
        if (b - a < 3) continue;
        for (const [p, q] of bays(a, b, 6)) {
          const from = books ? lo + 0.28 : 0;
          if (p > a + 0.1 && S.free(p - 0.4, p + 0.4, from, h - 0.8, 0.15)) {
            set(stone); B(p - 0.35, p + 0.35, from, h - 0.8, 0, 0.22); B(p - 0.48, p + 0.48, h - 1.3, h - 0.8, 0, 0.32); B(p - 0.45, p + 0.45, from, from + 0.5, 0, 0.3);
          }
          const u = (p + q) / 2, w = Math.min(3, q - p - 2), v0 = lo + 1.2, v1 = h - 2;
          if (w > 1.2 && v1 - v0 > 2.5 && S.free(u - w / 2 - 0.3, u + w / 2 + 0.3, v0 - 0.3, v1 + 0.3, 0.2)) { // a blind arch
            S.local(u, m => {
              const rr = w / 2, sp = v1 - rr, n = 10;
              set(tint(S.wall, 0.72)); m.rect(-rr, v0, rr, sp, 0.01);
              for (let i = 0; i < n; i++) { const A = Math.PI * i / n, C = Math.PI * (i + 1) / n; m.tri([0, sp, 0.01], [Math.cos(A) * rr, sp + Math.sin(A) * rr, 0.01], [Math.cos(C) * rr, sp + Math.sin(C) * rr, 0.01], [0, 0, 1]); }
              set(stone); m.box(-rr - 0.25, v0, 0, -rr, sp, 0.14, 'b'); m.box(rr, v0, 0, rr + 0.25, sp, 0.14, 'b'); m.box(-rr - 0.35, v0 - 0.2, 0, rr + 0.35, v0, 0.22, 'b');
              for (let i = 0; i < n; i++) { const A = Math.PI * i / n, C = Math.PI * (i + 1) / n, Q = (t, k, z) => [Math.cos(t) * k, sp + Math.sin(t) * k, z]; m.quad(Q(A, rr, 0.14), Q(A, rr + 0.25, 0.14), Q(C, rr + 0.25, 0.14), Q(C, rr, 0.14)); m.quad(Q(A, rr, 0), Q(A, rr, 0.14), Q(C, rr, 0.14), Q(C, rr, 0)); m.quad(Q(A, rr + 0.25, 0.14), Q(A, rr + 0.25, 0), Q(C, rr + 0.25, 0), Q(C, rr + 0.25, 0.14)); }
            });
          }
        }
      }
    },
    ceil(C) { if (C.R.ceil !== null) coffers(C, C.R.beams || 5, 0.4, 0.5, C.R.beamS || C.trim); },
  },
  crypt: {
    wall(S) {
      const { set, B, h } = S, st = tint(S.wall, 1.2);
      for (const [a, b] of S.runs) for (const [p] of bays(a, b, 4)) if (p > a + 0.1 && S.free(p - 0.3, p + 0.3, 0, h, 0.2) && S.clear(p - 0.3, p + 0.3, 0, h)) { set(st); B(p - 0.25, p + 0.25, 0, h, 0, 0.25); B(p - 0.35, p + 0.35, h - 0.9, h - 0.6, 0, 0.35); }
    },
    ceil(C) {
      const { m, set, x0, z0, x1, z1, top } = C, alongX = x1 - x0 > z1 - z0, span = alongX ? z1 - z0 : x1 - x0, L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / 4)), rise = Math.min(1.2, C.h * 0.25);
      set(tint(C.wall, 1.2));
      for (let i = 1; i < n; i++) {
        const t = (alongX ? x0 : z0) + L * i / n, P = k => { const s = span * k, v = top - 0.1 - rise * (1 - Math.sin(Math.PI * k)); return alongX ? [t, v, z0 + s] : [x0 + s, v, t]; };
        for (let k = 0; k < 10; k++) m.beam(P(k / 10), P((k + 1) / 10), 0.4, 0.4);
      }
    },
  },
  bunker: {
    wall(S) {
      const { set, B, h } = S;
      S.pipe(h - 0.25, 0.08, 0.2, ['iron', '#5a5c5e']); S.pipe(h - 0.25, 0.04, 0.42, ['brass', '#8a6a40']);
      for (const [a, b] of S.runs) for (const [p, q] of bays(a, b, 4)) {
        if (p > a + 0.1 && S.free(p - 0.2, p + 0.2, 0, h)) { set(['concrete', '#7a7874']); B(p - 0.2, p + 0.2, 0, h, 0, 0.15); }
        const u = (p + q) / 2; if (S.r() < 0.3 && q - p > 2 && S.free(u - 0.5, u + 0.5, h - 1.3, h - 0.5)) S.prop('vent', u, h - 0.9, 0.03);
      }
    },
    ceil(C) { coffers(C, 4, 0.3, 0.25, ['concrete', '#6e6c68']); },
  },
};
