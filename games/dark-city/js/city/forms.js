// Masses made to be moved by the player: lifting platforms, rising bridges and barrier walls.
// They are drawn as works of the machines under the city, so that they look intended at any height.
import { clamp } from '../core/util.js';
import { shadec } from './builder.js';
import * as L from './layout.js';

const { V_SHAFT, V_BASE, V_TOP, V_SPAN, F_RIGID, F_SPIN, F_BIG, F_CORE } = L;
const PI = Math.PI;
export const FORMS = ['lift', 'span', 'wall'];

// Which form a building takes, or null for an ordinary building.
export function formOf(b, W = b.w, D = b.d) {
  if (b.form) return FORMS.includes(b.form) ? b.form : null;
  if (b.solid === false || b.sign || b.crown || b.style === 'chimney' || b.style === 'spire') return null;
  const m = Math.min(W, D), M = Math.max(W, D), walk = !!(b.tunable || b.walk), H0 = b.home?.h ?? b.h;
  const works = b.style === 'industrial' || b.style === 'warehouse';
  if (m <= 7.5 && M / m >= 2.2 && (walk || b.fixed || (b.y || 0) < 0)) return walk && works && M < 18 ? 'span' : 'wall';
  if (walk && M <= 13 && m <= 10.5 && (works || H0 < 8)) return 'lift';
  return null;
}

export function planForm(P, form, b) {
  P.special = form; P.G = 0; P.top = 0; P.S0 = form === 'wall' ? 4 : 3; P.n0 = 0;
  P.tiers = [{ k0: 0, k1: 1e9, x: 0, z: 0, w: P.W, d: P.D }];
  P.crown = ''; P.skew = [0, 0]; P.taper = 0; P.flood = 0.5; P.floodC = [1, 0.7, 0.4];
  P.stone = !['industrial', 'warehouse', 'office'].includes(P.style);
  P.sunk = (b.y || 0) < -1;
  return P;
}

const IRON = { s: 'iron', c: 0x4a4642 }, BRASS = { s: 'brass', c: 0x9a7440 }, STEEL = { s: 'steel', c: 0x5a5a58 }, RUST = { s: 'metal', c: 0x5a4034 };
const works = (mode, o = {}) => ({ k: L.K_WORKS, c: 0x6a645c, c2: 0xa07a44, ...o, q: [mode, ...(o.q || [])] });

export function emitForm(B, P) {
  if (P.special === 'lift') lift(B, P); else if (P.special === 'span') span(B, P); else wall(B, P);
}

// A deck with a chamfered lip, a band of small lamps beneath and an inlaid plate on top.
function deck(B, P, t, mode) {
  const { W, D } = P, lod = B.lod;
  B.mode(V_TOP);
  B.put(lod === 0 ? 'bevelL' : 'box', 0, -t, 0, W, t, D, { ...works(mode, { c: P.stone ? P.col : 0x5c5852, s: P.stone ? P.surf : 'iron', q: [t] }), fit: true, f: F_CORE });
  if (lod < 2) {
    B.put('band', 0, -t - 0.02, 0, W - 0.1, 0.16, D - 0.1, { ...BRASS, fit: true });
    // marker lamps at the corners, flush with the deck
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.glow('box', sx * (W / 2 - 0.22), -0.01, sz * (D / 2 - 0.22), 0.16, 0.03, 0.16, 0xffa850, 0.7, { blink: 3, rate: 1.5, phase: sx + sz });
  }
}

// The frame set in the ground that the mass rises through.
function socket(B, P) {
  if (B.lod === 2 || P.sunk) return;
  const { W, D } = P;
  B.mode(V_BASE);
  B.put('bandW', 0, -0.05, 0, W + 0.1, 0.3, D + 0.1, { ...IRON, fit: true });
  if (B.lod === 0) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.put('bevel', sx * (W / 2 + 0.25), 0, sz * (D / 2 + 0.25), 0.7, 0.4, 0.7, IRON);
    B.put('gear', sx * (W / 2 + 0.25), 0.4, sz * (D / 2 + 0.25), 0.9, 0.12, 0.9, { ...BRASS, s2: 'iron', c2: 0x333333, f: F_SPIN | F_RIGID, order: sx * sz > 0 ? 0.2 : 0.8 });
  }
}

