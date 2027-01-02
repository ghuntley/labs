// Camera work for the afternoon and homecoming acts: composed coverage that finds a clear angle,
// cameras inside cars, and a director that frames play as carefully as conversation. Pure simulation.
import { K } from './tuning.js';
import { SETS } from './sets.js';
import { setMood } from './mood.js';
import { PEOPLE, PACK } from '../../core/catalog.js';
import { clamp, mix, mixV, flat, dist, length, headingTo, offset, wrapAngle, follow, sub, unit, along, dot } from '../../core/math.js';

const PI = Math.PI, RAD = PI / 180;
const body = (g, a) => (a == null ? null : g.find(a, true));

// ---------------------------------------------------------------- where heads really are
// [up, forward] corrections to Actor.eye, measured on the cast.
const LEAN = {
  sit_slump: [-0.15, 0.17], sit_table: [-0.02, 0.07], sit_piano: [-0.02, 0.1], sit_drive: [0, -0.12], sit_ride: [-0.04, 0.06],
  kneel: [0.06, 0.13], cower: [-0.02, 0.3], crouch: [0.02, 0.17], sneak: [-0.13, 0.12], push: [-0.27, 0.49], drag: [-0.1, -0.15],
  rummage: [-0.11, 0.29], search: [-0.09, 0.25], idle_tired: [-0.03, 0.15], brawl_idle: [-0.07, 0.12], cry: [-0.05, 0.18], lean: [-0.02, -0.14],
};
const GAIT = { sneak: 'sneak', walk_tired: 'idle_tired', push: 'push', drag: 'drag' };
const TIGER = { idle: [0.97, 0.85], sit: [1.1, 0.74], lie: [0.58, 0.87], sleep: [0.2, 0.9], eat: [0.35, 0.95], stalk: [0.6, 0.81], groom: [0.45, 0.95] };
const FALL = /knock|fall|collapse|tackled|faint|lie/;
export const lying = a => !a.creature && (/^(down|lie)/.test(a.pose) || !!(a.act?.hold && FALL.test(a.act.clip)));
// Face down, the face is best seen from beyond the head.
const prone = a => a.pose === 'lie_front' || a.act?.clip === 'fall_front';
const bulk = a => ({ big: 1.15, heavy: 1.12 }[PEOPLE[a.who]?.build] || 1);
export const facingOf = a => (a.fixed || a.facing == null ? a.heading : typeof a.facing === 'number' ? a.facing : headingTo(a.pos, a.facing.pos));
const seated = a => a.fixed || /^sit/.test(a.pose);

export function eyeOf(a) {
  if (!a.pose) return a.eye;
  const h = facingOf(a);
  if (a.creature === 'tiger') { const [y, f] = TIGER[a.pose] || TIGER.idle; return offset(a.pos, h, 0, y + (a.seat || 0), f); }
  if (a.creature) return a.eye;
  const k = a.height / 1.8;
  if (lying(a)) return offset(a.pos, a.heading, 0, (a.pose.startsWith('lie') ? a.seat ?? 0.5 : 0) + 0.18, -0.66 * k);
  const e = a.eye, L = LEAN[a.pose] || (a.pose === 'idle' && LEAN[GAIT[a.gait] || (a === a.g.me && a.g.gaitLimit === 'sneak' ? 'sneak' : '')]);
  return L ? offset(e, h, 0, L[0] * k, L[1] * k) : [e[0], e[1], e[2]];
}

// ---------------------------------------------------------------- screen space
const aspectOf = g => g.aspect || 16 / 9;
// The view widens lenses on tall screens.
const seen = (g, fov) => { const a = aspectOf(g); return a < 1.2 ? Math.min(75, fov * (1 + (1.2 - a) * 0.75)) : fov; };
const tanV = (g, fov) => Math.tan(seen(g, fov) * RAD / 2);
const tanH = (g, fov) => tanV(g, fov) * aspectOf(g);
const fovFor = (g, t) => { const a = aspectOf(g), f = Math.atan(t) * 2 / RAD; return a < 1.2 ? f / (1 + (1.2 - a) * 0.75) : f; };
function basis(f) {
  let r = [-f[2], 0, f[0]]; const l = Math.hypot(r[0], r[2]) || 1; r = [r[0] / l, 0, r[2] / l];
  return { f, r, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] };
}
// Where to look from `pos` so that `p` lands at (sx, sy), each -1..1.
export function aim(g, pos, p, fov, sx = 0, sy = 0) {
  const d = sub(p, pos), L = length(d) || 1, t = tanV(g, fov), w = unit(d);
  let f = w;
  for (let i = 0; i < 4; i++) {
    const B = basis(f), x = sx * t * aspectOf(g), y = sy * t;
    const q = unit([0, 1, 2].map(k => B.f[k] + B.r[k] * x + B.u[k] * y));
    f = unit([0, 1, 2].map(k => f[k] + w[k] - q[k]));
  }
  return along(pos, f, L);
}
// Where `p` lands on screen, -1..1, or null behind the camera.
export function onScreen(g, p, pos = g.cam.pos, look = g.cam.look, fov = g.cam.fov) {
  const B = basis(unit(sub(look, pos))), d = sub(p, pos), z = dot(d, B.f); if (z < 0.05) return null;
  const t = tanV(g, fov); return [dot(d, B.r) / (z * t * aspectOf(g)), dot(d, B.u) / (z * t), z];
}
// A camera looking along heading `yaw` (pitched down by `pitch`) that holds every point inside the box [x0, y0, x1, y1].
export function fit(g, pts, yaw, o = {}) {
  const fov = o.fov ?? 40, pitch = o.pitch ?? 0.05, [x0, y0, x1, y1] = o.box || [-0.75, -0.6, 0.75, 0.6];
  const f = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], B = basis(f);
  const m = [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length);
  const Q = pts.map(p => { const d = sub(p, m); return [dot(d, B.r), dot(d, B.u), dot(d, f)]; });
  const tv = tanV(g, fov), th = tv * aspectOf(g);
  // For one axis: the least distance D and offset c with (q - c) / (D + z) inside [lo, hi].
  const solve = (ax, lo, hi) => {
    let D = -Infinity;
    for (const a of Q) for (const b of Q) D = Math.max(D, ((a[ax] - hi * a[2]) - (b[ax] - lo * b[2])) / (hi - lo));
    return D;
  };
  const lo = [x0 * th, y0 * tv], hi = [x1 * th, y1 * tv], near = Math.min(...Q.map(q => q[2]));
  const D = Math.max(o.min ?? 1.5, solve(0, lo[0], hi[0]), solve(1, lo[1], hi[1]), 0.8 - near) * (o.zoom ?? 1);
  const mid = ax => { let a = -Infinity, b = Infinity; for (const q of Q) { const z = D + q[2]; a = Math.max(a, q[ax] - hi[ax] * z); b = Math.min(b, q[ax] - lo[ax] * z); } return (a + b) / 2; };
  const c = along(along(m, B.r, mid(0)), B.u, mid(1));
  return { p: along(c, f, -D), at: c, fov };
}

