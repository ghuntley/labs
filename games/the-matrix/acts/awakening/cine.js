// Cinematic framing for act 1. Pure simulation code.
// A shot is described by how much of the subject fills the frame. The simulation places the camera from
// estimated body points; view/rig.js recomputes the same composition from the posed skeleton.
import { A } from './tuning.js';
import { viewFov } from '../../core/layout.js';
import { clamp, lerp, local, mix3, yawTo, sub, madd, norm, cross, dist, damp3, smooth, easeInOut } from '../../core/util.js';

const RAD = Math.PI / 180;

// kind: [visible height in metres, vertical fov, where the eyes sit above centre (-1..1), aperture]
export const KINDS = {
  ecu: [0.2, 22, 0.1, 0.5],   // eyes
  cu: [0.4, 26, 0.24, 0.6],    // face
  mcu: [0.56, 28, 0.36, 0.6],   // head and shoulders
  ms: [0.95, 32, 0.45, 0.5],    // waist up
  mw: [1.5, 36, 0.5, 0.4],      // knees up
  fs: [2.4, 40, 0.55, 0.25],    // full figure
  ws: [4.2, 46, 0.4, 0.1],
};

// Estimated eye point [up, forward] for a 1.8 m body in each posture.
const EYES = { sit: [1.28, 0.03], sit_table: [1.2, 0.26], sit_talk: [1.29, 0.05], sit_offer: [1.28, 0.17], sit_slump: [0.8, 0.52], sit_type: [1.25, 0.26], sit_drive: [1.29, 0.08], ride: [1.56, 0.32],
  crouch_idle: [1.23, 0.35], cower: [1.17, 0.25], kneel: [1.27, 0.18], lean_wall: [1.61, -0.08], balance: [1.6, 0.2], operate: [1.65, 0.2], type: [1.6, 0.26], phone_talk: [1.66, 0.13], pistol_aim: [1.64, 0.18] };

// Where a named body point is expected to be.
export function bodyPoint(a, part = 'eyes') {
  const k = a.height / 1.8, b = a.base, seat = a.data?.seat;
  let up, f;
  if (b === 'lie' || b === 'lie_front') { up = (seat ?? 0.5) + 0.3; f = -0.78 * k; }
  else if (b === 'lie_chair') { up = (seat ?? 0.6) + 0.5; f = -0.68 * k; }
  else if (/^(dead|down)/.test(b)) { up = 0.28; f = (b === 'dead_front' ? 0.7 : -0.72) * k; }
  else {
    const e = EYES[b] || (b.startsWith('sit') ? EYES.sit : a.crouch ? EYES.crouch_idle : [1.68, 0.05]);
    up = e[0] * k + (b.startsWith('sit') && seat !== undefined ? seat - 0.45 : 0); f = e[1] * k;
  }
  const lying = b.startsWith('lie') || /^(dead|down)/.test(b);
  const off = { eyes: [0, 0, 0], mouth: [0, -0.07, 0.01], chest: [0, -0.4, -0.06], belly: [0, -0.62, -0.05], navel: [0, -0.6, 0.04], neck: [0, -0.17, -0.08], hips: [0, -0.72, -0.08], body: [0, -0.75, -0.05], handR: [0.22, -0.6, 0.1], handL: [-0.22, -0.6, 0.1], hands: [0, -0.6, 0.15], shoulderL: [-0.18, -0.25, -0.12], bladeL: [-0.12, -0.3, -0.2], shoulderR: [0.18, -0.25, -0.12], feet: [0, -1.6, 0] }[part] || [0, 0, 0];
  if (part.startsWith('hand') && a.ik?.[part]) { const t = a.ik[part]; return [...(t.pos || t)]; }
  const bent = part.startsWith('hand') && a.data?.bend?.reach?.[part[4]]; if (bent?.at) return [...bent.at];
  if (b === 'sit_offer' && part.startsWith('hand')) return local(a.pos, a.yaw, (part === 'hands' ? 0 : off[0] * 1.15) * k, 0.93 * k, 0.42 * k);
  if (b === 'lie_chair') return local(a.pos, a.yaw, off[0] * k, up + off[1] * 0.42 * k, f - off[1] * 0.8 * k);
  if (lying) return local(a.pos, a.yaw, off[0] * k, up + (part === 'eyes' ? 0 : -0.08), f - off[1] * k);
  return local(a.pos, a.yaw, off[0] * k, Math.max(0.1, up + off[1] * k), f + off[2] * k);
}

