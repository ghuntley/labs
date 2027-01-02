// Keeps conversation coverage clear: when the usual angle is blocked by a bystander or squeezed by a wall,
// try the other shoulder, another angle or a tighter frame.
import { dist, flat, wrapAngle, clamp, headingTo, offset, mixV, sub, unit, length, along } from '../../core/math.js';
import { FEEL } from './tuning.js';
import { framing } from './framing.js';

// Mirrors the framings in core/camera.js: distance and angle off the subject's facing.
const FRAMES = { tight: [0.7, 0.3], close: [1.15, 0.35], medium: [2.1, 0.45], full: [4.2, 0.45], wide: [7.5, 0.5], low: [2.4, 0.4], high: [3.6, 0.4] };

const FOVS = { tight: 30, close: 32, medium: 38, full: 42, wide: 50, low: 42, high: 44 };

// Over the listener's shoulder, with their head held at the edge of the frame whatever the gap between the two.
function over(g, a, b, side) {
  const D = Math.max(0.6, flat(a.pos, b.pos)), back = 1.0, L = D + back;
  const fov = clamp(110 / Math.max(1, L), 26, 44), half = Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(g.aspect || 1.78, 1.78));
  const want = half * FEEL.shoulderEdge, off = s => Math.atan(s / back) - Math.atan(s / L);
  let lo = 0.3, hi = 1.1;
  for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (off(m) < want) lo = m; else hi = m; }
  const pos = offset(b.pos, headingTo(b.pos, a.pos), lo * side, 0, -back); pos[1] = b.eye[1] + 0.06;
  return { pos, look: [a.eye[0], a.eye[1] - 0.12, a.eye[2]], fov };
}

function spotFor(g, a, b, kind, side, angle, zoom = 1) {
  const eye = a.eye;
  if (kind === 'over') { const s = over(g, a, b, side); return [s.pos, s.look]; }
  if (kind === 'two') { const m = mixV(eye, b.eye, 0.5); return [offset(m, headingTo(a.pos, b.pos) + Math.PI / 2 * side, 0, -0.1, Math.max(2.6, dist(a.pos, b.pos) * 1.7)), m]; }
  const [d, ang] = FRAMES[kind] || FRAMES.medium;
  return [offset(eye, (b ? headingTo(a.pos, b.pos) : a.heading) + (angle ?? ang * side), 0, 0, d * zoom), eye];
}

// How spoiled a view is. 0 is clear.
export function clutter(g, a, b, kind, pos, look) {
  let cost = 0;
  const d = sub(pos, look), l = length(d);
  const hit = l > 0.01 && g.world.ray(look, unit(d), l + 0.2);
  if (hit) cost += 4 * (1 - hit.t / l) + (hit.t < 0.9 ? 3 : 0.3);
  const end = hit ? Math.max(0.5, hit.t - 0.15) : l, ux = d[0] / (l || 1), uz = d[2] / (l || 1), fl = Math.hypot(ux, uz) || 1;
  const lens = [look[0] + ux * end, look[1], look[2] + uz * end];
  for (const o of g.actors.values()) {
    if (o === a || o.gone || !o.visible || o.ride?.socket || o.creature === 'baby' || o.creature === 'chicken') continue;
    if (o === b && kind === 'over') continue;
    if (o.eye[1] < Math.min(pos[1], look[1]) - 0.5) continue;
    // nobody stands in or right beside the lens
    const gap = flat(o.pos, lens), room = FEEL.lensClearM;
    if (gap < room) cost += 3 + 6 * (1 - gap / room);
    if (o === b && kind === 'two') continue;
    const rx = o.pos[0] - look[0], rz = o.pos[2] - look[2], along = (rx * ux + rz * uz) / fl, span = end * fl;
    if (along < 0.15 || along > span + 0.35) continue;
    const off = Math.abs(rx * uz - rz * ux) / fl, r = (o.creature === 'tiger' ? 0.7 : 0.32) + 0.12 * (along / (span || 1));
    if (off < r) cost += 2 + 3 * (1 - off / r);
    else if (along > span - 1.4 && off < r + 0.15 + 0.3 * (span - along)) cost += 1.2;
  }
  return cost;
}