// ---------------------------------------------------------------- what is in the way
const SPREAD = /^(plant|planter|urn|flowers|sidetable|tentpost)$/;
const inBox = (b, p) => p[0] > b[0] && p[0] < b[2] && p[2] > b[1] && p[2] < b[3];
function dressing(g) {
  const w = g.world;
  if (!w.dressing) {
    const S = SETS[g.placeId] || {};
    w.dressing = [...(S.block || []), ...(/wreck|night/.test(g.variant) || g.placeDef?.env?.wrecked ? S.wreck || [] : [])];
  }
  return w.dressing;
}
// Distance along a ray before it meets dressing without collision.
function dressHit(g, o, u, L) {
  let best = L;
  for (const [x, z, hx, hz, top, y0 = 0] of dressing(g)) {
    const dx = x - o[0], dz = z - o[2];
    if (Math.abs(dx) > L + hx + hz + 1 || Math.abs(dz) > L + hx + hz + 1) continue;
    let t0 = 0, t1 = best;
    const slab = (oo, dd, lo, hi) => { if (Math.abs(dd) < 1e-9) return oo >= lo && oo <= hi; let a = (lo - oo) / dd, b = (hi - oo) / dd; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; return t0 <= t1; };
    if (!slab(o[1], u[1], y0, top)) continue;
    if (!hz) {
      const A = u[0] * u[0] + u[2] * u[2], B = -(dx * u[0] + dz * u[2]), C = dx * dx + dz * dz - hx * hx; if (A < 1e-9 || C < 0) continue;
      const D = B * B - A * C; if (D < 0) continue; const q = Math.sqrt(D); t0 = Math.max(t0, (-B - q) / A); t1 = Math.min(t1, (-B + q) / A);
    } else if (!slab(-dx, u[0], -hx, hx) || !slab(-dz, u[2], -hz, hz)) continue;
    if (t0 <= t1 && t0 > 1e-3 && t0 < best) best = t0;
  }
  return best;
}
// How far a camera can back away from `o` along `u`.
export function reach(g, o, u, L, skip = 0.4) {
  skip = Math.min(skip, L * 0.5);
  const s = along(o, u, skip), hit = g.world.ray(s, u, L - skip);
  let l = hit ? skip + hit.t : L;
  const d = dressHit(g, s, u, l - skip); if (d < l - skip) l = skip + d;
  const S = SETS[g.placeId];
  if (S?.ceil && u[1] > 1e-3 && (!S.inside || inBox(S.inside, o))) l = Math.min(l, Math.max(skip, (S.ceil - o[1]) / u[1]));
  if (u[1] < -1e-3) l = Math.min(l, Math.max(skip, ((g.world.floor || 0) + 0.2 - o[1]) / u[1]));
  return l;
}
// How badly other bodies crowd the view from `pos` to `at`.
function crowdIn(g, pos, at, skip, look, fov, soft) {
  const d = sub(at, pos), L = length(d) || 1, u = d.map(v => v / L), h2 = u[0] * u[0] + u[2] * u[2] || 1; let cost = 0;
  for (const o of g.actors.values()) {
    if (!o.visible || o.ride?.socket || o.creature === 'baby' || o.creature === 'chicken' || lying(o)) continue;
    if (o.ride?.host?.vehicle) continue;
    const e = eyeOf(o), s = ((e[0] - pos[0]) * u[0] + (e[2] - pos[2]) * u[2]) / h2;
    // Standing in somebody's lap.
    if (o !== skip[0] && pos[1] < e[1] + 0.4) { const gap = Math.hypot(e[0] - pos[0], e[2] - pos[2]), lim = o === soft ? 0.75 : 1.0; if (gap < lim) cost += 1 + (lim - gap) * 8; }
    // Someone standing right behind the speaker's head.
    if (look && s > L + 0.3 && s < L + 5 && o !== skip[0] && !o.creature) {
      const v = onScreen(g, e, pos, look, fov), w = onScreen(g, at, pos, look, fov);
      if (v && w && Math.abs(v[0] - w[0]) * v[2] * tanH(g, fov) < 0.3 && Math.abs(v[1] - w[1]) < 0.5) cost += 0.8;
    }
    if (s < -0.25 || s > L - 0.2) continue;
    if (skip.includes(o)) {
      // A listener may edge into a single, but not stand in front of the speaker.
      if (o === soft && s < L * 0.85) {
        // A body much taller or lower than the speaker shows only legs or hair.
        if (Math.abs(e[1] - at[1]) > 0.45) {
          const q = onScreen(g, [e[0], clamp(pos[1] + u[1] * Math.max(0, s), o.pos[1] + 0.3, e[1]), e[2]], pos, look, fov);
          if (q) { const edge = 1 + 0.25 / (q[2] * tanH(g, fov)); if (Math.abs(q[0]) < edge && q[1] < 1.4) cost += 4 + (edge - Math.abs(q[0])) * 5; }
          continue;
        }
        const v = onScreen(g, e, pos, look, fov), w = onScreen(g, at, pos, look, fov);
        if (v && w && Math.abs(v[1]) < 1.2) {
          // How much of the frame the near head takes up, in screen units.
          const r = 0.15 * bulk(o) / (v[2] * tanH(g, fov));
          if (Math.abs(v[0]) - r < 1) {
            const clear = Math.abs(v[0] - w[0]) - r - 0.16 / (w[2] * tanH(g, fov));
            if (clear < 0.15 || Math.abs(v[0]) < 0.6) cost += 1.5 + Math.max(0, 0.15 - clear) * 6 + Math.max(0, 0.6 - Math.abs(v[0])) * 4;
          }
        }
      }
      continue;
    }
    const y = pos[1] + u[1] * Math.max(0, s); if (y > e[1] + 0.35 || y < o.pos[1] - 0.1) continue;
    const q = Math.hypot(pos[0] + u[0] * s - e[0], pos[2] + u[2] * s - e[2]), r = (o.creature ? 0.8 : 0.36 * bulk(o)) + 0.12 * (1 - s / L);
    if (q < r) cost += 2 + (r - q) * 10;
    else if (look && s < Math.min(5, L * 0.75)) { // a big shape looming in the foreground; a sliver at the edge is welcome
      const v = onScreen(g, [e[0], Math.min(e[1] - 0.2, Math.max(o.pos[1] + 0.4, y + 0.2)), e[2]], pos, look, fov);
      if (v && Math.abs(v[0]) < 1.1 && Math.abs(v[1]) < 1.3) cost += Math.abs(v[0]) > 0.85 && s > 0.9 ? 0.15 : (2.2 * (1.2 - Math.abs(v[0])) + 0.6) * clamp(2.4 / Math.max(0.8, s), 0.6, 1.6);
    }
  }
  // Parked cars: keep out of them and off the far side of them.
  for (const t of g.things.values()) {
    if (!t.vehicle || t.visible === false || !t.size || flat(t.pos, pos) > L + 8) continue;
    const sn = Math.sin(t.heading), cs = Math.cos(t.heading), hw = t.size[0] / 2 + 0.15, hl = t.size[2] / 2 + 0.15;
    for (let s = 0; s < L - 0.4; s += 0.5) {
      const x = pos[0] + u[0] * s - t.pos[0], z = pos[2] + u[2] * s - t.pos[2], y = pos[1] + u[1] * s - t.pos[1];
      if (y > t.size[1] + 0.1 || Math.abs(x * sn + z * cs) > hl || Math.abs(x * cs - z * sn) > hw) continue;
      cost += s < 0.6 ? 8 : 4; break;
    }
  }
  for (const o of g.world.solids) {
    if (!o.tag || !SPREAD.test(o.tag)) continue;
    const s = clamp(((o.x - pos[0]) * u[0] + (o.z - pos[2]) * u[2]) / h2, 0, L * 0.75);
    const q = Math.hypot(pos[0] + u[0] * s - o.x, pos[2] + u[2] * s - o.z) - o.ext;
    if (q < 0.5 && pos[1] + u[1] * s < o.y1 + 0.6) cost += 1 + (0.5 - q) * 6;
  }
  return cost;
}
// Pull a candidate clear of walls and score it.
function judge(g, c) {
  const subj = c.subj || [c.at], from = c.from || subj[0];
  const d = sub(c.p, from), L = length(d) || 1, u = unit(d), l0 = reach(g, from, u, L + 0.15, c.skip0 ?? 0.45);
  let cost = c.pen || 0;
  if (l0 < L + 0.15) {
    const l = Math.max(0.7, l0 - 0.2), k = l / L;
    c.p = along(from, u, l);
    const wide = fovFor(g, tanV(g, c.fov) / k); c.fov = Math.min(c.maxFov || 60, wide);
    if (c.re) c.at = c.re(c.p, c.fov); else c.at = along(c.p, u, -l);
    // Giving up some of a long lens costs little; being crammed against the subject costs a lot.
    cost += c.long ? 0.15 + (1 - k) * 2.5 + Math.max(0, wide - 38) * 0.25 + (wide > c.fov + 2 ? 2 : 0) + (c.over ? 1.5 : 0)
      : 0.4 + (1 - k) * 7 + (wide > c.fov + 2 ? 2 : 0) + (c.over ? 5 : 0);
  }
  for (const [i, s] of subj.entries()) {
    const w = i ? 0.6 : 1;
    cost += crowdIn(g, c.p, s, c.skip || [], i ? null : c.at, c.fov, c.soft) * w;
    if (s !== from) { const e = sub(c.p, s), l = length(e); if (l > 0.6 && reach(g, s, unit(e), l, c.skip1 ?? 0.5) < l - 0.05) cost += 2.5 * w; }
  }
  c.cost = cost; return c;
}
function choose(g, cands) {
  let best = null;
  for (const c of cands) {
    if (best && (c.pen || 0) >= best.cost) continue;
    judge(g, c);
    if (!best || c.cost < best.cost) best = c;
    if (c.cost < 0.35) break;
  }
  return best;
}

// ---------------------------------------------------------------- coverage
// visible height in metres, fov, angle off the face, eye line, camera rise.
// Long lenses, as the film was shot: compressed backgrounds and faces that fill the frame.
const LENS = {
  tight: [0.5, 18, 0.3, 0.16, 0], close: [0.78, 21, 0.36, 0.27, -0.02], medium: [1.18, 25, 0.45, 0.36, -0.06],
  full: [2.5, 30, 0.5, 0.5, -0.25], wide: [5.2, 36, 0.55, 0.3, 0.1], low: [1.35, 30, 0.45, 0.36, -0.7], high: [2.1, 32, 0.45, 0.28, 1.6],
  play: [1.65, 32, 0.6, 0.4, -0.05],
};
const distFor = (H, fov) => H / (2 * Math.tan(fov * RAD / 2));
const room = g => (aspectOf(g) < 1 ? 0.4 : aspectOf(g) < 1.4 ? 0.75 : 1);

// Which way to swing the camera so that it stays on one side of the line between two people.
function sideFor(g, a, b, side) {
  const D = g.director; if (!D || !b) return side ?? 1;
  const h = headingTo(a.pos, b.pos);
  if (side !== undefined || !D.axis || (D.axisAt && flat(D.axisAt, a.pos) > 8)) {
    const s = side ?? 1, n = h + s * PI / 2; D.axis = [Math.sin(n), Math.cos(n)]; D.axisAt = [...a.pos]; return s;
  }
  const n = h + PI / 2; return Math.sin(n) * D.axis[0] + Math.cos(n) * D.axis[1] >= 0 ? 1 : -1;
}

// Where a face points: the head turns most of the way to whoever is spoken to.
function faceOf(a, b, o = {}) {
  const head = facingOf(a); if (!b || o.gaze === false) return head;
  const off = wrapAngle(headingTo(eyeOf(a), eyeOf(b)) - head);
  const lim = a.creature ? 0.5 : seated(a) ? K.headTurnRad : K.headTurnRad * 1.1;
  return Math.abs(off) < 2.7 ? head + clamp(off, -lim, lim) * 0.85 : head;
}

function single(g, a, b, kind, o, side, late = 0) {
  const [H, fov0, ang, line, rise] = LENS[kind] || LENS.medium, eye = eyeOf(a);
  const tall = aspectOf(g) < 1, fov = o.lens ?? fov0;
  const k = (a.creature ? 1.5 : clamp(a.height / 1.8, 0.75, 1.05) * bulk(a)) * (tall ? 1.12 : 1);
  const face = faceOf(a, b, o);
  const D = distFor(H * k, fov) * (o.zoom ?? 1), sy = clamp(line + (o.lift || 0), -0.5, 0.6);
  const first = o.angle ?? ang * side, out = [];
  const tries = [first, -first, first * 1.6, -first * 1.6, first * 0.45, first * 2.3, -first * 2.3, 1.6 * side, -1.6 * side];
  tries.forEach((t, i) => {
    const dir = face + t, p = offset(eye, dir, 0, rise * k, D);
    // Leave room on the side the face looks toward.
    const away = wrapAngle(face - dir), sx = o.sx ?? (Math.abs(away) < 0.08 ? 0 : Math.sign(away) * -K.lookRoom * clamp(Math.abs(away) / 0.4) * room(g) * (kind === 'tight' ? 0.8 : 1));
    const re = (q, f) => aim(g, q, eye, f, sx, sy);
    const back = Math.abs(wrapAngle(dir - face));
    out.push({ p, at: re(p, fov), fov, re, subj: [eye], skip: [a, b], soft: b, long: true, pen: late + (i === 0 ? 0 : i === 1 ? 0.5 : 0.5 + i * 0.12) + Math.max(0, back - 1.1) * 4, kind });
  });
  return out;
}