function lift(B, P) {
  const { W, D, S0 } = P, lod = B.lod, t = 0.7, pier = clamp(Math.min(W, D) * 0.13, 0.6, 1.2);
  deck(B, P, t, 0);
  socket(B, P);
  const body = P.stone ? { s: P.surf, c: P.col } : { s: 'iron', c: 0x5a5650 };
  const n = Math.min(B.maxK, 40);
  if (lod === 2) {
    B.mode(V_SPAN); B.put('walls', 0, 0, 0, W - 0.5, -t, D - 0.5, { ...works(1, { ...body, q: [S0, t] }), fit: true, f: F_BIG });
    return;
  }
  B.mode(V_SHAFT);
  for (let k = 0; k < n; k++) {
    // each stage rides a little inside the one above, like the tubes of a spyglass
    const ins = 0.25 + Math.min(k, 4) * 0.12, w = W - ins * 2, d = D - ins * 2, y = -t - (k + 1) * S0;
    const core = { x: 0, z: 0, w: w - 0.7, d: d - 0.7 };
    B.put('slab', 0, y, 0, core.w, S0, core.d, { ...works(1, { ...body, q: [S0, t] }), fit: true, key: k, seed: k * 7 + 1 });
    B.put('slab', 0, y + S0 - 0.3, 0, w, 0.3, d, { ...(k % 2 ? IRON : body), fit: true, key: k });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.put(lod === 0 ? 'bevel' : 'box', sx * (w / 2 - pier / 2), y, sz * (d / 2 - pier / 2), pier, S0 - 0.3, pier, { ...body, key: k });
    if (lod === 0 && k < 8) for (let i = 0; i < 4; i++) {
      const F = B.face(core, i), free = F.width - pier * 2 + 0.7;
      if ((k + i) % 2 === 0) for (const s of [-1, 1]) {
        F.put('tube', s * free * 0.3, y, 0.16, 0.2, S0 - 0.3, 0.2, { ...STEEL, key: k });
        F.put('cyl8', s * free * 0.3, y + 0.2, 0.16, 0.36, 1.1, 0.36, { ...IRON, key: k });
        F.put('cyl8', s * free * 0.3, y + 1.25, 0.16, 0.42, 0.1, 0.42, { ...BRASS, key: k });
      }
      else F.put('wbox', 0, y, 0, 0.3, S0 - 0.3, 0.22, { ...works(4, { ...BRASS }), key: k }); // toothed rack
    }
  }
  B.lights.push({ x: 0, y: 1.5, z: D / 2 + 1, c: 0xffa860, k: 0.5 });
}

// A bridge deck carried on trestles.
function span(B, P) {
  const { W, D, S0 } = P, lod = B.lod, t = 0.6, alongZ = D >= W, len = alongZ ? D : W, wid = alongZ ? W : D;
  deck(B, P, t, 2);
  const at = (u, v) => (alongZ ? [v, u] : [u, v]), yaw = alongZ ? PI / 2 : 0;
  const nT = Math.max(2, Math.round(len / 6) + 1), us = Array.from({ length: nT }, (_, i) => -len / 2 + 1 + i * (len - 2) / (nT - 1));
  B.mode(V_TOP);
  // kerbs and a low rail along both sides; the ends stay open
  for (const s of [-1, 1]) {
    const [x, z] = at(0, s * (wid / 2 - 0.12));
    B.put('box', x, 0, z, len, 0.18, 0.24, { ...IRON, yaw });
    if (lod < 2) {
      B.put('card', x, 0.18, z, len - 0.6, 0.8, 0.1, { yaw, k: L.K_GRILLE, c: 0x2a2a2a, q: [0.5, 0.02, 0, 0] });
      B.put('box', x, 0.98, z, len - 0.6, 0.06, 0.08, { ...BRASS, yaw });
    }
  }
  // trusses between the trestles
  if (lod < 2) for (let i = 0; i < nT - 1; i++) for (const s of [-1, 1]) {
    const u0 = us[i] + 0.8, u1 = us[i + 1] - 0.8, v = s * (wid / 2 - 0.4), dep = 1.8, [gx, gz] = at((u0 + u1) / 2, v);
    B.put('box', gx, -t - dep, gz, u1 - u0, 0.25, 0.25, { ...IRON, yaw });
    const nb = Math.max(2, Math.round((u1 - u0) / 1.8)), bl = (u1 - u0) / nb;
    for (let j = 0; j < nb; j++) {
      const dir = j % 2 ? -1 : 1, [bx, bz] = at(u0 + (j + (dir > 0 ? 0 : 1)) * bl, v);
      // tilt leans a piece toward its own +z
      B.put('box', bx, -t - dep, bz, 0.16, Math.hypot(bl, dep), 0.16, { ...IRON, yaw: (alongZ ? 0 : PI / 2) + (dir > 0 ? 0 : PI), tilt: Math.atan2(bl, dep) });
    }
  }
  const n = Math.min(B.maxK, 40);
  for (const u of us) {
    const [x, z] = at(u, 0), tw = wid - 0.8, td = 1.8;
    const [sw, sd] = alongZ ? [tw, td] : [td, tw];
    if (lod === 2) { B.mode(V_SPAN); B.put('walls', x, 0, z, sw, -t, sd, { ...works(1, { q: [S0, t] }), f: F_BIG }); continue; }
    B.mode(V_SHAFT);
    for (let k = 0; k < n; k++) {
      const y = -t - (k + 1) * S0;
      B.put('slab', x, y, z, sw - 0.5, S0, sd - 0.5, { ...works(1, { q: [S0, t] }), key: k, seed: k * 5 + u });
      for (const s of [-1, 1]) { const [px, pz] = at(u, s * (tw / 2 - 0.3)); B.put(lod === 0 ? 'bevel' : 'box', px, y, pz, alongZ ? 0.6 : td, S0, alongZ ? td : 0.6, { ...IRON, key: k }); }
      B.put('slab', x, y + S0 - 0.35, z, sw + 0.1, 0.35, sd + 0.1, { ...RUST, key: k });
    }
  }
}

