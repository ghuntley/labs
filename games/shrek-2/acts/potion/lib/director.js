// Conversation camera for act 2. Frames subjects by their real proportions, keeps to one side of the
// line between two speakers, and looks for a clear view past walls, furniture and bystanders.
import { CHARACTERS } from '../../../core/ids.js';
import { viewFov } from '../../../core/layout.js';
import { clamp, mix, dist, flatDist, sub, norm, along, offset, yawTo, angle, damp3 } from '../../../core/math.js';

const RAD = Math.PI / 180;
const LYING = /^(lie|sleep|knocked_out|writhe)/, FALLEN = /collapse|faint|knockdown|^ko|flattened/;

// Proportions in metres: eye height, how far forward the face sits, framing size of the head, half width of the body.
export function build(a) {
  const h = a.height, c = a.char, human = a.look.startsWith('human') || a.look === 'ball', b = CHARACTERS[c]?.build;
  if (a.rig === 'quad') {
    const stallion = a.look === 'stallion' || c === 'horse';
    return { eye: h * 0.93, fwd: h * 0.46, face: h * (stallion ? 0.36 : 0.46), half: h * 0.2, len: h * 0.42, quad: true, drop: 0.28 };
  }
  if (a.rig === 'custom') return { eye: h * (a.data.eye ?? 0.75), fwd: h * (a.data.eyeFwd ?? 0.2), face: h * 0.7, half: h * 0.4, drop: 0.2 };
  if (c === 'shrek' && !human) return { eye: h * 0.9, fwd: h * 0.13, face: h * 0.28, half: h * 0.26, drop: 0.14 };
  if (c === 'fiona' && !human) return { eye: h * 0.89, fwd: h * 0.07, face: h * 0.23, half: h * 0.17, drop: 0.04 };
  if (c === 'puss') return { eye: h * 0.85, fwd: h * 0.09, face: h * 0.46, half: h * 0.22, drop: 0 };
  if (c === 'godmother') return { eye: h * 0.84, fwd: h * 0.07, face: h * 0.3, half: h * 0.24, drop: 0.05 };
  if (b === 'heavy') return { eye: h * 0.89, fwd: h * 0.09, face: h * 0.23, half: h * 0.23, drop: 0.12 };
  if (b === 'small') return { eye: h * 0.84, fwd: h * 0.08, face: h * 0.32, half: h * 0.2, drop: 0.1 };
  return { eye: h * 0.92, fwd: h * 0.06, face: h * 0.19, half: h * 0.17, drop: 0.12 };
}

export const isDown = a => LYING.test(a.pose) || (!!a.move?.hold && FALLEN.test(a.move.name) && a.move.t > a.move.dur * 0.5);
const isSeated = a => a.pose.startsWith('sit') || /^(kneel|cower|crouch)/.test(a.pose);

// The yaw a body is turning toward.
export function heading(a) {
  const f = a.facing;
  if (f === null || f === undefined) return a.yaw;
  return typeof f === 'number' ? f : yawTo(a.pos, a.g.locate(f).pos);
}

// Where the eyes are.
export function eyes(a, B = build(a)) {
  const h = a.height;
  if (isDown(a)) return B.quad ? offset(a.pos, a.yaw, 0, h * 0.3, h * 0.5) : offset(a.pos, a.yaw, 0, (a.data.seat ?? 0) + h * 0.12, -h * 0.4);
  let y = B.eye;
  if (a.mount) {
    if (a.pose.startsWith('ride') && a.pose !== 'ride_shoulder') y = h * 0.45;
    else if (a.pose.startsWith('sit')) y = h * 0.45;
  } else if (!B.quad) {
    if (a.pose === 'sit_floor') y = (a.data.seat ?? 0) + h * 0.45;
    else if (a.pose.startsWith('sit')) y = (a.data.seat ?? Math.min(0.48, h * 0.27)) + h * 0.44;
    else if (/^(kneel|cower|crouch)/.test(a.pose) || a.crouch) y = h * 0.64;
  }
  return offset(a.pos, heading(a), 0, y, B.fwd);
}