// Whether b can stand in the foreground of a shot of a.
function canOver(g, a, b, loose = false) {
  if (!b || aspectOf(g) < 1.2 || lying(a) || lying(b) || a.creature || b.creature || b.ride || b.trip && !b.trip.soft) return false;
  const ea = eyeOf(a), eb = eyeOf(b), gap = flat(ea, eb);
  if (gap < 1.05 || gap > 6.5 || Math.abs(ea[1] - eb[1]) > 0.4) return false;
  // Side by side there is no shoulder to look over.
  if (Math.abs(wrapAngle(facingOf(a) - facingOf(b))) < 1.2 && Math.abs(wrapAngle(headingTo(ea, eb) - facingOf(a))) > 0.8) return false;
  return Math.abs(wrapAngle(headingTo(ea, eb) - faceOf(a, b))) < (loose ? 1.0 : 0.75);
}

// Over the shoulder of b, from well behind them on a long lens.
function over(g, a, b, o, side, late = 0) {
  const ea = eyeOf(a), eb = eyeOf(b), gap = flat(ea, eb), h = headingTo(eb, ea), out = [];
  const H = (o.size ?? (o.lift ? 1.0 : 0.88)) * bulk(a) * (o.zoom ?? 1);
  const far = clamp(gap * 1.0, 1.3, 2.8);
  for (const [s, back, extra] of [[side, far, 0], [side, 0.95, 0.5], [-side, far, 0.7], [-side, 0.95, 1.1]]) {
    const L = gap + back, fov = clamp(fovFor(g, H / 2 / L), 12, 40), th = tanH(g, fov);
    // The near head covers about a quarter of the frame.
    const r = 0.15 * bulk(b) / (back * th), xb = o.edge ?? clamp(K.shoulderEdge + r, 0.8, 1.5), xa = 0.26 * room(g);
    const want = Math.atan(xa * th) + Math.atan(xb * th);
    let lo = 0.2, hi = 2.2;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (Math.atan(m / back) - Math.atan(m / L) < want) lo = m; else hi = m; }
    // Never tuck in so close that the near shoulder swallows the frame.
    const lat = Math.max(lo, 0.3 * bulk(b) + 0.12);
    if (lo > 1.6) continue;
    const p = offset(eb, h, s * lat, 0, -back); p[1] = mix(eb[1], ea[1], 0.35) + 0.06 + (eb[1] > ea[1] + 0.2 ? 0.08 : 0);
    // Camera on the right of the b->a line puts b on the left of the frame.
    const re = (q, f) => aim(g, q, ea, f, s * xa, clamp(K.eyeLine + (o.lift || 0), 0, 0.58));
    out.push({ p, at: re(p, fov), fov, re, subj: [ea], skip: [a, b], pen: late + extra, over: true, long: true, kind: 'over', maxFov: 44 });
  }
  return out;
}

// Somebody else who happens to stand between the lens and the speaker.
function foreground(g, a, b, o) {
  const face = faceOf(a, b, o), ea = eyeOf(a); let best = null, bs = 9;
  for (const x of g.actors.values()) {
    if (x === a || x === b || !x.visible || x.gone || x.creature || x.ride || x.trip || lying(x)) continue;
    const ex = eyeOf(x), gap = flat(ea, ex); if (gap < 1.0 || gap > 5 || Math.abs(ea[1] - ex[1]) > 0.35) continue;
    const off = Math.abs(wrapAngle(headingTo(ea, ex) - face)); if (off > 0.8) continue;
    // Only the back or side of their head.
    if (Math.abs(wrapAngle(headingTo(ex, ea) - facingOf(x))) > 1.5) continue;
    const sc = off + gap * 0.1; if (sc < bs) { bs = sc; best = x; }
  }
  return best;
}

// Points that bound someone in a shared frame.
function extent(a, low = 0.75) {
  const e = eyeOf(a), k = a.height / 1.8;
  if (lying(a)) return [e, a.at(0, e[1] - a.pos[1], 0.5 * k)];
  if (a.creature === 'tiger') return [e, [e[0], e[1] + 0.25, e[2]], a.at(0, 0.3, -0.7)];
  return [[e[0], e[1] + 0.2 * k, e[2]], [e[0], Math.max(a.pos[1] + 0.1, e[1] - low * k), e[2]]];
}
const boxFor = (o, m = K.frameMargin) => [-m, -0.62 + (o.lift || 0) * 2, m, 0.68];
// A snugger box for conversation: heads near the top, bodies running off the bottom.
const snug = (o, m) => [-m, -0.8 + (o.lift || 0) * 2, m, 0.7];

function two(g, a, b, o, side) {
  const ea = eyeOf(a), eb = eyeOf(b), toB = headingTo(ea, eb), ha = facingOf(a), hb = facingOf(b), apart = Math.abs(wrapAngle(hb - ha));
  const loose = o.low !== undefined && o.low > 0.9;
  const low = o.low ?? (o.lift ? 0.8 : 0.66);
  const pts = [...extent(a, low), ...extent(b, low)], out = [];
  const abreast = apart < 1.3 && !(lying(a) || lying(b));
  let base, tries;
  if (o.yaw !== undefined) { base = o.yaw; tries = [0, 0.3, -0.3, 0.6, -0.6]; }
  else if (abreast) {
    // From off to one side, so the pair overlap in depth.
    base = ha + wrapAngle(hb - ha) / 2;
    const t0 = Math.sign(wrapAngle(toB - base)) || side; // toward b, so that a is the far one and looks our way
    tries = [0.5 * t0, 0.7 * t0, 0.3 * t0, -0.5 * t0, -0.3 * t0, 0.15 * t0, 0.95 * t0, -0.9 * t0];
  } else {
    base = toB + PI / 2 * side;
    // Swing round behind the listener to open up the speaker's face.
    tries = loose ? [-0.45 * side, 0, 0.35 * side, PI + 0.45 * side, PI, -0.75 * side, PI - 0.35 * side, 0.75 * side]
      : [-0.6 * side, -0.42 * side, -0.8 * side, -0.2 * side, PI + 0.6 * side, PI + 0.4 * side, PI + 0.8 * side, 0, PI];
  }
  const fa = abreast ? faceOf(a, b, o) : ha + clamp(wrapAngle(toB - ha), -1, 1) * 0.85, fb = abreast ? hb : hb + clamp(wrapAngle(toB + PI - hb), -1, 1) * 0.85;
  const fov = o.fov ?? (loose ? 32 : 26);
  tries.forEach((t, i) => {
    const c = fit(g, pts, base + t + PI, { fov, pitch: o.pitch ?? 0.03, box: loose ? boxFor(o, K.frameMargin * 0.9) : snug(o, K.frameMargin * 0.85), min: distFor(0.75, fov), zoom: o.zoom });
    let pen = i * 0.2 + (!abreast && Math.abs(t) > 2 ? 0.4 : 0);
    // Keep the speaker's face, and as much of the other's as we can.
    if (!lying(a)) pen += Math.max(0, Math.abs(wrapAngle(headingTo(ea, c.p) - fa)) - 1.45) * 6;
    if (!lying(b)) pen += Math.max(0, Math.abs(wrapAngle(headingTo(eb, c.p) - fb)) - (loose ? 1.8 : 2.3)) * 2;
    const va = onScreen(g, ea, c.p, c.at, c.fov), vb = onScreen(g, eb, c.p, c.at, c.fov);
    if (va && vb && Math.abs(va[0] - vb[0]) < 0.5) pen += 3;
    out.push({ ...c, subj: [ea, eb], from: mixV(ea, eb, 0.5), skip: [a, b], skip0: 0.2, pen, kind: 'two', long: true });
  });
  return out.sort((x, y) => x.pen - y.pen);
}

function group(g, all, o, base) {
  const eyes = all.map(eyeOf), m = [0, 1, 2].map(i => eyes.reduce((s, e) => s + e[i], 0) / eyes.length);
  const loose = o.low !== undefined || o.lift;
  const pts = all.flatMap(a => extent(a, o.low ?? (o.lift ? 0.95 : 0.8))), out = [];
  const fov = o.fov ?? 30;
  [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9].forEach((t, i) => {
    const c = fit(g, pts, base + t + PI, { fov, pitch: o.pitch ?? 0.05, box: loose ? boxFor(o, 0.78) : snug(o, 0.74), min: distFor(1.3, fov), zoom: o.zoom });
    let pen = i * 0.25;
    // Prefer seeing faces, and nobody hidden behind another.
    for (const a of all) if (!lying(a)) pen += Math.max(0, Math.abs(wrapAngle(headingTo(a.pos, c.p) - facingOf(a))) - 1.0) * 0.5 / Math.sqrt(all.length);
    const v = eyes.map(e => onScreen(g, e, c.p, c.at, c.fov));
    for (let x = 0; x < v.length; x++) for (let y = x + 1; y < v.length; y++) if (v[x] && v[y] && Math.abs(v[x][0] - v[y][0]) * tanH(g, c.fov) * Math.min(v[x][2], v[y][2]) < 0.35 && Math.abs(v[x][1] - v[y][1]) < 0.3) pen += 0.7;
    out.push({ ...c, subj: eyes.slice(0, 4), from: m, skip: all, skip0: 0.2, pen, kind: 'group', long: true });
  });
  return out.sort((x, y) => x.pen - y.pen);
}

function downShot(g, a, o, side) {
  const e = eyeOf(a), at = mixV(e, [a.pos[0], e[1], a.pos[2]], 0.2), out = [];
  const wide = /full|wide|play|medium/.test(o.kind0 || '') ? 1.3 : 0.95, fov = 30, z = 1.35 * wide * (o.zoom ?? 1);
  [0.7, -0.7, 1.3, -1.3, 0.2, 2.0, -2.0].forEach((t, i) => {
    const p = offset(at, a.heading + (prone(a) ? PI : 0) + t * side, 0, (prone(a) ? 1.0 : 1.5) * z, 1.35 * z), re = (q, f) => aim(g, q, at, f, 0.12 * side * room(g), 0.1 + (o.lift || 0));
    out.push({ p, at: re(p, fov), fov, re, subj: [at], skip: [a], pen: i * 0.2, kind: 'down', long: true });
  });
  return out;
}

