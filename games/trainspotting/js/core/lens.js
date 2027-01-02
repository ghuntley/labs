// Cameras are composed for wide screens. On a tall one the lens opens up so that
// a fair share of the width survives, without stretching into a fisheye.
const R = Math.PI / 180;
export function tallFov(fov, aspect, keep = 0.55, max = 100) {
  if (aspect >= 1.2) return fov;
  const t = Math.tan(fov * R / 2), want = 2 * Math.atan(t * 16 / 9 * keep / aspect) / R;
  return Math.max(fov, Math.min(max, want));
}

// ---------------------------------------------------------------- composed shots
// Each kind of shot is a frame of `size` metres high at the subject, seen through a lens of `fov` degrees.
// When walls crowd the camera the lens opens to keep that frame. `eye` puts the eyes that share of the half-frame
// above centre, `lead` leaves that share of the half-width ahead of the face, `lift` raises the lens above the eyes.
export const SHOTS = {
  tight: { size: 0.36, fov: 22, eye: 0.22, lead: 0.22, lift: 0, dof: 1.1, turn: 0.35 },
  close: { size: 0.54, fov: 26, eye: 0.24, lead: 0.22, lift: 0, dof: 1.0, turn: 0.4 },
  mcu: { size: 0.8, fov: 28, eye: 0.34, lead: 0.3, lift: -0.03, dof: 0.85, turn: 0.45 },
  mid: { size: 1.2, fov: 34, eye: 0.46, lead: 0.28, lift: -0.1, dof: 0.65, turn: 0.5 },
  full: { size: 2.3, fov: 36, eye: 0.62, lead: 0.2, lift: -0.45, dof: 0.35, turn: 0.5, body: 1.25 },
  wide: { size: 3.6, fov: 44, eye: 0.3, lead: 0.3, lift: 0.3, dof: 0.2, turn: 0.7, indoor: 2.9 },
  low: { size: 1.5, fov: 50, eye: 0.4, lead: 0.2, lift: -1.0, dof: 0.5, turn: 0.45 },
  top: { size: 2.6, fov: 50, eye: 0, lead: 0, lift: 3, dof: 0.3, turn: 0.5, over: 0.9 },
  profile: { size: 0.72, fov: 26, eye: 0.36, lead: 0.36, lift: 0, dof: 0.85, turn: 1.45 },
  ots: { size: 0.8, fov: 30, eye: 0.34, lead: 0.3, lift: 0.04, dof: 0.9, turn: 0.4 },
  insert: { size: 0.4, fov: 30, eye: 0, lead: 0, lift: 0.25, dof: 1.0, turn: 0.5 },
  two: { size: 1.5, fov: 36, eye: 0.4, lead: 0, lift: -0.1, dof: 0.5, turn: 1.2 },
  fisheye: { size: 0.9, fov: 78, eye: 0.25, lead: 0.1, lift: -0.12, dof: 0.4, turn: 0.3 },
  tele: { size: 1.1, fov: 12, eye: 0.4, lead: 0.3, lift: 0, dof: 1.2, turn: 0.3 },
};
export const fovFor = (size, dist) => 2 * Math.atan(size / 2 / Math.max(dist, 0.05)) / R;
export const distFor = (size, fov) => size / 2 / Math.tan(fov * R / 2);
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const wr = a => Math.atan2(Math.sin(a), Math.cos(a));

// Where to aim so that point `p`, seen from `pos`, lands at (sx, sy) in the frame (-1..1 each way).
export function aimFor(pos, p, fov, aspect, sx, sy) {
  let fx = p.x - pos.x, fy = p.y - pos.y, fz = p.z - pos.z; const L = Math.hypot(fx, fy, fz) || 1; fx /= L; fy /= L; fz /= L;
  let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; // right = f x up
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // up = right x f
  const t = Math.tan(fov * R / 2) * L, a = sx * t * aspect, b = sy * t;
  return { x: p.x - rx * a - ux * b, y: p.y - uy * b, z: p.z - rz * a - uz * b };
}
// Which way across the frame someone facing `face` looks, seen from bearing `bear` (from subject to lens): -1 left .. 1 right.
export const across = (face, bear) => Math.sin(face - bear);

// Fits a frame into the room there is. Returns { dist, fov, size }.
export function fitFrame(size, fov, room, maxFov = 62) {
  const want = distFor(size, fov);
  if (room >= want) return { dist: want, fov, size };
  const dist = Math.max(0.35, room), f = Math.min(Math.max(fov, maxFov), fovFor(size, dist));
  return { dist, fov: f, size: 2 * dist * Math.tan(f * R / 2) };
}