// Aperture that keeps the background about equally soft at any distance and lens.
// The cap holds back strong blur on long, wide shots; gentle blur may go further so that it still shows.
export function aperture(soft, d, fov) {
  if (!soft) return 0;
  const focal = 0.012 / Math.tan(fov * RAD / 2), k = A.dofScale * d / (focal * focal) * 1e-4;
  return clamp(soft * k, 0, Math.max(1.2, Math.min(soft, A.dofWide) * k));
}

// Aspect of the screen being drawn. Headless runs assume 16:9.
export const aspectOf = g => g.aspect || 16 / 9;
// 0 in landscape, 1 on a phone held upright.
export const tallness = asp => clamp((1.3 - asp) / 0.8, 0, 1);
// The camera fov that shows `width` metres across the screen at distance d, never narrower than `fov`.
export function fitFov(fov, width, d, asp) {
  if (!width || asp >= 1.5) return fov;
  const want = 2 * Math.atan(width / 2 / Math.max(0.05, d) / asp) / RAD;
  if (viewFov(fov, asp) >= want) return fov;
  const k = asp < 1.2 ? 1 + (1.2 - asp) * 0.75 : 1;
  return Math.max(fov, Math.min(want, A.tallMaxFov) / k);
}

// Solve a composition. S: subject point, O: second point (over-the-shoulder or two-shot partner).
// Returns {pos, look, fov, focus}. `asp` adapts the composition to narrow screens.
export function solve(s, S, O, u = 0, asp = 16 / 9) {
  if (s.alt && asp < 0.95) return solve(s.alt, S, O, u, asp);
  const e = s.ease ? s.ease(u) : u, tall = tallness(asp);
  let fov = lerp(s.fov, s.fov1, e), h = lerp(s.h, s.h1, e);
  const ang = lerp(s.ang, s.ang1, e) * RAD, el = lerp(s.el, s.el1, e) * RAD;
  let P = S, yaw = s.yaw, pos, d, span = s.span;
  let ang2 = ang;
  if (s.mode === 'two' && O) {
    P = mix3(S, O, s.mix);
    const sep = Math.hypot(O[0] - S[0], O[2] - S[2]);
    if (s.auto) yaw = yawTo(S, O) + s.side * Math.PI / 2;
    // Upright screens stack the pair in depth: swing round past the partner so the subject faces the lens.
    if (tall && s.auto && sep > 0.6) ang2 = lerp(ang, -s.side * Math.max(Math.abs(ang), 58 * RAD), tall);
    h = Math.max(h, (sep * Math.abs(Math.cos(ang2)) + 1.0) / (tall ? Math.max(asp * 1.5, 0.9) : 1.78) * s.fit);
    // Keep both heads inside a narrow frame.
    if (tall && span === undefined && !s.at) span = (sep * Math.abs(Math.cos(ang2)) * 1.15 + 0.75) * Math.min(1, s.fit);
  }
  d = h / 2 / Math.tan(fov * RAD / 2);
  if (s.mode === 'ots' && O) {
    // Behind the partner's shoulder, looking past it.
    const dir = norm([O[0] - S[0], 0, O[2] - S[2]]), r = [-dir[2], 0, dir[0]];
    const sep = Math.hypot(O[0] - S[0], O[2] - S[2]);
    const back = s.back * (1 - (s.push || 0) * e);
    // On upright screens step wider so the shoulder only edges the frame.
    pos = madd(madd(O, dir, back), r, s.side * (s.wide + tall * (0.12 + back * 0.35))); pos[1] = O[1] + s.lift * (1 - tall * 0.5);
    d = dist(pos, S);
    // `edge` steps sideways until the partner's head sits that far across the frame, whatever the lens.
    if (s.edge && !tall) {
      const hw = Math.tan(clamp(2 * Math.atan(h / 2 / d), 14 * RAD, 60 * RAD) / 2) * Math.min(1.78, asp), want = Math.atan(Math.abs(s.x) * hw) + Math.atan(s.edge * hw);
      let lo = 0, hi = Math.sqrt(back * (back + sep));   // beyond this the pair closes up again
      for (let i = 0; i < 16; i++) { const w = (lo + hi) / 2, sepA = Math.atan2(w, back) - Math.atan2(w, back + sep); if (sepA < want) lo = w; else hi = w; }
      pos = madd(madd(O, dir, back), r, s.side * lo); pos[1] = O[1] + s.lift; d = dist(pos, S);
    }
    fov = clamp(2 * Math.atan(h / 2 / d) / RAD, 14, 60);
  } else if (s.at) {
    pos = s.at1 ? mix3(s.at, s.at1, e) : [...s.at]; d = dist(pos, P);
    if (s.keepH) fov = clamp(2 * Math.atan(h / 2 / d) / RAD, 8, 90);
  } else {
    const y = yaw + ang2, ce = Math.cos(el);
    let dir = [Math.sin(y) * ce, Math.sin(el), Math.cos(y) * ce];
    if (s.maxD && d > s.maxD) { fov = clamp(2 * Math.atan(h / 2 / s.maxD) / RAD, fov, 75); d = s.maxD; }
    pos = madd(P, dir, d);
  }
  // Place the subject off centre.
  // Close-ups need room for the whole head on a narrow screen.
  if (tall) fov = fitFov(fov, span ?? Math.min(h, 1.2) * (s.part === 'eyes' ? 0.85 : 1), d, asp);
  const f = norm(sub(P, pos)); let r = cross(f, [0, 1, 0]); r = Math.hypot(...r) < 1e-4 ? [1, 0, 0] : norm(r);
  const up = cross(r, f);
  // A composition made for upright screens places its subject exactly; others are drawn in toward the centre.
  const hh = d * Math.tan((s.exact ? viewFov(fov, asp) : fov) * RAD / 2);
  const x = lerp(s.x, s.x1, e) * (s.exact ? 1 : 1 - 0.7 * tall), y = lerp(s.y, s.y1, e) * (s.exact ? 1 : 1 - 0.3 * tall);
  const hw = tall ? d * Math.tan(viewFov(fov, asp) * RAD / 2) * asp : hh * Math.min(1.78, asp);
  const look = madd(madd(P, r, -x * hw), up, -y * hh);
  if (s.slide) { const m = madd(madd([0, 0, 0], r, s.slide[0] * e), up, s.slide[1] * e); for (let i = 0; i < 3; i++) { pos[i] += m[i]; look[i] += m[i]; } }
  return { pos, look, fov, focus: dist(pos, S), roll: lerp(s.roll, s.roll1, e) };
}

