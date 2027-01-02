// Staging for conversations: who may appear on screen, and where a camera
// can stand to see them.
import { free, confine } from './layout.js';

const SELVES = new Set(['Shallan', 'Veil', 'Radiant', 'Formless']);
const AWAY = /(writing|written|writes|heard|speaks?|speaking|communicat\w*|repl\w*|reach\w*|correspond\w*|present|contact\w*|advis\w*)\b[^,.]*\b(by|via|through|over) (a |the )?(spanreed|cube|seon)|(by|via|through) spanreed|through (a |the )?(communication )?cube|disembodied|bodiless|unseen (voice|speaker|writer)|in (the back of )?[\w'’]+ (mind|head|thoughts)|(voice|part|persona|aspect) (in|of|inside) Shallan|inside Shallan/i;

/** Whether `who` is another side of the hero, heard from within. */
export const isSelf = (who, pov) => who !== pov && SELVES.has(who) && SELVES.has(pov);
/** Whether a cast member can step on stage for a conversation. */
export function present(who, pov, cast) {
  if (!who || !cast || who === pov || isSelf(who, pov)) return false;
  if (cast.look === 'wisp' || cast.look === 'creature') return false;
  return !AWAY.test(cast.note || '') && !/\bvoice\b/i.test(who);
}

/** Free places around the hero for extra speakers, fanned out in front. */
export function places(L, p, n, taken = [], yaw = p.yaw) {
  const out = [], all = [...taken];
  for (let i = 0; i < n; i++) {
    let best = null;
    for (const r of [2.4, 3, 1.9, 3.6]) {
      for (let k = 0; k < 16 && !best; k++) {
        const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42 + (taken.length ? 0.9 : 0), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (free(L, x, z, 0.6) && all.every(o => Math.hypot(o.x - x, o.z - z) > 1.5)) best = { x, z };
      }
      if (best) break;
    }
    best ||= confine(L, { x: p.x + Math.sin(yaw + i) * 2, z: p.z + Math.cos(yaw + i) * 2 }, 0.6);
    out.push(best); all.push(best);
  }
  return out;
}

/** Distance along a ray before it enters an upright box {x, z, hx, hz, top, ry}. */
export function hitBox(o, d, b, max) {
  const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0), ox = o.x - b.x, oz = o.z - b.z;
  const px = ox * c - oz * s, pz = ox * s + oz * c, dx = d.x * c - d.z * s, dz = d.x * s + d.z * c;
  let t0 = -Infinity, t1 = max;
  for (const [q, v, lo, hi] of [[px, dx, -b.hx, b.hx], [pz, dz, -b.hz, b.hz], [o.y, d.y, b.low ?? -1, b.top]]) {
    if (Math.abs(v) < 1e-6) { if (q < lo || q > hi) return max; continue; }
    let a = (lo - q) / v, e = (hi - q) / v; if (a > e) [a, e] = [e, a];
    if (a > t0) t0 = a; if (e < t1) t1 = e; if (t0 > t1) return max;
  }
  return t0 < 0 ? max : t0; // a subject standing inside a box is left alone
}

/** Picks the clearest of several camera angles around a subject.
 *  `room(dir, d)` returns how far the camera can go along `dir`. */
export function chooseAngle(base, side, spread, d, room) {
  let best = null;
  const tries = [];
  for (const k of [1, 1.5, 0.6, 2.1]) tries.push(spread * k * side, -spread * k * side);
  tries.forEach((off, i) => {
    if (best && best.score > d * 0.97) return;
    const a = base + off, r = room(a, d), score = Math.min(r, d) - i * 0.06 - (Math.sign(off) !== Math.sign(side) ? 0.25 : 0);
    if (!best || score > best.score) best = { a, r: Math.min(r, d), score };
  });
  return best;
}