// Work out a shot without taking it.
export function compose(g, a, kind = 'medium', o = {}) {
  a = body(g, a); if (!a) return null;
  let b = body(g, o.with); if (b === a || (b && (!b.visible || !b.pose))) b = null;
  const side = sideFor(g, a, b, o.side);
  if ((kind === 'over' || kind === 'two') && !b) kind = kind === 'over' ? 'close' : 'medium';
  let cands = [];
  if (kind === 'group') {
    const all = (o.all || [a, b, ...g.party]).map(x => body(g, x)).filter((x, i, l) => x && x.visible && l.indexOf(x) === i && (o.all || flat(x.pos, a.pos) < 6));
    let base = o.yaw;
    if (base === undefined) { let x = 0, z = 0; for (const q of all) { x += Math.sin(facingOf(q)); z += Math.cos(facingOf(q)); } base = (Math.hypot(x, z) > all.length * 0.3 ? Math.atan2(x, z) : facingOf(a)) + 0.55 * side; }
    cands = group(g, all.length ? all : [a], o, base);
  } else if (lying(a) && kind !== 'two') cands = downShot(g, a, { ...o, kind0: kind }, side);
  else {
    if (kind === 'over') {
      if (canOver(g, a, b, true)) cands = [...over(g, a, b, o, side), ...single(g, a, b, 'close', o, side, 2.5)];
      else {
        const x = o.dirty !== false && aspectOf(g) >= 1.2 && !a.creature ? foreground(g, a, b, o) : null;
        if (x) cands = [...over(g, a, x, o, sideFor(g, a, x, o.side)), ...single(g, a, b, 'close', o, side, 2.5)];
        else kind = o.lift ? 'medium' : 'close';
      }
    }
    if (kind === 'two') {
      if (!o.force && ((aspectOf(g) < 0.8 && flat(a.pos, b.pos) > 2.5) || Math.abs(eyeOf(a)[1] - eyeOf(b)[1]) > 0.7)) kind = 'medium';
      else cands = [...two(g, a, b, o, side), ...(o.force ? [] : single(g, a, b, o.lift ? 'play' : 'medium', o, side, 2.0))];
    }
    if (!cands.length) cands = single(g, a, b, kind, o, side);
  }
  let best = choose(g, cands);
  // Hemmed in on every side: step inside the crowd on a shorter lens.
  if (best.cost > 4 && LENS[best.kind] && !o.force) {
    const near = choose(g, single(g, a, b, best.kind, { ...o, lens: 38, zoom: (o.zoom ?? 1) * 0.9 }, side, 1.5));
    if (near.cost < best.cost) best = near;
  }
  return best;
}

const BLUR = { tight: 0.9, close: 0.8, over: 0.85, medium: 0.65, two: 0.5, down: 0.6, low: 0.55, high: 0.4, full: 0.3, group: 0.35, wide: 0.12, play: 0.3 };
function take(g, c, o = {}, a) {
  const D = g.director, push = K.on.pushIn ? o.push ?? K.pushIn : 0, sec = o.sec ?? 4;
  const p = g.cam.shot({ subject: o.subject ?? a ?? undefined, light: o.light ?? D?.light, from: c.p, at: c.at, fov: c.fov, sec, blend: o.blend, ease: 'linear', blur: o.blur ?? BLUR[c.kind] ?? 0.6,
    focus: c.subj ? dist(c.p, c.subj[0]) : undefined, track: a?.trip ? a : undefined, to: push ? { from: mixV(c.p, c.at, push) } : undefined });
  if (D) { D.subject = a || null; D.kind = c.kind; }
  return p;
}

// Frame someone: tight | close | medium | full | wide | low | high | play | over | two | group
export function frame(g, a, kind = 'medium', o = {}) {
  a = body(g, a); if (!a) return g.now(false);
  if (a.ride && !a.ride.socket && a.ride.host.vehicle) return rider(g, a, kind === 'two' || kind === 'group' || kind === 'play' ? 'pair' : 'one');
  const c = compose(g, a, kind, o);
  if (o.fov && c.kind !== 'two' && c.kind !== 'group') c.fov = o.fov;
  return take(g, c, o, a);
}
// Hold several points or bodies in one frame, seen from heading `yaw` (from the subject toward the camera).
function hold2(g, list, yaw, o = {}) {
  const pts = [], skip = [], subj = [];
  for (const x of list) {
    const b = Array.isArray(x) ? null : body(g, x);
    if (b?.pose) { pts.push(...extent(b, o.low ?? 1.2)); skip.push(b); subj.push(eyeOf(b)); }
    else { const p = b ? b.eye : x; pts.push(p); if (!o.blind) subj.push(p); }
  }
  const m = [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length);
  const cands = (o.tries || [0, 0.35, -0.35, 0.7, -0.7, PI, PI + 0.4, PI - 0.4]).map((t, i) => ({
    ...fit(g, pts, yaw + t + PI, { fov: o.fov ?? 42, pitch: o.pitch ?? 0.12, box: o.box || boxFor(o, 0.75), min: o.min ?? 2.5, zoom: o.zoom }),
    subj: subj.length ? subj : [m], from: o.from || [m[0], Math.max(m[1], 1.2), m[2]], skip: [...skip, ...(o.skip || [])], skip0: 0.3, skip1: o.skip1, pen: i * 0.3, kind: 'group' }));
  const c = choose(g, cands);
  return o.dry ? c : take(g, c, { push: 0.03, ...o }, skip[0]);
}

// ---------------------------------------------------------------- inside cars
// Offsets are [right, up, forward]; the driver sits on the left.
export const MOUNT = {
  hood: { rel: [-0.3, 1.42, 4.2], relAt: [0, 1.1, -0.4], fov: 19 },
  dash: { rel: [0, 1.17, 0.62], relAt: [0, 1.1, -0.3], fov: 68 },
  bench: { rel: [0, 1.22, -0.36], relAt: [0, 1.1, -1.0], fov: 68 },
  door: { rel: [-2.6, 1.22, 0.6], relAt: [0, 1.12, -0.35], fov: 28 },
  side: { rel: [-5, 1.2, 0.8], relAt: [0, 1.0, -0.3], fov: 27 },
  left: { rel: [5, 1.2, 0.8], relAt: [0, 1.0, -0.3], fov: 27 },
  low: { rel: [-1.6, 0.6, 5.5], relAt: [0, 0.8, 0], fov: 40 },
  chase: { rel: [0.8, 2.2, -6.5], relAt: [0, 1, 4], fov: 50 },
  wide: { rel: [-7, 2.5, 9], relAt: [0, 0.8, 0], fov: 40 },
};
export function mount(g, c, kind = 'hood', o = {}) {
  const m = { ...MOUNT[kind], ...o };
  const focus = o.focus ?? (o.subject?.ride ? dist(c.at(...m.rel), c.at(o.subject.ride.off[0], m.relAt[1], o.subject.ride.off[2])) : undefined);
  return g.cam.shot({ mount: c, rel: m.rel, relAt: m.relAt, fov: m.fov, blur: o.blur ?? 0.2, blend: o.blend, focus, subject: o.subject, light: o.light ?? g.director?.light });
}
// Frame someone riding in a car.
export function rider(g, a, how = 'one') {
  const c = a.ride.host, [r, up, f] = a.ride.off, s = r < 0 ? -1 : 1;
  if (c.model !== 'classic') {
    // Through the window on their side, or from just ahead of them.
    if (!/^sit/.test(a.pose)) return mount(g, c, 'door', { rel: [r + s * 3.4, up + 1.55, f + 1.0], relAt: [r, up + 1.45, f], fov: 26, subject: a, blur: 0.4 });
    return mount(g, c, 'door', { rel: [s * (c.size[0] / 2 + 2.2), up + 1.12, f + 1.2], relAt: [r, up + 1.02, f], fov: 26, subject: a, blur: 0.4 });
  }
  const rear = f < -0.5, y = up + 1.07, tall = aspectOf(g) < 1;
  const mate = [...g.actors.values()].some(o => o !== a && o.ride?.host === c && !o.creature && (o.ride.off[2] < -0.5) === rear);
  if (how === 'pair' && mate && !tall) return rear ? mount(g, c, 'bench', { subject: a }) : mount(g, c, 'hood', { subject: a, blur: 0.35 });
  if (how === 'out') return mount(g, c, 'door', { rel: [s * 2.5, y + 0.06, f + (rear ? 1.15 : 0.95)], relAt: [r, y - 0.07, f + 0.06], fov: 21, subject: a, blur: 0.5 });
  if (rear) return mount(g, c, 'bench', { rel: [-s * 0.12, 1.22, -0.3], relAt: [r * 0.85, y - 0.07, f + 0.05], fov: 46, subject: a });
  return mount(g, c, 'dash', { rel: [-s * 0.08, 1.2, 0.62], relAt: [r * 1.05, y - (s < 0 ? 0.04 : 0.09), f + (s < 0 ? -0.1 : 0.06)], fov: 42, subject: a });
}

// ---------------------------------------------------------------- conversation
const STILL = /^(phone|lean|kneel|cower|crouch|push|drag|rummage|search|sit|lie|down|deal|aim|read|write|count_cash|sit_)/;
const canTurn = a => !a.fixed && (!a.trip || a.trip.soft) && !a.ride && !a.creature && !lying(a) && !STILL.test(a.pose) && !(a.act && !a.act.upper) && !a.data.rooted;
const present = a => a && a.visible && !a.gone && a.pose;
const friend = a => PACK.includes(a.who);

// Who a line is most likely said to.
function listener(g, a, l, ids, i, prev, o) {
  const named = (l.to && g.actors.get(l.to)) || (o.with && body(g, typeof o.with === 'object' && !o.with.pose ? o.with[a.id] : o.with));
  if (present(named) && named !== a) return { b: named, sure: true };
  const ok = x => present(x) && x !== a && !x.ride?.socket && flat(x.pos, a.pos) < 14;
  const near = x => ok(x) && Math.abs(wrapAngle(headingTo(a.pos, x.pos) - facingOf(a))) < 1.2;
  let next = null;
  for (let j = i + 1; j < ids.length && !next; j++) if (typeof ids[j] === 'string') { const x = g.speaker(g.lineOf(ids[j])); if (ok(x)) next = x; }
  if (!ok(prev)) prev = null;
  // Someone outside the pack usually speaks to the pack, and the other way round.
  const across = x => x && friend(x) !== friend(a);
  if (across(prev)) return { b: prev, sure: true };
  if (across(next)) return { b: next, sure: true };
  if (near(prev)) return { b: prev, sure: true };
  if (near(next)) return { b: next, sure: true };
  // Whoever they are already facing.
  let best = null, bs = 9;
  for (const x of g.actors.values()) {
    if (!ok(x) || x.creature || x.data.extra || lying(x)) continue;
    const d = flat(x.pos, a.pos); if (d > 9 || d < 0.3) continue;
    const off = Math.abs(wrapAngle(headingTo(a.pos, x.pos) - facingOf(a)));
    const s = off * 1.5 + d * 0.12 + (across(x) ? -0.8 : 0) + (x === prev || x === next ? -0.6 : 0);
    if (s < bs) { bs = s; best = x; }
  }
  if (best && bs < 1.6) return { b: best, sure: best === prev || best === next };
  const b = prev || next || (ok(g.me) ? g.me : null);
  return { b, sure: false };
}

