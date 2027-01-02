// Cameras for set pieces played from a held shot: the performer, whoever they act on, and the thing in their hands.
import { T } from './tuning.js';
import { fitHeads, headOf } from './camera.js';
import { v3, vmix, lerp, clamp, wrap, damp, turn } from './util.js';

const RAD = Math.PI / 180;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yawOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

// Where the eyes of a body will be, allowing for a pose the set piece is about to give it.
function head(a, o) {
  const h = headOf(a), k = lerp(1, h.k, 0.5);
  return { ...h, k, e: o.drop ? v3(h.e.x, h.e.y - o.drop * a.h / 1.8, h.e.z) : h.e };
}

// Choose a lens that holds `a` and everything in `o.with` (people, props or points), seeing the performer's face.
// o: { with, span (least height in frame, m), room (metres kept either side), above, below (metres kept around the eyes), angle (off the line of action),
//      side, yaw, lift, fov, push, dur, hold, light, dof, drop (metres the eyes sink in the pose to come) }
// Returns the shot { pos, at, fov }.
export function solvePerform(g, a, o = {}) {
  const C = g.cam, asp = g.aspect, tall = asp < 1;
  const others = [].concat(o.with || []).map(t => g.thing(t, true) || g.pos(t));
  const H = [head(a, o), ...others.map(t => (t.isActor ? head(t, o) : { e: v3(t.x, t.y, t.z), k: 0.6, point: true }))];
  const k = clamp(a.h / 1.8, 0.6, 1.3), span = (o.span ?? T.performSpanM) * k;
  const opts = { min: span, side: (o.room ?? 0.55) * (tall ? 0.8 : 1), above: o.above ?? 0.55, below: o.below ?? 1.1, spare: 0.35 };
  const mid = q => (Math.min(...H.map(h => h.e[q])) + Math.max(...H.map(h => h.e[q]))) / 2, c = v3(mid('x'), mid('y') - 0.2, mid('z'));
  const fov0 = o.fov || 36, T0 = Math.tan(C.shown(fov0) * RAD / 2), lift = o.lift ?? 0.15;
  const facing = a.faceTo ?? a.yaw;
  const far = H.slice(1).reduce((m, h) => (!m || flat(a, h.e) > flat(a, m.e) ? h : m), null);
  const axis = far && flat(a, far.e) > 0.4 ? yawOf(a, far.e) : facing;
  const people = [a, ...others.filter(t => t.isActor)];
  const near = [];
  for (const b of g.actors.values()) if (!people.includes(b) && b.visible && !b.feed && b.h > 0.6 && flat(b, c) < 14) { const h = headOf(b); near.push({ a: b, e: h.e, k: h.k, r: 0.3 }); }

  const place = q => {
    let d = span / (2 * T0), p, r;
    const at = dd => v3(c.x + Math.sin(q) * dd, c.y + lift, c.z + Math.cos(q) * dd);
    for (let i = 0; i < 5; i++) { p = at(d); r = fitHeads(p, H, asp, opts); d = clamp(d * lerp(1, r.t / T0, 0.8), 1, 6); }
    p = at(d);
    if (g.world.base !== null) p.y = Math.max(p.y, g.world.ground(p.x, p.z, c.y) + 0.35);
    const from = H[0].e, f = Math.min(C.clear(c, p), C.clear(from, p));
    if (f < 1) p = vmix(c, p, Math.max(0.2, f - 0.06));
    r = fitHeads(p, H, asp, opts);
    return { p, r, f, q };
  };
  const score = (s, cost) => {
    const { p, r, f } = s, depth = flat(p, H[0].e);
    let sc = cost + (f < 0.4 ? 3 : 0) + Math.max(0, 0.85 - f) * 2 + Math.max(0, r.t - 0.5) * 8 + (depth < 1.2 ? 3 : 0);
    // see the performer's face, and the others' if we can
    const off = Math.abs(wrap(yawOf(a, p) - facing));
    sc += Math.max(0, off - 1.25) * 2 + (off > 1.9 ? 1.5 : 0);
    for (const b of people.slice(1)) sc += Math.max(0, Math.abs(wrap(yawOf(b, p) - (b.faceTo ?? b.yaw))) - 1.7) * 0.8;
    // nobody hidden behind anybody else in the shot
    for (let i = 1; i < H.length; i++) {
      const gap = Math.abs(wrap(yawOf(p, H[0].e) - yawOf(p, H[i].e))) * Math.min(depth, flat(p, H[i].e));
      if (gap < 0.6 && Math.abs(H[0].e.y - H[i].e.y) < 0.8) sc += (0.6 - gap) * 3;
    }
    for (const h of H) if (!h.point) sc += C.crowd(h.e, p, people) * 1.5;
    // keep the performer no farther off than what they act on
    if (far) sc += Math.max(0, depth - flat(p, far.e) - 0.8) * 0.5;
    sc += C.clutter(p, r.at, r.t, depth, people, near).fg * 4;
    return sc;
  };

  const was = C.occ; C.occ = C.hulls();
  let best;
  try {
    if (o.yaw !== undefined) best = place(o.yaw);
    else {
      const ang = o.angle ?? (far && flat(a, far.e) > 0.4 ? 1.05 : 0.5);
      const here = Math.sin(yawOf(c, C.pos) - axis) >= 0 ? 1 : -1, first = o.side ?? here;
      for (const sd of [first, -first]) for (const da of [0, -0.25, 0.25, -0.5, 0.5, -0.8, 0.8, 1.2, 1.6]) {
        const cost = Math.abs(da) * 0.5 + (sd === first ? 0 : o.side ? 1 : 0.15);
        if (best && cost >= best.sc) continue;
        const s = place(axis + sd * clamp(ang + da, 0.05, 2.6)); s.sc = score(s, cost);
        if (!best || s.sc < best.sc) best = s;
      }
    }
  } finally { C.occ = was; }
  const fov = clamp(2 * Math.atan(best.r.t) / RAD / (C.shown(40) / 40), 16, 70);
  return { pos: best.p, at: best.r.at, fov, yaw: best.q, H, people, others, opts, c };
}

