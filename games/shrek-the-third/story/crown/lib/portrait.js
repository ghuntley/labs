// Reframes scripted shots for tall (phone portrait) screens.
// Shots are composed for 16:9. On a narrow screen each one is re-aimed and opened up so that
// the speaker, the hero and any targets the player must see stay inside the frame.
// Per-shot options: `fit` (metres of width to keep in view), `keep` (list of actors or points that must show),
// `reframe: false` (leave the shot alone).
import { clamp, add, sub, mul, madd, dot, cross, len, norm, mix3, dist } from '../../../core/math.js';
import { viewFov } from '../../../core/layout.js';
import { TUNE } from './tune.js';

const WIDE = 16 / 9;
const tanH = fov => Math.tan(fov * Math.PI / 360);
const fovOf = t => Math.atan(t) * 360 / Math.PI;
export const isTall = g => g.aspect < 1;
// Half extents of the view at unit distance.
const half = (fov, asp) => { const v = tanH(viewFov(fov, asp)); return { v, h: v * asp }; };
// The `fov` to hand the engine so that the rendered half height is `v`.
function fovFor(v, asp) { const k = asp < 1.2 ? 1 + (1.2 - asp) * 0.7 : 1; return Math.min(100, fovOf(v)) / k; }

function basis(pos, look) {
  const d = sub(look, pos), D = len(d) || 1, f = mul(d, 1 / D);
  let r = cross(f, [0, 1, 0]); r = len(r) < 1e-4 ? [1, 0, 0] : norm(r);
  return { pos, look, D, f, r, u: cross(r, f) };
}
const view = (B, p) => { const d = sub(p, B.pos); return [dot(d, B.r), dot(d, B.u), dot(d, B.f)]; };
const girth = a => clamp(a.body === 'quad' ? a.height * 0.3 : a.body === 'dragon' ? 1.5 : Math.max(a.radius, a.height * 0.16), 0.08, 1.6);

function pointOf(g, t) { const w = g.where(t); return w.actor ? w.actor.eye : w.prop ? w.prop.center : [...w.pos]; }

// Work out how to adjust one camera pose. Returns {shift, lift, k}.
function solve(g, B, fov, o) {
  const asp = g.aspect, wide = half(fov, WIDE), tall = half(fov, asp), D = B.D, M = TUNE.tallMargin;
  const room = tall.h * D * M;                       // half width available at the focal plane
  const place = (p, r, a) => { const [x, y, z] = view(B, p); if (z < 0.2) return null; const s = D / z; return { a, p, x: x * s, y: y * s, r: r * s, z, nx: x / z / wide.h, ny: y / z / wide.v }; };
  const must = [];
  for (const t of o.keep || []) { const w = g.where(t), m = place(pointOf(g, t), w.actor ? girth(w.actor) : o.pad ?? 0.5, w.actor); if (m) must.push(m); }
  let lo, hi, k = 1, shift = 0, lift = 0;
  if (o.fit) k = Math.max(1, o.fit / 2 / room);
  if (must.length) {
    lo = Math.min(...must.map(m => m.x - m.r)); hi = Math.max(...must.map(m => m.x + m.r));
    const need = (hi - lo) / 2 / room;
    if (need > TUNE.tallSwingAt && o.swing !== false && must.length > 1) {
      const sw = swing(g, B, fov, o, need); if (sw) return sw;
    }
    if (lo < -room || hi > room) shift = (lo + hi) / 2;
    k = clamp(Math.max(k, need), 1, TUNE.tallMaxFit);
    const y0 = Math.min(...must.map(m => m.y - m.r)), y1 = Math.max(...must.map(m => m.y + m.r)), vr = tall.v * D * k * 0.55;
    if (y1 > vr || y0 < -vr) lift = (y0 + y1) / 2;
    return { shift, lift, k };
  }
  if (o.fit || o.single) return { shift, lift, k };

  const cast = [];
  for (const a of g.actors.values()) {
    if (!a.visible || a.removed) continue;
    const m = place(a.eye, girth(a), a); if (!m) continue;
    if (Math.abs(m.nx) > 0.95 || Math.abs(m.ny) > 1.05) continue;
    const star = a === o.star;
    if (!star && (m.z < D * 0.5 || m.z > D * 1.7 + 1)) continue;
    if (!star && a.height / (2 * m.z * wide.v) < 0.14) continue;
    cast.push(m);
  }
  if (!cast.length) return { shift, lift, k: fov >= 48 ? TUNE.tallScenery : 1 };
  const near = cast.reduce((b, m) => (Math.hypot(m.nx, m.ny * 0.5) < Math.hypot(b.nx, b.ny * 0.5) ? m : b));
  let star = cast.find(m => m.a === o.star);
  // A shot aimed well away from everyone is an insert on some object.
  if (!star && Math.abs(near.nx) > 0.45) return { shift, lift, k: fov >= 48 ? TUNE.tallScenery : 1 };
  // The hero only leads when the shot is about them; otherwise leave a deliberate insert alone.
  if (star && o.soft && star !== near && Math.abs(near.nx) < 0.2 && Math.abs(star.nx) > 0.6) star = null;
  star ||= near;
  lo = star.x - star.r; hi = star.x + star.r;
  const cap = room * (o.play ? TUNE.tallMaxPlay : TUNE.tallMaxGroup);
  const rest = cast.filter(m => m !== star).sort((a, b) => Math.abs(a.x - star.x) - Math.abs(b.x - star.x));
  // In play the thing at the centre of the frame usually matters too.
  if (o.play && Math.abs(star.x) / 2 + star.r / 2 <= cap) rest.unshift({ x: 0, r: star.r });
  for (const m of rest) { const l2 = Math.min(lo, m.x - m.r), h2 = Math.max(hi, m.x + m.r); if ((h2 - l2) / 2 <= cap) { lo = l2; hi = h2; } }
  if (lo < -room || hi > room) { shift = (lo + hi) / 2; k = clamp((hi - lo) / 2 / room, 1, cap / room); }
  return { shift, lift, k };
}

