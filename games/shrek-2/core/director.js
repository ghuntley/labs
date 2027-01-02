// Conversation camera. Frames subjects by their real proportions, keeps to one side of the
// line between two speakers, and looks for a clear view past walls, furniture and bystanders.
import { CHARACTERS } from './ids.js';
import { viewFov } from './layout.js';
import { clamp, mix, dist, flatDist, sub, norm, along, offset, yawTo, angle, damp3 } from './math.js';

const RAD = Math.PI / 180;
const LYING = /^(lie|sleep|knocked_out|writhe)/, FALLEN = /collapse|faint|knockdown|^ko|flattened|launched|tossed|^trip/, PRONE = /^(lie_front|ko_front|trip)/;

// eye height, face forward, framing size of the head, half width, drop, and eye height above a seat; shares of height
const BUILDS = {
  ogre: [0.9, 0.13, 0.28, 0.26, 0.14, 0.56], fiona: [0.89, 0.07, 0.23, 0.17, 0.04, 0.48], puss: [0.85, 0.09, 0.46, 0.22, 0, 0.56],
  godmother: [0.86, 0.06, 0.26, 0.2, 0.05, 0.52], gingy: [0.84, 0.07, 0.39, 0.2, 0.05, 0.58], mongo: [0.84, 0.08, 0.33, 0.22, 0.05, 0.58],
  pinocchio: [0.79, 0.09, 0.3, 0.16, 0.1, 0.42], wolf: [0.86, 0.11, 0.27, 0.17, 0.1, 0.46], pig: [0.81, 0.13, 0.42, 0.25, 0.05, 0.55],
  mouse: [0.84, 0.1, 0.34, 0.2, 0.08, 0.52], dwarf: [0.86, 0.1, 0.29, 0.22, 0.1, 0.52], tiny: [0.91, 0.06, 0.2, 0.17, 0.12, 0.45],
  treant: [0.77, 0.09, 0.26, 0.22, 0.1, 0.52], heavy: [0.9, 0.08, 0.21, 0.21, 0.12, 0.48], small: [0.87, 0.08, 0.26, 0.17, 0.1, 0.48], plain: [0.91, 0.06, 0.19, 0.17, 0.12, 0.45],
};
// Crowns, plumes and tall hair need headroom.
const CROWNED = (c, look) => (c === 'harold' && /royal|armor/.test(look)) || (c === 'lillian' && look !== 'nightgown') || (c === 'godmother' && look !== 'cloak') || /^(puss|reporter|chef|muffinman|witch)$/.test(c);
// Proportions in metres: eye height, how far forward the face sits, framing size of the head, half width of the body.
export function build(a) {
  const h = a.height, c = a.char, human = a.look.startsWith('human') || a.look === 'ball', b = CHARACTERS[c]?.build;
  if (a.rig === 'quad') {
    if (c === 'puppy') return { eye: h * 0.76, fwd: h * 0.41, face: h * 0.6, half: h * 0.25, len: h * 0.34, quad: true, drop: 0.2 };
    const stallion = a.look === 'stallion' || c === 'horse';
    return { eye: h * 0.93, fwd: h * 0.46, face: h * (stallion ? 0.36 : 0.46), half: h * 0.2, len: h * 0.42, quad: true, drop: 0.28 };
  }
  if (c === 'dragon') return { eye: h * (a.data.eye ?? 0.45), fwd: h * (a.data.eyeFwd ?? 0.75), face: h * 0.22, half: h * 0.25, drop: 0.15, custom: true, neck: true };
  if (c === 'mermaid') return { eye: h * (a.data.eye ?? 0.61), fwd: h * (a.data.eyeFwd ?? 0.06), face: h * 0.22, half: h * 0.2, drop: 0.12, custom: true };
  if (a.rig === 'custom') return { eye: h * (a.data.eye ?? 0.75), fwd: h * (a.data.eyeFwd ?? 0.2), face: h * 0.7, half: h * 0.4, drop: 0.2, custom: true };
  const [e, f, s, w, drop, sit] = BUILDS[c === 'shrek' && !human ? 'ogre' : c === 'fiona' && !human ? 'fiona' : c !== 'fiona' && BUILDS[c] ? c : BUILDS[b] && !human ? b : 'plain'];
  return { eye: h * e, fwd: h * f, face: h * s, half: h * w, drop, sit: h * sit, crown: CROWNED(c, a.look) ? h * s * 0.45 : 0 };
}