// A barrier: blind arcades in heavy masonry, or riveted sluice gates.
function wall(B, P) {
  const { W, D, S0 } = P, lod = B.lod, alongZ = D > W, len = alongZ ? D : W, wid = alongZ ? W : D;
  const stone = P.stone, goth = P.style === 'gothic';
  const body = stone ? { s: P.surf === 'brick' ? 'ashlar' : P.surf, c: shadec(P.col, 0.85) } : { s: 'concrete', c: 0x5e5c56 };
  const trim = stone ? { s: P.trimS, c: shadec(P.trim, 0.85) } : IRON;
  const t = 1.0, m = { x: 0, z: 0, w: W, d: D };
  const faces = (alongZ ? [1, 3] : [0, 2]).map(i => B.face(m, i));
  const nb = Math.max(1, Math.round(len / (stone ? 4.4 : 5))), bw = len / nb;
  const mode = stone ? (goth ? 5 : 6) : 3;

  // coping
  B.mode(V_TOP);
  B.put(lod === 0 ? 'bevelL' : 'box', 0, -t, 0, W, t, D, { ...body, fit: true, f: F_CORE });
  if (lod < 2) B.put(stone ? 'corniceS' : 'bandW', 0, -t, 0, W, t * 0.8, D, { ...trim, fit: true });
  if (!P.walk) {
    for (const F of faces) {
      if (goth && lod < 2) { const n = Math.round(len / 4); for (let j = 0; j < n; j++) F.prop('merlons', -len / 2 + (j + 0.5) * len / n, 0, -0.25, { sc: [len / n / 4, 0.9, 1], ...body }); }
      else if (!stone && lod < 2) F.put('card', 0, 0, -0.2, len, 1.0, 0.1, { k: L.K_GRILLE, c: 0x2a2a2a, q: [0.8, 0.025, 0, 0] });
    }
    for (const s of [-1, 1]) { const x = alongZ ? 0 : s * (len / 2 - 1), z = alongZ ? s * (len / 2 - 1) : 0;
      if (goth) B.prop('pinnacle', x, 0, z, { sc: [1.6, 1.3, 1.6], ...trim, f: L.F_SPROUT, order: 0.5 });
      else if (!stone) { B.put('box', x, 0, z, 1.8, 1.6, 1.8, { ...IRON, f: F_RIGID }); B.glow('box', x, 1.6, z, 0.4, 0.4, 0.4, 0xff4020, 1.2, { blink: 3, rate: 2, phase: s }); } }
  } else B.put('parapet', 0, 0, 0, W, 0.4, D, { ...body, s2: trim.s, c2: trim.c, fit: true });

  // the body, one mass whose courses hang from the coping
  B.mode(V_SPAN);
  const ins = lod === 2 ? 0 : 0.5;
  B.put(B.live || B.ctx.bent ? 'tower' : 'walls', 0, 0, 0, alongZ ? W - ins * 2 : W, -t, alongZ ? D : D - ins * 2, { ...works(mode, { ...body, c2: stone ? trim.c : 0x8a6a40, q: [S0 * 2, t, bw] }), fit: true, f: F_BIG });
  if (lod < 2) for (const F of faces) {
    for (let i = 0; i <= nb; i++) {
      const u = clamp(-len / 2 + i * bw, -len / 2 + 0.5, len / 2 - 0.5), pw = i === 0 || i === nb ? 1.2 : 0.8;
      F.put(lod === 0 ? 'wbevel' : 'wbox', u, 0, -ins - 0.05, pw, -t, ins + 0.1, { ...(stone ? body : IRON), f: F_BIG });
      if (!stone && lod === 0) F.put('wbox', u, 0, 0.05, 0.25, -t, 0.12, { ...works(4, BRASS) });
    }
    // a great seal at the heart of the wall
    B.mode(V_SHAFT);
    const R0 = Math.min(bw * 0.9, 4.2);
    F.put(lod === 0 ? 'wbevel' : 'wbox', 0, -t - S0 - R0 / 2 - 0.3, -ins, R0 + 0.6, R0 + 0.6, ins + 0.3, { ...trim });
    F.put('quad', 0, -t - S0 - R0 / 2, 0.32, R0, R0, 0.1, { ...works(7, { c: 0x3a3632, c2: 0xb08a48 }) });
    B.mode(V_SPAN);
  }
  if (!P.sunk) socket(B, P);
  B.lights.push({ x: alongZ ? W / 2 + 2 : 0, y: 3, z: alongZ ? 0 : D / 2 + 2, c: 0xffa860, k: 0.6 });
}
