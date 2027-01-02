// Chooses and holds the camera for conversations: which side of the line to stand on,
// how close to come, and where the speaker sits in the frame.
import { T } from '../../core/tuning.js';
import { clamp, wrap, hashStr, damp, smooth } from '../../core/util.js';

// Metres of height in frame for each size of shot.
export const SIZES = { wide: 1.4, medium: 1.02, close: 0.8, tight: 0.68 };
const INTIMATE = new Set(['sad', 'afraid', 'pain', 'angry', 'cold', 'tired']);
const OFFSETS = [0.42, 0.58, 0.28, 0.75, 0.14, 0.95, 1.2];

// How close a line asks to be seen. `beat` counts the shots of this exchange.
export function sizeFor(line, info, beat, choosing) {
  if (choosing) return 'medium';
  if (!line) return 'medium';
  const h = hashStr(line.text || '') % 100;
  const mood = info?.mood, k = info?.k || 0;
  if (info?.gesture === 'whisper' || info?.gesture === 'shout') return k > 0.9 ? 'tight' : 'close';
  if (INTIMATE.has(mood) && k >= 0.9) return h < 35 ? 'tight' : 'close';
  if (beat === 0) return h < 40 ? 'wide' : 'medium';
  if (INTIMATE.has(mood) || mood === 'urgent') return h < 60 ? 'close' : 'medium';
  if ((line.text || '').length > 110) return h < 50 ? 'close' : 'medium';
  return h < 25 ? 'close' : h < 85 ? 'medium' : 'wide';
}

// B: subject {x,y,z,face}. A: listener. env: { sight(ax,ay,az,bx,by,bz) -> 0..1, open(x,z), others: [{x,z}] }
// Returns the best place to stand: { x, y, z, d, side, off, hit, clear }.
export function findPlace(B, A, env, { dist = 2.4, side = 1, rise = 0, solo = false, lean = 0 } = {}) {
  let best = null;
  const consider = (off, s, reach) => {
    const an = B.face + off * s, ux = Math.sin(an), uz = Math.cos(an), cy = B.y + rise;
    // start clear of the chair the subject sits in
    const r0 = 0.3, t = env.sight(B.x + ux * r0, B.y, B.z + uz * r0, B.x + ux * (reach + 0.25), cy, B.z + uz * (reach + 0.25));
    const room = t >= 1 ? reach : Math.max(0, r0 + (reach + 0.25 - r0) * t - 0.25);
    let d = Math.min(reach, room);
    if (env.open) while (d > 0.6 && !env.open(B.x + ux * d, B.z + uz * d)) d -= 0.2;
    d = Math.max(d, 0.5);
    const x = B.x + ux * d, z = B.z + uz * d;
    const along = (A.x - B.x) * ux + (A.z - B.z) * uz, perp = Math.abs((A.x - B.x) * uz - (A.z - B.z) * ux);
    // a listener well behind the lens is simply left out of the shot
    const hit = !solo && along > 0 && along < d + 0.5 && perp < 0.32 + 0.4 * along / d, behind = hit && along > d - 0.1;
    let score = -Math.abs(off - (0.42 + lean)) * 2.4 - (off < 0.2 ? 0.5 : 0) - (off > 1 ? 0.8 : 0) + (s === side ? 0.35 : 0);
    score -= Math.max(0, 1 - d / Math.min(reach, 1.8)) * 4 + Math.max(0, (reach - d) / reach) * 0.8;
    if (hit) score -= behind ? 0.3 : perp < 0.3 + 0.3 * along / d ? 2.5 : 0.5;
    for (const o of env.others || []) {
      const oa = (o.x - B.x) * ux + (o.z - B.z) * uz, op = Math.abs((o.x - B.x) * uz - (o.z - B.z) * ux);
      if (oa > 0.2 && oa < d + 0.4 && op < 0.3 + 0.25 * oa / d) score -= 1.5;
    }
    if (best && score <= best.score) return;
    // nothing may cross the chest or crowd the lens
    const chest = env.sight(x, cy, z, B.x + ux * r0, B.y - 0.35, B.z + uz * r0);
    if (chest < 1) score -= 0.8;
    for (let q = -3; q <= 3; q++) {
      if (!q) continue;
      const w = q * 0.16, e = env.sight(x, cy, z, B.x + ux * r0 - uz * w, B.y, B.z + uz * r0 + ux * w);
      if (e < 0.6) score -= Math.abs(q) < 3 ? 0.5 : 0.2;
    }
    if (!best || score > best.score) best = { score, x, y: cy, z, d, side: s, off, hit, clear: room >= 0.9 };
  };
  for (const off of OFFSETS) for (const s of [side, -side]) consider(off, s, dist);
  return best;
}