const held = a => (a.move?.hold && a.move.t > a.move.dur * 0.5 ? a.move.name : '');
export const isDown = a => LYING.test(a.pose) || FALLEN.test(held(a));
export const isSeated = a => a.pose.startsWith('sit') || /^(kneel|cower|crouch)/.test(a.pose) || held(a) === 'kneel_down' || (a.pose === 'play_piano' && a.data.seat != null);

// The yaw a body is turning toward.
export function heading(a) {
  const f = a.facing;
  if (a.trip && a.route?.length && flatDist(a.pos, a.route[0]) > 0.05) return yawTo(a.pos, a.route[0]);
  if (f === null || f === undefined) return a.yaw;
  return typeof f === 'number' ? f : yawTo(a.pos, a.g.locate(f).pos);
}

// Where the eyes are.
export function eyes(a, B = build(a)) {
  const h = a.height, p = a.pose, seat = a.data.seat, yaw = heading(a);
  if (isDown(a)) {
    const prone = PRONE.test(p) || PRONE.test(held(a));
    if (B.quad) return !prone ? offset(a.pos, a.yaw, -h * 0.3, h * 0.2, h * 0.52) : p === 'lie_front' ? offset(a.pos, a.yaw, 0, h * 0.53, h * 0.45) : offset(a.pos, a.yaw, 0, h * 0.35, h * 0.6);
    // Broad bodies lie higher off the ground.
    return offset(a.pos, a.yaw, 0, (seat ?? 0) + h * 0.12 + Math.max(0, B.half - h * 0.17) * (prone ? 1.2 : 1.8), h * (prone ? 0.4 : -0.4));
  }
  if (B.custom) return offset(a.pos, yaw, 0, B.eye, B.fwd);
  if (B.quad) {
    if (p === 'shackled' || (p === 'struggle' && a.data.chained)) return offset(a.pos, yaw, 0, h * 0.95, -h * 0.02);
    if (p === 'sit_floor') return offset(a.pos, yaw, 0, (seat || 0) + B.eye, h * 0.29);
    if (p.startsWith('sit') || (a.mount && p.startsWith('ride'))) {
      const s = seat ?? (a.mode === 'fixed' && !a.mount ? 0.5 * Math.min(1.2, h / 1.45) : 0);
      return s > h * 0.15 ? offset(a.pos, yaw, 0, s + h * 0.84, h * 0.24) : offset(a.pos, yaw, 0, s + B.eye, h * 0.29);
    }
    if (/^(kneel|cower|crouch)/.test(p) || a.crouch) return offset(a.pos, yaw, 0, h * 0.7, h * 0.6);
    return offset(a.pos, yaw, 0, B.eye, B.fwd);
  }
  let y = B.eye;
  if (a.mount) {
    if (p.startsWith('ride') || p.startsWith('sit') || (p === 'idle' && typeof a.mount.seat === 'string' && a.mount.on?.char)) y = B.sit;
  } else if (p === 'sit_floor') y = (seat ?? 0) + B.sit;
  else if (p.startsWith('sit') || (p === 'play_piano' && seat != null)) y = (seat ?? Math.min(0.48, h * 0.27)) + B.sit;
  else if (/^(kneel|cower|crouch)/.test(p) || held(a) === 'kneel_down' || a.crouch) y = h * 0.64 + (B.eye - h * 0.92) * 0.7;
  else if (p === 'shackled') y = B.eye + h * 0.09;
  else if (p === 'trapped') y = B.eye - h * 0.13;
  return offset(a.pos, yaw, 0, y, B.fwd);
}