// Chooses where a single is shot from.
// env: { room(bear, dist, lift) -> metres free, crowd(bear, dist) -> penalty, aspect, indoor, floor, ceil }
// S: { head, face, foot, scale }. o: { bear, side, fov, size, lift, lead, eye, zoom, free }
export function composeSingle(kind, S, env, o = {}) {
  const K = SHOTS[kind] || SHOTS.mid, sc = S.scale || 1, aspect = env.aspect || 16 / 9;
  let size = o.size ?? (env.indoor && K.indoor || K.size) * sc;
  let eye = o.eye ?? K.eye;
  if (K.body && o.size === undefined && S.foot !== undefined) { const tall = Math.max(0.8, S.head.y - S.foot + 0.18); size = tall * K.body; eye = (S.head.y - (S.foot + tall / 2)) / (size / 2); }
  if (o.zoom) size /= o.zoom;
  const fov0 = o.fov || K.fov, sgn = (o.side ?? 1) < 0 ? -1 : 1;
  const bear0 = o.bear ?? S.face + (o.side !== undefined ? (kind === 'profile' ? sgn * Math.max(1.3, Math.abs(o.side)) : o.side) : sgn * K.turn);
  let lift = o.lift ?? K.lift;
  if (K.over) { // from above
    const want = distFor(size, fov0), up = Math.min(want, (env.ceil ?? 1e9) - 0.15 - S.head.y), h = Math.max(0.8, up);
    const F = fitFrame(size, fov0, Math.hypot(h, K.over), 80);
    return { pos: { x: S.head.x + Math.sin(bear0) * K.over, y: S.head.y + h, z: S.head.z + Math.cos(bear0) * K.over }, at: { x: S.head.x, y: S.head.y - 0.4, z: S.head.z }, fov: F.fov, dof: K.dof, bear: bear0, size: F.size, kind };
  }
  const want = distFor(size, fov0);
  const offs = o.offs || (o.fixed ? [0] : [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.4]);
  let best = null;
  for (const d of offs) {
    const bear = bear0 + d * sgn, room = o.free ? want : env.room(bear, want, lift), F = fitFrame(size, fov0, room);
    let score = F.size / size * 1.5 + Math.min(1, room / want) * 0.5 - Math.abs(d) * 0.35 - (env.crowd?.(bear, F.dist) || 0);
    if (!o.fixed && kind !== 'profile' && o.side === undefined) score -= Math.max(0, Math.abs(wr(bear - S.face)) - 1.1) * 2;
    if (!best || score > best.score) best = { score, bear, F };
    if (score > 1.95) break;
  }
  const { bear, F } = best, dx = Math.sin(bear), dz = Math.cos(bear);
  const x = S.head.x + dx * F.dist, z = S.head.z + dz * F.dist;
  const y = cl(S.head.y + lift * Math.min(1, F.dist / want + 0.3), (env.floor?.(x, z) ?? -1e9) + 0.2, (env.ceil ?? 1e9) - 0.15);
  const pos = { x, y, z }, look = across(S.face, bear);
  const lead = (o.lead ?? K.lead) * (aspect < 1 ? 0.4 : 1);
  const sx = o.x ?? -cl(look * 1.4, -1, 1) * lead;
  return { pos, at: aimFor(pos, S.head, F.fov, Math.max(aspect, 1.2), sx, eye), fov: F.fov, dof: K.dof, bear, size: F.size, kind, score: best.score, sx, sy: eye };
}

// Over the shoulder of `from` onto `to`. sgn: which side of the line the lens keeps to (+1 is to the right, looking from `from` to `to`).
export function composeOver(to, from, sgn, env, o = {}) {
  const K = SHOTS.ots, aspect = Math.max(env.aspect || 16 / 9, 1.2);
  let fx = to.x - from.x, fz = to.z - from.z; const gap = Math.hypot(fx, fz); if (gap < 0.4 || gap > 4.5 && !o.free) return null; fx /= gap; fz /= gap;
  const rx = -fz * sgn, rz = fx * sgn, size = (o.size ?? K.size) / (o.zoom || 1) * (1 + Math.max(0, gap - 2) * 0.12);
  const back = o.back ?? cl(0.9 + gap * 0.2, 1.0, 1.6), dist0 = gap + back;
  const fov = o.fov || cl(fovFor(size, dist0), 16, 55), tw = Math.tan(fov * R / 2) * aspect;
  const sx = o.x ?? sgn * (o.lead ?? K.lead), sy = o.eye ?? K.eye;
  // stand off the line just far enough that the near head sits at the edge of the frame
  const edge = o.edge ?? 1.0, sep = Math.atan(Math.abs(sx) * tw) + Math.atan(edge * tw);
  let lo = 0.2, hi = 1.2;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (Math.atan(m / back) - Math.atan(m / dist0) < sep) lo = m; else hi = m; }
  const off = o.off ?? lo;
  const pos = { x: from.x - fx * back + rx * off, y: from.y + (to.y - from.y) * 0.3 + (o.lift ?? K.lift), z: from.z - fz * back + rz * off };
  if (!o.free && env.clear && env.clear(to, pos) < 0.98) return null;
  const dist = Math.hypot(pos.x - to.x, pos.y - to.y, pos.z - to.z);
  return { pos, at: aimFor(pos, to, fov, aspect, sx, sy), fov, dof: K.dof, bear: Math.atan2(pos.x - to.x, pos.z - to.z), size: 2 * dist * Math.tan(fov * R / 2), kind: 'ots', sx, sy };
}

