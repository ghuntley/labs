// Recomposes scripted shots for narrow (portrait) screens, using `g.aspect`. Only the camera moves;
// widescreen framing and every outcome are untouched.
//
// A shot may carry `tall` options (see `hold` in lib.js):
//   keep: [actor | [x,y,z] | {at, r}]   what must stay in frame; false leaves the shot alone
//   swing: radians the camera may swing round a pair to stack them in depth
//   pull: metres the camera may back away      widen: how far the lens may open
//   pos, look, fov: a hand-made portrait camera (points or functions; fov as for any shot)
import { viewFov } from '../../core/layout.js';
import { clamp, lerp, sub, add, mul, madd, dot, cross, norm, len, dist, mix3, wrap, yawTo } from '../../core/util.js';
import { TUNE } from './tuning.js';

const RAD = Math.PI / 360, WIDE = 16 / 9;
const tanOf = (fov, aspect) => Math.tan(viewFov(fov, aspect) * RAD);
// 0 on widescreen, 1 on a phone held upright.
export const narrowness = aspect => clamp((TUNE.tallFrom - aspect) / (TUNE.tallFrom - TUNE.tallFull), 0, 1);

function basis(pos, look) {
  const f = norm(sub(look, pos)); let r = cross(f, [0, 1, 0]); r = len(r) < 1e-4 ? [1, 0, 0] : norm(r);
  return { f, r, u: cross(r, f) };
}
// Camera-space coordinates of a point: [right, up, depth].
const local3 = (B, pos, p) => { const d = sub(p, pos); return [dot(d, B.r), dot(d, B.u), dot(d, B.f)]; };
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]; };

const optionsOf = cam => (cam.mode === 'custom' ? cam.custom?.tall : cam.mode === 'shot' || cam.mode === 'orbit' ? cam.s?.tall : undefined);

// What a shot is about, when nobody said: the few people it was composed around.
function guess(g, cam, eyeOf) {
  const B = basis(cam.pos, cam.look), t = Math.tan(cam.fov * RAD), focus = dist(cam.pos, cam.look), out = [];
  if (Math.abs(B.f[1]) > 0.8) return out;
  for (const a of g.actors.values()) {
    if (!a.visible || a.data?.lod || a.data?.extra) continue;
    const [x, y, z] = local3(B, cam.pos, eyeOf(a));
    if (z < 0.5 || z > Math.max(8, focus * 1.6) || Math.abs(x / z) > t * WIDE * 0.85 || Math.abs(y / z) > t) continue;
    out.push({ a, off: Math.abs(x / z) / (t * WIDE) });
  }
  if (out.length <= 3) return out.map(o => o.a);
  // A crowd: hold the speaker and whoever stands nearest the middle.
  const sp = g.line?.actorRef;
  out.sort((p, q) => (q.a === sp) - (p.a === sp) || p.off - q.off);
  return out.slice(0, 2).map(o => o.a);
}

function pointOf(k, eyeOf) {
  if (!k) return null;
  if (Array.isArray(k)) return { p: k, r: 0.3 };
  if (k.height && k.eye) return k.removed || !k.visible ? null : { p: eyeOf(k), r: TUNE.tallBodyM, a: k };
  if (k.pos) return { p: k.pos, r: Math.min(3, (k.size?.[0] || 1) / 2) };
  return { p: typeof k.at === 'function' ? k.at() : k.at, r: k.r ?? 0.3 };
}

// With touch controls up, gauges fill the band under the middle, so subjects ride higher.
const lift = g => (g.input.device === 'touch' && !g.cine ? TUNE.tallLift : 0);

// Horizontal extent of the subjects seen from `pos`, in tangent units: [lo, hi, mean depth].
function extent(B, pos, pts) {
  let lo = 1e9, hi = -1e9, zs = 0;
  for (const { p, r } of pts) { const [x, , z0] = local3(B, pos, p), z = Math.max(0.3, z0); lo = Math.min(lo, (x - r) / z); hi = Math.max(hi, (x + r) / z); zs += z; }
  return [lo, hi, zs / pts.length];
}

/**
 * Decide once per shot how to recompose it. `env` supplies {eyeOf, room(from, to), blocked(pos, look, skip)}.
 * Returns a plan for `reframe`, or null to leave the shot as it is.
 */