// Rough solid of a body for occlusion tests.
function bulk(a) {
  const B = build(a), e = eyes(a, B), down = isDown(a), top = e[1] + B.face * 0.45;
  // A long neck carries the head well clear of the ground.
  if (B.neck) return { a, pts: [0, 0.35, 0.7, 1].map(k => offset(a.pos, a.yaw, 0, 0, B.fwd * k)), r: B.half * 0.7, y0: a.pos[1], y1: top, body: top };
  const pts = B.quad ? [a.pos, offset(a.pos, a.yaw, 0, 0, B.len), offset(a.pos, a.yaw, 0, 0, -B.len), e]
    : down ? [a.pos, e] : [a.pos, [e[0], a.pos[1], e[2]]];
  return { a, pts, r: B.half, y0: a.pos[1], y1: top, body: B.quad ? a.pos[1] + a.height * (down ? 0.4 : 0.75) : top };
}

// How badly bodies crowd the line from `from` to `to`. 0 is clear.
export function crowd(list, from, to, skip, pad = 0.12, cone = 0) {
  const dx = to[0] - from[0], dz = to[2] - from[2], L2 = dx * dx + dz * dz || 1e-6, L = Math.sqrt(L2); let worst = 0, who = null;
  for (const o of list) {
    if (skip.includes(o.a)) continue;
    for (let i = 0; i < o.pts.length; i++) {
      const p = o.pts[i], t = clamp(((p[0] - from[0]) * dx + (p[2] - from[2]) * dz) / L2);
      if (t > 0.95) continue;
      const y = from[1] + (to[1] - from[1]) * t, top = i === 3 ? o.y1 : o.body;
      if (y < o.y0 - 0.1 || y > top + pad) continue;
      const gap = Math.hypot(p[0] - from[0] - dx * t, p[2] - from[2] - dz * t) - o.r - pad - cone * t * L;
      if (gap < 0.25) { const w = gap < 0 ? 1 + Math.min(1, -gap * 3) : (0.25 - gap) * 1.6; if (w > worst) { worst = w; who = o.a; } }
    }
  }
  return { w: worst, who };
}

const kin = a => [a, a.mount?.on].filter(Boolean);
// Margins are in metres for people; giants and the very small scale them.
const unit = h => (h > 4 ? h / 2 : h < 0.6 ? h / 0.6 : 1);
function bodies(g, near, r = 14, least = 0.3) {
  const out = [];
  for (const a of g.actors.values()) if (a.visible && !a.gone && a.height > least && flatDist(a.pos, near) < r) out.push(bulk(a));
  return out;
}

const SEE_THROUGH = /^(rail|cage|balustrade)$/;
// Free distance from `from` toward `to`, minding walls and furniture.
export function room(g, from, to, extra = 0) {
  const d = sub(to, from), l = Math.hypot(...d) || 1e-6, n = d.map(v => v / l);
  let hit = g.world.ray(from, n, l + extra, 'shot');
  if (hit?.solid && SEE_THROUGH.test(hit.solid.tag || '')) hit = g.world.ray(from, n, l + extra, 'cam');
  return hit ? Math.max(0, hit.t - 0.2) : l;
}
const inside = (g, p) => { for (const s of g.world.near(p[0], p[2], 0.3)) if (s.shot && !s.off && !SEE_THROUGH.test(s.tag || '') && p[1] > s.y0 - 0.1 && p[1] < s.y1 + 0.1) { const dx = p[0] - s.x, dz = p[2] - s.z; if (s.kind === 'cyl' ? Math.hypot(dx, dz) < s.r + 0.15 : Math.abs(dx * s.c - dz * s.s) < s.hx + 0.15 && Math.abs(dx * s.s + dz * s.c) < s.hz + 0.15) return true; } return false; };

// Distance at which `size` metres fill the frame height.
const reach = (size, fov) => size / (2 * Math.tan((fov * RAD) / 2));
const fovFor = (size, d) => (2 * Math.atan(size / 2 / d)) / RAD;
// Share of the frame width available per unit of height, after the view widens the lens in portrait.
const across = (g, fov) => (Math.tan((viewFov(fov, g.aspect) * RAD) / 2) / Math.tan((fov * RAD) / 2)) * g.aspect;

// fov, lift (share of distance), default angle
const LENS = { ecu: [28, 0, 0.2], close: [30, 0.02, 0.4], medium: [36, 0.03, 0.5], full: [40, 0.05, 0.5], wide: [48, 0.12, 0.6], low: [40, -0.3, 0.5], high: [40, 0.45, 0.5] };

