// Clip metadata from the animation owner. Pure data and pure helpers, safe in the simulation.
// Same shape as CLIPS in core/vocab.js: { dur, loop, hold, upper, root, hits: [sec], move?: metres travelled }.
// Extra fields: travel [x,y,z], path, reach, at, limb, cancel, pair, speed, start, end, events, kind, turn, pose, dir, throws. See README.md.
import { META } from './clips.gen.js';
import { CLIPS } from '../core/vocab.js';

export const CLIP_META = META;
for (const k in CLIPS) if (!CLIP_META[k]) CLIP_META[k] = { ...CLIPS[k] };

// Root offset [x, y, z] in the actor's frame (x = left, z = forward) at clip time t.
export function rootAt(clip, t, out = [0, 0, 0]) {
  const m = typeof clip === 'string' ? CLIP_META[clip] : clip;
  out[0] = out[1] = out[2] = 0;
  if (!m || !m.path) return out;
  const P = m.path, n = P.length / 3, f = Math.max(0, Math.min(n, (t / m.dur) * n));
  const i = Math.min(n - 1, Math.floor(f)), u = f - i;
  for (let d = 0; d < 3; d++) { const a = i ? P[(i - 1) * 3 + d] : 0; out[d] = a + (P[i * 3 + d] - a) * u; }
  return out;
}
const _a = [0, 0, 0], _b = [0, 0, 0];
// World-space displacement of `actor` for clip time t0..t1. scale multiplies the distance.
export function rootDelta(actor, clip, t0, t1, scale = 1, out = [0, 0, 0]) {
  rootAt(clip, t0, _a); rootAt(clip, t1, _b);
  const x = (_b[0] - _a[0]) * scale, y = (_b[1] - _a[1]) * scale, z = (_b[2] - _a[2]) * scale, c = Math.cos(actor.yaw), s = Math.sin(actor.yaw);
  out[0] = x * c + z * s; out[1] = y; out[2] = -x * s + z * c;
  return out;
}
// Move the actor along the clip's travel between t0 and t1, colliding with the world.
export function applyRoot(actor, t0, t1, scale = 1, clip = actor.act?.clip) {
  const d = rootDelta(actor, clip, t0, t1, scale, _b);
  actor.pos[0] += d[0]; actor.pos[2] += d[2];
  if (d[1]) actor.pos[1] += d[1];
  const m = CLIP_META[clip];
  if (m?.turn) { const e = t => { const u = Math.max(0, Math.min(1, t / m.dur)); return u * u * (3 - 2 * u); }; actor.yaw += m.turn * (e(t1) - e(t0)); }
  if (actor.mode === 'ground' && actor.g?.world) actor.g.world.collide(actor.pos, actor.radius, actor.height);
  return actor;
}
// Play a clip and carry the actor along its travel. o: anim() options plus {scale, dist}.
export function playRoot(actor, clip, o = {}) {
  const m = CLIP_META[clip], g = actor.g;
  const scale = o.dist !== undefined && m?.move ? o.dist / m.move : o.scale ?? 1;
  const p = actor.anim(clip, o), act = actor.act; let last = act.t;
  act.rooted = true;
  const stop = g.every(() => {
    if (actor.act !== act && !act.ended) return stop();
    const t = Math.min(act.t, act.dur); if (t > last) applyRoot(actor, last, t, scale, clip); last = t;
    if (act.ended) stop();
  });
  return p;
}
// Where the partner of a paired clip stands: [x, y, z, yaw].
export function pairSpot(actor, clip) {
  const pr = CLIP_META[clip]?.pair; if (!pr) return null;
  const x = pr.x || 0, z = pr.dist, c = Math.cos(actor.yaw), s = Math.sin(actor.yaw);
  return [actor.pos[0] + x * c + z * s, actor.pos[1], actor.pos[2] - x * s + z * c, actor.yaw + (pr.yaw ?? Math.PI)];
}
// Place `other` opposite `actor` and play both halves of a paired clip on one clock.
// The victim's half carries its own travel. Looping pairs (choke) become both actors' base pose.
// o.stand plays the victim half that ends back on its feet, where there is one.
export function playPair(actor, other, clip, o = {}) {
  const m = CLIP_META[clip], pr = m?.pair, at = pairSpot(actor, clip);
  if (!pr) return actor.anim(clip, o);
  other.stop?.(); other.pos[0] = at[0]; other.pos[1] = at[1]; other.pos[2] = at[2]; other.yaw = at[3];
  if (m.loop) { actor.stopAnim?.(); other.stopAnim?.(); actor.pose(clip); other.pose(pr.clip); return Promise.resolve(true); }
  const vc = (o.stand && pr.stand) || pr.clip, vm = CLIP_META[vc], speed = o.dur ? m.dur / o.dur : o.speed || 1;
  const vo = { speed, fade: o.fade, ...(o.other || {}) };
  if (vm?.path && o.travel !== false && other.g?.every) playRoot(other, vc, vo); else other.anim(vc, vo);
  return actor.anim(clip, o);
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// The authored throw closest to `rel`, the wanted direction in radians from the thrower's facing
// (positive toward their left). Returns {clip, flip, err}: play both halves with act.mirror = flip,
// and turn the thrower by `err` to land exactly on `rel`.
export function throwFor(rel, clip = 'throw_hip') {
  let best = null;
  for (const n of [clip, ...(CLIP_META[clip]?.throws || [])]) {
    const d = CLIP_META[n]?.dir; if (d === undefined) continue;
    for (const flip of [false, true]) {
      if (flip && Math.abs(Math.sin(d)) < 0.1) continue;
      const err = wrap(rel - (flip ? -d : d));
      if (!best || Math.abs(err) < Math.abs(best.err)) best = { clip: n, flip, err };
    }
  }
  return best;
}
// Time of a named event in a clip (e.g. eventAt('give', 'give')), or undefined.
export const eventAt = (clip, name) => CLIP_META[clip]?.events?.find(e => e[1] === name)?.[0];