// Rough solid of a body for occlusion tests.
function bulk(a) {
  const B = build(a), e = eyes(a, B), down = isDown(a), top = e[1] + B.face * 0.45;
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
function bodies(g, near, r = 14) {
  const out = [];
  for (const a of g.actors.values()) if (a.visible && !a.gone && a.height > 0.3 && flatDist(a.pos, near) < r) out.push(bulk(a));
  return out;
}

// Free distance from `from` toward `to`, minding walls and furniture.
export function room(g, from, to, extra = 0) {
  const d = sub(to, from), l = Math.hypot(...d) || 1e-6, n = d.map(v => v / l);
  let hit = g.world.ray(from, n, l + extra, 'shot');
  if (hit?.solid && (hit.solid.tag === 'rail' || hit.solid.tag === 'cage')) hit = g.world.ray(from, n, l + extra, 'cam');
  return hit ? Math.max(0, hit.t - 0.2) : l;
}
const inside = (g, p) => { for (const s of g.world.near(p[0], p[2], 0.3)) if (s.shot && s.tag !== 'rail' && p[1] > s.y0 - 0.1 && p[1] < s.y1 + 0.1) { const dx = p[0] - s.x, dz = p[2] - s.z; if (s.kind === 'cyl' ? Math.hypot(dx, dz) < s.r + 0.15 : Math.abs(dx * s.c - dz * s.s) < s.hx + 0.15 && Math.abs(dx * s.s + dz * s.c) < s.hz + 0.15) return true; } return false; };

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
    case 'close': return [B.face * 1.75, B.face * (0.2 + B.drop)];
    case 'full': return [Math.max(body * 1.4, B.face * 3), body * 0.42];
    case 'wide': return [Math.max(body * 2.8, 3), body * 0.4];
    default: { const s = Math.max(B.face * 2.9, body * (B.quad ? 0.95 : 0.62)); return [s, s * 0.24]; }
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

// Remember where the shot expects each face, so the view can fit it to the drawn body.
function fitting(g, s, list) {
  if (!g.record) return;
  s.fit = list.map(a => {
    const B = build(a), e = sub(eyes(a, B), a.pos), y0 = heading(a), loose = isDown(a) || isSeated(a) || !!a.mount || !!a.crouch;
    return { a, face: B.face, loose, at: () => { const t = heading(a) - y0, c = Math.cos(t), n = Math.sin(t); return [a.pos[0] + e[0] * c + e[2] * n, a.pos[1] + e[1], a.pos[2] - e[0] * n + e[2] * c]; } };
  });
  const D = (g.cam.director ||= {});
  if (D.fitGen !== g.gen || D.fitWorld !== g.world) {
    D.fitGen = g.gen; D.fitWorld = g.world;
    g.view((V, g) => import('../view/fit.js').then(m => m.fit(V, g)));
  }
}

function finish(g, best, o, kind, subject, anchor, other) {
  const push = o.push ?? (o.dur ? 0.06 : 0);
  const blur = o.blur ?? (kind === 'wide' || kind === 'full' ? 0.2 : kind === 'two' ? 0.35 : 0.55);
  const r = g.cam.shot({ pos: best.pos, look: best.look, fov: best.fov, dur: o.dur, blend: o.blend, blur, to: push ? { pos: mix(best.pos, best.look, push) } : undefined, ease: 'linear' });
  const s = g.cam.shotState;
  if (s && subject) {
    s.subject = subject; s.kind = kind;
    if (kind !== 'wide') fitting(g, s, other ? [subject, other] : [subject]);
    // Drift along with a subject that moves during the shot.
    const a0 = anchor(); let cur = [0, 0, 0]; const A = { pos: [...s.A.pos], look: [...s.A.look] }, Bp = { pos: [...s.B.pos], look: [...s.B.look] };
    const stop = g.every((dt, rdt) => {
      if (g.cam.shotState !== s || subject.gone) return stop();
      const now = anchor(), want = sub(now, a0);
      if (Math.hypot(...want) > 6) return stop();
      if (Math.hypot(...want) < 0.02 && !s.moved) return;
      s.moved = true; cur = damp3(cur, want, 5, rdt);
      const add = (p, k) => [p[0] + cur[0] * k, p[1] + cur[1] * k, p[2] + cur[2] * k];
      if (s.B === s.A) s.B = { ...s.A };
      s.A.look = add(A.look, 1); s.B.look = add(Bp.look, 1); s.A.pos = add(A.pos, 0.8); s.B.pos = add(Bp.pos, 0.8);
    });
  }
  return r;
}

function single(g, a, b, kind, o, list) {
  const B = build(a), e = eyes(a, B), [fov0, lift, an] = LENS[kind] || LENS.medium, fov = o.fov || fov0;
  let [size, drop] = sizeFor(kind, a, B); size *= o.zoom ?? 1;
  if (a.data.frame) size *= a.data.frame / (a.height / 1.8);
  const side = sideOf(g, a, b, o), face = heading(a);
  let yaw = face;
  if (b) { const to = yawTo(a.pos, b.pos), d = angle(to - face); yaw = Math.abs(d) < 1.3 || isSeated(a) || a.mount || a.data.still ? face + clamp(d, -0.9, 0.9) : to; }
  if (isDown(a)) return lying(g, a, kind, o, B, e, list);
  const look = [e[0], e[1] - drop, e[2]];
  // Portrait screens need the width of the head to fit too.
  const need = Math.max(size, (B.face * (kind === 'ecu' ? 1.1 : 1.6)) / across(g, fov) / (viewFov(fov, g.aspect) > fov ? 1.15 : 1));
  const d = reach(need, fov), base = o.angle ?? an * side * (B.quad ? 1.25 : 1), skip = kin(a);
  let best = null;
  const tries = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3];
  const cands = tries.map(t => [base + t * side, Math.abs(t)]);
  if (o.angle === undefined) cands.splice(3, 0, [-base, 0.55]);
  for (const [ang, dev] of cands) {
    const y = yaw + ang, off = Math.abs(angle(y - face));
    let want = offset(look, y, 0, lift * d + (b && kind !== 'low' && kind !== 'high' ? clamp((eyes(b)[1] - e[1]) * 0.25, -0.3, 0.3) * Math.min(1, d / 2) : 0), d);
    const gr = g.world.ground(want[0], want[1] + 0.5, want[2], 0.5); if (gr && want[1] < gr.y + 0.25) want = [want[0], gr.y + 0.25, want[2]];
    const L = dist(look, want), free = o.noclip ? L : room(g, e, want);
    const k = Math.min(1, free / L), pos = along(e, norm(sub(want, e)), dist(e, want) * Math.max(0.3, k));
    let cost = dev + (off > 1.7 ? 6 : off > 1.4 ? 2 : off > 1.15 ? 0.4 : 0) + (1 - k) * 6;
    if (inside(g, pos)) cost += 3;
    cost += crowd(list, pos, e, skip, 0.12, 0.12).w * 4;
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
  list ||= bodies(g, mix(e, f, 0.5));
  const tall = Math.max(a.height, b.height), span = flatDist(e, f), axis = span > 0.2 ? yawTo(e, f) : heading(a);
  const top = Math.max(e[1] + A.face * 0.6, f[1] + B.face * 0.6), low = Math.min(e[1] - A.face, f[1] - B.face);
  const mid = mix(e, f, 0.5), width = span + (A.half + B.half) * 1.6 + 1.2;
  const tallNeed = Math.max(top - low + 0.7, tall * 0.9, 1.4);
  const need = Math.max(tallNeed, width / across(g, fov)) * (o.zoom ?? 1);
  const d = o.dist || reach(need, fov), size = o.dist ? 2 * d * Math.tan((fov * RAD) / 2) : need;
  const look = [mid[0], o.drop !== undefined ? mid[1] - o.drop : Math.min(mid[1] - tall * 0.12, top - size * 0.38), mid[2]];
  const side = o.side ?? sideOf(g, a, b, o), skip = [...kin(a), ...kin(b)];
  // In portrait, swing toward the axis so both fit.
  const base = (o.angle || 0) + (g.aspect < 1 ? 0.6 : 0.2);
  let best = null;
  for (const [s, pen] of [[side, 0], [-side, 0.7]]) for (const t of [0, 0.3, -0.4, 0.5, -0.7]) {
    // Lean toward the subject's face, never behind it.
    const lean = clamp(base + t, -0.5, 0.9), y = axis + (Math.PI / 2) * s + lean * s;
    const want = offset(look, y, 0, o.up ?? 0.1 * tall, d), L = dist(look, want), k = Math.min(1, room(g, look, want) / L);
    const pos = mix(look, want, Math.max(0.35, k));
    let cost = pen + Math.abs(t) * 0.8 + (1 - k) * 6 + (inside(g, pos) ? 3 : 0);
    for (const p of [e, f]) { if (room(g, p, pos) < dist(p, pos) - 0.05) cost += 3; cost += crowd(list, pos, p, skip).w * 3; }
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
  const list = bodies(g, a.pos);
  let best = null, k = kind;
  if (kind === 'ots') { best = b && overShoulder(g, a, b, o, list); if (!best) k = 'medium'; }
  if (kind === 'two') {
    if (b && flatDist(a.pos, b.pos) < 8) {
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

// Takes over framing and conversation coverage for this game.
export function direct(g) {
  if (g.cam.directed) return;
  g.cam.directed = true;
  g.cam.frame = (s, kind, o) => frame(g, s, kind, o);
  const talk = g.talk.bind(g), choose = g.choose.bind(g);

  g.talk = async (ids, o = {}) => {
    if (!(o.cam ?? g.cine)) return talk(ids, o);
    if (typeof ids === 'string') ids = g.group(ids);
    const cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => g.speaker(g.lineDef(i))).filter(Boolean))];
    const shots = o.shots || ['medium', 'ots', 'close', 'two', 'ots', 'close'];
    let n = 0, prev = null, held = null;
    for (const id of ids) {
      if (typeof id === 'function') { held = null; await id(g); continue; }
      if (typeof id === 'number') { await g.wait(id); continue; }
      const l = g.lineDef(id), a = g.speaker(l);
      let b = (l.to && g.actor(l.to)) || (prev && prev !== a && !prev.gone ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
      if (a && !b) b = listener(g, a);
      if (b && a && (b === a || flatDist(a.pos, b.pos) > 12)) b = null;
      if (a && b && o.look !== false) {
        a.lookAt(b); b.lookAt(a);
        if (o.turn !== false) { square(a, b, o.turn); square(b, a, o.turn); }
      }
      if (a && a.visible) {
        let k = l.shot || shots[n % shots.length];
        if ((k === 'ots' || k === 'two') && (!b || dist(a.pos, b.pos) > 6)) k = 'medium';
        // The same speaker carrying on in the same framing holds the shot.
        if (!(held && held.a === a && held.k === k && g.cam.shotState === held.s)) {
          g.cam.frame(a, k, { from: b, side: o.side ?? 1, dur: g.lineDur(l) + 0.5, push: 0.05 });
          held = { a, k, s: g.cam.shotState };
        }
      }
      n++; await g.say(id, { gap: o.gap ?? (g.quick ? 0 : 0.25) }); if (a) prev = a;
    }
    if (o.look !== false && !o.keepLook) for (const c of cast) c.lookAt(null);
  };

  // Show whoever is about to answer.
  g.choose = (opts, o) => {
    const first = opts.find(c => c?.line);
    if (first && g.cam.mode === 'shot') {
      const a = g.speaker(g.lineDef(first.line)), s = g.cam.shotState;
      if (a?.visible && s && !(s.subject === a || (s.kind === 'two' && s.subject && flatDist(s.subject.pos, a.pos) < 6))) g.cam.frame(a, 'medium', { from: s.subject !== a ? s.subject : listener(g, a) });
    }
    return choose(opts, o);
  };
}

function listener(g, a) {
  if (a.gaze?.eye && !a.gaze.gone) return a.gaze;
  if (a.facing?.eye) return a.facing;
  let best = null, bd = 5;
  for (const o of g.actors.values()) {
    if (o === a || !o.visible || o.gone || o.leader || o.height < 0.5 || /^(w|s|fan)\d/.test(o.id)) continue;
    const d = flatDist(o.pos, a.pos); if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Turn a standing speaker toward the one they address.
function square(a, b, force) {
  if (a.mount || a.trip || a.mode === 'fixed' || isDown(a) || isSeated(a) || a.move?.hold || a.data.still) return;
  if (b.mount?.on === a) return;
  const d = angle(yawTo(a.pos, b.pos) - heading(a));
  if (force) a.turn(b);
  else if (Math.abs(d) > 0.7) a.turn(heading(a) + d * 0.85, true);
}