function sizeFor(kind, a, B) {
  const h = a.height, seated = isSeated(a) || !!a.mount, body = seated ? h * 0.75 : h;
  switch (kind) {
    case 'ecu': return [B.face * 0.95, B.face * 0.08];
    // Eyes stay well inside the letterbox.
    case 'close': { const k = B.crown || 0; return [B.face * 1.75 + k, B.face * Math.min(0.3, 0.2 + Math.max(0, B.drop)) - k * 0.5]; }
    case 'full': return [Math.max(body * 1.4, B.face * 3), body * 0.42];
    case 'wide': return [Math.max(body * 2.8, 3), body * 0.4];
    default: { const s = Math.max(B.face * 2.9, body * (B.quad ? 0.95 : 0.62)); return [s, s * (kind === 'high' ? 0.12 : kind === 'low' ? 0.26 : 0.2)]; }
  }
}

// Which side of the pair the camera keeps to. Returns +1 or -1 in `a`'s frame.
function sideOf(g, a, b, o) {
  const D = (g.cam.director ||= {});
  if (!b) return o.side ?? 1;
  const key = [a.uid, b.uid].sort().join(':');
  if (D.key !== key || D.gen !== g.gen || (o.side !== undefined && o.side !== 1 && D.asked !== o.side)) {
    // Stay on the side the camera is already on, unless told otherwise.
    const axis = yawTo(a.pos, b.pos), rel = angle(yawTo(mix(a.pos, b.pos, 0.5), g.cam.pos) - axis);
    const s = o.side !== undefined && o.side !== 1 ? o.side : Math.abs(rel) > 0.05 && Math.abs(rel) < 3.09 && dist(g.cam.pos, a.pos) < 15 ? Math.sign(rel) : 1;
    Object.assign(D, { key, gen: g.gen, first: a.uid, s, asked: o.side });
  }
  return D.first === a.uid ? D.s : -D.s;
}

// Remember where the shot expects each face, so the view can settle it on the drawn body.
export function fitting(list, kind) {
  return { kind, live: true, fit: true, list: list.map(a => {
    const B = build(a), e = sub(eyes(a, B), a.pos), y0 = heading(a), loose = isDown(a) || isSeated(a) || !!a.mount || !!a.crouch || a.pose === 'shackled';
    return { a, face: B.face, loose, at: () => { const t = heading(a) - y0, c = Math.cos(t), n = Math.sin(t); return [a.pos[0] + e[0] * c + e[2] * n, a.pos[1] + e[1], a.pos[2] - e[0] * n + e[2] * c]; } };
  }) };
}

function finish(g, best, o, kind, subject, anchor, other) {
  const push = o.push ?? (o.dur ? 0.06 : 0);
  const blur = o.blur ?? (kind === 'wide' || kind === 'full' ? 0.2 : kind === 'two' ? 0.35 : 0.55);
  const r = g.cam.shot({ pos: best.pos, look: best.look, fov: best.fov, dur: o.dur, blend: o.blend, blur, to: push ? { pos: mix(best.pos, best.look, push) } : undefined, track: o.track, subject, ease: 'linear' });
  const s = g.cam.shotState;
  s.kind = kind;
  if (o.fit === false) s.faces = null;
  else if (kind !== 'wide' && !o.track) s.faces = fitting(other ? [subject, other] : [subject], kind);
  // Drift along with a subject that moves during the shot.
  if (!o.track && o.drift !== false) s.drift = { a: subject, anchor, a0: [...anchor()], cur: [0, 0, 0], max: 6 * Math.max(1, unit(subject.height)), A: { pos: [...s.A.pos], look: [...s.A.look] }, B: { pos: [...s.B.pos], look: [...s.B.look] } };
  return r;
}
export function drift(s, rdt) {
  const D = s.drift;
  if (D.a.gone) { s.drift = null; return; }
  const want = sub(D.anchor(), D.a0), far = Math.hypot(...want);
  if (far > D.max) { s.drift = null; return; }
  if (far < 0.02 && !D.moved) return;
  // Keep pace with steady travel and ease out sudden shifts, so a walker never outruns the lens.
  D.moved = true;
  const step = D.last ? sub(want, D.last) : [0, 0, 0]; D.last = want;
  const jump = Math.hypot(...step) > Math.max(0.3, 12 * rdt);
  const cur = (D.cur = damp3(jump ? D.cur : [D.cur[0] + step[0], D.cur[1] + step[1] * 0.5, D.cur[2] + step[2]], want, 5, rdt));
  const add = (p, k) => [p[0] + cur[0] * k, p[1] + cur[1] * k, p[2] + cur[2] * k];
  if (s.B === s.A) s.B = { ...s.A };
  s.A.look = add(D.A.look, 1); s.B.look = add(D.B.look, 1); s.A.pos = add(D.A.pos, 0.9); s.B.pos = add(D.B.pos, 0.9);
}