// Several heads in one frame, seen from `bear`.
export function composeGroup(kind, heads, bear, env, o = {}) {
  const K = SHOTS[kind] || SHOTS.two, aspect = Math.max(env.aspect || 16 / 9, 1.2), c = { x: 0, y: 0, z: 0 };
  for (const h of heads) { c.x += h.x / heads.length; c.y += h.y / heads.length; c.z += h.z / heads.length; }
  const fov0 = o.fov || (kind === 'two' ? K.fov : Math.max(K.fov, 32)), pad = kind === 'wide' || kind === 'full' ? 1.2 : kind === 'close' || kind === 'tight' ? 0.35 : 0.55;
  const min = (o.size ?? (kind === 'wide' ? 3.4 : kind === 'full' ? 2.4 : kind === 'two' ? 1.3 : Math.max(0.8, K.size))) / (o.zoom || 1);
  let best = null;
  for (const d of o.fixed ? [0] : [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5, Math.PI]) {
    const b = bear + d, dx = Math.sin(b), dz = Math.cos(b); let wide = 0, tall = 0, deep = 0;
    for (const h of heads) { wide = Math.max(wide, Math.abs((h.x - c.x) * dz - (h.z - c.z) * dx)); tall = Math.max(tall, Math.abs(h.y - c.y)); deep = Math.max(deep, (h.x - c.x) * dx + (h.z - c.z) * dz); }
    const size = Math.max(min, (wide * 2 + pad * 2) / aspect, tall * 2 + 1.1), want = distFor(size, fov0) + deep * 0.5;
    const room = o.free ? want : env.room(b, want, o.lift ?? 0), F = fitFrame(size, fov0, room - deep * 0.5, 70);
    const score = F.size / size * 1.5 + Math.min(1, room / want) * 0.5 - Math.abs(d) * 0.4 - (env.crowd?.(b, F.dist) || 0) - (wide < 0.2 && heads.length > 1 ? 0.8 : 0);
    if (!best || score > best.score) best = { score, b, F, dist: F.dist + deep * 0.5 };
    if (score > 1.95) break;
  }
  const { b, F, dist } = best, x = c.x + Math.sin(b) * dist, z = c.z + Math.cos(b) * dist;
  const y = cl(c.y + (o.lift ?? (kind === 'top' ? 3.5 : kind === 'wide' ? 0.4 : 0)), (env.floor?.(x, z) ?? -1e9) + 0.2, (env.ceil ?? 1e9) - 0.15);
  const pos = { x, y, z }, fov = o.fov || F.fov;
  return { pos, at: aimFor(pos, c, fov, aspect, 0, o.eye ?? (kind === 'top' ? 0 : 0.36)), fov, dof: Math.min(K.dof, 0.5), bear: b, size: F.size, kind, score: best.score };
}

// The wander of a camera held in the hand: [yaw, pitch, roll] in radians at full strength.
export function handheld(t, k = 1, out = [0, 0, 0]) {
  const n = (a, b, c) => Math.sin(t * a + c) * 0.55 + Math.sin(t * b + c * 2.3) * 0.3 + Math.sin(t * (a * 3.7 + b) + c * 0.7) * 0.15;
  out[0] = n(0.9, 2.3, 1.3) * 0.016 * k; out[1] = n(1.3, 3.1, 4.1) * 0.012 * k; out[2] = n(0.7, 1.9, 2.2) * 0.014 * k;
  return out;
}

// Picks the next shot of a conversation. st: { n, last, heat }. Returns { kind, handheld }.
const HOT = /^(furious|panic|grief|desperate|pain|shout|manic)$/, NEAR = /^(angry|menace|fear|whisper|pleading|tender|sad|guilty|cold|breathless|urgent|defiant|contempt)$/, LOOSE = /^(joy|showman|playful|drunk|proud|amused|surprise|confused)$/, SHAKY = /^(furious|panic|desperate|shout|manic|angry|urgent|breathless|drunk)$/;
export function chooseShot(st, mood, { pair, gap = 9, dur = 3, first = false } = {}) {
  const n = st.n || 0, near = pair && gap > 0.6 && gap < 3.6;
  let kind;
  if (HOT.test(mood)) kind = st.last === 'tight' ? 'close' : 'tight';
  else if (first && near && gap < 3) kind = 'two';
  else if (NEAR.test(mood)) kind = n % 3 === 2 && near ? 'ots' : 'close';
  else if (LOOSE.test(mood)) kind = n % 3 === 1 && near ? 'two' : 'mid';
  else kind = ['mcu', 'ots', 'close', 'mcu', 'two', 'ots', 'profile', 'mcu'][n % 8];
  if ((kind === 'ots' || kind === 'two') && !near) kind = kind === 'two' ? 'mid' : 'mcu';
  if (kind === 'profile' && dur < 2.5) kind = 'mcu';
  return { kind, handheld: SHAKY.test(mood) ? (HOT.test(mood) ? 0.7 : 0.4) : 0.12 };
}