// Take that shot. With `hold` the lens eases back to keep everyone in it.
export function perform(g, who, o = {}) {
  const a = g.thing(who), C = g.cam, s = solvePerform(g, a, o), mate = s.people[1];
  const light = o.light ?? { wide: [3.5, 7], reach: 1.8 };
  if (o.hold) {
    let d = flat(s.pos, s.c), m = { ...s.c }, at = { ...s.at }, fov = s.fov; const d0 = d, y = s.pos.y - s.c.y, T0 = Math.tan(C.shown(o.fov || 36) * RAD / 2);
    C.drive((c, dt) => {
      const H = [head(a, o), ...s.others.map((t, i) => (t.isActor ? head(t, o) : s.H[i + 1]))];
      const mid = q => (Math.min(...H.map(h => h.e[q])) + Math.max(...H.map(h => h.e[q]))) / 2, want = v3(mid('x'), mid('y') - 0.2, mid('z'));
      const spot = dd => C.pull(m, v3(m.x + Math.sin(s.yaw) * dd, m.y + y, m.z + Math.cos(s.yaw) * dd));
      if (dt) {
        m = vmix(m, want, 1 - Math.exp(-T.performLagPerS * dt));
        const r = fitHeads(spot(d), H, g.aspect, s.opts);
        d = damp(d, clamp(d * r.t / T0, d0, d0 * 1.8), 3, dt);
        const r2 = fitHeads(spot(d), H, g.aspect, s.opts);
        at = vmix(at, r2.at, 1 - Math.exp(-8 * dt)); fov = damp(fov, clamp(2 * Math.atan(r2.t) / RAD / (C.shown(40) / 40), 16, 70), 4, dt);
      }
      c.pos = spot(d); c.at = at; c.fov = fov;
    }, 0, { subject: a, light, dof: o.dof ?? 0.3 });
  } else {
    const push = o.push ?? 0.06;
    C.shot({ pos: s.pos, at: s.at, fov: s.fov, subject: a, light, dof: o.dof ?? 0.35, hand: 0.3, ...(push ? { to: { pos: vmix(s.pos, s.at, push) }, dur: o.dur || 10, ease: 'out' } : {}) });
    if (!mate && !s.others.length) C.s.fit = { a, ea: s.H[0].e, k: 0.5, d: v3(s.H[0].e.x - a.eye.x, s.H[0].e.y - a.eye.y, s.H[0].e.z - a.eye.z) };
  }
  Object.assign(C.s, { auto: true, kind: 'perform', on: a, with: mate || null, group: !!mate });
  return C.s;
}

