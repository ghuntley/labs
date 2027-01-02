// Film-style coverage for conversations: longer lenses, off-centre framing with looking room, one side of the
// line of action, and shot sizes chosen from what is being said. Opt in with g.cam.cover() and g.cam.pick().
//
//   g.cam.cover(actor, kind, { from, side, angle, zoom, dur, push, move, light, headroom, aperture, blend, track })
//     kind: ecu close mcu medium full wide low high ots two      move: push pull drift arc still
//   g.cam.pick(line, actor, other, { kinds, n }) -> kind         chooses a size for the next line of a conversation
//   g.cam.axis(a, b, prefer) -> side                             keeps every shot of a pair on one side
import { T } from './tuning.js';
import { viewFov } from './layout.js';
import { clamp, lerp, mix3, dist, dist2, sub, norm, madd, cross, dot, local, yawTo, wrap, hash, easeInOut } from './math.js';

// size: visible height in metres for a 1.8 m person. eye: where the eyes sit, 0 top .. 1 bottom of the full frame.
// fov in degrees. ang: radians off the eyeline. room: sideways offset as a fraction of half the width. ap: aperture.
export const SIZES = {
  ecu: { size: 0.34, eye: 0.44, fov: 22, ang: 0.3, room: 0.16, ap: 0.8, up: 0 },
  close: { size: 0.64, eye: 0.45, fov: 24, ang: 0.36, room: 0.24, ap: 0.75, up: 0 },
  mcu: { size: 0.92, eye: 0.4, fov: 27, ang: 0.42, room: 0.26, ap: 0.65, up: -0.02 },
  medium: { size: 1.4, eye: 0.35, fov: 31, ang: 0.45, room: 0.26, ap: 0.5, up: -0.08 },
  full: { size: 2.7, eye: 0.27, fov: 36, ang: 0.55, room: 0.2, ap: 0.25, up: -0.3 },
  wide: { size: 6.5, eye: 0.45, fov: 44, ang: 0.65, room: 0.2, ap: 0.1, up: 0.4 },
  low: { size: 1.4, eye: 0.34, fov: 36, ang: 0.5, room: 0.2, ap: 0.4, up: -0.85 },
  high: { size: 1.9, eye: 0.4, fov: 36, ang: 0.5, room: 0.2, ap: 0.35, up: 1.7 },
};
// How much wider than `frame` each body needs to be held in tight shots.
const BUILD = { ogre: 1.12, stout: 1.1, small: 1.3, tiny: 1.25, quad: 1.4, dragon: 1.1, dronkey: 1.3, frog: 1.3, tree: 1.1, bird: 1.3 };
const RANK = { ecu: 0, close: 1, mcu: 2, ots: 2.5, medium: 3, low: 3, high: 3.5, two: 4, full: 5, wide: 6 };
const INTIMATE = /^(tender|sad|heartbroken|crying|desperate|pleading|whisper|pained|dreamy|afraid)$/;
const HEATED = /^(furious|angry|shouting|menacing|surprised|panicked|determined)$/;
const BROAD = /^(theatrical|triumphant|excited|silly|singing|commanding|proud|awed)$/;

const tanH = fov => Math.tan(fov * Math.PI / 360);
const fovFor = (size, d) => Math.atan(size / 2 / Math.max(0.05, d)) * 360 / Math.PI;
// The fov to ask for so that `want` degrees are really shown on this screen.
const askFov = (want, aspect) => (aspect < 1.2 ? want / (1 + (1.2 - aspect) * 0.7) : want);

export function heading(g, a) { const t = a.faceTarget; return t == null ? a.yaw : typeof t === 'number' ? t : yawTo(a.pos, g.where(t).pos); }
const lying = a => /^(lie|down|swoon)/.test(a.base);
const scaleOf = (a, kind) => a.frame * lerp(BUILD[a.body] || 1, 1, clamp(((RANK[kind] ?? 3) - 1) / 4));

// Where the head points: between the body and whoever is being looked at.
function gaze(g, a, other) {
  const h = heading(g, a); if (!other || other === a) return h;
  const d = wrap(yawTo(a.pos, other.pos) - h), lim = T.coverHeadTurnRad;
  return Math.abs(d) > 2.4 ? h : h + clamp(d, -lim, lim);
}