function compose(g, aspect, env) {
  const cam = g.cam, k = narrowness(aspect); if (k <= 0 || !TUNE.on.reframe) return null;
  const o = optionsOf(cam);
  if (o === false || o?.keep === false || cam.mode === 'follow') return null;
  if (!o && (cam.mode === 'custom' || cam.s?.subject)) return cam.s?.subject && cam.mode === 'shot' ? { k, single: cam.s.subject, aspect } : null;
  if (o?.pos) return { k, fixed: o, aspect };
  const keep = o?.keep || guess(g, cam, env.eyeOf), pts = keep.map(q => pointOf(q, env.eyeOf)).filter(Boolean);
  if (!pts.length) return null;
  const plan = { k, keep, o: o || {}, aspect, swing: 0, env };
  const T = tanOf(cam.fov, aspect) * aspect, B = basis(cam.pos, cam.look), [lo, hi, z] = extent(B, cam.pos, pts);
  const need = (hi - lo) / 2 / (T * TUNE.tallFill);
  // Two people side by side: swing round toward the line between them so they stack in depth.
  const maxSwing = (o?.swing ?? (pts.length === 2 && pts.every(q => q.a) ? TUNE.tallSwingRad : 0)) * k;
  if (maxSwing > 0 && pts.length >= 2 && need > 1) {
    const sorted = [...pts].sort((a, b) => local3(B, cam.pos, a.p)[0] - local3(B, cam.pos, b.p)[0]);
    const A = sorted[0].p, Z = sorted[sorted.length - 1].p, mid = mix3(A, Z, 0.5), axis = yawTo(A, Z), view = yawTo(cam.pos, mid);
    // Turn toward whichever end of the axis is nearer the current view, keeping to this side of the line.
    const d1 = wrap(axis - view), d2 = wrap(axis + Math.PI - view);
    const d = Math.abs(d1) < Math.abs(d2) ? d1 : d2;
    const skip = pts.map(q => q.a).filter(Boolean), base = env.blocked(cam.pos, mid, skip);
    let best = need;
    for (let i = 1; i <= 6; i++) {
      const a = Math.sign(d) * Math.min(Math.abs(d) * 0.8, maxSwing) * i / 6;
      const pos = add(mid, rotY(sub(cam.pos, mid), a)), look = add(mid, rotY(sub(cam.look, mid), a));
      if (env.room(mid, pos, 0.6) < dist(mid, pos) - 0.01 || env.blocked(pos, mid, skip) > base + 0.3) break;
      const [l2, h2] = extent(basis(pos, look), pos, pts), n2 = (h2 - l2) / 2 / (T * TUNE.tallFill);
      if (n2 < best) { best = n2; plan.swing = a; plan.pivot = mid; }
      if (n2 < 1.05) break;
    }
  }
  // How far back the camera may go from here.
  const pos = plan.swing ? add(plan.pivot, rotY(sub(cam.pos, plan.pivot), plan.swing)) : cam.pos;
  const look = plan.swing ? add(plan.pivot, rotY(sub(cam.look, plan.pivot), plan.swing)) : cam.look;
  const maxPull = o?.pull ?? Math.min(TUNE.tallPullM, z * 0.7), back = madd(pos, norm(sub(pos, look)), maxPull);
  plan.pull = maxPull > 0 ? Math.max(0, Math.min(maxPull, env.room(pos, back) - 0.25)) : 0;
  return plan;
}

/**
 * The camera to draw for this frame: {pos, look, fov} with fov the vertical angle actually drawn.
 * `state` carries smoothing between frames.
 */