function single(g, a, b, kind, o, list) {
  const B = build(a), e = eyes(a, B), [fov0, lift, an] = LENS[kind] || LENS.medium, fov = o.fov || fov0;
  let [size, drop] = sizeFor(kind, a, B); size *= o.zoom ?? 1; drop *= Math.min(1, o.zoom ?? 1);
  const fs = a.frameScale || a.data.frame;
  if (fs) size *= fs / (a.height / 1.8);
  const side = sideOf(g, a, b, o), face = heading(a);
  let yaw = face;
  if (b) { const to = yawTo(a.pos, b.pos), d = angle(to - face); yaw = Math.abs(d) < 1.3 || isSeated(a) || a.mount || a.data.still ? face + clamp(d, -0.9, 0.9) : to; }
  if (isDown(a)) return lying(g, a, kind, o, B, e, list);
  const look = [e[0], e[1] - drop, e[2]];
  // Portrait screens need the width of the head to fit too.
  const need = Math.max(size, (B.face * (kind === 'ecu' ? 1.1 : 1.6)) / across(g, fov) / (viewFov(fov, g.aspect) > fov ? 1.15 : 1));
  const d = reach(need, fov), base = o.angle ?? an * side * (B.quad ? 1.25 : 1), skip = kin(a), u = unit(a.height);
  let best = null;
  const tries = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3];
  const steed = a.mount?.on?.rig === 'quad' && a.mount.seat !== 'head' ? a.mount.on : null;
  const cands = tries.map(t => [base + t * side, Math.abs(t), 1]);
  if (o.angle === undefined) cands.splice(3, 0, [-base, 0.55, 1]);
  // Two people standing close: slip a wider lens in between them rather than settle for a profile.
  if (b && o.angle === undefined && !o.fov && (kind === 'close' || kind === 'ecu')) {
    const gap = flatDist(e, eyes(b)), near = clamp((gap - build(b).half - 0.1 * u) / d, 0.7, 1);
    if (near < 0.95) for (const t of [0.1, 0.3, -0.1]) cands.push([base + t * side, 0.3 + Math.abs(t), near]);
  }
  for (const [ang, dev, reachK] of cands) {
    const y = yaw + ang, off = Math.abs(angle(y - face));
    let want = offset(look, y, 0, lift * d + (b && kind !== 'low' && kind !== 'high' ? clamp((eyes(b)[1] - e[1]) * 0.25, -0.3, 0.3) * Math.min(1, d / 2) : 0), d * reachK);
    const gr = g.world.ground(want[0], want[1] + 0.5, want[2], 0.5); if (gr && want[1] < gr.y + 0.25 * u) want = [want[0], gr.y + 0.25 * u, want[2]];
    const L = dist(look, want), free = o.noclip ? L : room(g, e, want);
    const k = Math.min(1, free / L), pos = along(e, norm(sub(want, e)), dist(e, want) * Math.max(0.3, k));
    let cost = dev + (off > 1.7 ? 6 : off > 1.4 ? 2.5 : off > 1.15 ? 0.8 : off > 0.85 && o.angle === undefined ? 0.3 : 0) + (1 - k) * 6;
    if (inside(g, pos)) cost += 3;
    // Look past the mount's neck.
    if (steed && Math.abs(angle(y - steed.yaw)) < 0.9) cost += 2.5;
    cost += crowd(list, pos, e, skip, (reachK < 1 ? 0.04 : 0.12) * u, 0.12).w * 4;
    cost += crowd(list, pos, look, skip, 0).w * 1.5;
    if (!best || cost < best.cost) best = { cost, pos, look, fov: clamp(fovFor(need, Math.max(0.2, dist(pos, look))), 15, 70), ang };
    if (cost < 0.35) break;
  }
  return best;
}