// Cost of bystanders in front of the subject.
function clutter(g, pos, at, skip, half) {
  let c = 0; const dx = at[0] - pos[0], dz = at[2] - pos[2], l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2);
  for (const o of g.actors.values()) {
    if (!o.visible || o.removed || skip.includes(o) || (o.mount && skip.includes(o.mount.on)) || skip.some(s => s?.mount?.on === o)) continue;
    const u = ((o.pos[0] - pos[0]) * dx + (o.pos[2] - pos[2]) * dz) / l2; if (u < -0.15 || u > 0.92) continue;
    const y = lerp(pos[1], at[1], clamp(u)), top = Math.max(o.pos[1] + o.height, o.eye[1] + 0.15 * o.frame);
    if (y > top + 0.1 || y < o.pos[1] - 0.2) continue;
    const off = Math.hypot(o.pos[0] - pos[0] - dx * u, o.pos[2] - pos[2] - dz * u), r = o.radius * 1.1 + 0.1;
    if (off < r) c += 10 * (1.2 - off / r);
    else if (off < r + Math.max(0, u) * l * half * 0.6) c += 0.6;
  }
  return c;
}

// Fit a lens into the space available: come closer and widen when a wall is behind.
function fit(g, at, yaw, d, up, size, k, o) {
  let pos = local(at, yaw, 0, up, d), cost = 0;
  const gy = g.world.ground(pos[0], pos[1] + 0.5, pos[2]), lo = 0.2 * Math.min(1, k);
  if (gy && pos[1] < gy.y + lo) pos[1] = gy.y + lo;
  const dir = norm(sub(pos, at)), l = dist(pos, at), hit = o.noclip ? null : g.world.raycast(at, dir, l + 0.2, 'cam');
  let got = l;
  if (hit) { got = Math.max(0.25, hit.t - 0.2); pos = madd(at, dir, got); const q = got / l; cost += q < 0.45 ? 12 : (1 - q) * 5; }
  return { pos, d: got, fov: clamp(fovFor(size, got), 12, 62), cost };
}