function reframe(g, plan, state, dt) {
  const cam = g.cam, { k, aspect } = plan, vf = viewFov(cam.fov, aspect);
  let pos = cam.pos, look = cam.look, fov = vf;
  if (plan.fixed) {
    const o = plan.fixed, F = typeof o.pos === 'function' ? o.pos() : o.pos, L = typeof o.look === 'function' ? o.look() : o.look || look;
    const P = mix3(pos, F, k), Q = mix3(look, L, k), V = lerp(vf, o.fov ? viewFov(o.fov, aspect) : vf, k), up = Math.tan(V * RAD) * dist(P, Q) * lift(g) * k;
    return { pos: P, look: up ? madd(Q, basis(P, Q).u, -up) : Q, fov: V };
  }
  if (plan.single) {
    // Close coverage: tighten the lens a little and set the eyes above the middle of the taller frame.
    const e = plan.single.eye, d = dist(pos, look), t = Math.tan(vf * RAD) * lerp(1, TUNE.tallClose, k);
    const drop = clamp(t * d * (TUNE.tallDrop + lift(g)) - (e[1] - look[1]), 0, 0.8) * k;
    return { pos, look: [look[0], look[1] - drop, look[2]], fov: Math.atan(t) / RAD };
  }
  const pts = plan.keep.map(q => pointOf(q, plan.env.eyeOf)).filter(Boolean);
  if (!pts.length) return { pos, look, fov };
  if (plan.swing) { pos = add(plan.pivot, rotY(sub(pos, plan.pivot), plan.swing)); look = add(plan.pivot, rotY(sub(look, plan.pivot), plan.swing)); }
  const o = plan.o, t0 = Math.tan(vf * RAD), T = t0 * aspect * TUNE.tallFill;
  const B = basis(pos, look), [lo, hi, z] = extent(B, pos, pts);
  // Leave a composition that already fits; otherwise bring the subjects toward the middle.
  const span = (hi - lo) / 2, mid = (hi + lo) / 2, over = Math.max(0, hi - T, -T - lo);
  const panT = span >= T || plan.swing ? mid : clamp(mid, -over * 1.6, over * 1.6);
  const scale = Math.max(1, span / T);
  // Back away first, which keeps perspective natural, then open the lens for the rest.
  const widen = Math.max(1, Math.min(o.widen ?? TUNE.tallWiden, Math.tan(TUNE.tallMaxFov * RAD) / t0));
  const pull = clamp(z * (Math.sqrt(scale) - 1) * 1.5, 0, plan.pull), lens = clamp(scale / (1 + pull / z), 1, widen);
  // Smooth the correction so walking subjects do not shake the frame.
  const want = [Math.atan(panT) * k, lerp(1, lens, k), pull * k, Math.atan(t0 * lens * lift(g)) * k];
  if (!state.v || !dt) state.v = want; else { const e = 1 - Math.exp(-TUNE.tallFollowK * dt); state.v = state.v.map((v, i) => v + (want[i] - v) * e); }
  const [pan, zm, back, up] = state.v, d = dist(pos, look);
  let f = B.f;
  if (pan) { const side = norm(cross(f, B.u)); f = norm(add(mul(f, Math.cos(pan)), mul(side, Math.sin(pan)))); }
  pos = madd(pos, f, -back);
  if (up) f = norm(add(mul(f, Math.cos(up)), mul(B.u, -Math.sin(up))));
  look = madd(pos, f, d + back);
  fov = Math.atan(t0 * zm) / RAD;
  return { pos, look, fov };
}

// The simulation fov that the renderer will draw as `vf`.
const simFov = (vf, aspect) => (aspect < 1.2 ? vf / (1 + (1.2 - aspect) * 0.75) : vf);

// Recompose this game's scripted shots for `g.aspect` from now on. Installed once per game.
export function watch(g, env, mine) {
  const cam = g.cam; if (cam.reframer) return;
  const raw = cam.update.bind(cam), R = cam.reframer = { raw: null, out: null, key: null, plan: null, st: {}, aspect: 0 };
  cam.update = (dt, rdt = dt) => {
    // Hand the camera back its own values before it moves on.
    if (R.out && cam.pos === R.out.pos) { cam.pos = R.raw.pos; cam.look = R.raw.look; cam.fov = R.raw.fov; }
    R.out = null;
    raw(dt, rdt);
    const aspect = g.aspect || WIDE;
    if (narrowness(aspect) <= 0 || cam.mode === 'follow' || !mine(g)) { R.key = null; return; }
    const key = cam.mode === 'custom' ? cam.custom : cam.s;
    if (!key) return;
    const tag = key.tall || key.subject;
    if (key !== R.key || tag !== R.tag || Math.abs(aspect - R.aspect) > 0.02) {
      // Wait for the first real step so annotations made right after the cut are seen.
      if (!rdt) return;
      R.key = key; R.tag = tag; R.aspect = aspect; R.st = {}; R.plan = compose(g, aspect, env);
    }
    if (!R.plan) return;
    const r = reframe(g, R.plan, R.st, rdt);
    R.raw = { pos: cam.pos, look: cam.look, fov: cam.fov };
    R.out = { pos: [...r.pos], look: [...r.look], fov: simFov(r.fov, aspect) };
    cam.pos = R.out.pos; cam.look = R.out.look; cam.fov = R.out.fov;
    if (cam.focusOverride === undefined) cam.focus = dist(cam.pos, cam.look);
  };
}
