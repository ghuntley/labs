// How things are carried, aimed and brandished.
import { S } from './puppet.js';
import { holdOf } from './holds.js';
import { qrot, vadd } from './rig.js';

// Where a point of a held prop lies, given the hand target just set.
export function onProp(p, s, v) {
  const sd = p.side(s), A = p.arms[sd]; if (!A.q) return A.t;
  p.follow(A);
  const g = sd === 'L' ? 1 : -1, k = p.propK || 1;
  // prop axes in the hand's rest frame: x = (0, g, 0) mirrored on the left, y = (0, 0, 1), z = (g, 0, 0)
  return vadd(A.t, qrot(A.q, [g * v[2] * k, -v[0] * k, v[1] * k]));
}
// Grip with one hand and bring the other to the prop's second grip.
export function twoHand(p, s, x, y, z, up, fw, o = {}) {
  const at = o.at || 'chest', w = o.w ?? 1;
  p.hand(s, x, y, z, { at, up, fw, g: 'hold', w, e: o.e || [0.7, -1, -0.2] });
  const g2 = o.g2 || holdOf(p.held)?.g2 || [0, -0.09, 0], os = s === 'R' ? 'L' : 'R';
  const fq = p.frameQ(at);
  const pos = onProp(p, s, g2);
  // the same directions seen from the other side
  p.hand(os, 0, 0, 0, { pos, fq, up: [-up[0], up[1], up[2]], fw: o.fw2 || [-fw[0], fw[1], fw[2]], g: 'hold', w, e: o.e2 || [0.7, -1, -0.2] });
}

export function aimGun(p, c, k = 1, kick = 0) {
  const h = holdOf(c.held), dual = c.heldL && holdOf(c.heldL)?.kind === 'pistol';
  const pitch = (c.aimPitch || 0) - kick * 0.35;
  const fw = [0, -Math.sin(pitch), Math.cos(pitch)], up = [0, Math.cos(pitch), Math.sin(pitch)];
  if (h?.kind === 'rifle') {
    if (k > 0.7) twoHand(p, 'R', 0.12, -0.1 + kick * 0.02, 0.3 - kick * 0.06, up, [-0.12, fw[1], fw[2]], { at: 'body', fw2: [0.6, 0.2, 0.8], e: [1, -0.6, -0.3] });
    else twoHand(p, 'R', 0.16, -0.36, 0.22, [0, 1, 0.3], [-0.6, -0.3, 1], { fw2: [0.8, 0.3, 0.5] });
    return;
  }
  const s = c.held ? 'R' : 'L';
  if (dual) { for (const sd of ['L', 'R']) p.hand(sd, 0.02, -0.05 + kick * 0.03, 0.58 - kick * 0.06, { at: 'sh', dir: 'body', up, fw, g: 'gun' }); return; }
  if (!h) { p.hand('R', 0.0, 0, 0.6, { at: 'sh', f: fw, n: [-1, 0, 0], g: 'point' }); return; }
  if (k > 0.7) {
    p.hand(s, 0.08, -0.06 + kick * 0.03 - pitch * 0.4, 0.55 - kick * 0.07, { at: 'body', up, fw, g: 'gun', e: [0.6, -1, 0] });
    if (!h.tool) p.hand(s === 'R' ? 'L' : 'R', -0.04, -0.1 + kick * 0.03 - pitch * 0.4, 0.53 - kick * 0.07, { at: 'body', f: [-0.3, 0.2, 1], n: [-1, 0.5, 0], g: 'cup' });
  } else p.hand(s, 0.15, -0.3, 0.38, { up: [0, 1, 0.4], fw: [-0.1, -0.4, 1], g: 'gun' });
}

export function guardBlade(p, c, point = 0) {
  const b = S(c.t * 2.5) * 0.015;
  if (point) twoHand(p, 'R', 0.05, -0.2 + b, 0.42, [-0.05, 0.25, 1], [0, -1, 0.25]);
  else twoHand(p, 'R', 0.1, -0.3 + b, 0.32, [-0.25, 1, 0.55], [0, -0.5, 1]);
}

// Binoculars at the eyes.
export function scope(p, s = 'R', w = 1) {
  const k = (p.propK || 1) / p.hs;
  twoHand(p, s, 0.065 * k, -0.01, 0.1 * k + 0.02, [0, 0, 1], [0, -1, 0], { at: 'head', w, e: [1, -1, 0.2], e2: [1, -1, 0.2] });
}

const H2 = (p, s, x, y, z, w) => p.hand(s, x, y, z, { f: [-0.5, 0, 1], n: [0, 1, 0], g: 'flat', w });