function lying(g, a, kind, o, B, e, list) {
  const size = (kind === 'ecu' || kind === 'close' ? B.face * 2.2 : a.height * 1.1) * (o.zoom ?? 1), fov = o.fov || 38, d = reach(size, fov);
  const look = kind === 'ecu' || kind === 'close' ? e : mix(e, a.pos, 0.5); let best = null;
  for (const t of [0.4, -0.4, 0.9, -0.9, 1.5, -1.5, 0]) {
    const want = offset(look, a.yaw + (o.angle ?? 0) + t, 0, d * 0.75, d * 0.65), L = dist(look, want), k = Math.min(1, room(g, look, want) / L);
    const pos = mix(look, want, Math.max(0.3, k)), cost = Math.abs(t) * 0.3 + (1 - k) * 6 + crowd(list, pos, look, kin(a)).w * 4;
    if (!best || cost < best.cost) best = { cost, pos, look, fov: clamp(fovFor(size, dist(pos, look)), 20, 70) };
  }
  return best;
}

function overShoulder(g, a, b, o, list) {
  const A = build(a), B = build(b), e = eyes(a, A), f = eyes(b, B), gap = flatDist(e, f);
  if (g.aspect < 1 || gap < 1.2 || gap > 6 || Math.abs(e[1] - f[1]) > 0.9 || isDown(a) || isDown(b) || a.mount || b.mount) return null;
  const side = sideOf(g, a, b, o), axis = yawTo(f, e), size = Math.max(A.face * 2.5, a.height * 0.45) * (o.zoom ?? 1);
  const look = [e[0], e[1] - size * 0.2, e[2]]; let best = null;
  for (const [s, pen] of [[side, 0], [-side, 0.8]]) for (const wide of [1, 1.35]) {
    // `side` is measured turning from a toward b; seen from b that is the other hand.
    const back = 0.9 + B.half * 1.6, out = B.half + 0.25 + (B.quad ? 0.1 : 0);
    const anchor = B.quad ? b.pos : f;
    const pos = offset([anchor[0], f[1], anchor[2]], axis, -s * (out + 0.15) * wide, 0.08, -(back + (B.quad ? B.len : 0)));
    const L = dist(e, pos), free = room(g, e, pos);
    if (free < L - 0.01 || inside(g, pos)) continue;
    const fov = fovFor(size, dist(pos, look)); if (fov < 18 || fov > 50) continue;
    // The foreground body should sit at the edge of frame.
    const half = Math.atan(Math.tan((fov * RAD) / 2) * g.aspect), edge = Math.abs(angle(yawTo(pos, f) - yawTo(pos, look))) - Math.atan(B.face * 0.45 / dist(pos, f));
    if (edge < half * 0.35) continue;
    const cost = pen + (wide - 1) + crowd(list, pos, e, [...kin(a), ...kin(b)]).w * 4;
    if (!best || cost < best.cost) best = { cost, pos, look, fov };
  }
  return best && best.cost < 2 ? best : null;
}