const EASE = { smooth, inout: easeInOut, in: t => t * t, out: t => 1 - (1 - t) * (1 - t), linear: t => t };

// Frame an actor.
// o: { ang, el (degrees; +ang swings the camera toward the subject's left), x, y (subject placement -1..1),
//      fov, h, part, from (actor or point the subject addresses), yaw (world degrees), over (partner for an
//      over-the-shoulder; `edge` places the partner's head across the frame), with (partner for a two-shot), side, at (fixed camera position), dur, push, arc,
//      rise, to:{...}, roll, soft, track, light, hide:[actors], clip:false, ease,
//      tall:{...} overrides for upright screens, whose x and y apply as given }
export function frame(g, who, kind = 'mcu', o = {}) {
  const a = g.actor(who); if (!a) return Promise.resolve(false);
  const s = compose(g, a, kind, o, aspectOf(g)), part = s.part;
  if (o.tall) { s.alt = compose(g, a, kind, { ...o, ...o.tall, part, part2: s.part2, off: s.off, off2: s.off2 }, 0.5); s.alt.exact = true; }
  const dur = s.dur;
  let done = null; const pr = dur ? g.promise(r => { done = r; }) : Promise.resolve(true);
  const drive = (c, dt, rdt) => {
    s.t += g.skipping ? 1e6 : rdt;
    if (s.track) {
      let S2 = bodyPoint(a, part); if (s.off) S2 = local(S2, a.yaw, ...s.off);
      s.S = s.track === true || !rdt ? S2 : damp3(s.S, S2, s.track, rdt);
      if (s.other) { const O2 = bodyPoint(s.other, s.part2); s.O = s.track === true || !rdt ? O2 : damp3(s.O, O2, s.track, rdt); }
    }
    s.u = s.dur ? clamp(s.t / s.dur, 0, 1) : s.u || 0;
    const r = solve(s, s.S, s.O, s.u, aspectOf(g));
    c.pos = r.pos; c.look = r.look; c.fov = r.fov; c.roll = r.roll; c.aperture = aperture(s.soft, r.focus, r.fov);
    if (done && s.u >= 1) { const f = done; done = null; f(true); }
  };
  drive.cine = s;
  g.cam.focusOverride = undefined;
  g.cam.drive(drive, { blend: o.blend });
  return pr;
}
function compose(g, a, kind, o, asp) {
  const [H, F, Y, soft] = KINDS[kind] || KINDS.mcu;
  const over = o.over && g.actor(o.over), pair = o.with && g.actor(o.with);
  const other = over || pair || (o.from && !Array.isArray(o.from) ? g.actor(o.from) : null);
  const part = o.part || 'eyes';
  const S = bodyPoint(a, part), O = other ? bodyPoint(other, o.part2 || 'eyes') : null;
  const side = o.side ?? 1;
  let yaw = a.yaw;
  if (o.yaw !== undefined) yaw = o.yaw * RAD;
  else if (Array.isArray(o.from)) yaw = yawTo(a.pos, o.from);
  else if (other && o.face !== 'body') yaw = yawTo(a.pos, other.pos);
  const h = (o.h ?? H) * (o.zoom ? 1 / o.zoom : 1), fov = o.fov ?? F, to = o.to || {};
  const dur = o.dur ?? 0;
  const push = o.push ?? (dur && !o.to && !o.arc ? A.shotPush : 0);
  const x = o.x ?? (over ? -side * 0.3 : 0), y = o.y ?? (part === 'eyes' ? Y : 0);
  const s = {
    a, part, other: over || pair || null, part2: o.part2 || 'eyes', mode: over ? 'ots' : pair ? 'two' : 'one',
    yaw, auto: !!pair && o.yaw === undefined, side, mix: o.mix ?? 0.5, fit: o.fit ?? 1,
    h, h1: to.h ?? h * (1 - push), push, fov, fov1: to.fov ?? fov,
    ang: o.ang ?? (over || pair || o.at ? 0 : 12 * side), el: o.el ?? 0, x, y, roll: o.roll ?? 0,
    back: o.back ?? 0.75, wide: o.wide ?? 0.3, edge: o.edge, lift: o.lift ?? 0.02,
    at: o.at, at1: to.at, keepH: o.keepH ?? (o.at && o.fov === undefined), slide: o.slide,
    clean: o.clean === false || over || pair || o.at || h > 1.1 ? null : other,
    dur, t: 0, ease: EASE[o.ease || 'linear'] || o.ease, track: o.track ?? 0, light: o.light, hide: (o.hide || []).map(v => g.actor(v)).filter(Boolean),
    soft: o.soft ?? soft, S, O, off: o.off, off2: o.off2, span: o.span, fixMax: o.fixMax,
  };
  s.ang1 = to.ang ?? s.ang + (o.arc || 0); s.el1 = to.el ?? s.el + (o.rise || 0); s.x1 = to.x ?? x; s.y1 = to.y ?? y; s.roll1 = to.roll ?? s.roll;
  if (s.off) s.S = local(S, a.yaw, ...s.off);
  if (s.off2 && O) s.O = local(O, s.other.yaw, ...s.off2);
  // Keep the lens out of walls by moving in and widening.
  if (o.clip !== false && !s.at && s.mode !== 'ots') {
    let maxD = 0;
    for (const u of [0, 1]) {
      const c = solve(s, s.S, s.O, u, asp), P = s.mode === 'two' ? mix3(s.S, s.O, s.mix) : s.S, v = sub(c.pos, P), l = Math.hypot(...v);
      const hit = g.world.raycast(P, norm(v), l + 0.1, 'cam');
      if (hit) maxD = Math.min(maxD || 1e9, Math.max(0.35, hit.t - 0.15));
    }
    if (maxD) s.maxD = maxD;
  }
  return s;
}
// The framing currently live, if any.
export const live = g => (g.cam.mode === 'custom' && g.cam.custom?.cine) || null;

