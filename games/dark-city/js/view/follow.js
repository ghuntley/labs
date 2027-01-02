// Composition of the camera that follows the player. Each kind of play has its own stance: lower and
// longer-lensed for walking, raised a little for searching and fighting, dropped and tilted up toward
// buildings being shaped. The view leans gently toward whatever matters ahead, without turning the
// direction in which the player moves.
import { F } from '../core/feel.js';
import { clamp, lerp, damp, wrap, yawTo, dist2, smooth } from '../core/util.js';

const REST = 0.16; // the pitch the game starts every scene with

// [metres behind, lens in degrees, height of the pivot, radians the boom rises, radians the view looks down,
//  metres off the shoulder, how strongly the view leans toward what matters]
// Outdoor and indoor stances.
export const STANCES = {
  walk:   { out: [3.6, 47, 1.55, 0.08, 0.06, 0.6, 0.5], in: [2.8, 53, 1.55, 0.11, 0.11, 0.42, 0.5] },
  search: { out: [3.6, 49, 1.5, 0.11, 0.11, 0.58, 0.7], in: [2.8, 55, 1.5, 0.16, 0.17, 0.45, 0.8] },
  tail:   { out: [3.8, 45, 1.6, 0.09, 0.06, 0.68, 0.8], in: [2.9, 53, 1.55, 0.13, 0.11, 0.48, 0.7] },
  run:    { out: [4.0, 52, 1.5, 0.14, 0.13, 0.45, 0.4], in: [3.0, 58, 1.5, 0.16, 0.16, 0.35, 0.4] },
  fight:  { out: [5.0, 52, 1.45, 0.16, 0.15, 0.55, 0.6], in: [3.6, 59, 1.45, 0.17, 0.16, 0.42, 0.6] },
  duel:   { out: [4.8, 51, 1.5, 0.08, 0.08, 0.9, 0.8], in: [3.7, 57, 1.5, 0.1, 0.1, 0.7, 0.8] },
  shape:  { out: [5.8, 55, 1.45, 0.12, 0.12, 0.8, 1], in: [3.3, 59, 1.5, 0.15, 0.15, 0.55, 0.8] },
};

export function stanceOf(g) {
  const t = g.task, k = t?.b.k;
  if (k === 'fight') return 'fight';
  if (k === 'duel' || k === 'clash') return 'duel';
  if (k === 'shape' || k === 'oppose' || k === 'shift') return 'shape';
  if (k === 'chase' || t?.run || (g.canJump && k !== 'find')) return 'run';
  if (k === 'follow' || k === 'sneak') return 'tail';
  if (k === 'find' || k === 'tune') return 'search';
  return 'walk';
}

const marksOf = t => { try { return (t.marks() || []).filter(m => m?.p); } catch { return []; } };
const ofHandle = (me, h) => (h.b ? [h.b.x, clamp(lerp(me.p[1], h.b.top, 0.4), h.b.y + 1, Math.max(h.b.y + 1, h.b.top)), h.b.z] : h.aim());

// What matters ahead: a point and a weight, or null.
export function interest(g, yaw) {
  const me = g.me, t = g.task, T = g.tuner; if (!t || !me) return null;
  const h = T.held || T.target;
  if (h && !h.done && !(h.b && me.under === h.b)) return { p: ofHandle(me, h), w: T.held ? 1 : 0.7, big: !!h.b };
  if (t.foe?.p) return { p: t.foe.head(), w: 1 };
  const inside = g.kit.interior, k = t.b.k;
  const reach = k === 'find' || k === 'tune' ? (inside ? 8 : 18) : k === 'fight' ? 14 : 90;
  let best = null, bs = 1e9, sx = 0, sy = 0, sz = 0, sw = 0;
  for (const m of marksOf(t)) {
    if (m.kind === 'guard') continue;
    const p = m.h?.b ? ofHandle(me, m.h) : m.kind === 'danger' ? [m.p[0], lerp(me.p[1], m.p[1], 0.4), m.p[2]] : m.p, d = dist2(me.p, p);
    if (d > reach || d < 0.4) continue;
    const off = Math.abs(wrap(yawTo(me.p, p) - yaw)); if (off > 0.9) continue;
    if (k === 'fight') { if (m.kind === 'tune') continue; const w = 1 / (1 + d * 0.3); sx += p[0] * w; sy += (p[1] - 0.5) * w; sz += p[2] * w; sw += w; continue; }
    const s = off * 2 + d * 0.08 + (m.kind === 'opt' ? 1 : 0);
    if (s < bs) { bs = s; best = { p, w: (1 - smooth((off - 0.5) / 0.4)) * (1 - smooth((d - reach * 0.7) / (reach * 0.3))) * (m.kind === 'opt' ? 0.5 : 1), big: !!m.h?.b || m.kind === 'danger' }; }
  }
  if (sw) return { p: [sx / sw, sy / sw, sz / sw], w: 1 };
  return best;
}

export class Follow {
  constructor() { this.reset(); }
  reset() { this.s = null; this.tilt = 0; this.pan = 0; this.manual = 0; this.ahead = 0; this.run = 0; this.hold = 0; }

  // Eases toward the stance of the moment and returns it.
  stance(g, dt, snap) {
    const S = STANCES[stanceOf(g)][g.kit.interior ? 'in' : 'out'];
    if (!this.s || snap) this.s = S.slice();
    else for (let i = 0; i < S.length; i++) this.s[i] = damp(this.s[i], S[i], F.camStanceK, dt);
    return this.s;
  }

  // Leans the view toward the point of interest, setting `tilt` (down) and `pan` in radians. `up` bounds the rise.
  lean(g, pos, yaw, look, k, dt, snap, inp, up = 1) {
    // once the player has tilted the view themselves the lean gives way, and returns slowly on the move
    if (inp && Math.abs(inp.ly || 0) > 1e-4) this.manual = 1; else if (this.manual > 0 && g.me.speed > 1) this.manual = Math.max(0, this.manual - dt * 0.2);
    const I = k > 0.01 ? interest(g, yaw) : null;
    let tilt = 0, pan = 0;
    if (I) {
      const d = Math.max(1.5, dist2(pos, I.p)), down = Math.atan2(pos[1] - I.p[1], d);
      const w = k * I.w * (1 - this.manual * 0.8);
      tilt = clamp((down - look) * w * (I.big ? 0.7 : 0.55), I.big ? -F.camTiltUpRad : -F.camTiltRad, I.big ? F.camTiltRad * 0.6 : F.camTiltRad);
      tilt = Math.max(tilt, -Math.max(0, up));
      pan = clamp(wrap(yawTo(pos, I.p) - yaw) * w * 0.3, -F.camPanRad, F.camPanRad);
    }
    const m = this.comfort ?? 1; pan *= m; tilt *= 0.5 + 0.5 * m;
    this.tilt = snap ? tilt : damp(this.tilt, tilt, F.camLeanK, dt);
    this.pan = snap ? pan : damp(this.pan, pan, F.camLeanK, dt);
  }
}

// The boom's rise and the view's dip for the pitch the player has set.
export function pitches(pitch, rise, look) {
  const u = pitch - REST;
  // looking up drops the boom only part of the way, so the camera stays off the ground
  return [u < 0 ? rise + u * 0.6 : rise + u, look + u];
}