// Walk backward ahead of someone, close enough to read their face. The lens keeps to one side of the route.
// o: { to (where they are headed), dist, angle, side, up, look, fov, shift, with }
export function leadWalk(g, who, o = {}) {
  const a = g.thing(who), C = g.cam, tall = g.aspect < 1 ? 1.35 : 1, k = clamp(a.h / 1.8, 0.6, 1.3);
  const goal = o.to ? g.spot(o.to) : null;
  let yaw = goal && flat(a, goal) > 0.3 ? yawOf(a, goal) : a.yaw, y = a.y;
  const dist = (o.dist ?? T.leadDistM) * k * tall, ang = o.angle ?? 0.45, up = (o.up ?? 1.5) * k, look = (o.look ?? 1.25) * k;
  const spot = (sd, h, d = dist) => { const q = h + sd * ang; return v3(a.x + Math.sin(q) * d, y + up, a.z + Math.cos(q) * d); };
  const piv = () => v3(a.x, y + look, a.z);
  const room = sd => C.clear(piv(), spot(sd, yaw));
  const sd = o.side ?? (room(1) >= room(-1) - 0.05 ? 1 : -1);
  C.drive((c, dt) => {
    if (dt) { if (a.speed > 0.3) yaw = turn(yaw, a.yaw, T.leadTurnPerS, dt); y = damp(y, a.y, 6, dt); }
    const p = spot(sd, yaw), q = yawOf(a, p);
    if (g.world.base !== null) p.y = Math.max(p.y, g.world.ground(p.x, p.z, y + 1) + 0.4);
    const sh = (o.shift || 0) * (tall > 1 ? 0.3 : 1);
    c.at = v3(a.x - Math.cos(q) * sh, y + look, a.z + Math.sin(q) * sh);
    c.pos = C.pull(piv(), p);
    // hemmed in, open the lens
    c.fov = clamp((o.fov || 38) * Math.sqrt(dist / Math.max(0.8, flat(c.pos, a))), 20, 70);
  }, 0, { subject: a, light: { wide: [3.5, 7], reach: 1.8 }, dof: 0.3 });
  Object.assign(C.s, { kind: 'perform', with: o.with ? g.thing(o.with, true) : null });
  return C.s;
}

// Stand behind and above someone dodging fire, turned so that whoever fires stays in the picture with the floor around them.
// o: { dist, up, off (swing off the line of fire), fov, toward (0..1 how far the aim leans to the threat), high (aim height at the threat) }
export function faceThreat(g, who, src, o = {}) {
  const a = g.thing(who), C = g.cam, S = g.thing(src, true) || g.pos(src), tall = g.aspect < 1 ? 1.25 : 1;
  const dist = (o.dist ?? T.threatDistM) * tall, up = o.up ?? T.threatUpM, off = o.off ?? 0.35;
  let m = v3(a.x, a.y, a.z), yaw = yawOf(a, S), reach = 1;
  const spot = (q, sd) => v3(m.x - Math.sin(q + sd * off) * dist, m.y + up, m.z - Math.cos(q + sd * off) * dist);
  const piv = () => v3(m.x, m.y + 1.4, m.z);
  const sd = C.clear(piv(), spot(yaw, 1)) >= C.clear(piv(), spot(yaw, -1)) - 0.05 ? 1 : -1;
  C.drive((c, dt) => {
    if (dt) { m = v3(damp(m.x, a.x, 4, dt), damp(m.y, a.y, 4, dt), damp(m.z, a.z, 4, dt)); if (flat(m, S) > 1.5) yaw = turn(yaw, yawOf(m, S), T.threatTurnPerS, dt); }
    let want = spot(yaw, sd), f = C.clear(piv(), want);
    // backed against a wall, rise over the hero
    if (f < 0.7) { want = v3(want.x, want.y + (0.7 - f) * 3, want.z); f = C.clear(piv(), want); }
    reach = !dt || f < reach ? f : damp(reach, f, 3, dt);
    c.pos = vmix(piv(), want, Math.max(0.3, reach - (reach < 1 ? 0.04 : 0)));
    const t = v3(S.x, S.isActor ? S.y + 1.2 : o.high ?? S.y, S.z), d = flat(m, t), u = Math.min(o.toward ?? 0.3, 4 / Math.max(d, 1));
    c.at = vmix(v3(m.x, m.y + 0.7, m.z), t, u);
    c.fov = o.fov || 55;
  }, o.blend ?? 0.5, { subject: a });
  return C.s;
}