export function pair(g, a, b, o = {}, list) {
  const A = build(a), B = build(b), e = eyes(a, A), f = eyes(b, B), fov = o.fov || 40;
  const tall = Math.max(a.height, b.height), u = unit(tall),
     span = flatDist(e, f), axis = span > 0.2 ? yawTo(e, f) : heading(a);
  list ||= bodies(g, mix(e, f, 0.5), 14 * Math.max(1, u));
  const top = Math.max(e[1] + A.face * 0.6, f[1] + B.face * 0.6), low = Math.min(e[1] - A.face, f[1] - B.face);
  const mid = mix(e, f, 0.5), width = span + (A.half + B.half) * 1.6 + 1.2 * u;
  const tallNeed = Math.max(top - low + 0.7 * u, tall * 0.9, 1.4 * u);
  const need = Math.max(tallNeed, width / across(g, fov)) * (o.zoom ?? 1);
  const d = o.dist || reach(need, fov), size = o.dist ? 2 * d * Math.tan((fov * RAD) / 2) : need;
  const look = [mid[0], o.drop !== undefined ? mid[1] - o.drop : Math.min(mid[1] - tall * 0.12, top - size * 0.38), mid[2]];
  const side = o.side ?? sideOf(g, a, b, o), skip = [...kin(a), ...kin(b)];
  // In portrait, swing toward the axis so both fit.
  const base = (o.angle || 0) + (g.aspect < 1 ? 0.6 : 0.2);
  let best = null;
  for (const [s, pen] of [[side, 0], [-side, 0.7]]) for (const t of [0, 0.3, -0.4, 0.5, -0.7]) {
    // Lean toward the subject's face, never behind it.
    const lean = clamp(base + t, -0.5, Math.max(0.9, o.angle || 0)), y = axis + (Math.PI / 2) * s + lean * s;
    const want = offset(look, y, 0, o.up ?? 0.1 * tall, d), L = dist(look, want), k = Math.min(1, room(g, look, want) / L);
    const pos = mix(look, want, Math.max(0.35, k));
    let cost = pen + Math.abs(t) * 0.8 + (1 - k) * 6 + (inside(g, pos) ? 3 : 0);
    for (const p of [e, f]) { if (room(g, p, pos) < dist(p, pos) - 0.05) cost += 3; cost += crowd(list, pos, p, skip).w * 3; }
    if (Math.abs(angle(yawTo(a.pos, pos) - heading(a))) > 1.75 && o.angle === undefined) cost += 1.5;
    // Neither should hide the other.
    const sep = Math.abs(angle(yawTo(pos, e) - yawTo(pos, f))) * dist(pos, look); if (sep < (A.half + B.half) * 0.8) cost += 2;
    if (!best || cost < best.cost) best = { cost, pos, look, fov: clamp(fovFor(size, dist(pos, look)), 20, 72) };
    if (cost < 0.1) break;
  }
  return best;
}

export function frame(g, subject, kind = 'medium', o = {}) {
  const a = g.actor(subject); if (!a) return g.promise(r => r(false));
  let b = o.from ? g.actor(o.from) : null; if (b === a || b?.gone || (b && !b.visible)) b = null;
  const u = unit(a.height), list = bodies(g, a.pos, 14 * Math.max(1, u), 0.3 * Math.min(1, u));
  let best = null, k = kind;
  if (kind === 'ots') { best = b && overShoulder(g, a, b, o, list); if (!best) k = 'medium'; }
  if (kind === 'two') {
    if (b && flatDist(a.pos, b.pos) < 8 * Math.max(1, u, unit(b.height))) {
      best = pair(g, a, b, { ...o, side: sideOf(g, a, b, o) }, list);
      return finish(g, best, o, 'two', a, () => mix(a.pos, b.pos, 0.5), b);
    }
    k = 'medium';
  }
  best ||= single(g, a, b, k, o, list);
  return finish(g, best, o, k, a, () => a.pos);
}

export function twoShot(g, a, b, o = {}) {
  return finish(g, pair(g, a, b, o), o, 'two', a, () => mix(a.pos, b.pos, 0.5), b);
}

// A clear view of a point, starting from a preferred camera position and swinging round if needed.
export function vantage(g, look, want, o = {}) {
  const d = sub(want, look), L = Math.hypot(...d), y0 = Math.atan2(d[0], d[2]), r = Math.hypot(d[0], d[2]);
  const list = bodies(g, look), skip = (o.skip || []).flatMap(kin); let best = null;
  for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, 3.1]) {
    const p = [look[0] + Math.sin(y0 + t) * r, want[1], look[2] + Math.cos(y0 + t) * r], k = Math.min(1, room(g, look, p) / L);
    const pos = mix(look, p, Math.max(0.3, k)), cost = Math.abs(t) + (1 - k) * 6 + crowd(list, pos, look, skip).w * 4 + (inside(g, pos) ? 3 : 0);
    if (!best || cost < best.cost) best = { cost, pos, k };
    if (cost < 0.1) break;
  }
  return best.pos;
}