function engage(g, a, b, sure, o) {
  if (!a || !b || b === a || o.gaze === false) return;
  a.watch(b); b.watch(a);
  if (o.turn) { a.turn(b); b.turn(a); return; }
  if (o.turn === false) return;
  const gap = flat(a.pos, b.pos); if (gap > 12) return;
  const snap = !g.director?.same;
  const face = (x, y, lim) => {
    if (!canTurn(x)) return;
    const h = headingTo(x.pos, y.pos), off = wrapAngle(h - facingOf(x));
    // Cheat a little open to the room.
    if (Math.abs(off) > lim) x.turn(h - Math.sign(off) * 0.15, snap && Math.abs(off) > 1.2);
  };
  face(a, b, sure ? K.turnSpeakerRad : 1.5);
  if (sure && gap < 8) face(b, a, K.turnListenerRad);
}

// How hard a line lands: 0 easy talk, 1 ordinary, 2 a joke, a blow or a confession.
const HOT = /^(furious|panicked|desperate|surprised|shocked|pleading|sad|tender|whispering|menacing|cold|scared|pained|shouting|angry|awed|triumphant|determined|deadpan|earnest)$/;
const EASY = /^(calm|warm|amused|proud|smug|excited|singing|giddy|drunk)$/;
function weight(l) {
  const n = (l.text || '').length;
  if (l.mood === 'singing') return 0;
  if (l.power >= 3 || (HOT.test(l.mood) && l.power >= 2 && n < 60)) return 2;
  if (n < 20 && !EASY.test(l.mood)) return 1.5;
  return EASY.test(l.mood) && l.power < 2 ? 0 : 1;
}
// Gestures that need the arms in frame.
const BROAD = /^(point|show|beckon|wave|shrug|cheer|fist_pump|dismiss|horns|clap|slam_table|plead|check_pockets)$/;
// Choose the next shot the way an editor would: establish, then move in as the scene heats up.
function pick(g, a, b, l, i, count, n, M) {
  const w = weight(l), gap = b ? flat(a.pos, b.pos) : 99, free = b && !b.ride;
  const ovs = free && (canOver(g, a, b) || (!a.creature && aspectOf(g) >= 1.2 && !!foreground(g, a, b, {})));
  const twos = free && gap < 2.8, last = M.last, mine = M.of.get(a);
  const abreast = free && Math.abs(wrapAngle(facingOf(a) - facingOf(b))) < 1.3;
  let list;
  if (BROAD.test(l.gesture || '')) list = ['medium', 'over', 'two'];
  else if (l.power >= 3 && /^(exasperated|furious|panicked|shouting|desperate)$/.test(l.mood) && !mine) list = ['medium', 'over', 'close'];
  else if (i === 0 && count > 1 && w < 2) list = ['two', 'medium', 'over'];
  else if (w >= 2) list = n % 4 === 2 && l.power >= 3 ? ['tight', 'close', 'over'] : n % 2 ? ['over', 'close', 'medium'] : ['close', 'over', 'two'];
  else if (w > 1 || (i === count - 1 && count > 2)) list = ['close', 'over', 'medium'];
  else if (abreast && twos) list = n % 2 ? ['two', 'close', 'medium'] : ['close', 'two', 'medium'];
  else list = [['over', 'medium', 'two'], ['close', 'two', 'over'], ['over', 'two', 'medium'], ['two', 'medium', 'close']][n % 4];
  const ok = k => (k === 'over' ? ovs : k === 'two' ? twos : true);
  const opts = [...list, 'close', 'medium'].filter(ok);
  return opts.find(k => k !== last && k !== mine) || opts.find(k => k !== last) || opts[0];
}

// The same view on a longer lens: back away as far as the room allows and close in a little.
export function lengthen(g, from, at, fov, who, to = 26, zoom = 0.88) {
  const d = sub(from, at), L = length(d) || 1, u = unit(d), t0 = Math.tan(fov * RAD / 2), t1 = Math.tan(Math.min(fov, to) * RAD / 2);
  const want = L * t0 * zoom / t1;
  if (want <= L) return [from, Math.atan(t0 * zoom) * 2 / RAD];
  let got = Math.max(L, Math.min(want, L + reach(g, from, u, want - L + 0.25, 0.01) - 0.25)), p = along(at, u, got);
  if (got > L + 0.05) {
    const e = who ? eyeOf(who) : at, was = crowdIn(g, from, e, [who], at, fov);
    if (crowdIn(g, p, e, [who], at, to) > was + 0.5) { got = L; p = from; }
  }
  return [p, Math.atan(t0 * zoom * L / got) * 2 / RAD];
}

export async function cover(g, ids, o = {}) {
  const kinds = o.shots;
  const D = g.director; let n = o.n || 0, prev = D?.last && g.clock - D.lastT < 6 ? D.last : null, held = null;
  const gazed = new Set(), count = ids.filter(x => typeof x === 'string').length;
  const M = { last: D && g.clock - D.lastT < 3 ? D.kind : null, of: new Map() };
  let said = 0;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (typeof id === 'function') { await id(g); held = null; continue; }
    if (typeof id === 'number') { await g.wait(id); continue; }
    const l = g.lineOf(id), a = g.speaker(l), idx = said++;
    if (present(a)) {
      const { b, sure } = listener(g, a, l, ids, i, prev, o);
      // Hold a shot for a second line only while they keep talking to the same person.
      const again = held && held.a === a && held.b === b && g.cam.shotNow === held.shot && !l.cam && !o.by?.[id] && !o.each && held.n < 1 && weight(l) < 2;
      if (D) D.same = !!again;
      engage(g, a, b, sure, o); gazed.add(a); if (b) gazed.add(b);
      if (D) D.same = false;
      if (!g.skipping) {
        if (again) held.n++;
        else if (a.ride && !a.ride.socket) { if (a.ride.host.vehicle) rider(g, a, n % 3 === 2 ? 'pair' : 'one'); }
        else {
          let k = (o.by && o.by[id]) || (o.each && !l.cam && o.each(a, b, l, n)) || l.cam || (kinds ? kinds[n % kinds.length] : pick(g, a, b, l, idx, count, n, M));
          if (typeof k === 'function') k = k(g, a, b);
          // Plain runs of singles still get depth and emphasis.
          if (kinds && !o.by?.[id] && !l.cam && !o.strict && (k === 'medium' || k === 'close')) {
            const w = weight(l);
            if (k === 'medium' && w >= 2 && !BROAD.test(l.gesture || '')) k = 'close';
            if (n % 2 === 1 && M.last !== 'over' && b && !b.ride && o.gaze !== false && canOver(g, a, b)) k = 'over';
            else if (k === 'close' && w >= 2 && l.power >= 3 && M.last === 'close') k = 'tight';
          }
          if (Array.isArray(k)) { // a hand-placed shot for this line: [from, at, fov, { subject, light, blur, focus, push }]
            let at = k[1]; const x = k[3] || {}, who = body(g, x.subject) || a;
            const [from, fov] = x.keep || (k[2] ?? 40) <= 30 ? [k[0], k[2] ?? 40] : lengthen(g, k[0], at, k[2] ?? 40, who);
            if (aspectOf(g) < 1) { const e = eyeOf(who), v = onScreen(g, e, from, at, fov); if (v && Math.abs(v[0]) > 0.45 && Math.abs(v[0]) < 3.5) at = aim(g, from, e, fov, clamp(v[0], -0.25, 0.25), clamp(v[1], 0, 0.5)); }
            const push = x.push ?? 0.05;
            g.cam.shot({ from, at, fov, blur: x.blur ?? (fov < 32 ? 0.55 : 0.35), focus: x.focus ?? (fov < 32 ? dist(from, eyeOf(who)) : undefined), subject: who, light: x.light ?? o.light ?? D?.light,
              sec: g.length(l) + 0.6, ease: 'linear', to: K.on.pushIn && push ? { from: x.to || mixV(from, at, push) } : undefined });
            if (D) { D.subject = who; D.kind = 'set'; }
            held = null; prev = a; M.last = 'set'; if (D) { D.last = a; D.other = b; D.lastT = g.clock; }
            n++; await g.say(id, { gap: o.gap ?? K.lineGapSec }); continue;
          }
          let x = {};
          if (k && typeof k === 'object') { x = k; k = x.kind || 'close'; } // a composed shot with direction of its own
          const who = body(g, x.on) || a, other = x.with !== undefined ? body(g, x.with) : who === a ? b : a;
          if (!x.kind && (k === 'over' || k === 'two') && (!b || b.ride || flat(a.pos, b.pos) > (k === 'two' ? 3 : 6.5))) k = n % 2 || k === 'over' ? 'close' : 'medium';
          const hot = weight(l) >= 2;
          frame(g, who, k, { with: other, side: o.side, sec: g.length(l) + 0.6, gaze: o.gaze, light: o.light, push: hot ? K.pushInHot : undefined, zoom: BROAD.test(l.gesture || '') && k !== 'medium' && k !== 'two' ? 1.2 : 1, ...(x.kind ? x : {}), ...(x.kind ? { with: other } : {}) });
          held = { a, b, shot: g.cam.shotNow, n: 0 }; M.last = D?.kind || k; M.of.set(a, M.last);
        }
      }
      prev = a; if (D) { D.last = a; D.other = b; D.lastT = g.clock; }
    }
    n++;
    await g.say(id, { gap: o.gap ?? K.lineGapSec });
    if (D) D.lastT = g.clock;
  }
  if (o.gaze !== false) for (const c of gazed) c.watch(null);
}