export function choose(g, a, kind, o) {
  const b = o.with ? g.find(o.with) : null, side = o.side ?? 1;
  if (o.noclip || o.angle !== undefined || kind === 'group' || a.ride || g.quick) return [kind, o];
  if ((kind === 'over' || kind === 'two') && !b) kind = 'medium';
  if (kind === 'over' && (g.aspect || 1.78) < 1) kind = 'medium';
  // Someone seated and addressed from the side would be seen in profile: lean the singles back toward their face.
  const lean = b && a.fixed && a.seat != null ? wrapAngle(a.heading - headingTo(a.pos, b.pos)) : 0, bent = Math.abs(lean) > 0.5;
  if (bent && kind === 'over') kind = 'close';
  const tries = [[kind, side]];
  tries.push([kind, -side]);
  const single = kind === 'over' || kind === 'two' ? 'medium' : kind, ang = (FRAMES[single] || FRAMES.medium)[1];
  if (single !== kind) tries.push([single, side], [single, -side]);
  for (const k of [1.8, 0.4, 2.6]) tries.push([single, side, ang * k * side], [single, -side, -ang * k * side]);
  if (single !== 'close' && single !== 'tight') tries.push(['close', side], ['close', -side]);
  // crowded rooms: step inside the ring of listeners with a wider lens, then look from further round
  const near = (FRAMES[single] || FRAMES.medium)[0] > 1.5 ? 1.25 / (FRAMES[single] || FRAMES.medium)[0] : 0.8;
  for (const an of [0.5, 0.9, 0.15, 1.3]) tries.push([single, side, an * side, near], [single, -side, -an * side, near]);
  for (const an of [0.8, 1.2, 1.6]) tries.push(['close', side, an * side], ['close', -side, -an * side]);
  let best = null, low = Infinity;
  for (let [i, [k, s, an, z]] of tries.entries()) {
    if (bent && k !== 'two') an = (an ?? (FRAMES[k] || FRAMES.medium)[1] * s) + lean * 0.6;
    const [pos, look] = spotFor(g, a, b, k, s, an, z), c = clutter(g, a, b, k, pos, look);
    if (i === 0 && c < 0.5) return [k, an === undefined ? o : { ...o, angle: an }];
    if (c + i * 0.06 < low) { low = c + i * 0.06; best = [k, s, an, z]; }
  }
  const [k, s, an, z] = best;
  const wide = z ? { zoom: z, fov: o.fov ?? Math.min(58, (FOVS[k] || 38) / Math.sqrt(z) * 1.1) } : {};
  return [k, { ...o, side: s, ...wide, ...(an !== undefined ? { angle: an } : {}) }];
}

export function cover(g) {
  const cam = g.cam; if (!cam || cam.covered || !FEEL.on.clearShots) return;
  cam.covered = true; const frame = cam.frame.bind(cam);
  cam.frame = (t, kind = 'medium', o = {}) => {
    const a = g.find(t, true); if (!a?.eye || (o.with && !g.find(o.with, true)?.eye)) return frame(t, kind, o);
    const [k, p] = choose(g, a, kind, o);
    if (k !== 'over' || p.noclip || p.angle !== undefined || a.ride || g.quick || !p.with) return frame(a, k, p);
    let { pos, look, fov } = over(g, a, g.find(p.with), p.side ?? 1);
    const d = sub(pos, look), l = length(d), hit = g.world.ray(look, unit(d), l);
    if (hit) pos = along(look, unit(d), Math.max(0.5, hit.t - 0.15));
    const push = p.push ?? (p.sec ? 0.06 : 0);
    return cam.shot({ subject: p.subject ?? a, light: p.light, from: pos, at: look, fov: p.fov ?? fov, sec: p.sec, blend: p.blend, ease: 'linear', blur: p.blur ?? 0.55, to: push ? { from: mixV(pos, look, push) } : undefined });
  };
}
// Loader wrapper: every scene of the chapter gets clear coverage and a composed gameplay camera.
// `cams` maps 'chapter/scene' to a gameplay framing (see framing.js).
export const directed = (load, cams = {}) => async () => {
  const ch = (await load()).default;
  for (const s of ch.scenes) if (!s.covered) { const run = s.run; s.covered = true; s.run = g => { cover(g); framing(g, s.cam || cams[`${ch.id}/${s.id}`]); return run.call(s, g); }; }
  return { default: ch };
};