export class Director {
  constructor() { this.reset(); }
  reset() { this.shot = null; this.beat = 0; this.axis = 1; this.line = null; this.pair = ''; }

  // Called once per frame while someone is framed.
  // c: { key, B, A, line, info, choosing, solo, low, env, aspect, short, ceil, fixed, motion, onMe }
  frame(c, dt) {
    const { B, A } = c;
    let S = this.shot;
    const fresh = !S || S.key !== c.key || c.cut;
    const moved = S && Math.hypot(B.x - S.bx, B.z - S.bz);
    const pair = c.pair || '';
    if (pair !== this.pair) { if (!this.pair || c.cut) this.beat = 0; this.pair = pair; }
    let size = S?.size;
    if (fresh || c.line !== this.line) {
      size = sizeFor(c.line, c.info, this.beat, c.choosing);
      // hold a size through one speaker's run of lines unless the feeling shifts
      if (!fresh && !(size === 'tight' && S.size !== 'tight' && S.size !== 'close')) size = S.size;
      this.line = c.line;
    }
    const cut = fresh || size !== S.size || moved > 1.2 || (S.walking && !c.walking) || (!c.walking && !c.fixed && (S.pose !== B.pose || Math.abs(wrap(B.face - S.face)) > 0.8 || Math.abs(B.y - S.by) > 0.5));
    if (cut) {
      const tall = this.tall(size, c);
      const dist = c.walking ? 2.6 : clamp(tall / 2 / Math.tan(T.talkFovDeg / 114.6), 1.5, 3.2);
      // keep to one side of the line between the two, so that they look toward each other
      const want = c.onMe ? -this.axis : this.axis;
      let P;
      if (c.fixed) P = { x: c.fixed[0], z: c.fixed[1], y: B.y + 0.03, d: Math.hypot(c.fixed[0] - B.x, c.fixed[1] - B.z), side: 1, off: 0.5, hit: false, clear: true };
      else {
        P = findPlace(B, A, c.env, { dist, side: want, rise: c.low ? 0.6 : size === 'wide' ? 0.08 : 0.0, solo: c.solo, lean: size === 'wide' ? 0.1 : size === 'tight' ? -0.1 : 0 });
        if (this.beat === 0 || !c.keepAxis) this.axis = c.onMe ? -P.side : P.side;
      }
      S = this.shot = { ...P, key: c.key, size, pose: B.pose, face: B.face, bx: B.x, by: B.y, bz: B.z, t: 0, walking: !!c.walking, ox: P.x - B.x, oz: P.z - B.z, drift: (hashStr(c.key + this.beat) % 2 ? 1 : -1) };
      if (!c.cut || !this.counted) this.beat++; this.counted = true;
    } else {
      S.t += dt;
      if (c.walking) {
        // walk backwards ahead of them
        S.face += wrap(B.face - S.face) * (1 - Math.exp(-3 * dt));
        const an = S.face + S.off * S.side, ux = Math.sin(an), uz = Math.cos(an);
        S.bx = damp(S.bx, B.x, 12, dt); S.bz = damp(S.bz, B.z, 12, dt); S.by = damp(S.by, B.y, 4, dt); S.y = S.by;
        const t = c.env.sight(S.bx + ux * 0.3, S.by, S.bz + uz * 0.3, S.bx + ux * 2.8, S.by, S.bz + uz * 2.8), r = Math.max(0.8, Math.min(2.6, 0.3 + 2.5 * t - 0.2));
        S.d = r < S.d ? r : damp(S.d, r, 3, dt); S.x = S.bx + ux * S.d; S.z = S.bz + uz * S.d;
      }
      else {
        // follow only real shifts of the head, slowly
        const k = c.snap ? 100 : 1.5;
        if (Math.abs(B.y - S.by) > 0.04 || c.snap) { const y0 = S.by; S.by = damp(S.by, B.y, k, dt); S.y += S.by - y0; }
        if (moved > 0.08 || c.snap) { S.bx = damp(S.bx, B.x, k, dt); S.bz = damp(S.bz, B.z, k, dt); }
      }
    }
    // a slow push in over the length of the shot
    const push = c.motion ? smooth(S.t / T.talkPushSec) * T.talkPush * c.motion : 0;
    const sway = c.motion && !c.fixed ? Math.sin(S.t * 0.21) * 0.03 * S.drift * c.motion : 0;
    let ox = S.x - S.bx, oz = S.z - S.bz; const d0 = Math.hypot(ox, oz) || 1;
    const px = S.bx + ox * (1 - push) - oz / d0 * sway, pz = S.bz + oz * (1 - push) + ox / d0 * sway, py = Math.min(c.ceil, S.y);
    const d = Math.hypot(px - S.bx, pz - S.bz) || 1;
    const tall = this.tall(S.size, c);
    const fov = clamp(2 * Math.atan(tall / 2 / Math.max(0.8, d)) * 57.3, 18, 68);
    const seen = 2 * d * Math.tan(fov / 114.6) * (c.aspect < 1 ? 1.25 : 1);
    const eye = c.choosing ? 0.2 : c.short ? 0.24 : c.aspect < 1 ? 0.32 : S.size === 'tight' ? 0.42 : S.size === 'close' ? 0.38 : S.size === 'medium' ? 0.31 : 0.26;
    // leave room on the side the speaker looks toward
    const fx = (S.bx - px) / d, fz = (S.bz - pz) / d, rx = -fz, rz = fx;
    const facing = Math.sin(B.face) * rx + Math.cos(B.face) * rz;
    if (cut || c.snap) S.lead = c.aspect < 1.2 || c.low || c.fixed ? 0 : clamp(facing * 0.2, -0.1, 0.1);
    const lead = S.lead * seen * c.aspect;
    const drop = c.low ? 0.1 : Math.min(seen * (0.5 - eye), Math.max(0.15, (c.room || 9) * 0.3));
    return { cut, pos: [px, py, pz], at: [S.bx + rx * lead, S.by - drop, S.bz + rz * lead], fov, head: [B.x, B.y, B.z], side: S.side, hit: S.hit, d, size: S.size };
  }
  tall(size, c) {
    let t = c.low ? 1.5 : SIZES[size];
    if (c.fixed) t = clamp(t, 0.95, 1.1);
    if (c.room) t = Math.min(t, Math.max(0.8, c.room));
    if (c.walking) t = Math.max(t, 1.3);
    if (c.short) t *= 1.25;
    if (c.choosing) t *= 1.15;
    return t;
  }
  end() { this.counted = false; this.shot = null; this.beat = 0; this.pair = ''; this.line = null; }
}

// How far a seated body turns in its chair toward someone off to the side.
export function swivel(yaw, x, z, A) {
  const off = wrap(Math.atan2(A.x - x, A.z - z) - yaw), over = Math.abs(off) - 0.5;
  return over > 0 ? Math.sign(off) * Math.min(T.seatSwivelRad, over * 0.8) : 0;
}
// The way a speaker's face points while talking to A.
export function facing(yaw, x, z, A, seated) {
  const to = Math.atan2(A.x - x, A.z - z);
  if (!seated) return to;
  const body = yaw + swivel(yaw, x, z, A), off = wrap(to - body);
  return body + (Math.abs(off) > 1.8 ? 0 : clamp(off, -1.1, 1.1) * 0.85);
}