// A framed shot the player drives: returns set(u 0..1), which moves it from its start toward `to`.
export function scrubShot(g, who, kind, o = {}) {
  frame(g, who, kind, { ...o, dur: 1, push: 0 });
  const s = live(g); if (!s) return () => {};
  s.dur = 0;
  return (u, over) => { if (over) Object.assign(s, over); s.u = clamp(u, 0, 1); if (live(g) === s) g.cam.update(0, 0); };
}
// Shorthand for coverage maps: cov('cu', {ang: 20}) -> (actor, other, i, dur, g) => void
export const cov = (kind, o = {}) => (a, other, i, dur, g) => { if (a) frame(g || a.g, a, kind, { from: other || undefined, dur: dur + 1, ...(typeof o === 'function' ? o(a, other, i) : o) }); };
export const ots = (kind = 'mcu', o = {}) => (a, other, i, dur, g) => { if (a) frame(g || a.g, a, kind, { over: other || undefined, dur: dur + 1, ...o }); };
export const two = (kind = 'ms', o = {}) => (a, other, i, dur, g) => { if (a) frame(g || a.g, a, kind, { with: other || undefined, dur: dur + 1, ...o }); };

// The bullet-time orbit around a frozen pair. `a` hangs in the air facing `b`. The camera swings from one
// flank round behind `b` to the other flank, and the lens opens wherever a wall keeps it close, so the whole
// pose stays in frame. o: { from, to (degrees off a's facing), lo, hi (heights to hold), wide (metres across
// a's pose), radius, box, eye: [start, end], weight (0 on a .. 1 on b), dur }
export function sweepCam(g, a, b, o, u, asp = aspectOf(g)) {
  const e = u * 0.6 + easeInOut(u) * 0.4, ang = lerp(o.from, o.to, e) * RAD, yaw = yawTo(a, b) + ang;
  const sep = Math.hypot(b[0] - a[0], b[2] - a[2]), tall = tallness(asp), side = Math.abs(Math.sin(ang));
  // Narrow screens and views along the line between them favour the one in the air.
  const w = (o.weight ?? 0.4) * (1 - 0.7 * tall) * (0.3 + 0.7 * side);
  const y = (o.lo + o.hi) / 2, c = [lerp(a[0], b[0], w), y, lerp(a[2], b[2], w)], dir = [Math.sin(yaw), 0, Math.cos(yaw)];
  let r = o.radius;
  if (o.box) { // [x0, z0, x1, z1]: stay inside the room even where a doorway opens
    const [x0, z0, x1, z1] = o.box;
    if (Math.abs(dir[0]) > 1e-4) r = Math.min(r, ((dir[0] > 0 ? x1 : x0) - c[0]) / dir[0]);
    if (Math.abs(dir[2]) > 1e-4) r = Math.min(r, ((dir[2] > 0 ? z1 : z0) - c[2]) / dir[2]);
  } else { const hit = g.world.raycast(c, dir, o.radius + 0.3, 'cam'); if (hit) r = Math.min(r, hit.t - 0.3); }
  r = Math.max(1.2, r);
  const near = r - sep * (1 - w) * (1 - side) * 0.5;
  const across = (sep * side * (1 - 0.8 * tall) + o.wide * (1 - 0.1 * tall)) / 2 / (near * asp), up = (o.hi - o.lo) / 2 / near;
  const want = 2 * Math.atan(Math.max(across, up)) / RAD, k = viewFov(10, asp) / 10;
  const eye = lerp(o.eye[0], o.eye[1], e);
  return { pos: [c[0] + dir[0] * r, eye, c[2] + dir[2] * r], look: c, fov: clamp(Math.min(want, A.tallMaxFov) / k, 25, 80) };
}
export function sweep(g, a, b, o) {
  let t = 0;
  const put = (c, u) => { const r = sweepCam(g, a, b, o, u); c.pos = r.pos; c.look = r.look; c.fov = r.fov; c.roll = 0; };
  g.cam.focusOverride = undefined;
  g.cam.drive(c => put(c, clamp(t / o.dur, 0, 1)));
  g.cam.aperture = aperture(o.soft ?? 0.12, o.radius, g.cam.fov);
  return g.task((dt, rdt) => { t += g.skipping ? 1e6 : rdt; return t >= o.dur; }, { real: true });
}