// Ride alongside something being hauled or pushed. off and at are [x, y, z] in the world, or [right, up, fwd] with rel.
// cuts: [[after metres, off, at, fov], ...] to change angle along the way.
export function dolly(g, t, o = {}) {
  t = body(g, t); const p0 = [...t.pos]; let cur = null, i0 = -1;
  const cuts = o.cuts || [[0, o.off || [3, 1.8, 3], o.at || [0, 1, 0], o.fov || 46]];
  return g.cam.manual((c, dt) => {
    const gone = flat(p0, t.pos); let i = 0; while (i + 1 < cuts.length && gone >= cuts[i + 1][0]) i++;
    const [, off, at, fov = 46] = cuts[i];
    const W = v => (o.rel ? t.at(...v) : [t.pos[0] + v[0], t.pos[1] + v[1], t.pos[2] + v[2]]);
    let pos = W(off); const look = W(at);
    if (o.box) pos = [clamp(pos[0], o.box[0], o.box[2]), pos[1], clamp(pos[2], o.box[1], o.box[3])];
    if (i !== i0 || !cur) { if (i0 >= 0) c.cut(0); cur = { pos, look }; i0 = i; }
    else { const k = 1 - Math.exp(-(o.rate || 4) * dt); cur.pos = mixV(cur.pos, pos, k); cur.look = mixV(cur.look, look, k); }
    c.pos = [...cur.pos]; c.look = [...cur.look]; c.fov = fov;
    if (o.blur) { c.blur = o.blur; c.focusAt = dist(c.pos, c.look); }
  }, 0, { subject: o.subject, light: o.light, roam: o.roam });
}

// ---------------------------------------------------------------- the director
const OWN = /^(drive|ride|search|inspect)$/;

// Choose how the walking camera behaves from here on. o: { yaw | to + off, dist, up, fov, box, lead, at, look, zones } or null to reset.
export function roam(g, o) {
  const D = g.director; if (!D) return;
  D.roam = o || null;
  if (D.mode === 'roam') startRoam(g, 0);
}
// Stop the director touching the camera (true) or let it again (false).
export function lock(g, on = true) { if (g.director) g.director.lock = on; }
// Light every composed shot from here on (see the renderer's shot lighting), or undefined for automatic.
export function relight(g, light) { if (g.director) g.director.light = light; }
// Keep coverage on one side of every conversation: `yaw` is the heading from the people toward the camera.
export function axis(g, yaw) { const D = g.director; if (D) { D.axis = yaw == null ? null : [Math.sin(yaw), Math.cos(yaw)]; D.axisAt = null; } }

function zoneAt(g, p) {
  const D = g.director, S = SETS[g.placeId] || {};
  if (D.roam && !D.roam.zones) return D.roam;
  const list = D.roam?.zones || S.roam || [];
  return list.find(z => !z.area || inBox(z.area, p)) || null;
}
function goalOf(g) {
  const D = g.director, pins = g.ui.pins.filter(p => !p.photo && !p.extra);
  const t = D.goal ?? (pins.length === 1 ? pins[0].at : null);
  return t == null ? null : g.where(t).pos;
}

function startRoam(g, blend = K.roamBlendSec) {
  const D = g.director, me = g.me; if (!me) return;
  if (!K.on.roam || me.ride || D.roam === false) { D.mode = null; return D.raw.chase({ blend }); }
  const st = { zone: undefined, piv: null, ahead: [0, 0], turn: 0, ctl: null, yaw: 0, swing: 0, want: 0, probe: 0 };
  const enter = (z, a) => {
    st.zone = z; st.turn = 0; st.swing = st.want = st.probe = st.side = st.around = 0;
    const Z = z || {}, goal = Z.to !== undefined ? g.where(Z.to).pos : goalOf(g);
    const way = goal && flat(goal, a.pos) > 1.5 ? headingTo(a.pos, goal) : a.heading;
    if (Z.yaw !== undefined) st.yaw = Z.yaw;
    else {
      // Off to one side of the way ahead, whichever side has more room.
      const off = Z.off ?? (goal ? 1.0 : 0.6), d = Z.dist ?? 5;
      const room = s => { const y = way + off * s; return reach(g, [a.pos[0], a.pos[1] + 1.4, a.pos[2]], [-Math.sin(y), 0.1, -Math.cos(y)], d); };
      st.yaw = way + off * (Z.side ?? (room(-1) > room(1) + 0.5 ? -1 : 1));
    }
    st.goal = goal && [...goal];
  };
  D.own = true;
  g.cam.manual((c, dt) => {
    const a = g.me; if (!a) return;
    const inp = g.input, z = zoneAt(g, a.pos);
    let snap = !st.piv || flat(st.piv, a.pos) > 10;
    if (z !== st.zone) {
      if (st.zone !== undefined) { if (Math.hypot(inp.x, inp.y) > 0.2 && !g.auto) st.ctl = { yaw: c.yaw, x: inp.x, y: inp.y }; c.cut(0); }
      enter(z, a); snap = true;
    }
    const Z = z || {}, tall = aspectOf(g) < 1;
    if (inp.lookX && !Z.at) st.turn -= inp.lookX;
    const H = Z.h ?? 1.25;
    // Outdoors, rise over low obstacles before giving up distance.
    if (!Z.at && !Z.box && !Z.free) {
      if ((st.probe -= dt) <= 0 || snap) {
        st.probe = 0.2; const D0 = Z.dist ?? 5.5, o = [a.pos[0], a.pos[1] + H + 0.2, a.pos[2]];
        const room = (lift, t) => { const d = sub(offset(o, st.yaw + st.turn + t, Z.shift || 0, (Z.up ?? 1.0) + lift, -D0), o), L = length(d); return reach(g, o, unit(d), L, 0.2) / L; };
        let best = 0, bs = -1, side = 0;
        for (const lift of [0, 1.5, 3, 4.5]) {
          const r = room(lift, 0);
          if (r - lift * 0.06 > bs) { bs = r - lift * 0.06; best = lift; }
          if (r > 0.8) break;
        }
        // Backed against something tall: swing round it.
        if (bs < 0.45) for (const t of [0.7, -0.7, 1.4, -1.4, 2.2, -2.2, PI]) {
          const sc = room(0.5, t) - Math.abs(t) * 0.12 + (t === st.side ? 0.2 : 0);
          if (sc > bs + 0.15) { bs = sc; best = 0.5; side = t; }
        }
        st.want = best; st.side = side;
      }
      st.swing = snap ? st.want : follow(st.swing, st.want, st.want > st.swing ? 5 : K.roamTurnRate, dt);
      st.around = snap ? st.side || 0 : follow(st.around || 0, st.side || 0, 2.5, dt);
    }
    const yaw = st.yaw + st.turn + (st.around || 0);
    const sp = Math.min(1, a.speed / 3), ahead = (Z.ahead ?? K.roamLookAheadM) * sp;
    const want = [a.pos[0], a.pos[1] + H, a.pos[2]];
    if (snap) { st.piv = want; st.ahead = [0, 0]; st.cur = null; }
    else {
      st.ahead = [follow(st.ahead[0], a.vel[0] / Math.max(1, a.speed) * ahead, K.roamAheadRate, dt), follow(st.ahead[1], a.vel[2] / Math.max(1, a.speed) * ahead, K.roamAheadRate, dt)];
      const gap = flat(st.piv, want), k = gap < K.roamDeadM ? K.roamFollowRate * 0.3 : K.roamFollowRate * (1 + gap);
      st.piv = [follow(st.piv[0], want[0], k, dt), follow(st.piv[1], want[1], 3, dt), follow(st.piv[2], want[2], k, dt)];
      // Don't let the lagging pivot cut through a corner.
      if (gap > 0.2 && !Z.at && !Z.free) { const d = sub(st.piv, want); if (g.world.ray(want, unit(d), gap + 0.15)) st.piv = want; }
    }
    let look = [st.piv[0] + st.ahead[0], st.piv[1], st.piv[2] + st.ahead[1]];
    // Lean the frame toward where we are going, or toward the heart of the set.
    const pull = Z.look || (Z.lead && st.goal);
    if (pull) {
      const q = Z.look || goalOf(g) || st.goal, w = Z.lead ?? 0.3, dx = (q[0] - look[0]) * w, dz = (q[2] - look[2]) * w, l = Math.hypot(dx, dz), m = Math.min(1, (Z.maxLead ?? 2) * (tall ? 0.4 : 1) / (l || 1));
      look = [look[0] + dx * m, Z.look && Z.look[1] !== undefined ? mix(look[1], Z.look[1], w) : look[1], look[2] + dz * m];
    }
    if (st.foe && !st.foe.gone) look = mixV(look, [st.foe.pos[0], look[1], st.foe.pos[2]], 0.4);
    let fov = Z.fov ?? 46, pos;
    if (Z.at) {
      pos = Z.rail ? mixV(Z.at, [look[0] + Z.at[0] - Z.rail[0], Z.at[1], look[2] + Z.at[2] - Z.rail[1]], Z.slide ?? 0.5) : [...Z.at];
    } else {
      const D0 = (Z.dist ?? 5.5) * (tall ? 1.15 : 1), up = (Z.up ?? 1.0) + st.swing;
      const from = [st.piv[0], st.piv[1] + 0.2, st.piv[2]];
      let want2 = offset(from, yaw, Z.shift || 0, up, -D0);
      if (Z.box) {
        // Slide along the walls of the room before giving up distance.
        const [x0, z0, x1, z1] = Z.box; let t = 1;
        const dx = want2[0] - from[0], dz = want2[2] - from[2];
        if (dx > 1e-6) t = Math.min(t, (x1 - from[0]) / dx); else if (dx < -1e-6) t = Math.min(t, (x0 - from[0]) / dx);
        if (dz > 1e-6) t = Math.min(t, (z1 - from[2]) / dz); else if (dz < -1e-6) t = Math.min(t, (z0 - from[2]) / dz);
        t = clamp(t, 0, 1);
        const q = mixV(from, want2, t), slide = Z.slide ?? 0.6;
        want2 = [clamp(mix(q[0], want2[0], slide), x0, x1), want2[1], clamp(mix(q[2], want2[2], slide), z0, z1)];
      }
      const d = sub(want2, from), L = length(d) || 1, u = unit(d);
      const l = Z.free ? L : Math.max(0.5, Math.min(L, reach(g, from, u, L + 0.25, 0.1) - 0.25));
      st.cur = st.cur == null || snap ? l : l < st.cur ? Math.min(l + 0.15, follow(st.cur, l, 14, dt)) : follow(st.cur, l, 2.5, dt);
      pos = along(from, u, st.cur);
      const full = Math.hypot(D0, up), got = Math.max(0.8, st.cur);
      if (got < full) fov = Math.min(66, Math.max(fov, fovFor(g, tanV(g, fov) * Math.min(1.6, Math.sqrt(full / got)))));
      if (Z.box && got < 1.6) pos[1] += (1.6 - got) * 0.5;
    }
    if (snap || !st.pos) st.pos = pos;
    else {
      st.pos = mixV(st.pos, pos, 1 - Math.exp(-8 * dt));
      // Never glide through a wall or a vent on the way.
      if (!Z.at && !Z.free) { const o = [st.piv[0], st.piv[1] + 0.2, st.piv[2]], d = sub(st.pos, o), L = length(d); if (L > 0.5 && g.world.ray(along(o, unit(d), 0.2), unit(d), L - 0.1)) st.pos = pos; }
    }
    c.pos = [...st.pos]; c.fov = snap || !st.fov ? fov : follow(st.fov, fov, 3, dt); st.fov = c.fov;
    c.look = aim(g, c.pos, look, c.fov, Z.sx || 0, Z.sy ?? -0.05);
    c.focusAt = dist(c.pos, st.piv);
    const view = headingTo(c.pos, c.look);
    // Keep the old controls through a cut until the stick lets go.
    if (st.ctl && (Math.hypot(inp.x, inp.y) < 0.2 || Math.hypot(inp.x - st.ctl.x, inp.y - st.ctl.y) > 0.8)) st.ctl = null;
    c.yaw = st.ctl ? st.ctl.yaw : view;
  }, blend);
  D.own = false; D.mode = 'roam'; D.st = st; D.fresh = false; D.subject = null;
  g.cam.blur = 0.08;
}