// Shift the aim so `at` lands at (x, y) in -1..1 screen space.
function compose(pos, at, fov, aspect, x, y) {
  const f = norm(sub(at, pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), d = dist(pos, at), th = tanH(fov) * d;
  return madd(madd(at, r, -x * th * aspect), u, -y * th);
}

// +1 or -1: which side of the line from a to b the camera keeps to, in a's frame of reference.
export function axis(cam, a, b, prefer) {
  const g = cam.g, key = [a.uid, b.uid].sort().join(':'), flip = a.uid < b.uid ? 1 : -1;
  let M = cam._axis;
  if (!M || M.key !== key || M.set !== g.setId || g.realTime - M.t > 20 || (prefer && M.prefer !== prefer)) {
    const first = flip > 0 ? a : b, second = flip > 0 ? b : a, y = yawTo(first.pos, second.pos), mid = mix3(first.eye, second.eye, 0.5);
    const room = s => { const dir = [Math.sin(y + s * 1.57), 0, Math.cos(y + s * 1.57)], h = g.world.raycast(mid, dir, 6, 'cam'); return h ? h.t : 6; };
    let s = wrap(yawTo(mid, cam.pos) - y) >= 0 ? 1 : -1;
    if (prefer) s = prefer * flip; else if (room(s) < 2 && room(-s) > room(s) + 1) s = -s;
    M = cam._axis = { key, s, set: g.setId, prefer };
  }
  M.t = g.realTime;
  return M.s * flip;
}

function single(cam, a, b, kind, o) {
  const g = cam.g, S = SIZES[kind] || SIZES.medium, k = scaleOf(a, kind), eye = a.eye, asp = g.aspect || 16 / 9;
  const size = S.size * k * (o.zoom ?? 1) * (asp < 1 ? 1.5 : 1), d = size / 2 / tanH(S.fov);
  const look = gaze(g, a, b), line = b && b !== a ? yawTo(a.pos, b.pos) : look;
  const side = o.side ?? (b && b !== a ? axis(cam, a, b) : 1);
  let base;
  if (o.angle !== undefined) base = (b && b !== a ? line : a.yaw) + o.angle;
  else {
    // Stay between the eyeline and the camera side, and never far round the back of the head.
    base = look + S.ang * side;
    if (b && b !== a) { const off = wrap(base - line); if (off * side < 0.15 && Math.abs(off) < 1) base = line + 0.2 * side; }
    const lim = (a.base.startsWith('sit') ? 1.0 : 0.8) * (a.body === 'quad' ? 0.8 : 1), rel = wrap(base - heading(g, a)); if (Math.abs(rel) > lim) base = heading(g, a) + Math.sign(rel) * lim;
  }
  const up = lying(a) ? Math.max(S.up * k, 0.45 * d) : (S.up + (o.up || 0)) * k;
  const tries = o.angle !== undefined || o.exact ? [0] : [0, 0.25, -0.2, 0.5, 0.8, -2 * S.ang, -2 * S.ang - 0.3];
  let best = null;
  tries.forEach((t, i) => {
    if (best && best.cost < 1) return;
    const yaw = base + t * side, F = fit(g, eye, yaw, d, up, size, k, o);
    const cost = F.cost + clutter(g, F.pos, eye, [a], tanH(F.fov) * asp) + i * 0.4 + (i >= 5 ? 2 : 0) + Math.max(0, Math.abs(wrap(yaw - heading(g, a))) - 1.0) * 5;
    if (!best || cost < best.cost) best = { ...F, cost, yaw };
  });
  // Looking room: the face sits on the side away from where it looks.
  const f = norm(sub(eye, best.pos)), r = norm(cross(f, [0, 1, 0])), toward = dot([Math.sin(look), 0, Math.cos(look)], r);
  const x = asp < 1 ? 0 : -clamp(toward * 2.2, -1, 1) * (o.room ?? S.room);
  const head = (o.headroom ?? a.data.headroom ?? 0) / size;
  const y = 1 - 2 * clamp(S.eye + head * 0.6 + (asp < 1 ? 0.05 : 0), 0.2, 0.6);
  return { ...best, look: compose(best.pos, eye, best.fov, asp, x, y), at: eye, ap: S.ap, kind, k };
}

function over(cam, a, b, o) {
  const g = cam.g, asp = g.aspect || 16 / 9, k = scaleOf(a, 'mcu'), A = a.eye, B = b.eye, y2 = yawTo(B, A);
  const side = o.side ?? axis(cam, a, b), size = 0.95 * k * (o.zoom ?? 1) * (asp < 1 ? 1.5 : 1);
  let best = null;
  // In b's frame, a's left is b's right.
  for (const [s, w, back] of [[side, 1, 1], [side, 1.35, 1], [side, 1, 0.7], [-side, 1, 1]]) {
    const off = (b.radius * 0.9 + 0.28 * b.frame) * w, pos = local(B, y2, off * s, 0.04 * b.frame, -Math.max(0.7, 1.25 * b.frame) * back);
    pos[1] = lerp(B[1], A[1], 0.25) + 0.06 * b.frame;
    let cost = (s !== side ? 4 : 0) + (w > 1 || back < 1 ? 0.5 : 0);
    if (!o.noclip && (!g.world.clear(A, pos, 'cam') || !g.world.clear(B, pos, 'cam'))) cost += 12;
    cost += clutter(g, pos, A, [a, b], 0.3);
    if (!best || cost < best.cost) best = { pos, cost, s };
    if (cost < 1) break;
  }
  const d = dist(best.pos, A), fov = clamp(fovFor(size, d), 18, 50);
  const f = norm(sub(A, best.pos)), r = norm(cross(f, [0, 1, 0])), bs = Math.sign(dot(sub(B, best.pos), r)) || 1;
  return { ...best, d, fov, look: compose(best.pos, A, fov, asp, asp < 1 ? 0 : -bs * 0.28, 1 - 2 * 0.4), at: A, ap: 0.7, kind: 'ots', k };
}

function pair(cam, a, b, o) {
  const g = cam.g, asp = g.aspect || 16 / 9, A = a.eye, B = b.eye, k = Math.max(scaleOf(a, 'medium'), scaleOf(b, 'medium'));
  const mid = mix3(A, B, 0.55), line = yawTo(A, B), sep = dist2(A, B), side = o.side ?? axis(cam, a, b), fov0 = 32;
  let best = null;
  for (const [s, an] of [[side, asp < 1 ? 0.6 : 1.15], [side, 0.85], [side, 1.45], [-side, 1.15]]) {
    // Favour the speaker's face: swing toward b's end of the line.
    const yaw = o.angle !== undefined ? line + o.angle : line + s * an, across = Math.abs(Math.sin(yaw - line)) * sep + (a.radius + b.radius) * 1.6 + 0.5 * k;
    const size = Math.max(1.5 * k, across / asp, Math.abs(A[1] - B[1]) + 1.0 * k) * (o.zoom ?? 1);
    const F = fit(g, mid, yaw, size / 2 / tanH(fov0), 0.05 * k, size, k, o);
    const cost = F.cost + clutter(g, F.pos, A, [a, b], 0.3) + clutter(g, F.pos, B, [a, b], 0.3) * 0.5 + (s !== side ? 4 : 0);
    if (!best || cost < best.cost) best = { ...F, cost };
    if (cost < 1 || o.angle !== undefined) break;
  }
  return { ...best, look: compose(best.pos, mid, best.fov, asp, 0, 0.3), at: mid, ap: 0.4, kind: 'two', k };
}

export function solve(cam, a, kind, o = {}) {
  const b = o.from ? cam.g.actor(o.from) : null, has = b && b !== a;
  if (kind === 'ots' && has) { const r = over(cam, a, b, o); if (r.cost < 8) return r; kind = 'mcu'; }
  if (kind === 'two' && has) return pair(cam, a, b, o);
  return single(cam, a, has ? b : null, SIZES[kind] ? kind : 'medium', o);
}

export function cover(cam, subject, kind = 'medium', o = {}) {
  const g = cam.g, a = g.actor(subject); if (!a) return g.promise(r => r(false));
  const S = solve(cam, a, kind, o), asp = g.aspect || 16 / 9, dur = o.dur ?? 0;
  const fov = o.fov ?? askFov(S.fov, asp), move = !dur ? 'still' : o.move || (o.push === 0 ? 'still' : 'push');
  const amt = o.push || T.coverPushFrac, f = norm(sub(S.at, S.pos)), r = norm(cross(f, [0, 1, 0]));
  let pos = S.pos, look = S.look, to;
  if (move === 'push') to = { pos: mix3(pos, look, amt) };
  else if (move === 'pull') { to = { pos }; pos = mix3(pos, look, amt); }
  else if (move === 'drift' || move === 'arc') {
    const w = (move === 'arc' ? 0.12 : 0.05) * S.d * (hash(a.id + Math.round(g.realTime)) % 2 ? 1 : -1), p0 = madd(pos, r, -w / 2), p1 = madd(pos, r, w / 2);
    if (g.world.clear(S.at, p0, 'cam') && g.world.clear(S.at, p1, 'cam')) {
      if (move === 'arc') { pos = p0; to = { pos: p1 }; } else { const sh = r.map(v => v * w / 2); to = { pos: p1, look: madd(look, sh, 0.6) }; pos = p0; look = madd(look, sh, -0.6); }
    } else to = { pos: mix3(pos, look, amt) };
  }
  const track = o.track ?? !!(a.goal || a.path || a.mount);
  return cam.shot({ pos, look, fov, dur, blend: o.blend, aperture: o.aperture ?? S.ap, to, ease: o.ease || (move === 'arc' ? easeInOut : t => t), focus: S.d,
    track: track ? a : false, trackOff: track ? sub(look, a.eye) : undefined, subject: o.subject ?? a, light: o.light, kind: S.kind, reframe: false });
}

// Choose the size of the next shot in a conversation.
export function pick(cam, l, a, b, o = {}) {
  const g = cam.g, D = cam._dir && g.realTime - cam._dir.t < 12 && cam._dir.set === g.setId ? cam._dir : (cam._dir = { n: 0, set: g.setId, hist: [] });
  D.t = g.realTime; const n = o.n ?? D.n; D.n = n + 1;
  const emo = l.emo || 'neutral', int = l.int ?? 0.6, dur = g.lineDur(l), h = hash(l.id || l.text || n);
  const has = b && b !== a, sep = has ? dist2(a.pos, b.pos) : 99, ratio = has ? Math.max(a.frame, b.frame) / Math.min(a.frame, b.frame) : 9;
  const canOts = has && sep > 1.3 && sep < 5 && b.frame <= a.frame * 1.2 && ratio < 1.8 && !b.mount && !lying(a) && !lying(b);
  const canTwo = has && sep < 5 && ratio < 2.4;
  let kind;
  if (o.kinds) kind = o.kinds[n % o.kinds.length];
  else if (n === 0 && canTwo && int < 0.8) kind = 'two';
  else if (INTIMATE.test(emo)) kind = int > 0.75 ? 'close' : h % 3 ? 'mcu' : 'close';
  else if (HEATED.test(emo)) kind = int > 0.8 ? (h % 3 === 0 && /command|menac|furious/.test(emo) ? 'low' : 'close') : h % 2 ? 'mcu' : 'ots';
  else if (BROAD.test(emo)) kind = ['medium', 'low', 'mcu', 'two'][h % 4];
  else kind = ['mcu', 'ots', 'medium', 'mcu', 'close', 'two'][(n + (h % 2)) % 6];
  if (l.anim && !l.cam && !o.kinds && RANK[kind] < 2 && !/nod|shake_head|sigh|gasp|look/.test(l.anim)) kind = 'medium';
  if (dur > 6 && kind === 'close' && !INTIMATE.test(emo)) kind = 'mcu';
  if (kind === 'ots' && !canOts) kind = 'mcu';
  if (kind === 'two' && !canTwo) kind = 'medium';
  const prev = D.hist[D.hist.length - 1];
  if (!o.kinds && prev && prev.a === a && Math.abs(RANK[prev.kind] - RANK[kind]) < 1) kind = RANK[kind] >= 2.5 ? 'close' : 'medium'; // no jump cuts
  else if (!o.kinds && D.hist.length >= 3 && D.hist.slice(-3).every(x => x.kind === kind)) kind = kind === 'mcu' ? 'medium' : 'mcu';
  D.hist.push({ a, kind }); if (D.hist.length > 6) D.hist.shift();
  return kind;
}

// How a shot of this line should move.
export function moveFor(l, kind, dur) {
  if (dur < 1.6) return { move: 'still' };
  if (INTIMATE.test(l.emo) || (HEATED.test(l.emo) && (l.int ?? 0.6) > 0.75)) return { move: 'push', push: clamp(0.025 * dur, 0.05, 0.14) };
  if (kind === 'two' || kind === 'full' || kind === 'wide') return { move: 'drift' };
  if (BROAD.test(l.emo) && dur > 3) return { move: 'arc' };
  return { move: 'push', push: clamp(0.012 * dur, 0.02, 0.07) };
}

// Who an authored shot is most likely about: the speaker if in view, else whoever is nearest the middle.
export function subjectOf(g, cam) {
  const f = norm(sub(cam.look, cam.pos)), th = tanH(viewFov(cam.fov, g.aspect || 1.7)), sp = g.line?.actorRef;
  let best = null, bs = 1e9;
  for (const a of g.actors.values()) {
    if (!a.visible || a.removed) continue;
    const v = sub(a.eye, cam.pos), z = dot(v, f); if (z < 0.2 || z > 40) continue;
    const off = Math.sqrt(Math.max(0, dot(v, v) - z * z)) / (z * th); if (off > 1.3) continue;
    const fill = a.frame / (z * th), s = off + (1 - Math.min(1, fill * 2)) + (a === sp ? -1.5 : 0) + (a === g.player ? -0.2 : 0);
    if (s < bs) { bs = s; best = a; }
  }
  return best;
}

// An operator's correction for framed shots: when the performed head strays from where the simulation expects it,
// ease the aim after it. `off` is head minus expected eye in metres; returns the offset to add to the aim.
const FOLLOW = { ecu: 1, close: 1, mcu: 0.9, ots: 0.8, medium: 0.6, low: 0.5, high: 0.4 };
export function followHead(kind, off, k = 1) {
  const w = FOLLOW[kind]; if (!w) return null;
  const d = [off[0], off[1] + T.followBiasM * k, off[2]], l = Math.hypot(...d), dead = T.followDeadM * k;
  if (!(l > dead)) return [0, 0, 0];
  const s = Math.min(T.followMaxM * k, (l - dead) * w) / l;
  return [d[0] * s, d[1] * s, d[2] * s];
}