// Turn the camera around the middle of the group until it fits more comfortably.
function swing(g, B, fov, o, need) {
  const pts = o.keep.map(t => pointOf(g, t)), c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
  const off = sub(B.pos, B.look);
  let best = null;
  for (const an of [0.5, -0.5, 0.9, -0.9, 1.2, -1.2]) {
    const cs = Math.cos(an), sn = Math.sin(an), pos = [c[0] + off[0] * cs + off[2] * sn, c[1] + off[1] + Math.abs(an) * 0.4, c[2] - off[0] * sn + off[2] * cs];
    if (!g.world.clear(c, pos, 'cam')) continue;
    const B2 = basis(pos, c), s = solve(g, B2, fov, { ...o, swing: false });
    const score = s.k + Math.abs(an) * 0.25;
    if (s.k < need * 0.8 && (!best || score < best.score)) best = { ...s, B: B2, score };
  }
  return best;
}

// Apply a solution to a pose: part dolly back (as far as walls allow), the rest through the lens.
function apply(g, B, fov, s, play) {
  const asp = g.aspect, tall = half(fov, asp);
  let look = madd(madd(B.look, B.r, s.shift), B.u, s.lift);
  const k = s.k, wantDolly = s.still ? 1 : Math.min(k, play ? TUNE.tallDollyPlay : TUNE.tallDolly);
  let dolly = 1, pos = B.pos;
  if (wantDolly > 1.01) {
    const back = mul(B.f, -1), extra = B.D * (wantDolly - 1), hit = g.world.raycast(B.pos, back, extra + 0.3, 'cam');
    dolly = 1 + Math.max(0, hit ? hit.t - 0.3 : extra) / B.D; pos = madd(B.pos, back, B.D * (dolly - 1));
  }
  const v = tall.v * k / dolly;
  // Thumbs and gauges own the bottom of a phone screen during play.
  if (play) look = madd(look, B.u, -TUNE.tallPlayLift * v * B.D * dolly);
  return { pos, look, fov: k / dolly > 1.005 ? fovFor(v, asp) : fov };
}