// Is `a` decently in the current frame?
function shows(g, a, strict = true) {
  if (!a) return true;
  if (g.cam.mode === 'chase') return false;
  const s = g.cam.shotNow, pos = s && !s.mount && !s.orbit && !s.path ? s.B.pos : g.cam.pos, look = s && !s.mount && !s.orbit && !s.path && !s.track ? s.B.look : g.cam.look;
  const v = onScreen(g, eyeOf(a), pos, look, g.cam.fov);
  if (!v || Math.abs(v[0]) > 0.8 || v[1] > 0.85 || v[1] < -0.5 || v[2] > 14) return false;
  if (strict && !lying(a) && Math.abs(wrapAngle(headingTo(a.pos, pos) - facingOf(a))) > 1.9) return false;
  return true;
}

// Take a shot on the director's own account.
function auto(g, fn) {
  const D = g.director; D.own = true;
  try { fn(); } finally { D.own = false; }
  D.mode = 'held'; D.idle = 0; D.fresh = false;
}
const partner = (g, a) => {
  const D = g.director, near = x => present(x) && x !== a && !x.ride && flat(x.pos, a.pos) < 4.5;
  if (D.last === a && near(D.other)) return D.other;
  if (near(D.last) && g.clock - D.lastT < 8) return D.last;
  return null;
};
// A composed view for something done standing still.
function stage(g, a, o = {}) {
  const D = g.director; if (!a || D.lock) return;
  if (a.ride) { if (a.ride.host.vehicle && g.cam.shotNow?.mount !== a.ride.host) auto(g, () => rider(g, a, 'pair')); return; }
  const b = o.with !== undefined ? body(g, o.with) : partner(g, a);
  auto(g, () => {
    if (b && b !== a && present(b) && !b.ride && flat(a.pos, b.pos) < 3.6) frame(g, a, o.kind || 'two', { with: b, lift: o.lift ?? K.playLift, push: 0.03, sec: 6, blur: 0.3, low: 0.95 });
    else frame(g, a, o.kind && o.kind !== 'two' ? o.kind : 'play', { with: b, lift: o.lift ?? K.playLift, push: 0.03, sec: 6 });
  });
}
// Before something stationary: keep a shot the script just chose, otherwise compose one.
function settle(g, a, o = {}) {
  const D = g.director; if (!D || D.lock || !a || g.cine && !o.cine) return;
  if (!D.mode && g.cam.mode !== 'chase') {
    if (D.fresh || g.cam.mode === 'manual' || shows(g, a)) { D.fresh = false; return; }
    if (g.cam.shotNow?.mount && a.ride) return;
  }
  if (D.mode === 'held' && !o.force && !o.lift && D.subject === a && shows(g, a)) return;
  stage(g, a, o);
}

// Cameras for the shared set pieces.
function pieceCam(g, kind, spec) {
  const D = g.director, me = g.me, who = body(g, spec.actor) || me;
  if (spec.view) { const v = spec.view; if (typeof v === 'function') v(g); else g.cam.shot({ from: v[0], at: v[1], fov: v[2] ?? 45, blur: 0.1, ...(v[3] || {}) }); return { ...spec, cam: false }; }
  switch (kind) {
    case 'dodge': {
      const f = body(g, [].concat(spec.from || [])[0]); if (!f || !who || spec.cam === false) return spec;
      const gap = { zap: 4, throw: 4, swing: 1.7, punch: 1.3, grab: 1.3, swipe: 2.4 }[spec.kind] || 1.7;
      const d0 = flat(who.pos, f.pos), h = headingTo(who.pos, f.pos), fp = d0 > gap * 1.8 || d0 < 0.8 ? offset(who.pos, h, 0, 0, gap) : f.pos;
      const pts = [offset(who.pos, h, 0.9, 0.2, 0), offset(who.pos, h, -0.9, 1.9, 0), [fp[0], fp[1] + 2.1, fp[2]], [fp[0], fp[1] + 0.2, fp[2]]];
      // Behind and well to one side, so left and right still read.
      const c = hold2(g, pts, h + PI + (spec.side ?? 1) * 0.95, { dry: true, tries: [0, -(spec.side ?? 1) * 1.9, -(spec.side ?? 1) * 0.3, -(spec.side ?? 1) * 1.6, (spec.side ?? 1) * 0.25], fov: 44, pitch: 0.16, box: [-0.7, -0.6, 0.7, 0.55], min: 3.6, skip: [who, f] });
      auto(g, () => take(g, c, { push: 0, blur: 0.05 }, who));
      return { ...spec, cam: false };
    }
    case 'toss': {
      const from = body(g, spec.from) || me; if (!from || spec.cam === false || spec.at === undefined) return spec;
      const t = g.where(spec.at).pos, tgt = body(g, spec.at), h = headingTo(from.pos, t), d = flat(from.pos, t);
      const top = mixV(from.pos, t, 0.5); top[1] += 1.6 + 0.6 + d * 0.12;
      const pts = [[from.pos[0], from.pos[1] + 0.1, from.pos[2]], eyeOf(from), [t[0], t[1] + (spec.up ?? (tgt ? 1.1 : 0.3)), t[2]], top];
      if (tgt?.pose) pts.push(eyeOf(tgt));
      const s = spec.side ?? 1;
      const c = hold2(g, pts, h + PI - s * 1.05, { dry: true, tries: [0, s * 2.1, -s * 0.35, s * 2.45, s * 0.4, s * 1.7], fov: 46, pitch: 0.14, box: [-0.72, -0.55, 0.72, 0.7], min: 3.5, skip: [from, tgt], skip1: 1.0 });
      auto(g, () => take(g, c, { push: 0, blur: 0.05 }, from));
      return { ...spec, cam: false };
    }
    case 'catch': {
      const src = body(g, spec.from); if (!src || !who || who.ride || (D.fresh && !D.mode)) return spec;
      const h = headingTo(who.pos, src.pos), d = Math.max(2.6, flat(who.pos, src.pos));
      const e = eyeOf(src), cands = [0.5, -0.5, 0.25, -0.25, 0.9, -0.9].map((t, i) => {
        const p = offset(e, h + PI + t, 0, 0.1, Math.min(4, d + 0.6)), re = (q, f) => aim(g, q, e, f, 0, 0.5);
        return { p, at: re(p, 46), fov: 46, re, subj: [e], skip: [src], pen: i * 0.2, kind: 'play' };
      });
      auto(g, () => take(g, choose(g, cands), { push: 0, blur: 0.1 }, src));
      return spec;
    }
    case 'scuffle': {
      const f = body(g, (spec.foes || [])[0]); if (!f || !me) return spec;
      const keep = D.roam; D.roam = { off: 1.2, dist: 6.5, up: 1.6, fov: 46, ...(keep || {}) }; D.goal = f;
      startRoam(g, 0.4); if (D.st) D.st.foe = f; D.goal = null; D.after = () => { D.roam = keep; if (D.st) D.st.foe = null; };
      return spec;
    }
    case 'sneak': D.goal = spec.to; D.after = () => { D.goal = null; }; return spec;
    case 'bluff': case 'deduce': {
      const w = body(g, spec.with), first = spec.rounds?.flatMap(r => [r.ask, ...r.options.map(o => o.line)]).find(Boolean);
      const a = (first && g.speaker(g.lineOf(first))) || me;
      if (!D.lock && spec.cover !== false) {
        if (D.fresh && !D.mode) D.fresh = false;
        else stage(g, a && !a.ride ? a : me, { with: w || partner(g, a || me), lift: K.menuLift });
        D.talking = { with: w, n: 0 };
      }
      return spec;
    }
    case 'fiddle':
      if (spec.kind === 'rps') { settle(g, me, { with: spec.with, lift: K.menuLift, force: true }); return spec; }
      settle(g, who, spec.kind === 'dial' ? { lift: K.menuLift } : {}); return spec;
    case 'timing': case 'effort': case 'balance': case 'rhythm':
      settle(g, who, kind === 'balance' || kind === 'effort' ? { with: null } : {}); return spec;
    case 'haul': case 'push': case 'craps': case 'blackjack':
      if (spec.follow) D.follow = spec.follow;
      return spec;
  }
  return spec;
}