// The resting carry for whatever is in hand `s`.
export function carry(p, c, s, id, w = 1) {
  const h = holdOf(id); if (!h) return;
  const sw = S(c.ph * 6.283) * c.mv * (s === 'R' ? 1 : -1), t = c.t, seat = c.seat ? 0.08 : 0;
  const H = (x, y, z, o) => p.hand(s, x, y + seat, z, { w, g: 'hold', ...o });
  switch (h.kind) {
    case 'pistol': if (h.tool) H(0.2, -0.25, 0.32, { up: [0, 1, 0], fw: [-0.1, 0, 1], g: 'gun' }); else H(0.26, -0.5, 0.14 + sw * 0.06, { up: [0, 0.5, 1], fw: [0, -1, 0.5], g: 'gun' }); break;
    case 'rifle': twoHand(p, s, 0.16, -0.36 + seat, 0.22, [-0.3, 0.9, -0.3], [-0.8, 0.1, 0.6], { fw2: [0.8, 0.3, 0.5], w }); break;
    case 'blade': H(0.28, -0.42, 0.2 + sw * 0.04, { up: [0.25, 0.6, 1], fw: [0, -1, 0.6] }); break;
    case 'cup': H(0.17, -0.27, 0.3, { up: [0, 1, 0], fw: [-0.4, 0, 1] }); break;
    case 'mic': if (c.talk) p.hand(s, 0.03, -0.1, 0.12, { at: 'mouth', up: [-0.2, 1, -0.5], fw: [-0.5, -0.3, -1], g: 'hold', w }); else H(0.15, -0.22, 0.3, { up: [-0.1, 1, 0.1], fw: [-0.5, 0, 1] }); break;
    case 'bullhorn': if (c.talk) p.hand(s, 0.0, -0.13, 0.1, { at: 'mouth', up: [0, 1, 0], fw: [0, 0, 1], g: 'gun', w, e: [0.6, -1, 0] }); else H(0.24, -0.35, 0.25, { up: [0, 1, 0.3], fw: [0, -0.3, 1], g: 'gun' }); break;
    case 'phone': if (c.talk || c.hear) p.hand(s, 0.11, -0.05, -0.04, { at: 'head', up: [0, 1, -0.6], fw: [0, 0.6, 1], g: 'hold', e: [0.6, -1, 0.3], w }); else H(0.15, -0.25, 0.3, { up: [-0.2, 0.7, 0.7], fw: [-1, 0, 0] }); break;
    case 'cigar': { const k = Math.max(0, S(t * 0.8)) ** 6; H(0.22, -0.2, 0.3, { f: [-0.6, 0.4, 0.8], n: [-1, 0.3, -0.5], g: [0.7, 0.3] }); if (k > 0.01 && !c.talk) p.hand(s, 0.04, -0.02, 0.08, { at: 'mouth', f: [-0.5, 0.6, -0.5], n: [-1, 0, 0], g: [0.7, 0.3], w: k * w }); break; }
    case 'show': H(0.2, -0.2, 0.34, { up: [0, 1, 0.1], fw: [-1, 0, 0.5], g: 'cup' }); break;
    case 'read': H(0.14, -0.27, 0.34, { up: [-0.1, 0.7, 0.7], fw: [-1, 0, 0.2], g: 'cup' }); break;
    case 'read2': twoHand(p, s, 0.2, -0.24 + seat, 0.38, [0, 1, 0.4], [0, -0.4, 1], { w }); break;
    case 'scope': scope(p, s, w); break;
    case 'remote': H(0.16, -0.22, 0.38, { up: [0, 1, -0.2], fw: [-0.2, 0.2, 1], g: 'gun' }); break;
    case 'mirror': H(0.14, -0.2, 0.45, { up: [-0.1, 1, 0], fw: [-1, 0, 0.15], e: [0.8, -1, 0] }); break;
    case 'hat': H(0.4, 0.0 + S(t * 5) * 0.03, 0.25, { up: [0.3, 1, 0], fw: [-1, 0, 0.3], g: 'cup', e: [1, -1, 0] }); break;
    case 'hang': H(0.3, -0.56, 0.03 + sw * 0.05, { up: [0, 0, 1], fw: [0, -1, 0], e: [0.5, 0, -1] }); break;
    case 'parasol': H(0.12, -0.12, 0.25, { up: [0.05, 1, -0.15], fw: [-0.8, 0, 0.6] }); break;
    case 'torch': H(0.25, -0.12, 0.35, { up: [0.1, 1, 0.3], fw: [-0.3, -0.3, 1] }); break;
    case 'small': H(0.18, -0.3, 0.28, { up: [0, 0.8, 0.6], fw: [-0.5, -0.2, 1], g: [0.6, 0.5] }); break;
    case 'ring': if (c.glow > 0.05) H(0.14, -0.12, 0.38, { f: [-0.2, 0.5, 1], n: [-0.3, -1, 0], g: 'fist', w: w * Math.min(1, c.glow * 2) }); break;
    case 'pole': twoHand(p, s, 0.24, -0.25, 0.32, [0.05, 1, 0.15], [-0.5, 0, 1], { w }); break;
    case 'boom': twoHand(p, s, 0.12, 0.25, 0.3, [-0.15, 0.4, 1], [0, 1, -0.4], { w, e: [1, -0.3, 0] }); break;
    case 'cane': if (c.seat) H(0.15, -0.3, 0.35, { up: [0, 0, 1], fw: [-1, 0, 0] }); else H(0.3, -0.5, 0.18 + sw * 0.1, { up: [0, 0.1, 1], fw: [0, -1, 0.1] }); break;
    case 'box': { const o = s === 'R' ? 'L' : 'R'; H(0.1, -0.3, 0.36, { f: [-0.5, 0, 1], n: [0, 1, 0], g: 'flat' }); H2(p, o, 0.12, -0.3 + seat, 0.38, w); break; }
    case 'tray': H(0.2, -0.2, 0.36, { f: [-0.3, 0, 1], n: [0, 1, 0], g: 'flat' }); break;
    case 'tool': H(0.24, -0.38, 0.25 + sw * 0.05, { up: [0, 0.7, 0.7], fw: [0, -0.7, 0.7] }); break;
  }
}