export function adapt(g) {
  if (g._adapt) return;
  const C = g.cam, raw = C.shot.bind(C), rawFrame = C.frame.bind(C), rawSay = g.say.bind(g), rawGame = g.game.bind(g), rawDrive = C.drive.bind(C);
  const A = g._adapt = { raw, pending: null };

  const pose = (o, from, to) => {
    const B = basis(from.pos, from.look), play = !g.cine && !!o.play;
    const s = solve(g, B, from.fov, { star: o.star || (play ? g.player : null), soft: play && !o.star, keep: o.keep, fit: o.fit, single: o.single, pad: o.pad, swing: o.swing, play });
    s.still = o.dolly === false;
    const B0 = s.B || B, f = apply(g, B0, from.fov, s, play);
    let t = f;
    if (to !== from) {
      const B1 = s.B ? B0 : basis(to.pos, to.look);
      t = apply(g, B1, to.fov, s, play);
      if (s.B && !s.shift) t = { ...f, pos: mix3(f.pos, f.look, 0.05) };
    }
    return { f: { ...from, ...f }, t: { ...to, ...t } };
  };
  const refit = (o, blend) => {
    const S = C.s, R = S?.orig; if (!R) return;
    Object.assign(R.o, o);
    const { f, t } = pose(R.o, R.from, R.to);
    if (blend) C.transition(blend);
    S.from = f; S.to = R.from === R.to ? f : t; C.update(0, 0);
  };
  A.refit = refit;

  C.shot = o => {
    if (!isTall(g) || o.reframe === false || o.path || o.attach) return raw(o);
    const pr = raw(o), S = C.s, from = S.from, to = S.to;
    const opt = { dolly: o.dolly, keep: o.keep, fit: o.fit, single: o.single, play: o.play, pad: o.pad, swing: o.swing, star: o.star || (S.track?.uid ? S.track : null) };
    if (S.track) { opt.single = true; opt.keep = null; }
    if (A.pending && !g.cine) Object.assign(opt, A.pending);
    S.orig = { from, to, o: opt, at: g.realTime };
    refit({});
    return pr;
  };
  C.frame = (subject, kind, o = {}) => {
    if (!isTall(g)) return rawFrame(subject, kind, o);
    const a = g.actor(subject), b = o.from ? g.actor(o.from) : null;
    if (kind === 'two' && a && b) return twoShot(g, a, b, o);
    const pr = rawFrame(subject, kind === 'ots' ? 'medium' : kind, o);
    const S = C.s; if (S?.orig) { S.orig.o = { single: true, framed: true }; refit({}); }
    return pr;
  };
  C.drive = (fn, o = {}) => {
    if (!isTall(g) || o.reframe === false) return rawDrive(fn, o);
    const k = o.widen ?? TUNE.tallDrive;
    return rawDrive((c, dt, rdt) => {
      if (c._raw) { c.pos = c._raw.pos; c.look = c._raw.look; c.fov = c._raw.fov; }
      fn(c, dt, rdt); c._raw = { pos: c.pos, look: c.look, fov: c.fov };
      const B = basis(c.pos, c.look), r = apply(g, B, c.fov, { shift: 0, lift: 0, k }, !g.cine);
      c.pos = r.pos; c.look = r.look; c.fov = r.fov;
    }, o);
  };
  const rawEnd = C.endShot.bind(C);
  C.endShot = () => { C._raw = null; return rawEnd(); };

  g.say = (id, o = {}) => {
    const S = C.s, R = S?.orig;
    if (R && g.cine && !g.skipping && C.mode === 'shot' && !R.o.single && !R.o.keep && !R.o.fit) {
      const l = g.lineDef(id), a = l.vo || o.vo ? null : g.speaker(l, o);
      if (a && a.visible && a !== R.o.star) {
        const fresh = g.realTime - R.at < 0.3;
        if (fresh) refit({ star: a });
        else { const B = basis(C.pos, C.look), [x, , z] = view(B, a.eye); if (z > 0 && Math.abs(x / z / half(C.fov, g.aspect).h) > 0.7) refit({ star: a }, 0.5); }
      }
    }
    return rawSay(id, o);
  };
  g.game = (kind, o = {}) => {
    if (isTall(g)) {
      if (kind === 'aim' && o.targets) keepInView(g, o.targets.map(t => (t && t.at !== undefined && !t.g ? t.at : t)), { pad: 1.2 });
      else if (kind === 'tug' && o.rival && g.player) keepInView(g, [g.player, o.rival]);
      else if (['mash', 'balance', 'rhythm', 'sequence', 'tug'].includes(kind)) keepInView(g, null);
    }
    const r = rawGame(kind, o); A.pending = null; return r;
  };
}

// Make sure the current fixed shot shows these things on a tall screen (null: just favour the hero).
export function keepInView(g, list, o = {}) {
  const A = g._adapt; if (!A || !isTall(g)) return;
  const opt = list ? { keep: list, play: true, ...o } : { play: true };
  const C = g.cam;
  if (C.mode === 'shot' && C.s?.orig) { const R = C.s.orig; if (!R.o.keep && !R.o.fit && !R.o.framed && (list || !R.o.play)) A.refit(opt, C.blend || g.realTime - R.at < 0.1 ? 0 : 0.4); }
  else if (list) A.pending = opt;
}

// Two people on a tall screen: look along the line between them so both fit.
export function twoShot(g, a, b, o = {}) {
  const A = a.eye, Bp = b.eye, mid = mix3(A, Bp, 0.5), sep = dist(A, Bp), kk = Math.max(a.frame, b.frame);
  const yaw = Math.atan2(Bp[0] - A[0], Bp[2] - A[2]), d = Math.min(o.max || 99, Math.max(3.2 * kk, sep * 1.7) * (o.zoom ?? 1));
  // Stay on the side the widescreen shot chose, and open the angle for broad bodies.
  const sd = o.yaw !== undefined ? (Math.sin(o.yaw - yaw) >= 0 ? 1 : -1) : o.side ?? 1, an0 = kk > 1.1 ? 0.95 : 0.7;
  const at = an => [mid[0] + Math.sin(an) * d, mid[1] + 0.2 * kk, mid[2] + Math.cos(an) * d];
  let pos = at(yaw + sd * an0);
  for (const an of [an0, an0 + 0.3, an0 - 0.25, -an0, -an0 - 0.3, -an0 + 0.25]) { const q = at(yaw + sd * an); if (g.world.clear(mid, q, 'cam')) { pos = q; break; } }
  const look = [mid[0], mid[1] - (o.down ?? 0.25 * kk), mid[2]];
  return g.cam.shot({ pos, look, fov: o.fov || 42, dur: o.dur || 5, blend: o.blend, linear: true, to: { pos: mix3(pos, look, o.push ?? 0.06) }, keep: [a, b], swing: false, dolly: !o.max, aperture: 0.4 });
}