export function direct(g) {
  if (!K.on.direct) return;
  let D = g.director;
  if (!D) {
    const cam = g.cam, P = {}, C = Object.getPrototypeOf(cam);
    for (const k of ['talk', 'say', 'choose', 'react', 'reach', 'pick', 'play', 'minigame']) P[k] = g[k].bind(g);
    D = g.director = { raw: { chase: o => C.chase.call(cam, o) } };
    const mine = () => { if (!D.own) { D.mode = null; D.fresh = true; D.subject = null; D.kind = null; } };
    cam.shot = o => { mine(); return C.shot.call(cam, o); };
    cam.manual = (fn, b, o) => { mine(); return C.manual.call(cam, fn, b, o); };
    cam.frame = (t, kind, o) => (body(g, t)?.pose ? frame(g, t, kind, o) : C.frame.call(cam, t, kind, o));
    cam.chase = (o = {}) => {
      if (o.target && D.follow) { const f = D.follow; D.follow = null; auto(g, () => f(g)); return cam; }
      if (o.target || o.raw || !g.me || !K.on.roam) { D.mode = null; return C.chase.call(cam, o); }
      if (g.me.ride) { D.mode = null; return C.chase.call(cam, o); }
      if (D.mode === 'roam') return cam; // swapping friends: the same camera drifts over
      // Hold what is on screen until we know whether the player has to walk.
      if (cam.mode !== 'chase') { D.mode = 'held'; D.idle = 0; D.blend = o.blend ?? 0; D.fresh = false; return cam; }
      D.mode = 'held'; D.idle = 0; D.blend = 0; D.fresh = false; D.subject = null;
      C.chase.call(cam, o);
      return cam;
    };
    g.talk = (ids, o = {}) => {
      const list = typeof ids === 'string' ? g.group(ids) : ids;
      if ((o.cam ?? g.cine) && !D.lock) return cover(g, list, o);
      return P.talk(list, o);
    };
    g.say = (id, o = {}) => {
      const chose = D.chose && !D.lock && !g.skipping && o.wait !== false && g.cam.mode === 'shot';
      if (chose || (!g.cine && !g.skipping && !D.lock && o.wait !== false && (D.talking || D.over))) {
        const l = g.lineOf(id), a = g.speaker(l, o);
        if (present(a) && !a.trip) {
          const T = D.talking || { n: D.n = (D.n || 0) + 1 }, w = T.with && T.with !== a ? T.with : null;
          const b = (l.to && g.actors.get(l.to)) || w || (D.last !== a && present(D.last) && g.clock - D.lastT < 10 ? D.last : null) || (a !== g.me ? g.me : partner(g, a));
          engage(g, a, present(b) ? b : null, !!(l.to || w), {});
          const hot = weight(l) >= 2, k = (D.by && D.by[id]) || l.cam || (BROAD.test(l.gesture || '') ? 'medium' : (hot ? ['close', 'over'] : ['over', 'close', 'medium', 'close'])[T.n++ % (hot ? 2 : 4)]);
          const set = typeof k === 'function' ? k(g, a, b) : null, x = k && typeof k === 'object' ? k : {};
          if (set) auto(g, () => { const [from, at, fov, y] = set; g.cam.shot({ ...y, from, at, fov, light: y.light ?? D.light, sec: g.length(l) + 0.5, ease: 'linear', to: K.on.pushIn ? { from: mixV(from, at, 0.05) } : undefined }); D.subject = y.subject; D.kind = 'set'; });
          else auto(g, () => frame(g, a, x.kind || k, { with: present(b) ? b : null, sec: g.length(l) + 0.5, lift: D.talking && !chose ? K.playLift : 0, ...x }));
          D.last = a; D.other = b; D.lastT = g.clock;
          if (b) g.after(g.length(l) + 0.5, () => { if (a.gaze === b) a.watch(null); if (b.gaze === a) b.watch(null); });
        }
      }
      return P.say(id, o);
    };
    g.choose = (items, o = {}) => {
      if (!g.cine && !D.lock) {
        const first = items.find(c => c?.line), a = first ? g.speaker(g.lineOf(first.line)) : g.me;
        if (present(a)) {
          if (D.talking) { if (!(D.subject === a && D.kind === 'two' && shows(g, a))) stage(g, a, { with: D.talking.with || partner(g, a), lift: K.menuLift }); }
          else settle(g, a, { lift: K.menuLift, with: (first && g.actors.get(g.lineOf(first.line).to)) || partner(g, a) });
        }
      }
      // Once chosen, the line is covered like any other.
      D.chose = !D.lock && o.cover !== false && items.some(c => c?.line);
      return P.choose(items, o).then(v => { D.chose = false; return v; });
    };
    g.react = (o = {}) => { if (!o.tries) settle(g, body(g, o.who) || g.me, o.with ? { with: o.with, force: !!D.mode } : {}); return P.react(o); };
    g.reach = (t, text, o) => { D.goal = t; const p = P.reach(t, text, o); walkNow(g); return p.then(v => { D.goal = null; return v; }); };
    g.pick = (items, o) => {
      const list = Object.values(items).filter(i => !i.off), real = list.filter(i => !i.extra);
      D.goal = real.length === 1 && real[0].at != null ? real[0].at : null;
      const p = P.pick(items, o);
      const here = g.me && list.every(i => i.at == null || (list.length === 1 && g.near(i.at, (i.r ?? 1.9) * 0.9) && (!i.need || i.need === g.me.who)));
      if (here) { D.still = true; const t = list[0]?.at != null && g.where(list[0].at).body; settle(g, g.me, t?.pose ? { with: t } : {}); }
      else { D.still = false; walkNow(g); }
      return p.then(v => { D.goal = null; D.still = false; return v; });
    };
    g.play = (kind, spec = {}) => {
      const outer = D.piece; D.piece = kind; D.after = null;
      let s = spec;
      if (!D.lock && !g.cine && !OWN.test(kind)) s = pieceCam(g, kind, spec);
      const after = D.after; D.after = null;
      if (kind === 'drive' || kind === 'ride') { D.mode = null; D.fresh = false; }
      return P.play(kind, s).then(r => {
        after?.(); D.talking = null; D.piece = outer; D.follow = null;
        if (!D.mode && !D.lock && /^(dodge|toss|haul|push|craps|blackjack)$/.test(kind) && g.cam.mode !== 'chase' && !spec.view && spec.cam !== false) { D.mode = 'held'; D.idle = 0; }
        if (D.mode === 'held') D.idle = 0;
        D.fresh = false;
        return r;
      });
    };
    g.minigame = def => {
      if (def.walk) walkNow(g);
      else if (!D.piece && !/^(slides|scrub|alongside|spot|focus)$/.test(def.kind)) settle(g, body(g, def.who) || g.me);
      return P.minigame(def);
    };
  }
  Object.assign(D, { mode: null, roam: null, lock: false, goal: null, axis: null, last: null, other: null, lastT: -99, piece: null, talking: null, over: false, fresh: false, own: false, still: false, follow: null, idle: 0, subject: null, st: null, light: undefined, by: null, chose: false });
  g.on('place', () => Object.assign(D, { mode: null, roam: null, lock: false, goal: null, axis: null, last: null, other: null, fresh: false, subject: null, st: null, light: undefined, by: null }));
  g.on('cut', e => { if (e.on) D.over = false; else D.fresh = false; });
  g.every(dt => {
    if (D.mode !== 'held' || g.cine || D.lock) return;
    const busy = g.jobs.some(j => j.kind === 'menu' || j.kind === 'react' || j.kind === 'game' || j.kind === 'line' || (j.kind === 'use' && D.still));
    if (busy || !g.free || g.me.fixed || D.piece && !/search/.test(D.piece)) { D.idle = 0; return; }
    D.idle += dt;
    if (D.idle > K.holdIdleSec || (!g.auto && Math.hypot(g.input.x, g.input.y) > 0.3 && !g.ui.card)) startRoam(g, D.blend ?? K.roamBlendSec);
  });
}
function walkNow(g) {
  const D = g.director; if (!D || D.lock || g.cine || !g.me || g.me.fixed || g.me.ride) return;
  if (D.mode === 'held' || (g.cam.mode === 'chase' && !g.cam.subject)) {
    // A short glide when the views are alike; otherwise a clean cut.
    const was = g.cam.snap(), b = g.cam.mode === 'chase' || g.fx.fade > 0.5 ? 0 : D.blend ?? K.roamBlendSec;
    startRoam(g, 0);
    if (b && D.mode === 'roam' && dist(was.pos, g.cam.pos) < 5 && Math.abs(wrapAngle(headingTo(was.pos, was.look) - headingTo(g.cam.pos, g.cam.look))) < 1.2) g.cam.blend = { from: was, t: 0, sec: b };
  }
}

// Loader wrapper: every scene of the chapter is directed.
export const directed = load => async () => {
  const ch = (await load()).default;
  for (const s of ch.scenes) if (!s.directed) { const run = s.run; s.directed = true; s.run = g => { direct(g); setMood(g); g.on('place', () => setMood(g)); return run.call(s, g); }; }
  return { default: ch };
};

// A directed long-lens shot of one or more people, for `by` tables and k.cam.
// yaw: heading from the subject toward the camera. o: { h (metres of height in frame), fov, sx, sy, rise, also, pad, max, rel, x: extra shot fields }
export function setup(g, who, yaw, o = {}) {
  const list = [who, ...(o.also || [])].map(x => body(g, x)).filter(Boolean), eyes = list.map(eyeOf);
  const e = [0, 1, 2].map(i => eyes.reduce((s, p) => s + p[i], 0) / eyes.length);
  // `rel` measures yaw from where the subject faces.
  if (o.rel) yaw += facingOf(list[0]);
  let fov = o.fov ?? 16; const r = [Math.cos(yaw), 0, -Math.sin(yaw)], across = eyes.map(p => (p[0] - e[0]) * r[0] + (p[2] - e[2]) * r[2]);
  const lo = Math.min(...across), hi = Math.max(...across), span = hi - lo;
  e[0] += r[0] * (lo + hi) / 2; e[2] += r[2] * (lo + hi) / 2;
  const H = Math.max(o.h ?? 1.1, (span + (o.pad ?? 1.1)) / Math.max(aspectOf(g), 1.3));
  let D = H / (2 * Math.tan(fov * RAD / 2));
  // `max` keeps the lens short of whatever stands behind it, widening to hold the same frame.
  if (o.max && D > o.max) { D = o.max; fov = 2 * Math.atan(H / (2 * D)) / RAD; }
  const from = [e[0] + Math.sin(yaw) * D, Math.max(0.25, e[1] + (o.rise ?? -0.05)), e[2] + Math.cos(yaw) * D];
  const at = aim(g, from, e, fov, (o.sx ?? 0) * room(g), o.sy ?? 0.32);
  return [from, at, fov, { subject: list[0], keep: true, blur: o.blur ?? 0.6, focus: dist(from, eyes[0]), ...o.x }];
}
export function hold(g, who, yaw, o = {}) {
  const [from, at, fov, x] = setup(g, who, yaw, o);
  const push = K.on.pushIn ? o.push ?? 0.04 : 0;
  const p = g.cam.shot({ from, at, fov, ...x, light: x.light ?? g.director?.light, sec: o.sec ?? 5, ease: 'linear', to: push ? { from: mixV(from, at, push) } : undefined });
  if (g.director) { g.director.subject = x.subject; g.director.kind = 'set'; }
  return p;
}
